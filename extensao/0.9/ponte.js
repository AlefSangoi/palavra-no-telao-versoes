/* Na extensão do Chrome, este arquivo faz o papel do programa local (main.go):
   guarda a configuração e fala com o Holyrics, o ProPresenter ou o SPresenter. Fora da extensão, não faz nada. */
if (location.protocol === 'chrome-extension:') {
  const PADRAO = { destino: '', ip: '', porta: '', token: '', versao: '', manterSlide: '' };
  let apagado = false;
  const le = async () => ({ ...PADRAO, ...(await chrome.storage.local.get('config')).config });
  const local = ip => ['127.0.0.1', 'localhost'].includes(ip.trim());

  async function holyrics(c, acao, corpo = {}) {
    if (!c.token) throw Error('falta o token do Holyrics. Crie um no Holyrics em Arquivo, Configurações, API Server, Gerenciar permissões. Basta o acesso Local, a opção Web é paga');
    let r;
    try {
      const url = new URL(`http://${c.ip}:${c.porta}/api/${acao}`); url.searchParams.set('token', c.token);
      r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(4000) });
    } catch { throw Error('o Holyrics não respondeu. Veja se ele está aberto e se o API Server está ligado'); }
    const j = await r.json().catch(() => ({}));
    if (j.status === 'ok') return j.data;
    const e = typeof j.error === 'string' ? j.error : JSON.stringify(j.error || '');
    if (/token/i.test(e)) throw Error('o Holyrics recusou o token. Confira o token e as permissões dele');
    throw Error(`o Holyrics recusou ${acao}. Confira as permissões do token` + (/unauthorized_actions/.test(e) ? ': ' + e : ''));
  }

  /* ProPresenter 7: a mensagem Versiculo, com os campos Texto e Referencia */
  const simples = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  const pede = (c, rota, o = {}) => fetch(`http://${c.ip}:${c.porta}${rota}`, { cache: 'no-store', signal: AbortSignal.timeout(4000), ...o });
  const json = corpo => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
  const mensagens = async c => {
    const r = await pede(c, '/v1/messages').catch(() => null);
    if (!r || !r.ok) throw Error('o ProPresenter não respondeu. Veja se ele está aberto e se a rede está ligada nas configurações');
    // Sem nenhuma mensagem criada, a resposta pode vir vazia, null ou {}.
    const t = (await r.text().catch(() => '')).trim(); let d; try { d = t ? JSON.parse(t) : []; } catch {}
    const l = Array.isArray(d) ? d : d === null || d && !Object.keys(d).length ? [] : d && (Array.isArray(d.messages) ? d.messages : d.messages === null ? [] : null);
    if (!l) throw Error('não entendi a resposta do ProPresenter, que começa com: ' + t.slice(0, 80)); return l;
  };
  /* Cada versículo é gravado como texto simples na mensagem "Palavra no Telão", que é só do programa, e disparado.
     Quem montou uma mensagem Versiculo com os campos Texto e Referencia continua com ela, se o ProPresenter informar os campos
     (a 7.15 devolve a lista vazia e só um código no texto, então ali não dá para saber o nome de cada campo). */
  const daqui = m => m.id && simples(m.id.name).startsWith('palavra no tel'), campos = m => (m.tokens || []).map(x => x.name).filter(Boolean);
  // Montada à mão na 7.15: os campos existem, mas a API não diz o nome deles. Só serve de reserva, disparada pelos nomes combinados.
  const semNomes = m => daIgreja(m) && !campos(m).length && /\$\{/.test(m.message || '');
  const daIgreja = m => m.id && simples(m.id.name) === 'versiculo', comCampos = m => daIgreja(m) && campos(m).some(t => simples(t) === 'texto');
  // Os temas vêm em grupos dentro de grupos, e a mensagem usa um slide de tema.
  async function tema(c) {
    const r = await pede(c, '/v1/themes').catch(() => null), l = [];
    const anda = (n, nome) => {
      if (Array.isArray(n)) return n.forEach(x => anda(x, nome)); if (!n || typeof n !== 'object') return;
      const meu = (n.id && n.id.name) || ''; (n.slides || []).forEach(s => s.id && s.id.uuid && l.push({ id: s.id, nome: meu || s.id.name, busca: simples(`${meu} ${s.id.name}`) }));
      for (const k of ['system', 'themes', 'groups']) if (n[k]) anda(n[k]);
    };
    anda(r && r.ok ? await r.json().catch(() => null) : null);
    for (const q of [/bibl|versic|escritur|scriptur|verse/, /mensag|message/, /lower|terco|third/]) { const t = l.find(x => q.test(x.busca)); if (t) return t; }
    if (!l.length) throw Error('o ProPresenter não tem nenhum tema para o versículo. Crie um tema nele e clique de novo em Salvar e testar'); return l[0];
  }
  const igual = (a, b) => JSON.stringify([a.id.name, a.message, campos(a), a.theme && a.theme.uuid]) === JSON.stringify([b.id.name, b.message, campos(b), b.theme && b.theme.uuid]);
  const rotaDa = m => '/v1/message/' + encodeURIComponent(m.id.uuid), regrava = (c, m) => pede(c, rotaDa(m), { ...json(m), method: 'PUT' });
  // O ProPresenter pode responder 200 antes de a mudança aparecer na lista.
  async function esperaPro(c, serve) {
    for (let i = 0; ; i++) { const l = await mensagens(c), m = serve(l); if (m || i === 5) return m; await new Promise(z => setTimeout(z, 350)); }
  }
  async function gravaTexto(c, m, texto) {
    const r = await regrava(c, { ...m, message: texto, tokens: [] }).catch(() => null);
    if (!r || !r.ok) throw Error(`o ProPresenter não aceitou o texto do versículo (${r ? 'resposta ' + r.status : 'sem resposta'})`);
  }
  async function criaMensagem(c, antes) {
    const v = antes.find(daIgreja), t = v && v.theme && v.theme.uuid ? { id: v.theme, nome: v.theme.name } : await tema(c);
    const corpo = { message: 'Palavra no Telão', tokens: [], theme: t.id }, extras = { visible_on_network: true, is_active: false };
    // Só o nome vai no id: com uuid vazio e índice 0, há versões que trocam a primeira mensagem em vez de criar outra. Um uuid novo não aponta para nenhuma.
    // Os extras existem da 7.16 em diante. Cada tentativa só acontece se a anterior não criou nada, mesmo com resposta 200.
    const so = { name: 'Palavra no Telão' }, inteiro = { ...so, uuid: crypto.randomUUID(), index: antes.length };
    const eh = (a, b) => a.id.uuid === b.id.uuid; let resposta = '';
    for (const x of [{ id: so, ...corpo, ...extras }, { id: so, ...corpo }, { id: inteiro, ...corpo, ...extras }, { id: inteiro, ...corpo }]) {
      const r = await pede(c, '/v1/messages', json(x)).catch(() => null); if (!r) { resposta = 'sem resposta'; break; }
      resposta = `resposta ${r.status} ${(await r.text().catch(() => '')).slice(0, 120)}`.trim();
      const novo = await (r.ok ? esperaPro : (c, f) => mensagens(c).then(f))(c, l => {
        const mudou = antes.filter(a => l.some(d => eh(a, d) && !igual(a, d))), nova = l.find(d => !antes.some(a => eh(a, d))); return (mudou.length || nova) && { mudou, nova };
      });
      if (!novo) continue;
      for (const a of novo.mudou) await regrava(c, a).catch(() => {});
      if (novo.mudou.length) throw Error(`o ProPresenter alterou a mensagem "${novo.mudou[0].id.name}" em vez de criar outra. Pedi para ele voltar como estava, mas confira. Crie à mão uma mensagem chamada Palavra no Telão e clique de novo em Salvar e testar`);
      if (!daqui(novo.nova)) { // criou, mas sem o nome
        await regrava(c, { ...novo.nova, id: { ...novo.nova.id, name: so.name } }).catch(() => {});
        if (!await esperaPro(c, l => l.find(daqui))) throw Error(`o ProPresenter criou a mensagem com o nome "${novo.nova.id.name}". Mude o nome dela para Palavra no Telão e clique de novo em Salvar e testar`);
      }
      return t.nome;
    }
    throw Error(`o ProPresenter não criou a mensagem (${resposta}). Crie à mão uma mensagem chamada Palavra no Telão, com qualquer texto, e clique de novo em Salvar e testar`);
  }
  async function preparaPro(c) {
    const l = await mensagens(c); let aviso; soReserva = false; const feita = l.find(comCampos), reserva = l.find(semNomes);
    if (feita) aviso = `O versículo vai pela mensagem ${feita.id.name}.`;
    else try {
      aviso = 'O versículo vai pela mensagem Palavra no Telão.';
      if (!l.some(daqui)) aviso = `Criei nele a mensagem Palavra no Telão, com o tema ${await criaMensagem(c, l)}. Para mudar a aparência, troque o tema dela em Mensagens.`;
      // Confere agora se o texto fica mesmo gravado, e não no meio do culto. Com uma mensagem no ar, não toca em nada.
      const m = (await mensagens(c)).find(daqui), prova = m && m.message === 'Palavra no Telão' ? 'Palavra no Telão.' : 'Palavra no Telão';
      const camadas = await pede(c, '/v1/status/layers').then(r => r.json()).catch(() => null);
      if (m && camadas && camadas.messages === false) { await gravaTexto(c, m, prova); if (!await esperaPro(c, x => x.find(y => daqui(y) && y.message === prova))) throw Error('o ProPresenter aceitou o texto, mas não gravou na mensagem Palavra no Telão'); }
    } catch (e) {
      if (!reserva) throw e;
      aviso = `Vou usar a sua mensagem ${reserva.id.name}, com os campos Texto e Referencia. Mostre um versículo e confira se ele aparece. Detalhe: ${e.message}.`;
      soReserva = true;
    }
    const v = await pede(c, '/v1/look/current').then(r => r.json()).catch(() => null), telas = v && Array.isArray(v.screens) ? v.screens : [];
    return 'ProPresenter conectado. ' + aviso
      + (telas.length && telas.every(x => x.messages === false) ? ' Atenção: as mensagens estão desligadas no Look atual do ProPresenter. Ligue lá, senão o versículo não aparece.' : '');
  }
  let soReserva = false; // a gravação falhou no teste: usa a mensagem da igreja mesmo que a do programa exista
  async function propresenter(c, v) {
    const l = await mensagens(c), feita = l.find(comCampos), minha = l.find(daqui), reserva = l.find(semNomes);
    const m = feita || (soReserva && reserva) || minha || reserva, limpo = x => String(x).replace(/[{}]/g, '');
    if (!m) throw Error('falta a mensagem Palavra no Telão no ProPresenter. Clique em Salvar e testar, e o programa cria');
    const aceita = async (p, oque) => { const r = await p.catch(() => null); if (!r || !r.ok) throw Error(`o ProPresenter não aceitou ${oque} (${r ? 'resposta ' + r.status : 'sem resposta'})`); };
    if (!v) return aceita(pede(c, rotaDa(m) + '/clear'), 'limpar a mensagem');
    const valor = { texto: v.texto, referencia: v.ref }, nomes = m === feita ? campos(m).filter(t => simples(t) in valor) : m === minha ? [] : ['Texto', 'Referencia'];
    if (m === minha) await gravaTexto(c, m, `${limpo(v.texto)}\n${limpo(v.ref)}`);
    // Só a camada do slide sai, para os dois textos não ficarem um sobre o outro. Fundo, vídeo e áudio continuam.
    if (!c.manterSlide) await pede(c, '/v1/clear/layer/slide').catch(() => {});
    await aceita(pede(c, rotaDa(m) + '/trigger', json(nomes.map(t => ({ name: t, text: { text: valor[simples(t)] } })))), 'mostrar a mensagem');
  }

  /* SPresenter: o plugin da pasta spresenter atende pela API de integração */
  async function spresenter(c, acao, corpo = {}) {
    if (!c.token) throw Error('falta o token do SPresenter. Crie um em Configurações, API de integração, com a permissão plugins:invoke');
    const o = json(corpo); o.headers.Authorization = 'Bearer ' + c.token;
    const r = await pede(c, '/api/v1/plugins/br.palavranotelao.versiculo/requests/' + acao, o).catch(() => null);
    if (!r) throw Error('o SPresenter não respondeu. Veja se ele está aberto e se a API de integração está ligada');
    if (r.status === 401 || r.status === 403) throw Error('o SPresenter recusou o token. Confira o token e a permissão plugins:invoke');
    if (r.status === 404) throw Error('o plugin Palavra no Telão não está ativo no SPresenter. Instale em Configurações, Plugins');
    if (!r.ok) throw Error(`o SPresenter respondeu com erro ${r.status}`);
  }
  // As Bíblias instaladas no SPresenter, nas mesmas rotas que o painel de Bíblia dele usa.
  let lidas = {};
  async function biblia(c, rota) {
    const k = `${c.ip}:${c.porta}${rota}`; if (lidas[k]) return lidas[k];
    const r = await pede(c, '/bible/' + rota).catch(() => null), d = r && r.ok && await r.json().catch(() => null);
    if (!d) throw Error('não consegui ler essa Bíblia no SPresenter');
    if (Object.keys(lidas).length > 40) lidas = {}; return lidas[k] = d;
  }
  async function textoDaIgreja(c, versao, v, livro) {
    const u = encodeURIComponent, livros = await biblia(c, u(versao)); if (!Array.isArray(livros)) throw Error('não consegui ler essa Bíblia no SPresenter');
    const l = livros.length === 66 ? livros[v.livro - 1] : livros.find(x => simples(x.name) === simples(livro));
    const cap = l && await biblia(c, `${u(versao)}/${u(l.abbrev)}/${v.cap}`), achado = cap && (cap.verses || []).find(x => +x.verse === v.ver);
    if (!achado) throw Error('esse versículo não existe nessa versão');
    return String(achado.text).replace(/<[^>]*>/g, '').trim();
  }
  let ultimo = null;
  const estado = c => ({ versaoApp: chrome.runtime.getManifest().version, destino: c.destino, ip: c.ip, porta: c.porta, versao: c.versao, manterSlide: c.manterSlide, temToken: !!c.token });

  /* ---------- atualização ----------
     Pela Chrome Web Store, a loja entrega a versão nova. Instalada pelo .zip, a própria mesa troca
     os arquivos da pasta, com a permissão da pessoa, e recarrega a extensão. */
  const VERSOES = 'https://raw.githubusercontent.com/AlefSangoi/palavra-no-telao-versoes/main/extensao/';
  const daLoja = 'update_url' in chrome.runtime.getManifest();
  const maisNova = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; } return false; };
  async function anuncio() {
    const r = await fetch(VERSOES + 'versao.json', { cache: 'no-store' }).catch(() => { throw Error('sem internet para procurar atualização'); });
    const a = r.ok && await r.json().catch(() => null);
    if (!a || !/^\d+(\.\d+)*$/.test(a.versao) || !Array.isArray(a.arquivos) || !a.arquivos.every(x => /^[\w-]+\.\w+$/.test(x.nome))) throw Error('a lista de versões não está disponível agora');
    return a;
  }
  const banco = (modo, f) => new Promise((ok, erro) => {
    const q = indexedDB.open('palavra-no-telao', 1); q.onupgradeneeded = () => q.result.createObjectStore('coisas'); q.onerror = erro;
    q.onsuccess = () => { try { const r = f(q.result.transaction('coisas', modo).objectStore('coisas')); r.onsuccess = () => { ok(r.result); q.result.close(); }; r.onerror = erro; } catch (e) { erro(e); } };
  });
  const pastaSalva = () => banco('readonly', s => s.get('pasta')).catch(() => null);
  async function grava(pasta, nome, dados) { const w = await (await pasta.getFileHandle(nome, { create: true })).createWritable(); await w.write(dados); await w.close(); }
  // Grava um arquivo de prova e tenta ler pela extensão: só dá certo se for a pasta carregada no Chrome.
  async function ehEsta(pasta) {
    const nome = 'prova.txt', valor = crypto.randomUUID();
    try { await pasta.getFileHandle('manifest.json'); } catch { return false; }
    await grava(pasta, nome, valor);
    const lido = await fetch(chrome.runtime.getURL(nome), { cache: 'no-store' }).then(r => r.text()).catch(() => '');
    await pasta.removeEntry(nome).catch(() => {}); return lido === valor;
  }
  async function pedePasta() {
    const salva = await pastaSalva();
    try {
      if (salva && await salva.requestPermission({ mode: 'readwrite' }) === 'granted' && await ehEsta(salva)) return salva;
    } catch {}
    let p; try { p = await window.showDirectoryPicker({ id: 'palavra', mode: 'readwrite' }); } catch { throw Error('a pasta do programa não foi escolhida'); }
    let certa; try { certa = await ehEsta(p); } catch { throw Error('o Chrome não recebeu permissão para editar a pasta'); }
    if (!certa) throw Error('essa não é a pasta do programa. Escolha a pasta palavra-no-telao que você carregou no Chrome');
    await banco('readwrite', s => s.put(p, 'pasta')).catch(() => {}); return p;
  }
  // Os arquivos da pasta podem já ser de uma versão nova que o Chrome ainda não recarregou. O manifesto é sempre gravado por último.
  async function naPasta() {
    const v = await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' }).then(r => r.json()).then(m => m.version).catch(() => '');
    return v && maisNova(v, chrome.runtime.getManifest().version) ? v : '';
  }
  const avanca = (etapa, parte) => { if (window.Ponte.progresso) window.Ponte.progresso(etapa, Math.min(100, Math.round(parte * 100))); };
  async function baixa(r, soma) {
    const le = r.body.getReader(), partes = []; let n = 0;
    for (;;) { const { done, value } = await le.read(); if (done) break; partes.push(value); n += value.length; soma(n); }
    return new Blob(partes).arrayBuffer();
  }
  async function troca(pasta, a) {
    const total = a.arquivos.reduce((t, x) => t + (x.tamanho || 0), 0) || 1, lidos = {};
    avanca('baixando', 0);
    const novos = await Promise.all(a.arquivos.map(async x => {
      const r = await fetch(`${VERSOES}${a.versao}/${x.nome}`).catch(() => null); if (!r || !r.ok) throw Error('a internet caiu durante a atualização. Nada foi trocado');
      const d = await baixa(r, n => { lidos[x.nome] = n; avanca('baixando', .85 * Math.min(1, Object.values(lidos).reduce((t, y) => t + y, 0) / total)); }).catch(() => { throw Error('a internet caiu durante a atualização. Nada foi trocado'); });
      const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', d))].map(b => b.toString(16).padStart(2, '0')).join('');
      if (h !== x.sha256) throw Error('um arquivo veio incompleto ou alterado. Nada foi trocado'); return { nome: x.nome, d };
    }));
    novos.sort((x, y) => (x.nome === 'manifest.json') - (y.nome === 'manifest.json')); // o manifesto por último
    const antes = [];
    try {
      for (const { nome, d } of novos) {
        const velho = await pasta.getFileHandle(nome).then(h => h.getFile()).then(f => f.arrayBuffer()).catch(() => null);
        antes.push({ nome, velho }); await grava(pasta, nome, d); avanca('gravando', .85 + .15 * antes.length / novos.length);
      }
    } catch {
      for (const { nome, velho } of antes) await (velho ? grava(pasta, nome, velho) : pasta.removeEntry(nome)).catch(() => {});
      throw Error('não consegui gravar na pasta, então mantive a versão atual');
    }
  }

  const rotas = {
    '/api/estado': async () => estado(await le()),
    '/api/versoes': async () => {
      const c = await le(); lidas = {};
      if (c.destino === 'spresenter') return { versoes: (await biblia(c, 'versions')).map(v => ({ version: v, title: v })) };
      return { versoes: c.destino === 'holyrics' ? await holyrics(c, 'GetBibleVersionsV2') : [] };
    },
    '/api/config': async n => {
      const antes = await le(), c = { ...PADRAO }; for (const k in c) c[k] = String(n[k] || '').trim();
      if (!c.token && c.ip === antes.ip && c.porta === antes.porta) c.token = antes.token; // em branco mantém o salvo
      await chrome.storage.local.set({ config: c }); apagado = false;
      const e = estado(c); if (!c.destino) return { ...e, mensagem: 'Projetando pelo próprio Palavra no Telão.' };
      try {
        if (c.destino === 'propresenter') return { ...e, mensagem: await preparaPro(c) };
        if (c.destino === 'spresenter') { await spresenter(c, 'estado'); return { ...e, mensagem: 'SPresenter conectado.' }; }
        await holyrics(c, 'GetBibleVersionsV2');
        // CheckPermissions não aparece na lista de permissões; só vale quando diz o que falta.
        const falta = await holyrics(c, 'CheckPermissions', { actions: 'ShowVerse,SetF9' }).then(() => '', x => x.message);
        return { ...e, mensagem: /ShowVerse/.test(falta) ? 'Holyrics conectado, mas falta marcar ShowVerse no token, na coluna Local.' : 'Holyrics conectado.' };
      } catch (x) { return { ...e, ok: false, erro: x.message }; }
    },
    '/api/enviar': async v => {
      const c = await le(); ultimo = v;
      if (c.destino === 'propresenter') return propresenter(c, v);
      if (c.destino === 'spresenter') {
        const livro = v.ref.replace(/ \S+$/, ''), texto = v.versao ? await textoDaIgreja(c, v.versao, v, livro) : v.texto;
        return spresenter(c, 'mostrar', { livro, capitulo: v.cap, versiculo: v.ver, texto, versao: v.versao || 'BLIVRE' });
      }
      if (apagado) { await holyrics(c, 'SetF9', { enable: false }); apagado = false; }
      const n = (x, q) => String(x).padStart(q, '0'), corpo = { id: n(v.livro, 2) + n(v.cap, 3) + n(v.ver, 3) }; if (v.versao || c.versao) corpo.version = v.versao || c.versao;
      await holyrics(c, 'ShowVerse', corpo);
    },
    '/api/apagar': async a => {
      const c = await le();
      if (c.destino === 'propresenter') return a.apagado ? propresenter(c) : ultimo && propresenter(c, ultimo);
      if (c.destino === 'spresenter') return spresenter(c, 'apagar', { apagado: a.apagado });
      await holyrics(c, 'SetF9', { enable: a.apagado }); apagado = a.apagado;
    },
    '/api/atualizacao': async () => {
      if (daLoja) { const r = await chrome.runtime.requestUpdateCheck(); return { nova: r.status === 'update_available', versao: r.version, novidades: [] }; }
      const v = chrome.runtime.getManifest().version, disco = await naPasta(), a = await anuncio().catch(e => { if (!disco) throw e; return { versao: disco, novidades: [] }; });
      if (disco && !maisNova(a.versao, disco)) return { nova: true, versao: disco, novidades: a.novidades.filter(n => maisNova(n.versao, v)), dica: 'Os arquivos já estão na pasta. Falta só recarregar, e o botão faz isso.' };
      return { nova: maisNova(a.versao, v), versao: a.versao, novidades: a.novidades.filter(n => maisNova(n.versao, v)), dica: await pastaSalva() ? '' : 'Na primeira vez, o Chrome pede a pasta do programa. Escolha a pasta palavra-no-telao, a mesma que você carregou no Chrome, e permita a edição.' };
    },
    '/api/atualizar': async () => {
      if (daLoja) { const r = await chrome.runtime.requestUpdateCheck(); setTimeout(() => chrome.runtime.reload(), 500); return { versao: r.version }; }
      const disco = await naPasta();
      if (disco && !maisNova((await anuncio().catch(() => ({ versao: disco }))).versao, disco)) { avanca('gravando', 1); setTimeout(() => chrome.runtime.reload(), 500); return { versao: disco }; }
      avanca('pasta', 0);
      const pasta = await pedePasta(), a = await anuncio(); // a pasta vem primeiro, porque o Chrome só abre a janela logo após o clique
      if (!maisNova(a.versao, chrome.runtime.getManifest().version)) throw Error('você já está na versão mais nova');
      await troca(pasta, a); setTimeout(() => chrome.runtime.reload(), 500); return { versao: a.versao };
    },
  };
  window.Ponte = {
    chama: async (rota, corpo) => { try { return { ok: true, ...(await rotas[rota](corpo)) }; } catch (e) { return { ok: false, erro: e.message }; } },
    permite: async ip => local(ip) || !ip.trim() || chrome.permissions.request({ origins: [`http://${ip.trim()}/*`] }).catch(() => false),
  };
}

/* Na extensão do Chrome, este arquivo faz o papel do programa local (main.go):
   guarda a configuração e fala com o Holyrics. Fora da extensão, não faz nada. */
if (location.protocol === 'chrome-extension:') {
  const PADRAO = { destino: '', ip: '', porta: '', token: '', versao: '' };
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
  const estado = c => ({ versaoApp: chrome.runtime.getManifest().version, destino: c.destino, ip: c.ip, porta: c.porta, versao: c.versao, temToken: !!c.token });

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
  async function troca(pasta, a) {
    const novos = await Promise.all(a.arquivos.map(async x => {
      const r = await fetch(`${VERSOES}${a.versao}/${x.nome}`).catch(() => null); if (!r || !r.ok) throw Error('a internet caiu durante a atualização. Nada foi trocado');
      const d = await r.arrayBuffer(), h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', d))].map(b => b.toString(16).padStart(2, '0')).join('');
      if (h !== x.sha256) throw Error('um arquivo veio incompleto ou alterado. Nada foi trocado'); return { nome: x.nome, d };
    }));
    novos.sort((x, y) => (x.nome === 'manifest.json') - (y.nome === 'manifest.json')); // o manifesto por último
    const antes = [];
    try {
      for (const { nome, d } of novos) {
        const velho = await pasta.getFileHandle(nome).then(h => h.getFile()).then(f => f.arrayBuffer()).catch(() => null);
        antes.push({ nome, velho }); await grava(pasta, nome, d);
      }
    } catch {
      for (const { nome, velho } of antes) await (velho ? grava(pasta, nome, velho) : pasta.removeEntry(nome)).catch(() => {});
      throw Error('não consegui gravar na pasta, então mantive a versão atual');
    }
  }

  const rotas = {
    '/api/estado': async () => estado(await le()),
    '/api/versoes': async () => ({ versoes: await holyrics(await le(), 'GetBibleVersionsV2') }),
    '/api/config': async n => {
      const antes = await le(), c = { ...PADRAO }; for (const k in c) c[k] = String(n[k] || '').trim();
      if (!c.token && c.ip === antes.ip && c.porta === antes.porta) c.token = antes.token; // em branco mantém o salvo
      await chrome.storage.local.set({ config: c }); apagado = false;
      const e = estado(c); if (!c.destino) return { ...e, mensagem: 'Projetando pelo próprio Palavra no Telão.' };
      try {
        await holyrics(c, 'GetBibleVersionsV2');
        // CheckPermissions não aparece na lista de permissões; só vale quando diz o que falta.
        const falta = await holyrics(c, 'CheckPermissions', { actions: 'ShowVerse,SetF9' }).then(() => '', x => x.message);
        return { ...e, mensagem: /ShowVerse/.test(falta) ? 'Holyrics conectado, mas falta marcar ShowVerse no token, na coluna Local.' : 'Holyrics conectado.' };
      } catch (x) { return { ...e, ok: false, erro: x.message }; }
    },
    '/api/enviar': async v => {
      const c = await le(); if (apagado) { await holyrics(c, 'SetF9', { enable: false }); apagado = false; }
      const n = (x, q) => String(x).padStart(q, '0'), corpo = { id: n(v.livro, 2) + n(v.cap, 3) + n(v.ver, 3) }; if (v.versao || c.versao) corpo.version = v.versao || c.versao;
      await holyrics(c, 'ShowVerse', corpo);
    },
    '/api/apagar': async a => { await holyrics(await le(), 'SetF9', { enable: a.apagado }); apagado = a.apagado; },
    '/api/atualizacao': async () => {
      if (daLoja) { const r = await chrome.runtime.requestUpdateCheck(); return { nova: r.status === 'update_available', versao: r.version, novidades: [] }; }
      const a = await anuncio(), v = chrome.runtime.getManifest().version;
      return { nova: maisNova(a.versao, v), versao: a.versao, novidades: a.novidades.filter(n => maisNova(n.versao, v)), dica: await pastaSalva() ? '' : 'Na primeira vez, o Chrome pede a pasta do programa. Escolha a pasta palavra-no-telao, a mesma que você carregou no Chrome, e permita a edição.' };
    },
    '/api/atualizar': async () => {
      if (daLoja) { const r = await chrome.runtime.requestUpdateCheck(); setTimeout(() => chrome.runtime.reload(), 500); return { versao: r.version }; }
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

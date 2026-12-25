{
const LOCAL = !!window.Ponte || ['localhost', '127.0.0.1'].includes(location.hostname); // versão instalada no computador da igreja
const URL_PAGINA = LOCAL ? '' : 'https://claude.ai/artifact/7P2oJwJVnSbY4BbCxfRQBo';
const $ = i => document.getElementById(i);
const ehTelao = () => location.hash === '#telao';
let B, porTrecho, atual = null, slide = { txt: '', ref: '', tema: 'vitral', apagado: true, t: 0 }, automatico = true;

/* ---------- desenho do slide (prévia e telão usam o mesmo) ---------- */
function ajusta(el) {
  const m = el.querySelector('.miolo'), p = m.querySelector('p'), h = m.clientHeight, w = m.clientWidth;
  if (!h) return;
  let a = 8, b = h * .2;
  for (let i = 0; i < 12; i++) { const x = (a + b) / 2; p.style.fontSize = x + 'px'; (m.scrollHeight > h + 1 || p.scrollWidth > w + 1 || p.offsetHeight > h * .82) ? b = x : a = x; }
  p.style.fontSize = a + 'px';
}
function desenha(el, s) {
  const base = el.id === 'previa' ? 'slide previa ' : 'slide ';
  const novo = el.querySelector('p').textContent !== s.txt;
  el.className = base + s.tema + (s.apagado || novo ? ' apagado' : '');
  const poe = () => { el.querySelector('p').textContent = s.txt; el.querySelector('b').textContent = s.ref; ajusta(el); el.className = base + s.tema + (s.apagado ? ' apagado' : ''); };
  clearTimeout(el._t); novo ? el._t = setTimeout(poe, 160) : poe();
}
const obs = new ResizeObserver(es => es.forEach(e => ajusta(e.target))); obs.observe($('previa')); obs.observe($('grande'));
document.fonts && document.fonts.ready.then(() => { ajusta($('previa')); ajusta($('grande')); });

/* ---------- ligação entre mesa e telão ---------- */
let canal = null, sala = null;
try { canal = new BroadcastChannel('palavra-no-telao'); } catch {}
function recebe(s) {
  if (!ehTelao() || !s || typeof s !== 'object' || !(s.t > slide.t)) return;
  slide = { txt: String(s.txt || ''), ref: String(s.ref || ''), tema: ['vitral', 'aurora', 'papel', 'preto'].includes(s.tema) ? s.tema : 'vitral', apagado: !!s.apagado, t: +s.t };
  $('espera').hidden = true; desenha($('grande'), slide);
}
function envia() {
  if (ehTelao() || !slide.t) return;
  canal && canal.postMessage(slide);
  sala && sala.emit('slide', slide).catch(() => {});
}
if (canal) canal.onmessage = e => { if (e.data === 'oi') envia(); else recebe(e.data); };
(async () => {
  if (!window.claude || !claude.use) return;
  sala = await claude.use('room').catch(() => null); if (!sala) return;
  sala.on('slide', m => recebe(m.data), () => {});
  sala.onPeers(c => { if (c.joined.some(p => !p.sameTab)) envia(); }, () => {});
})();
function publica(m) { slide = { ...slide, ...m, t: Math.max(Date.now(), slide.t + 1) }; desenha($('previa'), slide); envia(); $('apagar').textContent = slide.apagado ? 'Mostrar tela' : 'Apagar tela'; }

/* ---------- envio ao Holyrics, ProPresenter ou SPresenter (só na versão instalada) ---------- */
const PROGRAMAS = {
  holyrics: { nome: 'Holyrics', porta: '8091', dica: 'No Holyrics: Arquivo, Configurações, API Server. Ligue só o Local. Em Gerenciar permissões, crie um token com qualquer nome, marque ShowVerse, SetF9 e GetBibleVersionsV2 na coluna Local, e cole o token aqui. A opção Web é paga e não é necessária. Se o Holyrics está neste computador, use o endereço 127.0.0.1.' },
  propresenter: { nome: 'ProPresenter', porta: '', dica: 'No ProPresenter: abra Preferências, Rede, marque Ativar Rede e copie a porta para cá. Ao salvar, o programa cria no ProPresenter a mensagem Palavra no Telão, que leva o texto ao telão. Se o ProPresenter está neste computador, use o endereço 127.0.0.1.' },
  spresenter: { nome: 'SPresenter', porta: '5050', dica: 'No SPresenter: em Configurações, Plugins, instale o plugin que você baixa aqui embaixo. Depois, em Configurações, API de integração, ligue a API, crie um token com a permissão plugins:invoke e cole aqui. O versículo usa o tema da sua Bíblia depois que você projetar um versículo por ela uma vez. Depois de conectar, escolha acima uma das Bíblias instaladas no SPresenter e salve de novo.' },
};
const COM_VERSOES = ['holyrics', 'spresenter'];
let destino = '', fila = Promise.resolve(), pendente = 0, versaoVoz = '', instaladas = [];
const api = (rota, corpo) => window.Ponte ? Ponte.chama(rota, corpo) : fetch(rota, corpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : {}).then(r => r.json()).catch(() => ({ ok: false, erro: 'O programa Palavra no Telão foi fechado. Abra de novo.' }));
const situacao = t => { $('sit').textContent = t || ''; };
// Envia em ordem; se vários versículos se acumularem, só o mais novo segue.
function manda(rota, corpo) {
  if (!LOCAL || !destino) return;
  const n = ++pendente;
  fila = fila.then(async () => {
    if (n !== pendente) return;
    const r = await api(rota, corpo), p = PROGRAMAS[destino];
    if (r.ok) { avisa(''); if (corpo.versao) versaoBoa = corpo.versao; situacao(corpo.ref ? `${corpo.ref} enviado ao ${p.nome}${corpo.versao ? ', ' + tituloDe(corpo.versao) : ''}.` : `Tela ${corpo.apagado ? 'apagada' : 'de volta'} no ${p.nome}.`); }
    else if (corpo.versao && corpo.versao !== versaoBoa) { // a versão pedida falhou: volta para a que funcionava
      avisa(`Não consegui abrir ${tituloDe(corpo.versao)} no ${p.nome}. Confira se ela está instalada e liberada lá.`); escolheVersao(versaoBoa);
    } else avisa('Não foi para o telão: ' + r.erro + '.');
  });
}
let versaoBoa = '';
const tituloDe = v => (instaladas.find(x => x.versao === v) || {}).titulo || v;
function escolheVersao(v) { versaoVoz = v; $('versao').value = v; if ($('versao').selectedIndex < 0) $('versao').value = ''; }
// "Nova Almeida Atualizada": mostra de novo o versículo aberto nessa versão, e os próximos seguem nela.
function trocaVersao(id) {
  if (!COM_VERSOES.includes(destino)) return LOCAL && avisa('A troca de versão funciona com o Holyrics e o SPresenter. Aqui, só há a Bíblia Livre.');
  const x = instaladas.find(y => y.id === id);
  if (!x) return avisa(`${Escuta.nomeVersao(id)} não apareceu na lista de versões do seu ${PROGRAMAS[destino].nome}.`);
  if (x.versao === versaoVoz) return;
  escolheVersao(x.versao); situacao(`Versão: ${x.titulo}.`);
  if (atual && !slide.apagado && automatico) mandaVerso();
}
function mandaVerso() { manda('/api/enviar', { livro: atual.l + 1, cap: atual.c, ver: atual.v, ref: slide.ref, texto: slide.txt, versao: versaoVoz }); }
function apagaTela(a) { publica({ apagado: a }); manda('/api/apagar', { apagado: a }); }
function campos() {
  const d = $('destino').value, p = PROGRAMAS[d];
  document.querySelectorAll('#ligacao .prog').forEach(x => x.hidden = !p); document.querySelectorAll('#ligacao .hol').forEach(x => x.hidden = !COM_VERSOES.includes(d)); document.querySelectorAll('#ligacao .tok').forEach(x => x.hidden = !p || d === 'propresenter'); document.querySelector('#ligacao .sp').hidden = d !== 'spresenter'; document.querySelector('#ligacao .pp').hidden = d !== 'propresenter'; if (p) { $('rotuloToken').textContent = `Token do ${p.nome}`; $('rotuloVersao').textContent = `Versão da Bíblia no ${p.nome}`; $('versao').options[0].textContent = d === 'spresenter' ? 'Bíblia Livre, deste programa' : 'A que estiver em uso no Holyrics'; }
  $('dica').textContent = p ? p.dica : 'O versículo aparece no telão deste programa.';
}
async function versoes(atualV) {
  versaoVoz = versaoBoa = atualV || '';
  const r = await api('/api/versoes'); if (!r.ok || !Array.isArray(r.versoes)) return;
  // No SPresenter o nome pode ser só a sigla: "ara" vira Almeida Revista e Atualizada.
  const lista = r.versoes.map(v => {
    const t = String(v.title), s = t.toUpperCase(), id = Escuta.versaoDoTitulo(t) || (Escuta.nomeVersao(s) !== s ? s : '');
    return { versao: String(v.version || v.key), titulo: destino === 'spresenter' && id && t.length < 6 ? Escuta.nomeVersao(id) : t, id };
  });
  instaladas = lista.filter(v => !/^#shortcut/.test(v.versao));
  $('versao').replaceChildren($('versao').options[0], ...lista.map(v => { const o = document.createElement('option'); o.value = v.versao; o.textContent = v.titulo; return o; }));
  versaoBoa = atualV || ''; escolheVersao(versaoBoa);
}
async function ligacao() {
  const e = await api('/api/estado'); if (!e.ok) return;
  preparaVersao(e); $('ligacao').hidden = false; destino = e.destino; $('destino').value = destino; $('ip').value = e.ip || '127.0.0.1'; $('porta').value = e.porta || ''; $('tiraSlide').checked = !e.manterSlide;
  $('token').placeholder = e.temToken ? 'Token salvo' : ''; campos(); if (COM_VERSOES.includes(destino)) versoes(e.versao);
}
$('destino').onchange = () => { const p = PROGRAMAS[$('destino').value]; if (p) $('porta').value = p.porta; $('versao').replaceChildren($('versao').options[0]); instaladas = []; versaoVoz = versaoBoa = ''; situacao(''); campos(); };
$('fligacao').onsubmit = async ev => {
  ev.preventDefault(); situacao('Testando a conexão.');
  if (window.Ponte && !await Ponte.permite($('ip').value)) return situacao('O Chrome precisa da sua permissão para falar com esse endereço.');
  const r = await api('/api/config', { destino: $('destino').value, ip: $('ip').value, porta: $('porta').value, token: $('token').value, versao: $('versao').value, manterSlide: $('tiraSlide').checked ? '' : '1' });
  if (r.destino !== undefined) destino = r.destino;
  if (r.temToken) { $('token').value = ''; $('token').placeholder = 'Token salvo'; }
  situacao(r.ok ? r.mensagem : 'Não conectou: ' + r.erro + '.'); if (r.ok && COM_VERSOES.includes(destino)) versoes(r.versao);
};

/* ---------- atualização e melhorias (só na versão instalada) ---------- */
let versaoAtual = '', novaVersao = null, atualizandoJa = false;
function listaNovidades(blocos) {
  $('listaNov').replaceChildren(...blocos.flatMap(b => {
    const h = document.createElement('h3'), u = document.createElement('ul');
    h.textContent = `Versão ${b.versao}` + (b.data ? `, ${b.data}` : '') + (b.versao === versaoAtual ? ' (instalada)' : '');
    u.append(...(b.melhorias || []).map(m => { const li = document.createElement('li'); li.textContent = m; return li; })); return [h, u];
  }));
}
async function procura() {
  const [r, daqui] = await Promise.all([api('/api/atualizacao'), fetch('novidades.json').then(x => x.json()).catch(() => [])]);
  novaVersao = r.ok && r.nova ? r.versao : null;
  $('versaoApp').textContent = novaVersao ? `Atualizar para ${novaVersao}` : `Versão ${versaoAtual}`;
  $('versaoApp').classList.toggle('nova', !!novaVersao);
  $('atualizar').hidden = !novaVersao; $('atualizar').textContent = `Atualizar para ${novaVersao}`;
  $('sitAtual').textContent = !r.ok ? 'Não consegui verificar: ' + r.erro + '.' : novaVersao ? `A versão ${novaVersao} está pronta para baixar. ${r.dica || ''}`.trim() : 'Você está na versão mais nova.';
  if (r.loja) { $('atualizar').hidden = false; $('atualizar').textContent = 'Atualizar pela Microsoft Store'; $('sitAtual').textContent = 'As versões novas chegam pela Microsoft Store.'; }
  const novas = novaVersao ? r.novidades || [] : [];
  listaNovidades([...novas, ...daqui.filter(b => !novas.some(n => n.versao === b.versao))]);
}
async function preparaVersao(e) {
  versaoAtual = e.versaoApp; $('versaoApp').hidden = false; $('versaoApp').textContent = `Versão ${versaoAtual}`;
  let vista = null; try { vista = localStorage.getItem('versaoVista'); localStorage.setItem('versaoVista', versaoAtual); } catch {}
  await procura();
  if (vista && vista !== versaoAtual) { $('sitAtual').textContent = `Pronto, você está na versão ${versaoAtual}.`; $('novidades').showModal(); }
}
$('versaoApp').onclick = () => $('novidades').showModal();
$('fecharNov').onclick = () => $('novidades').close();
$('novidades').addEventListener('cancel', e => { if (atualizandoJa) e.preventDefault(); });
$('procurar').onclick = () => { $('sitAtual').textContent = 'Procurando.'; procura(); };
const ETAPAS = { pasta: 'Escolha a pasta palavra-no-telao na janela que o Chrome abriu e permita a edição.', baixando: 'Baixando a nova versão', gravando: 'Gravando os arquivos' };
function progresso(etapa, parte) {
  const b = $('barraAtual'); b.hidden = !etapa; if (!etapa) return;
  if (etapa === 'pasta') b.removeAttribute('value'); else b.value = parte;
  $('sitAtual').textContent = etapa === 'pasta' ? ETAPAS.pasta : `${ETAPAS[etapa]}: ${parte}%`;
}
if (window.Ponte) Ponte.progresso = progresso;
$('atualizar').onclick = async () => {
  if (ligado) { $('sitAtual').textContent = 'Pare de ouvir antes de atualizar, para não interromper o culto.'; return; }
  const trava = x => { atualizandoJa = x; ['atualizar', 'procurar', 'fecharNov'].forEach(i => { $(i).disabled = x; }); if (!x) progresso(); };
  trava(true); $('sitAtual').textContent = 'Preparando a nova versão.';
  const r = await api('/api/atualizar', {}); if (!r.ok) { trava(false); $('sitAtual').textContent = 'Não atualizou: ' + r.erro + '.'; return; }
  if (r.loja) { trava(false); $('sitAtual').textContent = 'Abri a Microsoft Store. Clique em obter atualizações.'; return; }
  if (r.instalador) { trava(false); location.href = r.instalador; $('sitAtual').textContent = `O instalador da versão ${r.versao} está baixando no navegador. Quando terminar, abra o arquivo: ele troca a versão e guarda suas configurações.`; return; }
  $('sitAtual').textContent = 'Trocando a versão. A página volta sozinha.';
  for (let i = 0; i < 60; i++) {
    await new Promise(z => setTimeout(z, 700)); const e = await api('/api/estado');
    if (e.ok && e.versaoApp === r.versao) return location.reload();
  }
  trava(false); $('sitAtual').textContent = 'O programa não voltou. Abra o Palavra no Telão de novo.';
};

/* ---------- conta da igreja (só com a assinatura ligada no programa) ----------
   A tela só trava na abertura. Depois de liberada, nada aqui interrompe o uso. */
let contaLiberada = false, esperaConta = 0;
const TEXTO_CONTA = {
  entrar: 'Clique em Entrar. Seu navegador abre a página em que você libera este computador.',
  bloqueada: 'A assinatura venceu. Renove na sua conta e clique em Conferir de novo.',
  sem_internet: 'Não consegui conferir a assinatura. Confira a internet e clique em Conferir de novo.',
};
function mostraConta(r) {
  clearTimeout(esperaConta); const livre = r.acesso === 'liberado', d = $('conta');
  $('tconta').textContent = livre ? 'Conta da igreja' : r.acesso === 'bloqueada' ? 'Assinatura vencida' : r.acesso === 'sem_internet' ? 'Sem conexão com a conta' : 'Entre com a conta da igreja';
  $('sitConta').textContent = r.erro ? `Não deu certo: ${r.erro}.` : r.falha && !livre ? r.falha[0].toUpperCase() + r.falha.slice(1) + '.' : r.codigo && !livre ? 'Libere este computador na página que abriu no navegador. Esta tela continua sozinha.'
    : livre ? (r.naConta ? [r.igreja, r.estado === 'teste' ? 'Período de teste.' : '', r.aviso].filter(Boolean).join(' · ') : 'Este computador saiu da conta. O programa continua até você fechar.') : r.aviso || TEXTO_CONTA[r.acesso];
  $('codigoConta').hidden = livre || !r.codigo; $('codigoConta').querySelector('strong').textContent = r.codigo || ''; $('codigoConta').querySelector('a').href = r.link || '#';
  $('entrarConta').hidden = livre || r.acesso !== 'entrar'; $('conferirConta').hidden = livre || r.acesso === 'entrar';
  $('abrirConta').hidden = !r.conta; $('abrirConta').href = r.conta || '#';
  $('sairConta').hidden = !r.naConta; $('fecharConta').hidden = !livre;
  $('minhaConta').hidden = !livre; $('minhaConta').textContent = r.aviso ? 'Conta: ver aviso' : 'Conta'; $('minhaConta').classList.toggle('nova', !!r.aviso);
  if (livre && !contaLiberada) { contaLiberada = true; d.close(); } else if (!livre && !d.open) d.showModal();
  if (!livre && r.codigo) esperaConta = setTimeout(() => api('/api/licenca').then(x => { if (x.ok) mostraConta(x); }), 1500);
}
async function confereConta() { if (window.Ponte) return; const r = await api('/api/licenca'); if (r.ok && r.ligada) mostraConta(r); }
const pedeConta = async (b, rota) => { b.disabled = true; const r = await api(rota, {}); b.disabled = false; if (r.acesso) mostraConta(r); else $('sitConta').textContent = r.erro; };
$('entrarConta').onclick = e => pedeConta(e.target, '/api/licenca/entrar');
$('conferirConta').onclick = e => pedeConta(e.target, '/api/licenca/conferir');
$('sairConta').onclick = e => pedeConta(e.target, '/api/licenca/sair');
$('minhaConta').onclick = async () => { await confereConta(); if (!$('conta').open) $('conta').showModal(); };
$('fecharConta').onclick = () => $('conta').close();
$('conta').addEventListener('cancel', e => { if (!contaLiberada) e.preventDefault(); });

/* ---------- projeção ---------- */
function projeta(r, daFala) {
  atual = { l: r.l, c: r.c, v: r.v }; if (!daFala) trecho.ctx = atual;
  publica({ txt: B[r.l].c[r.c - 1][r.v - 1], ref: Escuta.nome(atual), apagado: false });
  mandaVerso();
  $('ant').disabled = $('prox').disabled = $('apagar').disabled = false;
  $('tcap').textContent = `${Escuta.livros[r.l]} ${r.c}`;
  $('versos').replaceChildren(...B[r.l].c[r.c - 1].map((t, i) => {
    const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('span'), x = document.createElement('span');
    n.textContent = i + 1; x.textContent = t; b.append(n, x); b.onclick = () => projeta({ l: r.l, c: r.c, v: i + 1 });
    if (i + 1 === r.v) b.setAttribute('aria-current', 'true'); li.append(b); return li;
  }));
  const a = $('versos').querySelector('[aria-current]'); if (a) $('versos').scrollTop = a.offsetTop - $('versos').offsetTop - 60;
}
function passo(d, daFala) {
  if (!atual) return; let { l, c, v } = atual; v += d;
  if (v < 1) { if (c === 1) return; c--; v = B[l].c[c - 1].length; }
  else if (v > B[l].c[c - 1].length) { if (c === B[l].c.length) return; c++; v = 1; }
  projeta({ l, c, v }, daFala);
}
const vistos = [];
function anota(r, motivo) {
  const nome = Escuta.nome(r), i = vistos.findIndex(x => x.nome === nome); if (i >= 0) vistos.splice(i, 1);
  vistos.unshift({ nome, motivo, r }); vistos.length = Math.min(vistos.length, 12);
  $('achados').replaceChildren(...vistos.map(x => {
    const li = document.createElement('li'), d = document.createElement('div'), s = document.createElement('strong'), m = document.createElement('small'), b = document.createElement('button');
    s.textContent = x.nome; m.textContent = x.motivo; b.textContent = 'Projetar'; b.setAttribute('aria-label', 'Projetar ' + x.nome); b.onclick = () => projeta(x.r); d.append(s, m); li.append(d, b); return li;
  }));
}

/* ---------- da fala ao telão ---------- */
let ultimoPasso = 0;
function executa(e, digitado) {
  if (e.tipo === 'ref') {
    if (digitado) { anota(e, 'Digitado'); return projeta(e); }
    const direto = automatico && e.certeza === 'alta';
    anota(e, e.certeza === 'baixa' ? 'Talvez. Confirme antes de projetar' : direto ? 'Projetado automaticamente' : 'Esperando você projetar');
    if (direto) projeta(e, true);
  } else if (e.tipo === 'versao') trocaVersao(e.id);
  else if (automatico || digitado) {
    if (e.tipo === 'limpar') apagaTela(true);
    else if (digitado || !/Android/.test(navigator.userAgent) || Date.now() - ultimoPasso > 1200) { ultimoPasso = Date.now(); passo(e.d, !digitado); } // o Chrome do Android repete resultados
  }
}
const chave = e => e.tipo + (e.tipo === 'ref' ? [e.l, e.c, e.v, e.ate].join('.') : e.d || e.id || '');
let rabo = '', raboEm = 0, feitos = [], vistoEm = [], espera = null, historico = '';
const FIRMA = 600; // ms que um pedido precisa ficar igual antes de agir
// A frase chega aos pedaços. Um pedido vale quando fica igual por um instante, mesmo que a pessoa continue
// falando sem pausa, ou quando o trecho é dado como final.
function trecho(texto, final, outras = []) {
  clearTimeout(espera);
  const age = (fim) => {
    const antes = Date.now() - raboEm < 8000 ? rabo : '';
    const jaFeitos = antes ? Escuta.ler(antes, B, trecho.ctx).map(chave) : [];
    let ev = Escuta.ler((antes ? antes + ' , ' : '') + texto, B, trecho.ctx);
    let n = 0; while (n < jaFeitos.length && ev[n] && chave(ev[n]) === jaFeitos[n]) n++; ev = ev.slice(n);
    if (final && !ev.length) for (const o of outras) { // segunda opção do reconhecedor, se a primeira não disse nada
      const x = Escuta.ler(o, B, trecho.ctx).filter(e => e.tipo !== 'ref' || e.certeza === 'alta'); if (x.length) { ev = x; break; }
    }
    const agora = Date.now();
    ev.forEach((e, i) => {
      const k = chave(e); if (feitos[i] === k) return;
      if (!vistoEm[i] || vistoEm[i].k !== k) vistoEm[i] = { k, em: agora };
      if (!fim && (e.calma || agora - vistoEm[i].em < FIRMA - 20)) return; const mudou = i < feitos.length; if (mudou && e.tipo !== 'ref') return; feitos[i] = k; executa(e); });
  };
  if (!final) { age(false); espera = setTimeout(() => age(false), FIRMA); return; }
  age(true); feitos = []; vistoEm = [];
  historico = (historico + ' ' + texto).trim().split(/\s+/).slice(-30).join(' ');
  if (!Escuta.ler(texto, B, null).length) citado();
  rabo = texto.split(/\s+/).slice(-9).join(' '); raboEm = Date.now(); trecho.ctx = atual;
}
trecho.ctx = null;
let ultimaCitacao = '';
function citado() {
  const m = porTrecho && porTrecho(historico); if (!m) return;
  const nome = Escuta.nome(m); if (nome === ultimaCitacao || (atual && nome === Escuta.nome(atual))) return; ultimaCitacao = nome;
  const segue = atual && m.l === atual.l && m.c === atual.c && m.v === atual.v + 1; // leitura seguindo para o próximo versículo
  if (segue && automatico) { anota(m, 'Acompanhando a leitura'); projeta(m, true); }
  else anota(m, 'Citado sem dizer a referência');
}
const finais = [];
function mostraFala(agora) {
  const ps = finais.slice(-6).map(x => { const p = document.createElement('p'); p.textContent = x; return p; });
  if (agora) { const p = document.createElement('p'); p.className = 'agora'; p.textContent = agora; ps.push(p); }
  $('fala').replaceChildren(...ps); $('fala').scrollTop = 1e6;
}
function ouviu(txt, final, outras) { txt = txt.trim(); if (!txt) return; if (final) { finais.push(txt); mostraFala(); } else mostraFala(txt); trecho(txt, final, outras); }

/* ---------- entrada de som e nível (só na versão instalada) ---------- */
let som = null, somMudo = false, contexto = null, medindo = 0;
// O Chrome e o Edge ouvem uma entrada escolhida a partir da versão 135; antes disso, só a padrão do Windows.
const escolhe = (() => { const m = navigator.userAgent.match(/Chrome\/(\d+)/); return !!m && +m[1] >= 135; })();
async function listaEntradas() {
  if (!LOCAL || !navigator.mediaDevices) return;
  const salva = le('entrada'), d = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter(x => x.kind === 'audioinput' && x.deviceId && !['default', 'communications'].includes(x.deviceId) && x.label);
  $('entrada').replaceChildren($('entrada').options[0], ...d.map(x => { const o = document.createElement('option'); o.value = x.deviceId; o.textContent = x.label; return o; }));
  $('entrada').value = salva; if ($('entrada').selectedIndex < 0) $('entrada').value = '';
}
function le(k) { try { return localStorage.getItem(k) || ''; } catch { return ''; } }
function fechaSom() { clearInterval(medindo); som && som.getTracks().forEach(t => t.stop()); som = null; somMudo = false; $('nivel').firstElementChild.style.width = '0'; $('sitSom').textContent = 'O nível aparece quando você começa a ouvir.'; }
async function abreSom() {
  if (!LOCAL || !navigator.mediaDevices) return;
  fechaSom(); const id = $('entrada').value;
  // Som de mesa já vem limpo: sem cancelar eco nem ruído, que cortam palavras.
  const pede = d => navigator.mediaDevices.getUserMedia({ audio: { ...(d ? { deviceId: { exact: d } } : {}), echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
  try { som = await pede(id); }
  catch (e) {
    if (!id || e.name === 'NotAllowedError') return;
    avisa('A entrada de som escolhida não está disponível. Usando a padrão do Windows.'); $('entrada').value = ''; som = await pede('').catch(() => null); if (!som) return;
  }
  if (!ligado) return fechaSom();
  listaEntradas();
  if (id && !escolhe) avisa('Este navegador só ouve a entrada padrão do Windows. Atualize o Chrome, ou escolha a entrada em Configurações do Windows, Sistema, Som.');
  som.getAudioTracks()[0].onended = () => { if (ligado) { avisa('A entrada de som foi desconectada. Usando a padrão do Windows.'); $('entrada').value = ''; som = null; try { rec.abort(); } catch {} abreSom(); } };
  contexto = contexto || new AudioContext(); contexto.resume();
  const a = contexto.createAnalyser(); a.fftSize = 1024; contexto.createMediaStreamSource(som).connect(a);
  const b = new Float32Array(a.fftSize); let quieto = Date.now(), n = 0;
  medindo = setInterval(() => {
    a.getFloatTimeDomainData(b); let s = 0; for (const x of b) s += x * x; const db = 10 * Math.log10(s / b.length + 1e-12);
    n = Math.max(Math.min(100, Math.max(0, (db + 65) * 1.8)), n * .8);
    $('nivel').firstElementChild.style.width = n + '%'; $('nivel').setAttribute('aria-valuenow', Math.round(n));
    if (db > -55) quieto = Date.now(); somMudo = Date.now() - quieto > 6000;
    $('sitSom').textContent = somMudo ? 'Não está chegando som. Confira o cabo, o volume da mesa e a entrada escolhida.' : db > -6 ? 'Som muito alto. Abaixe um pouco o volume na mesa.' : 'Som chegando.';
  }, 80);
}
function comeca() {
  const t = som && $('entrada').value && escolhe ? som.getAudioTracks()[0] : null;
  try { t && t.readyState === 'live' ? rec.start(t) : rec.start(); } catch {}
}
$('entrada').onchange = () => { try { localStorage.setItem('entrada', $('entrada').value); } catch {} avisa(''); if (ligado) abreSom().then(() => { try { rec.abort(); } catch {} }); };
if (LOCAL && navigator.mediaDevices) { $('som').hidden = false; listaEntradas(); navigator.mediaDevices.addEventListener('devicechange', listaEntradas); }
$('copiar').onclick = async () => {
  const t = finais.slice(-60).join('\n') || 'Nada foi ouvido ainda.';
  try { await navigator.clipboard.writeText(t); $('copiar').textContent = 'Copiado'; } catch { $('copiar').textContent = 'Não consegui copiar'; }
  setTimeout(() => { $('copiar').textContent = 'Copiar o que foi ouvido'; }, 2000);
};

/* ---------- microfone ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, ligado = false, falhas = 0;
const avisa = t => { $('aviso').hidden = !t; $('aviso').textContent = t || ''; };
function botao() { $('ouvir').textContent = ligado ? 'Parar de ouvir' : 'Começar a ouvir'; $('ouvir').classList.toggle('on', ligado); }
function liga() {
  if (!SR) return avisa('Este navegador não reconhece voz. Abra no Chrome ou no Edge de um computador. A busca digitada e a demonstração funcionam aqui.');
  rec = new SR(); rec.lang = 'pt-BR'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 4;
  rec.onresult = e => { falhas = 0; let meio = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) ouviu(r[0].transcript, true, [...r].slice(1).map(x => x.transcript)); else meio += r[0].transcript; } if (meio) ouviu(meio, false); };
  rec.onerror = e => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { ligado = false; avisa('O microfone não foi liberado. Abra esta página no Chrome ou no Edge, fora do aplicativo do Claude, e permita o microfone. Enquanto isso, use a busca digitada ou a demonstração.'); }
    else if (e.error === 'audio-capture') { ligado = false; avisa('Nenhum microfone encontrado. Confira a entrada de áudio do computador.'); }
    else if (e.error === 'network') avisa('O reconhecimento de voz precisa de internet. Tentando de novo.');
  };
  rec.onstart = () => { if (!somMudo) avisa(''); };
  rec.onend = () => { if (!ligado) return botao(); if (++falhas > 40) { ligado = false; botao(); return avisa('A escuta parou. Aperte Começar a ouvir de novo.'); } setTimeout(() => { if (ligado) comeca(); }, Math.min(250 * falhas, 3000)); };
  ligado = true; botao(); abreSom().then(() => { if (ligado) comeca(); });
}
$('ouvir').onclick = () => { paraDemo(); if (ligado) { ligado = false; rec && rec.stop(); fechaSom(); botao(); } else liga(); };

/* ---------- demonstração ---------- */
const ROTEIRO = ['Boa noite, igreja. Que alegria estar aqui', 'Abram suas Bíblias em João capítulo três, versículo dezesseis', 'próximo', 'Paulo também escreve sobre isso em Romanos 8:28', 'e quem conhece aquele texto, o Senhor é o meu pastor e nada me faltará', 'Agora vamos para a primeira carta aos Coríntios, capítulo 13', 'versículo quatro'];
let demo = null;
function paraDemo() { clearTimeout(demo); demo = null; $('demo').textContent = 'Ver demonstração sem microfone'; }
$('demo').onclick = () => {
  if (demo) return paraDemo();
  if (ligado) { ligado = false; rec.stop(); fechaSom(); botao(); }
  $('demo').textContent = 'Parar demonstração'; let f = 0, p = 0; finais.length = 0; historico = rabo = ultimaCitacao = '';
  const anda = () => {
    const w = ROTEIRO[f].split(' '); p++;
    if (p <= w.length) { ouviu(w.slice(0, p).join(' '), false); demo = setTimeout(anda, 230); }
    else { ouviu(ROTEIRO[f], true); f++; p = 0; if (f < ROTEIRO.length) demo = setTimeout(anda, 2300); else paraDemo(); }
  };
  demo = setTimeout(anda, 200);
};

/* ---------- controles ---------- */
$('ant').onclick = () => passo(-1); $('prox').onclick = () => passo(1);
$('apagar').onclick = () => apagaTela(!slide.apagado);
$('tema').onchange = e => { publica({ tema: e.target.value }); try { localStorage.setItem('tema', e.target.value); } catch {} };
const modo = a => { automatico = a; $('auto').setAttribute('aria-pressed', a); $('manual').setAttribute('aria-pressed', !a); };
$('auto').onclick = () => modo(true); $('manual').onclick = () => modo(false);
const cheia = el => { const r = el.requestFullscreen ? el.requestFullscreen() : null; r && r.catch(() => avisa('Este navegador não permitiu a tela cheia.')); };
$('cheia').onclick = () => cheia($('previa')); $('cheia2').onclick = () => cheia($('telao'));
document.addEventListener('fullscreenchange', () => { $('barra').hidden = !!document.fullscreenElement; });
$('busca').onsubmit = e => {
  e.preventDefault(); const q = $('ref').value; if (!B || !q.trim()) return;
  const ev = Escuta.ler(q, B, atual);
  if (ev.length) { avisa(''); ev.forEach(x => (x === ev[0] || x.tipo === 'versao') && executa(x, true)); $('ref').value = ''; return; }
  const m = porTrecho && porTrecho(q); if (m) { avisa(''); anota(m, 'Encontrado pelo texto'); projeta(m); $('ref').value = ''; }
  else avisa('Não encontrei essa referência. Tente no formato João 3:16.');
};
addEventListener('keydown', e => {
  if (/INPUT|SELECT/.test(e.target.tagName) || ehTelao()) return;
  if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); passo(1); }
  if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); passo(-1); }
});
if (URL_PAGINA) $('abrir').href = URL_PAGINA + '#telao';

/* ---------- início ---------- */
let carregou = false;
async function inicia() {
  const t = ehTelao(); $('telao').hidden = !t; $('mesa').hidden = t;
  if (t) { canal && canal.postMessage('oi'); return; }
  if (carregou) return; carregou = true;
  if (LOCAL) { ligacao(); confereConta(); }
  try { const x = localStorage.getItem('tema'); if (x && [...$('tema').options].some(o => o.value === x)) { $('tema').value = x; slide.tema = x; desenha($('previa'), slide); } } catch {}
  try {
    const r = await fetch('biblia.json'); if (!r.ok) throw 0; const total = 3969829, le = r.body.getReader(), partes = []; let n = 0;
    for (;;) { const { done, value } = await le.read(); if (done) break; partes.push(value); n += value.length; $('ouvir').textContent = `Carregando a Bíblia ${Math.min(99, Math.round(n / total * 100))}%`; }
    B = JSON.parse(await new Blob(partes).text());
  } catch { carregou = false; $('ouvir').textContent = 'Bíblia não carregou'; return avisa('Não consegui carregar a Bíblia. Recarregue a página.'); }
  $('ouvir').disabled = $('demo').disabled = false; botao();
  setTimeout(() => { porTrecho = Escuta.indexar(B); }, 50);
}
addEventListener('hashchange', inicia); inicia();
}

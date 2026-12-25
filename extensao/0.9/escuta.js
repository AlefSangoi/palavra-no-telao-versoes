/* Entende referências bíblicas faladas em português do Brasil.
   Escuta.ler(texto, biblia, atual) devolve a lista de eventos encontrados, na ordem em que foram falados. */
(function (raiz) {
  // índice do livro na Bíblia -> nome e formas faladas. "amb" marca nomes que também são palavras ou pessoas comuns.
  const LIVROS = [
    ['Gênesis', 'genesis'], ['Êxodo', 'exodo'], ['Levítico', 'levitico'], ['Números', 'numeros', 'amb'],
    ['Deuteronômio', 'deuteronomio'], ['Josué', 'josue', 'amb'], ['Juízes', 'juizes', 'amb'], ['Rute', 'rute|ruth', 'amb'],
    ['1 Samuel', 'samuel', 1], ['2 Samuel', 'samuel', 2], ['1 Reis', 'reis', 1], ['2 Reis', 'reis', 2],
    ['1 Crônicas', 'cronicas', 1], ['2 Crônicas', 'cronicas', 2], ['Esdras', 'esdras', 'amb'], ['Neemias', 'neemias', 'amb'],
    ['Ester', 'ester|esther', 'amb'], ['Jó', 'jo', 'amb'], ['Salmos', 'salmos|salmo'], ['Provérbios', 'proverbios|proverbio'],
    ['Eclesiastes', 'eclesiastes'], ['Cânticos', 'canticos|cantico|cantares'], ['Isaías', 'isaias', 'amb'],
    ['Jeremias', 'jeremias', 'amb'], ['Lamentações', 'lamentacoes'], ['Ezequiel', 'ezequiel', 'amb'], ['Daniel', 'daniel', 'amb'],
    ['Oseias', 'oseias', 'amb'], ['Joel', 'joel', 'amb'], ['Amós', 'amos', 'amb'], ['Obadias', 'obadias', 'amb'],
    ['Jonas', 'jonas', 'amb'], ['Miqueias', 'miqueias', 'amb'], ['Naum', 'naum', 'amb'], ['Habacuque', 'habacuque|habacuc|abacuque'],
    ['Sofonias', 'sofonias'], ['Ageu', 'ageu', 'amb'], ['Zacarias', 'zacarias', 'amb'], ['Malaquias', 'malaquias'],
    ['Mateus', 'mateus|matheus', 'amb'], ['Marcos', 'marcos', 'amb'], ['Lucas', 'lucas', 'amb'], ['João', 'joao', 'amb'],
    ['Atos', 'atos', 'amb'], ['Romanos', 'romanos', 'amb'], ['1 Coríntios', 'corintios|corinthios', 1], ['2 Coríntios', 'corintios|corinthios', 2],
    ['Gálatas', 'galatas'], ['Efésios', 'efesios'], ['Filipenses', 'filipenses'], ['Colossenses', 'colossenses'],
    ['1 Tessalonicenses', 'tessalonicenses', 1], ['2 Tessalonicenses', 'tessalonicenses', 2], ['1 Timóteo', 'timoteo|timotio', 1],
    ['2 Timóteo', 'timoteo|timotio', 2], ['Tito', 'tito', 'amb'], ['Filemom', 'filemom|filemon'], ['Hebreus', 'hebreus', 'amb'],
    ['Tiago', 'tiago|thiago', 'amb'], ['1 Pedro', 'pedro', 1], ['2 Pedro', 'pedro', 2], ['1 João', 'joao', 1], ['2 João', 'joao', 2],
    ['3 João', 'joao', 3], ['Judas', 'judas', 'amb'], ['Apocalipse', 'apocalipse'],
  ];
  const ABREV = { gn: 0, ex: 1, lv: 2, nm: 3, dt: 4, js: 5, jz: 6, rt: 7, ed: 14, ne: 15, et: 16, sl: 18, sls: 18, pv: 19, ec: 20, ct: 21, is: 22, jr: 23, lm: 24, ez: 25, dn: 26, os: 27, jl: 28, am: 29, ob: 30, jn: 31, mq: 32, na: 33, hc: 34, sf: 35, ag: 36, zc: 37, ml: 38, mt: 39, mc: 40, lc: 41, at: 43, rm: 44, gl: 47, ef: 48, fp: 49, cl: 50, tt: 55, fm: 56, hb: 57, tg: 58, jd: 64, ap: 65 };
  const ABREV_NUM = { sm: 'samuel', rs: 'reis', cr: 'cronicas', co: 'corintios', ts: 'tessalonicenses', tm: 'timoteo', pe: 'pedro' };

  const porForma = {};
  LIVROS.forEach(([, formas, tipo], i) => formas.split('|').forEach(f => {
    const e = porForma[f] || (porForma[f] = { simples: -1, num: {}, amb: false });
    if (typeof tipo === 'number') e.num[tipo] = i; else { e.simples = i; e.amb = tipo === 'amb'; }
  }));

  const UNID = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, meia: 6, sete: 7, oito: 8, nove: 9 };
  const DEZ = { dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezasseis: 16, dezessete: 17, dezassete: 17, dezoito: 18, dezenove: 19 };
  const DEZENAS = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 };
  const ORD = { primeira: 1, primeiro: 1, segunda: 2, segundo: 2, terceira: 3, terceiro: 3 };

  const semAcento = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  /* Versões da Bíblia pelo nome falado ou pela sigla. As mais específicas vêm antes.
     O mesmo teste serve para o título da versão instalada no Holyrics. */
  const KJ = '(?:king|kim|quim|kin) ?(?:james|jaime|jeimes|jeimis|games)';
  const VERSOES = [
    ['NAA', 'Nova Almeida Atualizada', 'nova almeida(?: revista)?(?: e)? atualizada|n ?a ?a|nova almeida'],
    ['ARC', 'Almeida Revista e Corrigida', '(?:almeida )?revista(?: e)? corrigida|(?:almeida )?revisada(?: e)? corrigida|a ?r ?c|versao r ?c'],
    ['ARA', 'Almeida Revista e Atualizada', '(?:almeida )?revista(?: e)? atualizada|(?:versao|biblia|na) a ?r ?a'],
    ['ACF', 'Almeida Corrigida Fiel', '(?:almeida )?corrigida(?: e)? fiel|a ?c ?f'],
    ['A21', 'Almeida Século 21', '(?:almeida )?seculo (?:21|vinte e um|xxi)'],
    ['KJA', 'King James Atualizada', KJ + ' atualizada|k ?j ?a'],
    ['BKJ', 'King James 1611', KJ + '(?: fiel)?(?: de)? (?:16 ?11|mil(?: e)? seiscentos e onze|dezesseis onze)|' + KJ + ' fiel|b ?k ?j'],
    ['NBV', 'Nova Bíblia Viva', '(?:nova )?biblia viva|n ?b ?v'],
    ['NTLH', 'Nova Tradução na Linguagem de Hoje', '(?:nova )?(?:traducao )?(?:na |da |em )?linguagem de hoje|n ?t ?l ?h'],
    ['NVI', 'Nova Versão Internacional', '(?:nova )?versao internacional|n ?v ?i'],
    ['NVT', 'Nova Versão Transformadora', '(?:nova )?versao transformadora|n ?v ?t'],
  ].map(([id, nome, re]) => ({ id, nome, re: new RegExp('\\b(?:' + re + ')\\b', 'g') }));
  const marcaVersoes = s => VERSOES.reduce((t, v) => t.replace(v.re, ` zzversao${v.id.toLowerCase().replace('21', 'vinteum')} `), s);
  const versaoDoTitulo = titulo => { const m = marcaVersoes(semAcento(titulo).replace(/[^a-z0-9 ]+/g, ' ').replace(/ +/g, ' ')).match(/zzversao(\w+)/); return m ? m[1].replace('vinteum', '21').toUpperCase() : ''; };

  // Nome de livro ouvido com um erro pequeno ("efesius", "tessalonicences"); só vale se vier número depois.
  const LONGOS = Object.keys(porForma).filter(f => f.length >= 6);
  function distancia(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return 9;
    let l = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(n[j - 1] + 1, l[j] + 1, l[j - 1] + (a[i - 1] !== b[j - 1])); l = n; }
    return l[b.length];
  }
  const memo = new Map();
  function parecido(w) {
    if (w.length < 6 || porForma[w] || /^(capitul|versicul|zzversao)/.test(w)) return null;
    if (!memo.has(w)) {
      const c = LONGOS.map(f => [distancia(w, f, 2), f]).filter(([d, f]) => d <= (f.length >= 9 ? 2 : 1) && f[0] === w[0]).sort((a, b) => a[0] - b[0]);
      memo.set(w, c.length && (c.length === 1 || c[0][0] < c[1][0]) ? c[0][1] : null);
    }
    return memo.get(w);
  }

  function tokens(texto) {
    const s = marcaVersoes(semAcento(texto.replace(/(^|[^\p{L}])jo(?=\s*\d)/giu, '$1joao'))) // "jo 3:16" digitado é João; Jó vem com acento
      .replace(/(\d)\s*[ªº°]/g, '$1a ')
      .replace(/(\d)\s*[:.]\s*(?=\d)/g, '$1 : ')
      .replace(/(\d)\s*[-–—]\s*(?=\d)/g, '$1 ate ')
      .replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2')
      .replace(/[^a-z0-9: ]+/g, m => (/[.,;!?]/.test(m) ? ' , ' : ' '));
    const p = s.split(/\s+/).filter(Boolean), r = [];
    for (let i = 0; i < p.length; i++) {
      const w = p[i];
      if (/^\d+$/.test(w)) {
        if (p[i + 1] === 'a' && +w <= 3 && /^\d$/.test(w) && porForma[p[i + 2]]) { r.push({ n: +w, w }); i++; continue; }
        r.push({ n: +w, w, dig: true }); continue;
      }
      let n = null, j = i;
      const ate99 = k => {
        if (p[k] in DEZENAS) {
          if (p[k + 1] === 'e' && p[k + 2] in UNID) return [DEZENAS[p[k]] + UNID[p[k + 2]], k + 2];
          return [DEZENAS[p[k]], k];
        }
        if (p[k] in DEZ) return [DEZ[p[k]], k];
        if (p[k] in UNID) return [UNID[p[k]], k];
        return null;
      };
      if (w === 'cem') n = 100;
      else if (w === 'cento') {
        n = 100;
        if (p[i + 1] === 'e') { const x = ate99(i + 2); if (x) { n += x[0]; j = x[1]; } }
      } else { const x = ate99(i); if (x) { n = x[0]; j = x[1]; } }
      if (n !== null) { r.push({ n, w, artigo: w === 'um' || w === 'uma' }); i = j; }
      else r.push({ w });
    }
    r.forEach((x, i) => { // erros pequenos de escuta, só quando há número logo adiante
      if (x.n !== undefined) return;
      const adiante = r.slice(i + 1, i + 4).some(y => y.n !== undefined && !y.artigo); if (!adiante) return;
      if (/^capit(al|ol|olo|lo|ulu)$/.test(x.w)) x.w = 'capitulo'; else if (/^vers(ic|iculu|icolo|ico|icule|iculos?)$/.test(x.w)) x.w = 'versiculo';
      else { const y = parecido(x.w); if (y) x.w = y; }
    });
    return r;
  }

  const RUIDO = new Set([',', 'no', 'na', 'em', 'o', 'a', 'do', 'da', 'de', 'e', 'ao', 'livro', 'carta', 'epistola', 'aos', 'la', 'ai', 'numero']);
  const eCap = w => /^(capitulos?|cap)$/.test(w || '');
  const eVer = w => /^(versiculos?|versos?|vers|v|vv)$/.test(w || '');

  function ler(texto, biblia, atual) {
    const t = tokens(texto), ev = []; let fim = 0; // fim da última referência lida
    const nCap = l => biblia[l].c.length, nVer = (l, c) => (biblia[l].c[c - 1] || []).length;
    const valido = (l, c, v) => l >= 0 && c >= 1 && c <= nCap(l) && v >= 1 && v <= nVer(l, c);
    // anda por cima de palavras de ligação, no máximo "max"
    const pula = (i, max = 4) => { let k = i; while (k < t.length && k - i < max && t[k].n === undefined && (RUIDO.has(t[k].w) || t[k].w.startsWith('zzversao'))) k++; return k; };
    let marca = 0; const versoes = ate => { for (; marca < ate; marca++) if (t[marca].n === undefined && t[marca].w.startsWith('zzversao')) ev.push({ tipo: 'versao', id: t[marca].w.slice(8).replace('vinteum', '21').toUpperCase(), certeza: 'alta' }); };

    // lê "capítulo 3 versículo 16", "3:16", "3 16", "316" a partir de i
    function numeros(i, salmo) {
      let k = pula(i), cap, ver, ate, expl = false, expV = false, q2;
      if (t[k] && eCap(t[k].w)) { expl = true; k = pula(k + 1); }
      if (t[k] && eVer(t[k].w)) { // "Judas versículo 3"
        const q = pula(k + 1); if (t[q] && t[q].n) { ver = t[q].n; expV = true; k = q + 1; } else return null;
        q2 = pula(k); // "versículo 5 do capítulo 4"
        if (t[q2] && eCap(t[q2].w)) { const z = pula(q2 + 1); if (t[z] && t[z].n) return { cap: t[z].n, ver, expl: true, expV: true, k: z + 1 }; }
      } else {
        if (!t[k] || !t[k].n) return null;
        cap = t[k].n; const artigo = t[k].artigo; k++;
        let q = k;
        if (t[q] && t[q].w === ':') { q++; if (t[q] && t[q].n) { ver = t[q].n; expV = true; k = q + 1; } }
        else {
          q = pula(k);
          if (t[q] && eCap(t[q].w)) { expl = true; q = pula(q + 1); }
          if (t[q] && eVer(t[q].w)) { q = pula(q + 1); if (t[q] && t[q].n) { ver = t[q].n; expV = true; k = q + 1; } }
          else if (t[k] && t[k].n) { ver = t[k].n; k++; }
          else if (t[k] && t[k].w === 'e' && t[k + 1] && t[k + 1].n && !salmo && t[k + 1].n !== cap + 1) { ver = t[k + 1].n; k += 2; } // "três e vinte"
          else if (t[k] && t[k].w === ',' && t[k + 1] && t[k + 1].n && !t[k + 1].artigo) { ver = t[k + 1].n; k += 2; }
        }
        if (artigo && !expl && ver === undefined) return null; // "João, um homem..."
      }
      if (ver) { // intervalo
        let q = k; const w = t[q] && t[q].w;
        if (w === 'ate' || w === 'a' || w === 'ao' || w === 'e') {
          q++; if (t[q] && t[q].w === 'o') q++; if (t[q] && eVer(t[q].w)) q++;
          if (t[q] && t[q].n > ver && (w !== 'e' || t[q].n === ver + 1) && !porForma[(t[q + 1] || {}).w]) { ate = t[q].n; k = q + 1; }
        }
      }
      return { cap, ver, ate, expl, expV, k };
    }

    // "próximo" sozinho passa o versículo; "ame o próximo" e "no próximo sábado" não.
    const passos = new Map();
    if (atual) for (let a = 0; a < t.length;) {
      let b = a; while (b < t.length && t[b].w !== ',') b++;
      const frase = t.slice(a, b), temNumero = frase.some((x, i) => x.n !== undefined && !(x.artigo && !eVer((frase[i - 1] || {}).w)));
      const so = temNumero ? [] : frase.map(x => x.w).filter(x => !/^(e|ai|entao|pode|podemos|agora|vai|vamos|um|mais|por|favor|o|ao|pro|para|pra|ja|la|versiculos?|versos?|ir|irmao|de|novo)$/.test(x));
      const todas = re => so.length > 0 && so.every(x => re.test(x));
      const vai = todas(/^(proxim[oa]|seguinte|avanca|avancar|avance|avancou|passa|passar|passe|passou|passando|passo|adiante|frente)$/), volta = todas(/^(anterior|volta|voltar|volte|voltou|voltando|tras|atras|retorna|retornar)$/);
      if (vai || volta) { const rep = so.filter(x => /^(proxim[oa]|anterior|seguinte)/.test(x)).length || 1;
        // "passou" e "volta" também abrem frases comuns; espera a pessoa terminar de falar
        passos.set(a, { d: vai ? 1 : -1, rep, fim: b, calma: !so.some(x => /^(proxim|anterior|seguinte)/.test(x)) }); }
      else {
        let k = b; while (k > a && t[k - 1].w === 'proximo') k--; // leu o versículo e disse "próximo" no fim
        if (k < b && k > a && !/^(o|os|ao|a|do|no|pelo|um|meu|teu|seu|nosso|vosso|de|com|muito|mais|bem|tao|esta|estar|estava|estao|era|ser|e|ficar|fica|proximo|cada|outro|sao|chegar|chega)$/.test(t[k - 1].w)) passos.set(k, { d: 1, rep: b - k, fim: b });
      }
      a = b + 1;
    }
    for (let i = 0; i < t.length; i++) {
      versoes(i + 1);
      const w = t[i].w;
      if (passos.has(i)) { const p = passos.get(i); for (let n = 0; n < p.rep; n++) ev.push({ tipo: 'passo', d: p.d, certeza: 'alta', calma: p.calma }); i = p.fim - 1; continue; }
      const abrev = !porForma[w] && t[i].n === undefined && (w in ABREV || w in ABREV_NUM) && t[i + 1] && t[i + 1].dig;
      const forma = porForma[w] || (abrev && (w in ABREV ? { simples: ABREV[w], num: {}, amb: false } : porForma[ABREV_NUM[w]]));
      if (forma && t[i].n === undefined) {
        // ordinal antes: "primeira carta de Paulo aos", "1", "segundo"
        let ord = 0, palavraOrd = '';
        for (let b = i - 1, passos = 0; b >= 0 && passos < 6; b--, passos++) {
          const x = t[b];
          if (x.w in ORD) { ord = ORD[x.w]; palavraOrd = x.w; break; }
          if (x.n) { if (x.n <= 3 && !x.artigo) { const antes = t[b - 1]; if (b >= fim && fim > 0 || !(antes && (antes.n || antes.w === ':' || eCap(antes.w) || eVer(antes.w)))) ord = x.n; } break; }
          if (!/^(,|de|do|da|a|aos|ao|carta|epistola|livro|paulo|apostolo|sao)$/.test(x.w)) break;
        }
        const evangelho = t.slice(Math.max(0, i - 4), i).some(x => x.w === 'evangelho');
        let num = numeros(i + 1, forma.simples === 18);
        let livro = forma.simples, palpite = false;
        const temNum = Object.keys(forma.num).length > 0;
        // número antes do livro: "capítulo 3 de João, versículo 16"
        if (!num || (!num.expl && num.cap === undefined)) {
          let b = i - 1; while (b >= 0 && i - b < 5 && /^(de|do|da|em|livro|evangelho|segundo|carta|aos|primeira|segunda|primeiro)$/.test(t[b].w)) b--;
          if (b > 0 && t[b].n && eCap(t[b - 1].w)) num = { cap: t[b].n, ver: num && num.ver, ate: num && num.ate, expl: true, expV: !!(num && num.ver), k: num ? num.k : i + 1 };
          // "versículo 16 do capítulo 3 de João"
          let z = b - 2; while (z >= 0 && /^(do|no|de)$/.test(t[z].w)) z--;
          if (num && !num.ver && b > 0 && z > 0 && t[z].n && eVer(t[z - 1].w)) { num.ver = t[z].n; num.expV = true; }
        }
        if (!num) continue;
        if (temNum) {
          if (ord && !(evangelho && forma.simples >= 0)) {
            const alvo = forma.num[ord];
            // "segundo João 3:16" = evangelho, porque 2 João só tem um capítulo
            if (alvo !== undefined && (num.cap === undefined || num.cap <= nCap(alvo)) && !(palavraOrd === 'segundo' && forma.simples >= 0)) livro = alvo;
          }
          if (livro < 0) { // "Coríntios 13:4" sem dizer qual carta
            const c = num.cap || 1, v = num.ver || 1;
            const ok = [1, 2].filter(o => valido(forma.num[o], c, v));
            if (!ok.length) continue;
            ok.forEach(o => ev.push({ tipo: 'ref', l: forma.num[o], c, v, ate: num.ate, certeza: ok.length === 1 && num.ver ? 'alta' : 'baixa' }));
            i = num.k - 1; fim = num.k; continue;
          }
        }
        let { cap, ver, ate } = num;
        if (cap === undefined) { if (nCap(livro) === 1) cap = 1; else if (atual && atual.l === livro) cap = atual.c; else continue; }
        if (nCap(livro) === 1 && ver === undefined && cap > 1) { ver = cap; cap = 1; }
        if (cap > nCap(livro) && ver === undefined) { // reconhecedor juntou "3 16" em "316"
          const s = String(cap), op = [];
          for (let q = 1; q < s.length; q++) { const c = +s.slice(0, q), v = +s.slice(q); if (s[q] !== '0' && valido(livro, c, v)) op.push([c, v]); }
          op.forEach(([c, v]) => ev.push({ tipo: 'ref', l: livro, c, v, certeza: op.length === 1 ? 'alta' : 'baixa' }));
          if (op.length) { i = num.k - 1; fim = num.k; } continue;
        }
        if (!valido(livro, cap, ver || 1)) continue;
        if (!(ate && valido(livro, cap, ate))) ate = undefined;
        const nomeComum = forma.amb && livro === forma.simples;
        palpite = nomeComum && !ver && !num.expl;
        ev.push({ tipo: 'ref', l: livro, c: cap, v: ver || 1, ate, soCap: !ver, certeza: palpite ? 'baixa' : 'alta' });
        i = num.k - 1; fim = num.k; continue;
      }

      const prox = t[i + 1] && t[i + 1].w;
      if ((/^(proximo|seguinte)$/.test(w) && eVer(prox)) || (eVer(w) && prox === 'seguinte')) { ev.push({ tipo: 'passo', d: 1, certeza: 'alta' }); i++; continue; }
      if ((w === 'anterior' && eVer(prox)) || (eVer(w) && prox === 'anterior')) { ev.push({ tipo: 'passo', d: -1, certeza: 'alta' }); i++; continue; }
      if (/^(limpar?|apagar?|escurecer?)$/.test(w) && t.slice(i + 1, i + 3).some(x => /^(tela|telao)$/.test(x.w))) { ev.push({ tipo: 'limpar', certeza: 'alta' }); i += 2; continue; }

      if (atual && (eCap(w) || eVer(w))) { // "versículo 5", "capítulo 4 versículo 2" com um livro já aberto
        // se logo depois vem "de João", o laço do livro cuida disso
        const num = numeros(i); if (!num) continue;
        let q = num.k, livroDepois = false; for (let s = 0; s < 4 && t[q]; s++, q++) { if (porForma[t[q].w] && t[q - 1] && /^(de|do|da|em|segundo|aos|livro)$/.test(t[q - 1].w)) livroDepois = true; }
        if (livroDepois) continue;
        const l = ev.length && ev[ev.length - 1].tipo === 'ref' ? ev[ev.length - 1].l : atual.l;
        const c = num.cap || (ev.length && ev[ev.length - 1].tipo === 'ref' ? ev[ev.length - 1].c : atual.c), v = num.ver || 1;
        if (valido(l, c, v)) ev.push({ tipo: 'ref', l, c, v, ate: num.ate && valido(l, c, num.ate) ? num.ate : undefined, soCap: !num.ver, certeza: 'alta' });
        i = num.k - 1; fim = num.k;
      }
    }
    versoes(t.length);
    return ev;
  }

  /* Reconhece um versículo citado de memória, sem a referência. */
  const VAZIAS = new Set('a o as os e de do da dos das em no na nos nas que um uma ao aos por para com se me te lhe eu tu ele ela eles seu sua seus suas teu tua meu minha nao mas como pois porque foi ser sera sao era ha isso este esta esse essa aquele quem todo todos toda vos nos'.split(' '));
  const palavras = s => semAcento(s).replace(/[^a-z ]+/g, ' ').split(/\s+/).filter(w => w.length > 1 && !VAZIAS.has(w));
  const raizDe = w => w.slice(0, 5); // aproxima "tenha/tem", "amou/amado" e diferenças de tradução
  function indexar(biblia) {
    const mapa = new Map(), versos = [];
    biblia.forEach((b, l) => b.c.forEach((vs, c) => vs.forEach((txt, v) => {
      const id = versos.length, r = palavras(txt).map(raizDe); versos.push([l, c + 1, v + 1, r]);
      new Set(r).forEach(x => { let a = mapa.get(x); if (!a) mapa.set(x, a = []); a.push(id); });
    })));
    const N = versos.length, peso = x => { const a = mapa.get(x); return a ? Math.log(N / a.length) : 0; };
    return fala => {
      const f = palavras(fala).map(raizDe).slice(-22), uni = [...new Set(f)]; if (uni.length < 4) return null;
      const pts = new Map();
      uni.forEach(x => { const p = peso(x); if (p) mapa.get(x).forEach(id => pts.set(id, (pts.get(id) || 0) + p)); });
      const top = [...pts].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([id, p]) => {
        const r = versos[id][3], total = [...new Set(r)].reduce((s, x) => s + peso(x), 0);
        const pares = new Set(); r.forEach((x, i) => { pares.add(x + r[i + 1]); pares.add(x + r[i + 2]); });
        const seg = f.reduce((s, x, i) => s + (pares.has(x + f[i + 1]) ? 1 : 0), 0);
        const falado = uni.reduce((s, x) => s + peso(x), 0);
        const comuns = uni.filter(x => r.includes(x)).length;
        return { id, seg, comuns, nota: Math.max(p / Math.max(total, 18), p / Math.max(falado, 18)) + seg * 0.06 };
      }).filter(x => x.comuns >= 4 && x.seg >= 2).sort((a, b) => b.nota - a.nota);
      const m = top[0]; if (!m || m.nota < 0.78) return null;
      const [l, c, v] = versos[m.id]; return { l, c, v, nota: m.nota };
    };
  }

  const nome = (r) => `${LIVROS[r.l][0]} ${r.c}:${r.v}${r.ate ? '-' + r.ate : ''}`;
  raiz.Escuta = { ler, versaoDoTitulo, nomeVersao: id => (VERSOES.find(v => v.id === id) || {}).nome || id, indexar, nome, livros: LIVROS.map(x => x[0]), semAcento };
})(typeof window !== 'undefined' ? window : globalThis);

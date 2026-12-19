// Leitor de .xlsx sem biblioteca: abre o zip, lê as abas, os textos, as datas e a cor de fundo das células.
// Usado pela Importação de planilha. Funciona no navegador e no Node (testes): só precisa de DecompressionStream.
//
//   const pasta = await lerXlsx(bytes)
//   pasta.abas → [{ nome, celula(l, c), linhas: n, colunas: n }]   (l e c começam em 0)
//   celula → { v: texto | número | true/false | 'AAAA-MM-DD' (data), f: fórmula ou '', pintada: bool } ou undefined

const dec = new TextDecoder('utf-8');

// ---------- zip ----------
async function inflar(dados) {
  const ds = new DecompressionStream('deflate-raw');
  const saida = new Blob([dados]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(saida).arrayBuffer());
}

/** Lista os arquivos do zip: Map nome → () => Promise<Uint8Array> */
export function abrirZip(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let fim = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { fim = i; break; }
  }
  if (fim < 0) throw new Error('O arquivo não é um .xlsx (zip) válido.');
  const total = dv.getUint16(fim + 10, true);
  let p = dv.getUint32(fim + 16, true);
  const arquivos = new Map();
  for (let k = 0; k < total; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Zip corrompido.');
    const metodo = dv.getUint16(p + 10, true);
    const tam = dv.getUint32(p + 20, true);
    const nLen = dv.getUint16(p + 28, true), xLen = dv.getUint16(p + 30, true), cLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const nome = dec.decode(b.subarray(p + 46, p + 46 + nLen));
    p += 46 + nLen + xLen + cLen;
    arquivos.set(nome, async () => {
      const ini = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
      const dados = b.subarray(ini, ini + tam);
      if (metodo === 0) return dados;
      if (metodo === 8) return inflar(dados);
      throw new Error(`Compressão ${metodo} não suportada.`);
    });
  }
  return arquivos;
}

// ---------- XML (só o necessário para o OOXML) ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const desescapar = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e.toLowerCase()]);

const atributos = (txt) => {
  const a = {};
  for (const m of txt.matchAll(/([\w:]+)\s*=\s*"([^"]*)"/g)) a[m[1].replace(/^\w+:/, '')] = desescapar(m[2]);
  return a;
};
/** Junta o texto de todos os <t> de um trecho (texto rico vem em vários pedaços). Ignora a fonética (<rPh>). */
const textoDe = (xml) => {
  const semFonetica = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
  let s = '';
  for (const m of semFonetica.matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)) s += desescapar(m[1] || '');
  return s;
};

// ---------- estilos: cor de fundo e formato de data ----------
const DATAS_PADRAO = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
function lerEstilos(xml) {
  if (!xml) return [];
  const fmts = {};
  for (const m of xml.matchAll(/<numFmt\b([^>]*)\/?>/g)) {
    const a = atributos(m[1]);
    // é data se tem d, m ou y fora de colchetes e aspas (e não é só hora)
    const codigo = (a.formatCode || '').replace(/\[[^\]]*\]|"[^"]*"/g, '').toLowerCase();
    fmts[a.numFmtId] = /[dy]/.test(codigo) || /m.*[dy]|[dy].*m/.test(codigo);
  }
  const fills = [];
  const blocoFills = xml.match(/<fills\b[\s\S]*?<\/fills>/)?.[0] || '';
  for (const m of blocoFills.matchAll(/<fill\b[^>]*?(?:\/>|>([\s\S]*?)<\/fill>)/g)) {
    const corpo = m[1] || '';
    const pf = corpo.match(/<patternFill\b([^>]*?)(?:\/>|>([\s\S]*?)<\/patternFill>)/);
    if (!pf) { fills.push(corpo.includes('<gradientFill') ? true : false); continue; }
    const tipo = atributos(pf[1]).patternType || 'none';
    if (tipo === 'none') { fills.push(false); continue; }
    const fg = (pf[2] || '').match(/<fgColor\b([^>]*)\/?>/);
    fills.push(fg ? !corNeutra(atributos(fg[1])) : true);
  }
  const xfs = [];
  const blocoXf = xml.match(/<cellXfs\b[\s\S]*?<\/cellXfs>/)?.[0] || '';
  for (const m of blocoXf.matchAll(/<xf\b([^>]*?)(?:\/>|>[\s\S]*?<\/xf>)/g)) {
    const a = atributos(m[1]);
    const id = Number(a.numFmtId || 0);
    xfs.push({ pintada: !!fills[Number(a.fillId || 0)], data: DATAS_PADRAO.has(id) || !!fmts[id] });
  }
  return xfs;
}

/** Branco, transparente ou a cor “de fundo” do tema não contam como célula pintada. */
function corNeutra(a) {
  if (a.rgb) {
    const rgb = a.rgb.toUpperCase();
    return rgb.length === 8 && rgb.startsWith('00') ? true : rgb.slice(-6) === 'FFFFFF';
  }
  if (a.theme != null) return a.theme === '0' && Number(a.tint || 0) > -0.1; // tema 0 = fundo (branco)
  if (a.indexed != null) return ['9', '64', '65'].includes(a.indexed); // 9 = branco, 64/65 = cor do sistema
  return a.auto === '1';
}

// ---------- células ----------
export function refParaLC(ref) {
  const m = /^([A-Z]+)(\d+)$/.exec(ref);
  if (!m) return null;
  let c = 0;
  for (const ch of m[1]) c = c * 26 + (ch.charCodeAt(0) - 64);
  return [Number(m[2]) - 1, c - 1];
}

/** Número de série do Excel → 'AAAA-MM-DD' (sistema 1900). */
export function serialParaData(n) {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n * 86400000));
  return d.toISOString().slice(0, 10);
}

function lerAba(xml, textos, estilos) {
  const grade = new Map();
  let linhas = 0, colunas = 0;
  const dadosAba = xml.match(/<sheetData\b[\s\S]*?<\/sheetData>/)?.[0] || '';
  for (const m of dadosAba.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const a = atributos(m[1]);
    const lc = refParaLC(a.r || '');
    if (!lc) continue;
    const corpo = m[2] || '';
    const est = estilos[Number(a.s || 0)] || { pintada: false, data: false };
    const f = corpo.match(/<f\b[^>]*?(?:\/>|>([\s\S]*?)<\/f>)/);
    const vb = corpo.match(/<v>([\s\S]*?)<\/v>/);
    let v = null;
    if (a.t === 's') v = vb ? textos[Number(vb[1])] ?? null : null;
    else if (a.t === 'inlineStr') v = textoDe(corpo.match(/<is>([\s\S]*?)<\/is>/)?.[1] || '');
    else if (a.t === 'str') v = vb ? desescapar(vb[1]) : null;
    else if (a.t === 'b') v = vb ? vb[1] === '1' : null;
    else if (a.t === 'e') v = null;
    else if (a.t === 'd') v = vb ? vb[1].slice(0, 10) : null;
    else if (vb) {
      const n = Number(vb[1]);
      v = Number.isFinite(n) ? (est.data && n > 0 ? serialParaData(n) : n) : null;
    }
    if (v === '') v = null;
    const formula = f ? desescapar(f[1] || '') : '';
    if (v == null && !formula && !est.pintada) continue;
    const [l, c] = lc;
    if (!grade.has(l)) grade.set(l, new Map());
    grade.get(l).set(c, { v, f: formula, pintada: est.pintada });
    linhas = Math.max(linhas, l + 1);
    colunas = Math.max(colunas, c + 1);
  }
  return { celula: (l, c) => grade.get(l)?.get(c), linhas, colunas };
}

/** Lê o .xlsx inteiro. */
export async function lerXlsx(bytes) {
  const zip = abrirZip(bytes);
  const ler = async (nome) => (zip.has(nome) ? dec.decode(await zip.get(nome)()) : '');
  const wb = await ler('xl/workbook.xml');
  if (!wb) throw new Error('O arquivo não parece uma planilha do Excel (.xlsx).');
  const rels = {};
  for (const m of (await ler('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const a = atributos(m[1]);
    rels[a.Id] = a.Target.replace(/^\/?xl\//, '').replace(/^\//, '');
  }
  const textos = [];
  for (const m of (await ler('xl/sharedStrings.xml')).matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) textos.push(textoDe(m[1]));
  const estilos = lerEstilos(await ler('xl/styles.xml'));
  const abas = [];
  for (const m of wb.matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const a = atributos(m[1]);
    const alvo = rels[a.id];
    if (!alvo) continue;
    const xml = await ler(`xl/${alvo}`);
    abas.push({ nome: a.name, oculta: a.state === 'hidden' || a.state === 'veryHidden', ...lerAba(xml, textos, estilos) });
  }
  return { abas };
}

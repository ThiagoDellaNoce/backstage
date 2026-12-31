// Regras da memória de cálculo que valem para as 10 (sem banco e sem tela). O que é próprio de cada uma: app/js/memoria-config.js.
import { lerNumero } from '../app/js/util.js';
import { semAcento } from './comum/texto.js';

const igual = (a, b) => semAcento(a).trim() === semAcento(b).trim();
export const ehNumero = (tipo) => ['num', 'din', 'int'].includes(tipo);
/** Coluna que cria a linha nova. */
export const chaveDe = (cfg) => cfg.chave || 'item';
/** Colunas que a pessoa preenche, na ordem da colagem. */
export const editaveis = (cfg) => cfg.colunas.filter((c) => !c.tipo.startsWith('calc'));

function doCadastro(txt, lista, erro) {   // aceita o id (escolha na lista) ou o nome (colado do Excel)
  if (/^\d+$/.test(txt)) return { v: Number(txt) };
  const x = lista.find((o) => igual(o.nome, txt));
  return x ? { v: x.id } : { erro };
}

/** Lê o que foi digitado, escolhido ou colado numa coluna: { v } ou { erro }. */
export function lerCelula(c, texto, { cfg, setores, fornecedores }) {
  const txt = String(texto ?? '').trim();
  if (ehNumero(c.tipo)) {
    const n = lerNumero(txt);
    if (Number.isNaN(n)) return { erro: `${c.titulo}: use só números (ex.: 1.234,50).` };
    if (n != null && n < 0) return { erro: `${c.titulo}: não pode ser negativo.` };
    if (c.tipo === 'int' && n != null && !Number.isInteger(n)) return { erro: `${c.titulo}: use número inteiro.` };
    return { v: n ?? (c.tipo === 'int' || c.campo === 'quantidade' ? 0 : null) };
  }
  if (c.tipo === 'texto') return !txt && c.obrigatorio ? { erro: `${c.titulo}: não pode ficar vazio.` } : { v: txt || null };
  if (!txt) return c.tipo === 'item' ? { erro: 'Escolha o item da linha.' } : { v: null };
  if (c.tipo === 'fornecedor') return doCadastro(txt, fornecedores, `Fornecedor "${txt}" não está no cadastro.`);
  if (c.tipo === 'setor') return doCadastro(txt, setores, `Setor "${txt}" não existe neste evento.`);
  const o = (c.tipo === 'item' ? cfg.itens : c.opcoes).find((x) => igual(x.n, txt) || igual(x.v, txt));
  return o ? { v: o.v } : { erro: `${c.titulo}: "${txt}" não é uma opção.` };
}

/** Os campos mais o que as regras da memória mudam junto. null = nada mudou. */
export function comRegras(linha, campos, aoMudar = () => ({})) {
  const tudo = {};
  for (const [k, v] of Object.entries(campos)) Object.assign(tudo, { [k]: v }, aoMudar({ ...linha, ...tudo }, k, v));
  const mudou = Object.entries(tudo).some(([k, v]) => (linha[k] ?? null) !== v && !(typeof v === 'number' && Number(linha[k]) === v));
  return mudou ? tudo : null;
}

/** Linha nova com as regras aplicadas campo a campo (a coluna que cria a linha primeiro), como se fosse digitada. */
export function linhaNova(cfg, campos) {
  const chave = chaveDe(cfg);
  let nova = { ...cfg.novaLinha() };
  for (const k of Object.keys(campos).sort((x, y) => (x === chave ? -1 : y === chave ? 1 : 0))) nova = { ...nova, [k]: campos[k], ...cfg.aoMudar?.(nova, k, campos[k]) };
  return nova;
}

/** Texto colado do Excel em linhas e colunas. null = um valor só (cola normal na célula). */
export function lerColagem(texto) {
  return /[\t\n]/.test(texto.trim()) ? texto.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map((l) => l.split('\t')) : null;
}

/** O que fazer com cada linha colada a partir da célula `campo` da linha `linhaId` (null = linha nova).
 * id: linha a mudar, ou null para incluir · campos: null quando não dá para incluir · erros: o que não entrou. */
export function planoDaColagem(matriz, { cfg, setores, fornecedores, linhas, campo, linhaId }) {
  const cols = editaveis(cfg), chave = chaveDe(cfg);
  const c0 = Math.max(0, cols.findIndex((c) => c.campo === campo));
  const r0 = linhaId == null ? linhas.length : linhas.findIndex((l) => l.id === linhaId);
  return matriz.map((valores, i) => {
    const campos = {}, erros = [];
    valores.forEach((txt, j) => {
      const c = cols[c0 + j];
      if (!c) return;
      const r = lerCelula(c, txt, { cfg, setores, fornecedores });
      if (r.erro) erros.push(r.erro); else campos[c.campo] = r.v;
    });
    const id = linhas[r0 + i]?.id ?? null, tem = Object.keys(campos).length > 0;
    if (id != null || campos[chave] != null || (!cfg.chaveObrigatoria && tem)) return { id, campos, erros };
    if (tem && !erros.length) erros.push(`falta ${cols.find((c) => c.campo === chave).titulo} (comece a colagem por essa coluna)`);
    return { id, campos: null, erros };
  });
}

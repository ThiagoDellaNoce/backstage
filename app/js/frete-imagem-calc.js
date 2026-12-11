// Contas da imagem da lista de frete (sem canvas; testadas em tests/js/frete-imagem.test.mjs).
// Mesma regra do artefato "Lista frete · papel de parede": a letra cresce com poucos itens (até 1,22)
// e encolhe com muitos (até 0,6); o que sobra vira respiro entre as linhas.

/** Altura natural das linhas com escala 1: item (nome 62 px × 0,95 + 13 + 13) e grupo (46 + 12 + 12). */
export const ALTURA_ITEM = 62 * 0.95 + 26;
export const ALTURA_GRUPO = 46 + 24;
const PESO = { item: 2, grupo: 1.3 };
const base = (l) => (l.tipo === 'grupo' ? ALTURA_GRUPO : ALTURA_ITEM);

/** linhas = [{ tipo: 'item' | 'grupo' }], altura = espaço da lista. Devolve { k, alturas }. */
export function escalaLista(linhas, altura) {
  if (!linhas.length) return { k: 1, alturas: [] };
  const natural = (k) => linhas.reduce((s, l) => s + base(l) * k, 0);
  let k = 1;
  while (natural(k) > altura && k > 0.6 + 1e-9) k = Math.round((k - 0.02) * 100) / 100;
  while (k < 1.22 - 1e-9 && natural(k) < altura * 0.8) k = Math.round((k + 0.02) * 100) / 100;
  k = Math.min(1.22, Math.max(0.6, k));
  const sobra = Math.max(0, altura - natural(k));
  const pesos = linhas.reduce((s, l) => s + PESO[l.tipo === 'grupo' ? 'grupo' : 'item'], 0);
  return { k, alturas: linhas.map((l) => base(l) * k + (sobra * PESO[l.tipo === 'grupo' ? 'grupo' : 'item']) / pesos) };
}

/** Diminui o tamanho da letra de 1 em 1 até medir(tamanho) caber na largura (mínimo 30 px). */
export function encolherAteCaber(medir, tamanho, largura, minimo = 30) {
  let t = tamanho;
  while (medir(t) > largura && t > minimo) t -= 1;
  return t;
}

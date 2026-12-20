// Visão geral do evento: itens contratados × a contratar (rosca). Puro, sem DOM: testado em tests/js/contratacao.test.mjs.

/** Situações em que o item já está contratado (contrato fechado e depois). */
export const CONTRATADO = new Set(['contratado', 'pagamento_solicitado', 'concluido']);

/** Conta os itens da planilha: cancelados ("Não necessário" no Artístico) ficam de fora. */
export function contagemContratacao(itens) {
  let contratados = 0, total = 0;
  for (const i of itens) {
    if (i.situacao === 'cancelado') continue;
    total++;
    if (CONTRATADO.has(i.situacao)) contratados++;
  }
  return { contratados, aContratar: total - contratados, total, pct: total ? Math.round((contratados / total) * 100) : 0 };
}

/**
 * Rosca em SVG (dois arcos com 2px de folga entre eles). Cores pelos tokens do tema:
 * contratados = --ok, a contratar = --border-strong. O miolo mostra quantos estão contratados.
 */
export function svgRosca(c, tam = 96) {
  const r = tam / 2 - 8, cx = tam / 2, circ = 2 * Math.PI * r;
  const folga = c.contratados && c.aContratar ? 2 : 0;
  const arco = (n, ini, cor, titulo) => {
    if (!n) return '';
    const len = Math.max((n / c.total) * circ - folga, 0.5);
    return `<circle cx="${cx}" cy="${cx}" r="${r.toFixed(2)}" fill="none" stroke="${cor}" stroke-width="12"
      stroke-dasharray="${len.toFixed(2)} ${(circ - len).toFixed(2)}" stroke-dashoffset="${(-ini).toFixed(2)}"
      transform="rotate(-90 ${cx} ${cx})"><title>${titulo}</title></circle>`;
  };
  const lenOk = (c.contratados / (c.total || 1)) * circ;
  const fundo = c.total ? '' : `<circle cx="${cx}" cy="${cx}" r="${r.toFixed(2)}" fill="none" stroke="var(--border)" stroke-width="12"/>`;
  return `<svg class="rosca" viewBox="0 0 ${tam} ${tam}" width="${tam}" height="${tam}" role="img"
    aria-label="${c.contratados} de ${c.total} itens contratados">
    ${fundo}
    ${arco(c.contratados, 0, 'var(--ok)', `Contratados: ${c.contratados} (${c.pct}%)`)}
    ${arco(c.aContratar, lenOk, 'var(--border-strong)', `A contratar: ${c.aContratar} (${100 - c.pct}%)`)}
    <text x="${cx}" y="${cx - 2}" text-anchor="middle" class="rosca-n">${c.contratados}</text>
    <text x="${cx}" y="${cx + 14}" text-anchor="middle" class="rosca-de">de ${c.total}</text>
  </svg>`;
}

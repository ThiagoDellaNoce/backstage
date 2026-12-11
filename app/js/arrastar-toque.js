// Mudar a ordem de linhas com o dedo, pela alça ⋮⋮ (no computador continua o arrastar do mouse).
// Move a <tr data-id> dentro da mesma categoria (data-cat-item) e, ao soltar, chama soltar(tr).

/**
 * @param raiz        elemento que contém a tabela (os eventos sobem até ele)
 * @param podeComecar () => boolean — false cancela (ex.: lista filtrada)
 * @param soltar      async (tr) => void — grava a nova ordem
 */
export function arrastarComToque(raiz, { podeComecar = () => true, soltar }) {
  let tr = null;
  raiz.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    const alca = e.target.closest('.alca');
    if (!alca || !podeComecar()) return;
    tr = alca.closest('tr[data-id]');
    if (!tr) return;
    e.preventDefault();
    alca.setPointerCapture?.(e.pointerId);
    tr.classList.add('arrastando');
    navigator.vibrate?.(10);
  });
  raiz.addEventListener('pointermove', (e) => {
    if (!tr) return;
    const alvo = document.elementFromPoint(e.clientX, e.clientY)?.closest('tr[data-id]');
    if (!alvo || alvo === tr || alvo.dataset.catItem !== tr.dataset.catItem) return;
    const r = alvo.getBoundingClientRect();
    if (e.clientY < r.top + r.height / 2) alvo.before(tr); else alvo.after(tr);
  });
  const fim = async () => {
    if (!tr) return;
    const t = tr;
    tr = null;
    t.classList.remove('arrastando');
    await soltar(t);
  };
  raiz.addEventListener('pointerup', fim);
  raiz.addEventListener('pointercancel', fim);
}

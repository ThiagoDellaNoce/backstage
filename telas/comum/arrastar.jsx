// Mudar a ordem das linhas pela alça ⋮⋮, com o mouse ou com o dedo.
import { useRef, useState } from 'react';
import { mover } from './ordem.js';

export const Alca = () => <span className="alca" title="Arraste para mudar a ordem" aria-hidden="true">⋮⋮</span>;

/**
 * As linhas são <tr data-id data-grupo> e só trocam de lugar dentro do grupo.
 * @param {Function} o.podeComecar  () => boolean
 * @param {Function} o.idsDoGrupo   (grupo) => [id], na ordem da tela
 * @param {Function} o.aoSoltar     (ids, grupo) => void, só se a ordem mudou
 * @returns { arrasto: null | { id, grupo, ids }, eventos: vão no elemento que contém a tabela }
 */
export function useArrastar({ podeComecar = () => true, idsDoGrupo, aoSoltar }) {
  const [arrasto, setArrasto] = useState(null);
  const atual = useRef(null);   // o mesmo valor, sem esperar a tela redesenhar
  const guardar = (a) => { atual.current = a; setArrasto(a); };

  const eventos = {
    onPointerDown(e) {
      const linha = e.target.closest('.alca')?.closest('tr[data-id]');
      if (!linha || e.button || !podeComecar()) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      const { id, grupo } = linha.dataset;
      guardar({ id: Number(id), grupo, ids: idsDoGrupo(grupo) });
      if (e.pointerType !== 'mouse') navigator.vibrate?.(10);
    },
    onPointerMove(e) {
      const a = atual.current;
      const alvo = a && document.elementFromPoint(e.clientX, e.clientY)?.closest('tr[data-id]');
      if (alvo?.dataset.grupo !== a?.grupo || !alvo) return;
      const { top, height } = alvo.getBoundingClientRect();
      const ids = mover(a.ids, a.id, Number(alvo.dataset.id), e.clientY >= top + height / 2);
      if (ids !== a.ids) guardar({ ...a, ids });
    },
    onPointerUp() {
      const a = atual.current;
      if (!a) return;
      guardar(null);
      if (a.ids.some((id, i) => id !== idsDoGrupo(a.grupo)[i])) aoSoltar(a.ids, a.grupo);
    },
    onPointerCancel: () => guardar(null),
  };
  return { arrasto, eventos };
}

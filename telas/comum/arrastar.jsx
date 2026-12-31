// Mudar a ordem das linhas pela alça ⋮⋮, com o mouse ou com o dedo.
import { useRef, useState } from 'react';
import { mover } from './ordem.js';

export const Alca = () => <span className="alca" title="Arraste para mudar a ordem" aria-hidden="true">⋮⋮</span>;

/**
 * As linhas são <tr data-id data-grupo>. Elas só trocam de lugar dentro do grupo, a não ser com entreGrupos:
 * aí uma <tr data-grupo> sem data-id vale como o fim daquele grupo.
 * @param {Function} o.podeComecar  () => boolean
 * @param {Function} o.idsDoGrupo   (grupo) => [id], na ordem da tela
 * @param {Function} o.aoSoltar     (ids, grupo, id) => void, só se mudou de lugar
 * @returns { arrasto: null | { id, grupo, ids }, eventos: vão no elemento que contém a tabela }
 */
export function useArrastar({ podeComecar = () => true, entreGrupos = false, idsDoGrupo, aoSoltar }) {
  const [arrasto, setArrasto] = useState(null);
  const atual = useRef(null);   // o mesmo valor, sem esperar a tela redesenhar
  const guardar = (a) => { atual.current = a; setArrasto(a); };

  const eventos = {
    onPointerDown(e) {
      const linha = e.target.closest('.alca')?.closest('tr[data-id]');
      if (!linha || e.button || !podeComecar()) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      const { id, grupo } = linha.dataset;
      guardar({ id: Number(id), grupo, origem: grupo, ids: idsDoGrupo(grupo) });
      if (e.pointerType !== 'mouse') navigator.vibrate?.(10);
    },
    onPointerMove(e) {
      const a = atual.current;
      const alvo = a && document.elementFromPoint(e.clientX, e.clientY)?.closest(entreGrupos ? 'tr[data-grupo]' : 'tr[data-id]');
      if (!alvo) return;
      const { id, grupo } = alvo.dataset, { top, height } = alvo.getBoundingClientRect();
      if (grupo !== a.grupo && !entreGrupos) return;
      const doGrupo = grupo === a.grupo ? a.ids : idsDoGrupo(grupo).filter((x) => x !== a.id);
      const ids = id ? mover(doGrupo, a.id, Number(id), e.clientY >= top + height / 2) : [...doGrupo.filter((x) => x !== a.id), a.id];
      if (ids !== a.ids) guardar({ ...a, grupo, ids });
    },
    onPointerUp() {
      const a = atual.current;
      if (!a) return;
      guardar(null);
      if (a.grupo !== a.origem || a.ids.some((id, i) => id !== idsDoGrupo(a.grupo)[i])) aoSoltar(a.ids, a.grupo, a.id);
    },
    onPointerCancel: () => guardar(null),
  };
  return { arrasto, eventos };
}

// Mão de obra: rolagem junta, teclado e arrastar na grade.
import { useEffect, useRef, useState } from 'react';
import { lerPessoas } from './mao-de-obra-regras.js';

// ---------- a grade: rolagem, teclado e arrastar ----------
/** Se os dias não couberem, os 5 quadros rolam juntos: o mesmo dia fica sempre na mesma posição. */
export function useRolagemJunta(quadros) {
  const mandadas = useRef(new WeakMap());   // onde a tela pôs cada quadro: o scroll que ela mesma causa não puxa os outros (os largos param antes)
  function rolar(x, menos) {
    for (const r of quadros.current.querySelectorAll('.tw')) if (r !== menos) { r.scrollLeft = x; mandadas.current.set(r, r.scrollLeft); }
  }
  return {
    rolar,
    aoRolar({ target: r }) {
      if (!r.matches?.('.tw') || Math.abs((mandadas.current.get(r) ?? -9) - r.scrollLeft) < 1) return;
      mandadas.current.delete(r);
      rolar(r.scrollLeft, r);
    },
  };
}

/** Enter e ↓ descem, ↑ sobe, ← → mudam de dia. Fora dos dias, Enter só confirma o campo. */
export function andarNaGrade(e) {
  const el = e.target;
  if (!el.matches('input') || !['Enter', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  if (el.dataset.dia == null) { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } return; }
  e.preventDefault();
  const dia = Number(el.dataset.dia), tr = el.closest('tr');
  const alvo = e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? tr.querySelector(`[data-dia="${dia + (e.key === 'ArrowRight' ? 1 : -1)}"]`)
    : (e.key === 'ArrowUp' ? tr.previousElementSibling : tr.nextElementSibling)?.querySelector(`[data-dia="${dia}"]`);
  if (alvo) alvo.focus(); else el.blur();
}

/** Arrastar com o mouse repete o número nos outros dias da mesma linha. aoSoltar(id da linha, [{ dia, pessoas }]). */
export function useRepetirDias(aoSoltar) {
  const [arrasto, setArrasto] = useState(null);   // { id, de, pessoas, dias: Set }
  const agora = useRef(null), soltar = useRef(aoSoltar);
  soltar.current = aoSoltar;
  const mudar = (a) => { agora.current = a; setArrasto(a); };
  useEffect(() => {
    const fim = () => {
      const a = agora.current;
      if (!a) return;
      mudar(null);
      if (a.dias.size) soltar.current(a.id, [...a.dias].map((dia) => ({ dia, pessoas: a.pessoas })));
    };
    document.addEventListener('mouseup', fim);
    return () => document.removeEventListener('mouseup', fim);
  }, []);
  const linhaDe = (el) => Number(el.closest('tr').dataset.id);
  return [arrasto, {
    onMouseDown(e) {
      const el = e.target.closest('[data-dia]');
      const n = el && !el.disabled && e.button === 0 ? lerPessoas(el.value) : 0;
      mudar(n > 0 ? { id: linhaDe(el), de: Number(el.dataset.dia), pessoas: n, dias: new Set() } : null);
    },
    onMouseOver(e) {
      const a = agora.current, el = a && e.buttons & 1 ? e.target.closest('td')?.querySelector('[data-dia]') : null;
      if (!el || linhaDe(el) !== a.id) return;
      const fim = Number(el.dataset.dia);
      if (fim === a.de && !a.dias.size) return;
      document.activeElement?.blur();
      getSelection()?.removeAllRanges();
      const dias = new Set(a.dias);
      for (let d = Math.min(a.de, fim); d <= Math.max(a.de, fim); d++) if (d !== a.de) dias.add(d);
      mudar({ ...a, dias });
    },
    onDragStart: (e) => e.preventDefault(),   // senão o navegador arrasta o texto selecionado da célula
  }];
}

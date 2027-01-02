// Cronograma: marcar as fases clicando e arrastando.
import { useEffect, useRef, useState } from 'react';
import { faseSeguinte } from './cronograma-regras.js';
import { chaveDe } from './cronograma-dados.js';

// ---------- marcar as fases ----------
/**
 * Clique ou arraste na grade. A linha é o data-linha do <tr>: o id no cronograma ou, numa linha da memória que ainda não está lá, 'pai:memória'.
 * A marca aparece na hora; o banco recebe uma de cada vez, na ordem em que foram feitas.
 * @param {Function} criarLinha  async ('pai:memória') => id
 * @returns {[Function, object, Function]} faseEm(linha, dia, período), eventos da tabela
 */
export function useFases({ linhas, gravar, criarLinha, aoSalvar, aoErrar }) {
  const [fases, setFases] = useState(() => new Map(linhas.flatMap((l) => (l.cronograma_marcacoes || []).map((m) => [chaveDe(l.id, m.dia_relativo, m.periodo), m.fase]))));
  const [pintura, setPintura] = useState(null);   // { linha, fase, celulas: Map 'dia|período' → { dia_relativo, periodo } }
  const agora = useRef(null), fila = useRef(Promise.resolve()), criadas = useRef(new Map()), soltar = useRef(null);
  const pintar = (p) => { agora.current = p; setPintura(p); };
  const idDe = (linha) => criadas.current.get(linha) ?? linha;
  const por = (linha, marcas) => setFases((f) => {
    const novo = new Map(f);
    for (const m of marcas) if (m.fase) novo.set(chaveDe(idDe(linha), m.dia_relativo, m.periodo), m.fase); else novo.delete(chaveDe(idDe(linha), m.dia_relativo, m.periodo));
    return novo;
  });

  soltar.current = ({ linha, fase, celulas }) => {
    const marcas = [...celulas.values()].map((c) => ({ ...c, fase }));
    const antes = marcas.map((m) => ({ ...m, fase: fases.get(chaveDe(linha, m.dia_relativo, m.periodo)) }));
    por(linha, marcas);
    fila.current = fila.current.then(async () => {
      try {
        if (String(idDe(linha)).includes(':')) {
          if (!fase) return;   // nada foi gravado nesta linha ainda
          const id = await criarLinha(linha);
          criadas.current.set(linha, id);
          setFases((f) => new Map([...f].map(([k, v]) => [k.startsWith(`${linha}|`) ? k.replace(linha, id) : k, v])));
        }
        await gravar(marcas.map((m) => ({ linha_id: Number(idDe(linha)), ...m })));
        aoSalvar();
      } catch (e) { por(linha, antes); aoErrar(e); }
    });
  };
  useEffect(() => {
    const fim = () => { const p = agora.current; if (p) { pintar(null); soltar.current(p); } };
    document.addEventListener('mouseup', fim);
    return () => document.removeEventListener('mouseup', fim);
  }, []);

  const celula = (e) => { const td = e.target.closest('td[data-dia]'); return td && { linha: td.parentElement.dataset.linha, dia_relativo: Number(td.dataset.dia), periodo: td.dataset.per }; };
  const incluir = (p, { dia_relativo, periodo }) => pintar({ ...p, celulas: new Map(p.celulas).set(`${dia_relativo}|${periodo}`, { dia_relativo, periodo }) });
  return [
    (linha, dia, periodo) => (pintura?.linha === String(linha) && pintura.celulas.has(`${dia}|${periodo}`) ? pintura.fase : fases.get(chaveDe(linha, dia, periodo))),
    {
      onMouseDown(e) {
        const c = e.button === 0 && celula(e);
        if (!c) return;
        e.preventDefault();
        incluir({ linha: c.linha, fase: faseSeguinte(fases.get(chaveDe(c.linha, c.dia_relativo, c.periodo))), celulas: new Map() }, c);
      },
      onMouseOver(e) {
        const p = agora.current, c = p && celula(e);
        if (c && c.linha === p.linha) incluir(p, c);
      },
    },
  ];
}

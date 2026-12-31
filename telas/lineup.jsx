// Lineup do Artístico: a grade de horários dos shows e das passagens de som, com clica e arrasta. Não grava: avisa a tela.
import { useRef, useState } from 'react';
import { arrastado, blocosDe, COLUNAS, dia, faixas, hora, MIN, trocasDe } from './lineup-regras.js';

const minutos = (ini, dur) => `${hora(ini)}–${hora(ini + dur * MIN)} · ${dur} min`;

function Bloco({ b, col, y, alturaMin, arrastando, aoAbrir }) {
  const { a, ini, dur, conflito, semDuracao } = b;
  const dica = `${a.nome} · ${hora(ini)}–${hora(ini + dur * MIN)} (${dur} min)${semDuracao ? ' · duração não informada' : ''}${conflito ? ' · horário encavalado com outra atração' : ''}
Arraste para mudar o horário; puxe a borda de baixo para mudar a duração; clique para editar.`;
  return (
    <div className={`lu-bloco lu-${col}${conflito ? ' conflito' : ''}${arrastando ? ' arrastando' : ''}`} data-at={a.id} tabIndex={0} role="button" title={dica}
      style={{ top: y(ini), height: Math.max(alturaMin, y(ini + dur * MIN) - y(ini)) }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); aoAbrir(a); } }}>
      <b>{conflito && '⚠ '}{a.nome}</b><span>{minutos(ini, dur)}{semDuracao && !arrastando && '?'}</span>
      <i className="lu-alca" data-alca aria-hidden="true" />
    </div>
  );
}

function Coluna({ col, faixa: f, periodo, atracoes, passo, aoAbrir, aoMover, aoMarcar }) {
  const c = COLUNAS[col], H = passo <= 5 ? 14 : 22;   // altura de uma faixa (px)
  const n = Math.max(1, Math.round((f.fim - f.ini) / (passo * MIN)));
  const y = (ms) => ((ms - f.ini) / (passo * MIN)) * H;
  const blocos = blocosDe(atracoes, col);

  // o arrastar: { modo, ini, dur, de, ate, a (atração), andou }. A ref vale entre um evento e outro; o estado desenha.
  const [arrasto, setArrasto] = useState(null);
  const agora = useRef(null);
  const guardar = (x) => { agora.current = x; setArrasto(x); };
  const faixaEm = (e) => Math.max(0, Math.min(n, Math.floor((e.clientY - e.currentTarget.getBoundingClientRect().top) / H)));

  function pegar(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const de = Math.min(faixaEm(e), n - 1), el = e.target.closest('.lu-bloco');
    const b = el && blocos.find((x) => x.a.id === Number(el.dataset.at));
    guardar(b ? { modo: e.target.closest('[data-alca]') ? 'duracao' : 'mover', a: b.a, ini: b.ini, dur: b.dur, de, ate: de } : { modo: 'novo', ini: f.ini, de, ate: de });
  }
  function mover(e) {
    const x = agora.current;
    if (!x) return;
    const ate = Math.min(faixaEm(e), x.modo === 'novo' ? n - 1 : n);
    if (ate !== x.ate) guardar({ ...x, ate, andou: true });
  }
  async function soltar(e) {
    mover(e);   // o último ponto conta mesmo sem movimento no caminho
    const x = agora.current;
    if (!x) return;
    agora.current = null;
    const { ini, dur } = arrastado(x, passo);
    if (x.modo === 'novo') await aoMarcar(col, { ini, dur });
    else if (!x.andou) aoAbrir(x.a);
    else await aoMover(x.a, x.modo === 'mover' ? { [c.ini]: new Date(ini).toISOString() } : { [c.dur]: dur });
    setArrasto((atual) => (atual === x ? null : atual));   // já pegaram outro? fica
  }

  const marcando = arrasto && arrastado(arrasto, passo);
  return (
    <section className="box lu-col">
      <div className="cab-box"><h3>{c.titulo}</h3><span className="muted" style={{ fontSize: 12 }}>{dia(f.ini)} {hora(f.ini)} → {dia(f.fim) !== dia(f.ini) && `${dia(f.fim)} `}{hora(f.fim)}</span></div>
      <div className="lu-grade" style={{ height: n * H }}>
        <div className="lu-faixas">{Array.from({ length: n }, (_, i) => {
          const t = f.ini + i * passo * MIN, fora = col === 'show' && periodo && (t < periodo.ini || (periodo.fim && t >= periodo.fim));
          return <div key={t} className={`lu-faixa${new Date(t).getMinutes() === 0 ? ' cheia' : ''}${fora ? ' fora' : ''}`} style={{ height: H }}><span>{hora(t)}</span></div>;
        })}</div>
        <div className="lu-trilha" data-trilha={col} onPointerDown={pegar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={() => guardar(null)}>
          {col === 'show' && periodo && <div className="lu-inicio" style={{ top: y(periodo.ini) }} />}
          {c.troca && trocasDe(blocos).map((t) => (
            <div key={t.ini} className="lu-troca" style={{ top: y(t.ini), height: y(t.fim) - y(t.ini) }} title={`Troca de palco · ${hora(t.ini)}–${hora(t.fim)} (${t.min} min)`}><span>Troca de palco · {t.min} min</span></div>
          ))}
          {blocos.map((b) => {
            const arrastando = arrasto?.andou && arrasto.a?.id === b.a.id;
            return <Bloco key={b.a.id} b={arrastando ? { ...b, ...marcando } : b} col={col} y={y} alturaMin={H} arrastando={arrastando} aoAbrir={aoAbrir} />;
          })}
          {col === 'show' && periodo?.fim && <div className="lu-fim" style={{ top: y(periodo.fim) }}>FIM · {hora(periodo.fim)}</div>}
          {arrasto?.modo === 'novo' && <div className={`lu-sel lu-${col}`} style={{ top: y(marcando.ini), height: (marcando.dur / passo) * H }}>{minutos(marcando.ini, marcando.dur)}</div>}
        </div>
      </div>
    </section>
  );
}

/** aoAbrir(atracao); aoMover(atracao, campos) e aoMarcar(col, { ini, dur }): a grade segura o desenho até terminarem. */
export function Lineup({ evento, atracoes, passo, ...acoes }) {
  const { periodo, ...porColuna } = faixas(evento, atracoes, passo);
  return (
    <div className="art-lineup">
      {!periodo && <div className="msg msg-info">Defina o horário de início e de término do evento em <a href={`editar-evento.html?id=${evento.id}`}>Editar evento</a>: a grade de shows segue esse horário.</div>}
      <div className="lu-colunas">{Object.entries(porColuna).map(([col, faixa]) => <Coluna key={col} col={col} faixa={faixa} periodo={periodo} atracoes={atracoes} passo={passo} {...acoes} />)}</div>
    </div>
  );
}

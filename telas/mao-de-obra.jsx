// Mão de obra do evento ?id=: 5 quadros (fornecedor × dia D-x) com quantas pessoas vão em cada dia, valor unitário e valor final.
// Cada linha é um item da planilha (categoria Staff); os dias ficam em mao_obra_dias (migration 43) e o banco sobe a soma para a planilha.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { pode } from '../app/js/permissoes.js';
import { diasEntre, FECHADO, hoje, lerNumero } from '../app/js/util.js';
import { abrirAba, CaminhoEvento } from './comum/evento.jsx';
import { Cabecalho } from './comum/pecas.jsx';
import { diaDaGrade, lerPessoas, periodo, QUADROS, totais, valorFinal } from './mao-de-obra-regras.js';
import { buscar, banco } from './mao-de-obra-dados.js';
import { Resumo, Quadro } from './mao-de-obra-quadro.jsx';
import { useRolagemJunta, andarNaGrade, useRepetirDias } from './mao-de-obra-grade.js';

// ---------- a tela ----------
function MaoDeObra({ usuario, evento, abas, dados }) {
  const [linhas, setLinhas] = useState(dados.linhas);
  const [responsaveis, setResponsaveis] = useState(dados.responsaveis);
  const [aviso, setAviso] = useState(null);
  const [{ de, ate, duracao }, setPeriodo] = useState(() => periodo(evento, dados.linhas));
  const quadros = useRef(null), atual = useRef(linhas), irPara = useRef(null), focar = useRef(null);
  const { rolar, aoRolar } = useRolagemJunta(quadros);
  const [arrasto, eventosDoArrasto] = useRepetirDias((linhaId, lista) => marcar(linhaId, lista));

  // `atual` acompanha o que já mudou, para as gravações que terminam depois de outra mudança
  const trocar = (novas) => { atual.current = novas; setLinhas(novas); };
  const ler = (linhaId) => atual.current.find((l) => l.id === linhaId);
  const mudarLinha = (linhaId, campos) => trocar(atual.current.map((l) => (l.id === linhaId ? { ...l, ...campos } : l)));
  const erro = (e, texto) => { console.error(e); setAviso(`${texto} ${e?.message || ''}`.trim()); };
  const travada = (l) => FECHADO.has(l.situacao) && !usuario.admin;   // mesma trava das memórias

  function irParaDia(d) {
    const th = quadros.current.querySelector('table.mo thead th:nth-child(2)');
    rolar(Math.max(0, d - de) * (th?.offsetWidth || 36));
  }
  // Abre em hoje, se estiver no período; senão no primeiro dia marcado; sem nada marcado, em D-3
  useLayoutEffect(() => {
    const h = diasEntre(evento.data_evento, hoje()), marcados = linhas.flatMap((l) => [...l.dias.keys()]);
    irParaDia(irPara.current ?? (h >= de && h <= ate ? h : marcados.length ? Math.min(...marcados) : -3));
  }, [de, ate]);
  useEffect(() => {
    if (!focar.current) return;
    quadros.current.querySelector(`tr[data-id="${focar.current}"] ${pode('valores') ? '[data-unit]' : '[data-dia]'}`)?.focus({ preventScroll: true });
    focar.current = null;
  }, [linhas]);
  const mostrarDia = (novo) => { irPara.current = novo.de ?? novo.ate; setPeriodo((p) => ({ ...p, ...novo })); };

  /** Ganhou valor: vira "Estimado" (liberado para negociar), como na planilha. */
  async function estimar(linhaId) {
    const l = ler(linhaId);
    if (l && pode('valores') && l.situacao === 'sem_valor' && valorFinal(l) > 0) mudarLinha(linhaId, await banco.salvar(linhaId, { situacao: 'estimado' }));
  }
  const comDias = (dias, lista) => {
    const novos = new Map(dias);
    for (const x of lista) if (x.pessoas) novos.set(x.dia, x.pessoas); else novos.delete(x.dia);
    return novos;
  };
  /** Mostra na hora e grava; se o banco recusar, só estes dias voltam ao que eram. */
  async function marcar(linhaId, lista) {
    const antes = ler(linhaId).dias;
    mudarLinha(linhaId, { dias: comDias(antes, lista) });
    try {
      await banco.marcar(linhaId, lista);
      if (!antes.size && ler(linhaId)?.dias.size) mudarLinha(linhaId, { frequencia: 1 });   // o banco faz o mesmo no 1º dia marcado
      await estimar(linhaId);
      setAviso(null);
    } catch (e) {
      const l = ler(linhaId);
      if (l) mudarLinha(linhaId, { dias: comDias(l.dias, lista.map((x) => ({ dia: x.dia, pessoas: antes.get(x.dia) || 0 }))) });
      erro(e, 'Não foi possível salvar.');
    }
  }

  const acoes = {
    async mudarDia(l, dia, texto) {
      const pessoas = lerPessoas(texto);
      if (Number.isNaN(pessoas)) setAviso('Use só número inteiro de pessoas (ex.: 7).');
      else if (pessoas !== (l.dias.get(dia) || 0)) await marcar(l.id, [{ dia, pessoas }]);
    },
    async mudarCampo(l, campo, texto) {
      const valor = campo === 'valor_unitario' ? lerNumero(texto) ?? 0 : texto.trim() || null;
      if (campo === 'valor_unitario' && (Number.isNaN(valor) || valor < 0)) { setAviso('Use só números no valor (ex.: 180,00).'); return; }
      if (campo === 'valor_unitario' ? Number(l.valor_unitario) === valor : l.fornecedor_nome === valor) return;
      try {
        mudarLinha(l.id, await banco.salvar(l.id, { [campo]: valor }));
        await estimar(l.id);
        setAviso(null);
      } catch (e) { erro(e, 'Não foi possível salvar.'); }
    },
    /** true quando entrou. */
    async criar(q, nome) {
      try {
        const nova = { ...(await banco.criar(dados.catalogo[q.id], nome)), quadro: q.id, dias: new Map() };
        focar.current = nova.id;
        trocar([...atual.current, nova]);
        setAviso(null);
        return true;
      } catch (e) { erro(e, 'Não foi possível adicionar o fornecedor.'); return false; }
    },
    async tirar(l) {
      const q = QUADROS.find((x) => x.id === l.quadro);
      if (!confirm(`Tirar "${l.fornecedor_nome || 'este fornecedor'}" de ${q.nome}?\n\nO item sai também da Planilha de trabalho (é arquivado, não apagado).`)) return;
      try { await banco.tirar(l.id); trocar(atual.current.filter((x) => x.id !== l.id)); setAviso(null); }
      catch (e) { erro(e, 'Não foi possível tirar o fornecedor.'); }
    },
    async responsavel(q, usuarioId) {
      const antes = responsaveis[q.id];
      const por = (u) => setResponsaveis((r) => ({ ...r, [q.id]: u }));
      por(usuarioId);
      try { await banco.responsavel(q.id, usuarioId); setAviso(null); }
      catch (e) { por(antes); erro(e, 'Não foi possível mudar o responsável.'); }
    },
  };

  const dias = Array.from({ length: ate - de + 1 }, (_, i) => diaDaGrade(evento, de + i, duracao, hoje()));
  const doQuadro = (q) => linhas.filter((l) => l.quadro === q).sort((a, b) => (a.ordem || 1e9) - (b.ordem || 1e9) || a.id - b.id);
  return (
    <>
      <Cabecalho acima={<CaminhoEvento evento={evento} />} titulo={evento.nome} lado={<button type="button" className="btn btn-ghost" onClick={() => window.print()}>Imprimir</button>} />
      {aviso && <div className="msg msg-erro sem-print" role="status">{aviso}</div>}
      <div className="sem-print">{abas}</div>
      {!dados.ligada && <div className="msg msg-info sem-print">A tela Mão de obra está desligada neste evento. Gestão e planejamento ligam em Editar evento.</div>}
      <div className="crono-barra mo-barra">
        <span>Mão de obra do evento: <b id="mo-geral"><Resumo total={totais(linhas)} /></b></span>
        <span className="espaco" />
        <button type="button" className="btn-link sem-print" onClick={() => mostrarDia({ de: de - 1 })}>◀ mostrar dia antes</button>
        <button type="button" className="btn-link sem-print" onClick={() => mostrarDia({ ate: ate + 1 })}>mostrar dia depois ▶</button>
      </div>
      <div className="mo-quadros" ref={quadros} onScrollCapture={aoRolar} onKeyDown={andarNaGrade} {...eventosDoArrasto}>
        {QUADROS.map((q) => <Quadro key={q.id} quadro={q} evento={evento} dias={dias} linhas={doQuadro(q.id)} catalogo={dados.catalogo} equipe={dados.equipe} responsavel={responsaveis[q.id]} travada={travada} arrasto={arrasto} acoes={acoes} />)}
      </div>
      <datalist id="mo-fornecedores">{dados.fornecedores.map((f) => <option key={f.id} value={f.nome} />)}</datalist>
      <div className="regras sem-print">
        <div><b>Digite</b> quantas pessoas vão em cada dia. <span className="so-mouse"><b>Arraste</b> a partir de um número para repetir nos outros dias. Enter desce, setas andam pela grade.</span></div>
        <div>Cada linha é um item da <a href={`planilha.html?id=${evento.id}`}>Planilha de trabalho</a>: a soma dos dias vira a quantidade{pode('valores') && ' e o valor final sobe sozinho'}.</div>
        <div><b>Responsável</b> do quadro recebe, todo dia às 16h, a tarefa de definir o dia seguinte. Sem responsável, ela vai para o Planejamento. Só aparece quem está na equipe do evento.</div>
      </div>
    </>
  );
}

abrirAba('mao_de_obra', {
  titulo: 'Mão de obra',
  Tela: MaoDeObra,
  buscar,
  colunas: 'id, nome, data_evento, data_fim',
  erro: 'Não foi possível carregar a mão de obra. Recarregue a página em instantes.',
});

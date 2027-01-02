// Aba Cronograma do evento: setores × dias (D-x) × períodos, com as fases M/O/D, marcos no alto e atividades que viram tarefa.
import { useState } from 'react';
import { MEMORIAS_CONFIG } from '../app/js/memoria-config.js';
import { diasEntre, hoje, somarDias } from '../app/js/util.js';
import { abrirAba, CaminhoEvento } from './comum/evento.jsx';
import { Aviso, Cabecalho, Escolha } from './comum/pecas.jsx';
import { diasDaGrade, noEvento, PERIODOS, tarefaDaAtividade } from './cronograma-regras.js';
import { buscarTarefas, buscar, banco } from './cronograma-dados.js';
import { useFases } from './cronograma-fases.js';
import { Regras } from './cronograma-grade.jsx';
import { acoesDosSetores, acoesDasLinhas } from './cronograma-acoes.js';
import { Grade } from './cronograma-tabela.jsx';
import { useMemorias } from './cronograma-memorias.js';

// ---------- a tela ----------
function Cronograma({ usuario, evento, abas, dados }) {
  const { itens, equipe, usuarios } = dados;
  const [setores, setSetores] = useState(dados.setores);
  const [linhas, setLinhas] = useState(dados.linhas);
  const [tarefas, setTarefas] = useState(dados.tarefas);
  const [filtro, setFiltro] = useState('');
  const [aviso, setAviso] = useState(null);
  const duracao = evento.data_fim ? Math.max(0, diasEntre(evento.data_evento, evento.data_fim)) : 0;
  const [[de, ate], setDias] = useState(() => diasDaGrade(duracao, [...dados.linhas.flatMap((l) => l.cronograma_marcacoes || []), ...dados.marcos].map((m) => m.dia_relativo).filter((d) => d != null)));
  const gravar = banco(evento.id);

  const nomeDe = (id) => [...usuarios, ...equipe].find((u) => u.id === id)?.nome || '—';
  const tarefaDe = (l) => (l.planilha_item_id ? undefined : tarefaDaAtividade(tarefas, l.id));
  const temMemoria = (l) => !!MEMORIAS_CONFIG[itens.get(l.planilha_item_id)?.tipo_memoria];
  const erro = (e, texto) => { console.error(e); setAviso({ tipo: 'erro', texto: `${texto} ${e?.message || ''}`.trim() }); };
  /** Faz a ação. Deu certo: mostra o texto que ela devolver (ou tira o aviso antigo). */
  async function tentar(agir, falhou = 'Não foi possível concluir.') {
    try { const feito = await agir(); setAviso(feito ? { tipo: 'ok', texto: feito } : null); return true; }
    catch (e) { erro(e, falhou); return false; }
  }

  const [faseEm, eventos] = useFases({
    linhas: dados.linhas, gravar: gravar.marcar, aoSalvar: () => setAviso(null), aoErrar: (e) => erro(e, 'Não foi possível salvar a marcação.'),
    async criarLinha(chave) {
      const [paiId, memoriaId] = chave.split(':').map(Number), pai = linhas.find((l) => l.id === paiId);
      const nova = await gravar.novaLinha({ setor_id: pai.setor_id, planilha_item_id: pai.planilha_item_id, linha_pai_id: pai.id,
        memoria_tipo: itens.get(pai.planilha_item_id).tipo_memoria, memoria_id: memoriaId, ordem: 0 });
      setLinhas((l) => [...l, nova]);
      return nova.id;
    },
  });

  async function atualizarTarefas() {
    try { setTarefas(await buscarTarefas(evento.id)); } catch (e) { erro(e, 'Não foi possível atualizar as tarefas.'); }
  }
  const { memorias, abertas, setAbertas, lerMemoria, tudoAberto, abrirTudo } = useMemorias({ itens, gravar, erro, linhas, temMemoria });
  const setorPadrao = filtro || setores[0]?.id;

  const ctx = { abertas, lerMemoria, setAbertas, tentar, gravar, setores, setSetores, linhas, setLinhas, filtro, setFiltro, setAviso, setorPadrao, dados, equipe, setTarefas, evento, nomeDe, tarefaDe, usuario, usuarios, atualizarTarefas };
  const acoes = { ...acoesDosSetores(ctx), ...acoesDasLinhas(ctx) };

  const hojeNaGrade = diasEntre(evento.data_evento, hoje());
  const dias = Array.from({ length: ate - de + 1 }, (_, i) => de + i).map((d) => ({ d, classe: `${noEvento(d, duracao) ? ' ev' : ''}${d === hojeNaGrade ? ' hoje' : ''}` }));
  const colunas = dias.length * PERIODOS.length;
  const dataDe = (d) => new Date(`${somarDias(evento.data_evento, d)}T12:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
  const visiveis = setores.filter((s) => !filtro || String(s.id) === filtro);

  return (
    <>
      <Cabecalho acima={<CaminhoEvento evento={evento} />} titulo={evento.nome} lado={<>
        <button type="button" className="btn btn-ghost" onClick={() => window.print()}>Imprimir</button>
        <button type="button" className="btn btn-ghost" onClick={acoes.novoSetor}>+ Setor</button>
        <button type="button" className="btn btn-ghost" onClick={acoes.novaAtividade}>+ Atividade</button>
        <button type="button" className="btn btn-primary" onClick={() => acoes.novaEstrutura()}>+ Estrutura</button>
      </>} />
      {aviso && <div className="sem-print"><Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso></div>}
      <div className="sem-print">{abas}</div>
      <div className="crono-barra sem-print">
        <span><i className="sw M" />M · Montagem</span><span><i className="sw O" />O · Operação</span><span><i className="sw D" />D · Desmontagem</span>
        <span className="muted">Cada dia em 3 períodos: manhã · tarde · noite</span>
        <span className="espaco" />
        <label className="muted" htmlFor="f-setor">Mostrar</label>
        <Escolha id="f-setor" valor={filtro} vazio="Todos os setores" opcoes={setores.map((s) => [s.id, s.nome])} aoMudar={setFiltro} />
        <button type="button" className="btn btn-ghost btn-sm" onClick={abrirTudo}>{tudoAberto ? 'Recolher tudo' : 'Expandir tudo'}</button>
      </div>
      <section className="box crono-box"><div className="tw">
        <div className="crono-dias sem-print"><button type="button" className="btn-link" onClick={() => setDias([de - 1, ate])}>◀ mostrar dia antes</button>
          <button type="button" className="btn-link" onClick={() => setDias([de, ate + 1])}>mostrar dia depois ▶</button></div>
        <Grade {...{ eventos, dias, duracao, dataDe, dados, visiveis, colunas, linhas, setores, acoes, itens, temMemoria, abertas, tarefaDe, evento, nomeDe, faseEm, memorias }} />
      </div></section>
      <Regras />
    </>
  );
}

abrirAba('cronograma', { titulo: 'Cronograma', Tela: Cronograma, buscar, erro: 'Não foi possível carregar o cronograma. Recarregue a página em instantes.' });

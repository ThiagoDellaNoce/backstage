// Aba Cronograma do evento: setores × dias (D-x) × períodos, com as fases M/O/D, marcos no alto e atividades que viram tarefa.
import { Fragment, useState } from 'react';
import { janelaAtividade, janelaEditarAtividade, janelaEstrutura, janelaTarefaDaAtividade } from '../app/js/cronograma-janelas.js';
import { MEMORIAS_CONFIG } from '../app/js/memoria-config.js';
import { abrirTarefa } from '../app/js/tarefa-painel.js';
import { diasEntre, hoje, somarDias } from '../app/js/util.js';
import { abrirAba, CaminhoEvento } from './comum/evento.jsx';
import { Aviso, Cabecalho, Escolha } from './comum/pecas.jsx';
import { diasDaGrade, noEvento, PERIODOS, resumoMemoria, rotuloDoDia, tarefaDaAtividade } from './cronograma-regras.js';
import { porOrdem, buscarTarefas, buscar, banco } from './cronograma-dados.js';
import { useFases } from './cronograma-fases.js';
import { porPeriodo, CelulasDaLinha, LinhaMarcos, LinhaTexto, Linha, CabecalhoSetor, Regras } from './cronograma-grade.jsx';

// ---------- a tela ----------
function Cronograma({ usuario, evento, abas, dados }) {
  const { itens, equipe, usuarios } = dados;
  const [setores, setSetores] = useState(dados.setores);
  const [linhas, setLinhas] = useState(dados.linhas);
  const [tarefas, setTarefas] = useState(dados.tarefas);
  const [memorias, setMemorias] = useState(new Map());   // id do item → linhas da memória
  const [abertas, setAbertas] = useState(new Set());     // linhas com a memória aberta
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
  async function lerMemoria(l) {
    const item = itens.get(l.planilha_item_id);
    if (memorias.has(item.id)) return;
    try { const lidas = await gravar.linhasDaMemoria(item); setMemorias((m) => new Map(m).set(item.id, lidas)); }
    catch (e) { erro(e, 'Não foi possível ler a memória.'); }
  }
  const comMemoria = linhas.filter((l) => !l.linha_pai_id && temMemoria(l));
  const [tudoAberto, setTudoAberto] = useState(false);
  function abrirTudo() {
    const fechar = comMemoria.length > 0 && comMemoria.every((l) => abertas.has(l.id));
    setTudoAberto(!fechar);
    setAbertas(fechar ? new Set() : new Set(comMemoria.map((l) => l.id)));
    if (!fechar) comMemoria.forEach(lerMemoria);
  }
  /** Sem setor não dá para pôr nada na grade. */
  function semSetor() {
    if (!setores.length) setAviso({ tipo: 'erro', texto: 'Crie um setor primeiro (“+ Setor”).' });
    return !setores.length;
  }
  const setorPadrao = filtro || setores[0]?.id;

  const acoes = {
    abrir(l) {
      const novas = new Set(abertas);
      if (!novas.delete(l.id)) { novas.add(l.id); lerMemoria(l); }
      setAbertas(novas);
    },
    async novoSetor() {
      const nome = prompt('Nome do novo setor (ex.: Portaria, Palco, VIP):')?.trim();
      if (nome) await tentar(async () => { const s = await gravar.novoSetor(nome, setores.length + 1); setSetores((l) => [...l, s]); }, 'Não foi possível criar o setor.');
    },
    async renomearSetor(s) {
      const nome = prompt('Novo nome do setor:', s.nome)?.trim();
      if (nome && nome !== s.nome) await tentar(async () => { await gravar.renomearSetor(s.id, nome); setSetores((l) => l.map((x) => (x.id === s.id ? { ...x, nome } : x))); });
    },
    moverSetor: (s, passo) => tentar(async () => {
      const nova = setores.filter((x) => x.id !== s.id);
      nova.splice(setores.indexOf(s) + passo, 0, s);
      const ordenados = nova.map((x, i) => ({ ...x, ordem: i + 1 }));
      await gravar.ordenarSetores(ordenados);
      setSetores(ordenados);
    }),
    async apagarSetor(s) {
      const n = linhas.filter((l) => l.setor_id === s.id).length;
      if (!confirm(`Apagar o setor "${s.nome}"?${n ? `\n\nAs ${n} linha(s) dele no cronograma também saem. Nas memórias de cálculo, as linhas desse setor ficam sem setor (não são apagadas).` : ''}`)) return;
      await tentar(async () => {
        await gravar.apagarSetor(s.id);
        setSetores((l) => l.filter((x) => x.id !== s.id));
        setLinhas((l) => l.filter((x) => x.setor_id !== s.id));
        if (filtro === String(s.id)) setFiltro('');
      });
    },
    async novaEstrutura(setorId = setorPadrao) {
      if (semSetor()) return;
      if (!dados.estruturas.length) { setAviso({ tipo: 'erro', texto: 'A planilha ainda não tem estruturas. Adicione itens do catálogo primeiro.' }); return; }
      const v = await janelaEstrutura({ itens: dados.estruturas, setores, setor: setorId });
      if (!v) return;
      const setor_id = Number(v.setor), planilha_item_id = Number(v.item), doSetor = linhas.filter((l) => l.setor_id === setor_id);
      if (doSetor.some((l) => l.planilha_item_id === planilha_item_id && !l.linha_pai_id)) { setAviso({ tipo: 'erro', texto: 'Esse item já está nesse setor.' }); return; }
      await tentar(async () => {
        const nova = await gravar.novaLinha({ setor_id, planilha_item_id, ordem: Math.max(0, ...doSetor.map((l) => l.ordem || 0)) + 1 });
        setLinhas((l) => [...l, nova]);
      }, 'Não foi possível adicionar.');
    },
    async novaAtividade() {
      if (semSetor()) return;
      const v = await janelaAtividade({ setores, setor: setorPadrao, equipe });
      if (!v) return;
      let nova;
      const criou = await tentar(async () => { nova = await gravar.novaLinha({ setor_id: Number(v.setor), titulo: v.titulo, ordem: 999 }); setLinhas((l) => [...l, nova]); }, 'Não foi possível criar a atividade.');
      if (criou) await tentar(async () => {
        await gravar.criarTarefa(nova.id, v.responsavel);
        setTarefas(await buscarTarefas(evento.id));
        return `Atividade criada. Tarefa para ${nomeDe(v.responsavel)}, prazo em 2 dias.`;
      }, 'A atividade foi criada, mas a tarefa não. Use “+ Criar tarefa” na linha.');
    },
    async editarAtividade(l) {
      const t = tarefaDe(l), v = await janelaEditarAtividade(l.titulo || '', t, equipe);
      if (v) await tentar(async () => {
        if (v.titulo !== l.titulo) { await gravar.renomearLinha(l.id, v.titulo); setLinhas((ls) => ls.map((x) => (x.id === l.id ? { ...x, titulo: v.titulo } : x))); }
        if (v.responsavel && v.responsavel !== t.responsavel_id) await gravar.trocarResponsavel(l.id, v.responsavel);
        setTarefas(await buscarTarefas(evento.id));
      }, 'Não foi possível salvar a atividade.');
    },
    async criarTarefa(l) {
      const v = await janelaTarefaDaAtividade(l.titulo, equipe);
      if (v) await tentar(async () => {
        await gravar.criarTarefa(l.id, v.responsavel);
        setTarefas(await buscarTarefas(evento.id));
        return `Tarefa criada para ${nomeDe(v.responsavel)}, prazo em 2 dias.`;
      }, 'Não foi possível criar a tarefa.');
    },
    abrirTarefa: (t) => abrirTarefa(t.id, usuario, { usuarios, aoMudar: atualizarTarefas }),
    async apagarLinha(l) {
      if (!confirm(l.planilha_item_id ? 'Tirar esta linha do cronograma? As marcações dela são apagadas (o item continua na planilha).'
        : `Apagar a atividade “${l.titulo || ''}” do cronograma? As marcações dela são apagadas${tarefaDe(l)?.status === 'aberta' ? ' e a tarefa aberta é cancelada' : ''}.`)) return;
      await tentar(async () => {
        await gravar.apagarLinha(l.id);
        setLinhas((ls) => ls.filter((x) => x.id !== l.id && x.linha_pai_id !== l.id));
        setTarefas((ts) => ts.filter((t) => t.cronograma_linha_id !== l.id));
      });
    },
  };

  const hojeNaGrade = diasEntre(evento.data_evento, hoje());
  const dias = Array.from({ length: ate - de + 1 }, (_, i) => de + i).map((d) => ({ d, classe: `${noEvento(d, duracao) ? ' ev' : ''}${d === hojeNaGrade ? ' hoje' : ''}` }));
  const colunas = dias.length * PERIODOS.length;
  const dataDe = (d) => new Date(`${somarDias(evento.data_evento, d)}T12:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
  const visiveis = setores.filter((s) => !filtro || String(s.id) === filtro);

  /** As linhas da memória de um item, as do setor ou sem setor. A que já está no cronograma usa a linha dela. */
  function linhasDaMemoria(l) {
    const item = itens.get(l.planilha_item_id), memoria = memorias.get(item.id), filhas = linhas.filter((f) => f.linha_pai_id === l.id);
    if (!memoria) return <LinhaTexto colunas={colunas}>Carregando…</LinhaTexto>;
    const daqui = memoria.map((m) => ({ m, filha: filhas.find((f) => f.memoria_id === m.id) })).filter(({ m, filha }) => filha || m.setor_id == null || m.setor_id === l.setor_id);
    if (!daqui.length) return <LinhaTexto colunas={colunas}>A memória não tem linhas para este setor.</LinhaTexto>;
    return daqui.map(({ m, filha }) => {
      const chave = filha?.id ?? `${l.id}:${m.id}`;
      return (
        <tr key={m.id} className="it l2" data-linha={chave}><td className="n"><div className="nn"><div><b>{resumoMemoria(item.tipo_memoria, m)}</b></div></div></td>
          <CelulasDaLinha linha={chave} dias={dias} faseEm={faseEm} /></tr>
      );
    });
  }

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
        <table className="crono" {...eventos}><tbody>
          <tr className="h1"><th className="n" rowSpan="2">Setor / estrutura</th>{dias.map(({ d, classe }) => <th key={d} colSpan="3" className={classe.trim()}>{rotuloDoDia(d, duracao)}<small>{dataDe(d)}</small></th>)}</tr>
          <tr className="h2">{porPeriodo(dias, ({ key, classe, curto }) => <th key={key} className={classe.trim()}>{curto}</th>)}</tr>
          <LinhaMarcos marcos={dados.marcos} dias={dias} />
          {!visiveis.length && <tr><td className="n vazio" colSpan={colunas + 1}>Ainda não há setores. Comece por “+ Setor” (ex.: Portaria, Palco, VIP) e depois “+ Estrutura”.</td></tr>}
          {visiveis.map((s) => {
            const doSetor = linhas.filter((l) => l.setor_id === s.id && !l.linha_pai_id).sort(porOrdem);
            return [
              <CabecalhoSetor key={s.id} setor={s} quantas={doSetor.length} primeiro={s === setores[0]} ultimo={s === setores.at(-1)} colunas={colunas} acoes={acoes} />,
              ...doSetor.flatMap((l) => [
                <Linha key={`l${l.id}`} linha={l} item={itens.get(l.planilha_item_id)} aberta={temMemoria(l) ? abertas.has(l.id) : undefined} tarefa={tarefaDe(l)} eventoId={evento.id} nomeDe={nomeDe} acoes={acoes}>
                  <CelulasDaLinha linha={l.id} dias={dias} faseEm={faseEm} />
                </Linha>,
                abertas.has(l.id) && temMemoria(l) && <Fragment key={`m${l.id}`}>{linhasDaMemoria(l)}</Fragment>,
              ]),
            ];
          })}
        </tbody></table>
      </div></section>
      <Regras />
    </>
  );
}

abrirAba('cronograma', { titulo: 'Cronograma', Tela: Cronograma, buscar, erro: 'Não foi possível carregar o cronograma. Recarregue a página em instantes.' });

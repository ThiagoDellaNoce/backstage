// Aba Cronograma do evento: setores × dias (D-x) × períodos, com as fases M/O/D, marcos no alto e atividades que viram tarefa.
import { Fragment, useEffect, useRef, useState } from 'react';
import { janelaAtividade, janelaEditarAtividade, janelaEstrutura, janelaTarefaDaAtividade } from '../app/js/cronograma-janelas.js';
import { MEMORIAS_CONFIG } from '../app/js/memoria-config.js';
import { supabase } from '../app/js/supabase.js';
import { abrirTarefa } from '../app/js/tarefas-comum.js';
import { dataCurta, diasEntre, hoje, numBr, somarDias } from '../app/js/util.js';
import { abrirAba, CaminhoEvento } from './comum/evento.jsx';
import { Aviso, Cabecalho, Escolha } from './comum/pecas.jsx';
import { plural } from './comum/texto.js';
import { ok } from './comum/tela.jsx';
import { diasDaGrade, faseSeguinte, LETRA, marcosPorPeriodo, noEvento, PERIODOS, resumoMemoria, rotuloDoDia, tarefaDaAtividade } from './cronograma-regras.js';

const LINHA = 'id, setor_id, planilha_item_id, memoria_tipo, memoria_id, linha_pai_id, titulo, ordem';
const chaveDe = (linha, dia, periodo) => `${linha}|${dia}|${periodo}`;
const porOrdem = (a, b) => a.ordem - b.ordem || a.id - b.id;

const buscarTarefas = (eventoId) => supabase.from('tarefas').select('id, cronograma_linha_id, status, responsavel_id, prazo, concluida_em')
  .eq('evento_id', eventoId).not('cronograma_linha_id', 'is', null).neq('status', 'cancelada').order('id').then(ok);

async function buscar({ id }, usuario, ativos) {
  const [setores, linhas, planilha, categorias, marcos, tarefas, equipe, usuarios] = await Promise.all([
    supabase.from('setores').select('id, nome, ordem').eq('evento_id', id).then(ok),
    supabase.from('cronograma_linhas').select(`${LINHA}, cronograma_marcacoes(dia_relativo, periodo, fase)`).eq('evento_id', id).then(ok),
    supabase.from('v_planilha').select('id, item_nome, tipo_memoria, categoria_id, categoria_nome, categoria_ordem, quantidade_final, unidade, fornecedor_nome').eq('evento_id', id).then(ok),
    supabase.from('categorias').select('id, entra_no_cronograma').then(ok),
    supabase.from('v_cronograma_marcos').select('tipo, titulo, dia_relativo, horario').eq('evento_id', id).then(ok),
    buscarTarefas(id),
    supabase.from('evento_equipe').select('usuario_id').eq('evento_id', id).then(ok),
    supabase.from('usuarios').select('id, nome').eq('ativo', true).then(ok),
  ]);
  const entram = new Set(categorias.filter((c) => c.entra_no_cronograma).map((c) => c.id));
  const nome = (u) => usuarios.find((x) => x.id === u)?.nome || '—';
  return {
    setores: setores.sort(porOrdem), linhas, tarefas, usuarios,
    itens: new Map(planilha.map((i) => [i.id, i])),
    estruturas: planilha.filter((i) => entram.has(i.categoria_id)).sort((a, b) => a.categoria_ordem - b.categoria_ordem || a.item_nome.localeCompare(b.item_nome)),
    marcos: marcos.filter((m) => m.tipo !== 'documento' || ativos.includes('documentacao')),
    equipe: equipe.map((e) => ({ id: e.usuario_id, nome: nome(e.usuario_id) })).sort((a, b) => a.nome.localeCompare(b.nome)),
  };
}

const semRepetir = (nome) => (r) => { if (r.error?.code === '23505') throw new Error(`Já existe um setor "${nome}".`); return ok(r); };
const banco = (eventoId) => {
  const tabela = (nome) => supabase.from(nome);
  return {
    /** marcas: [{ linha_id, dia_relativo, periodo, fase }]; sem fase = apagar. */
    async marcar(marcas) {
      const comFase = marcas.filter((m) => m.fase);
      if (comFase.length) ok(await tabela('cronograma_marcacoes').upsert(comFase, { onConflict: 'linha_id,dia_relativo,periodo' }));
      for (const m of marcas.filter((x) => !x.fase)) ok(await tabela('cronograma_marcacoes').delete().eq('linha_id', m.linha_id).eq('dia_relativo', m.dia_relativo).eq('periodo', m.periodo));
    },
    novoSetor: (nome, ordem) => tabela('setores').insert({ evento_id: eventoId, nome, ordem }).select('id, nome, ordem').single().then(semRepetir(nome)),
    renomearSetor: (id, nome) => tabela('setores').update({ nome }).eq('id', id).eq('evento_id', eventoId).then(semRepetir(nome)),
    apagarSetor: (id) => tabela('setores').delete().eq('id', id).eq('evento_id', eventoId).then(ok),
    ordenarSetores: (setores) => Promise.all(setores.map((s) => tabela('setores').update({ ordem: s.ordem }).eq('id', s.id).eq('evento_id', eventoId).then(ok))),
    novaLinha: (campos) => tabela('cronograma_linhas').insert({ evento_id: eventoId, ...campos }).select(LINHA).single().then(ok),
    renomearLinha: (id, titulo) => tabela('cronograma_linhas').update({ titulo }).eq('id', id).eq('evento_id', eventoId).then(ok),
    apagarLinha: (id) => tabela('cronograma_linhas').delete().eq('id', id).eq('evento_id', eventoId).then(ok),
    linhasDaMemoria: (item) => tabela(MEMORIAS_CONFIG[item.tipo_memoria].tabela).select('*').eq('planilha_item_id', item.id).order('ordem').then(ok),
    criarTarefa: (linha, responsavel) => supabase.rpc('fn_atividade_tarefa', { p_linha: linha, p_responsavel: responsavel }).then(ok),
    trocarResponsavel: (linha, responsavel) => supabase.rpc('fn_atividade_responsavel', { p_linha: linha, p_responsavel: responsavel }).then(ok),
  };
};

// ---------- marcar as fases ----------
/**
 * Clique ou arraste na grade. A linha é o data-linha do <tr>: o id no cronograma ou, numa linha da memória que ainda não está lá, 'pai:memória'.
 * A marca aparece na hora; o banco recebe uma de cada vez, na ordem em que foram feitas.
 * @param {Function} criarLinha  async ('pai:memória') => id
 * @returns {[Function, object, Function]} faseEm(linha, dia, período), eventos da tabela
 */
function useFases({ linhas, gravar, criarLinha, aoSalvar, aoErrar }) {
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

// ---------- a grade ----------
/** Os três períodos de cada dia. dias: [{ d, classe }]; children: (dia, código do período) => <td>, com a classe pronta. */
const porPeriodo = (dias, desenhar) => dias.flatMap(({ d, classe }) => PERIODOS.map(([p, curto], i) => desenhar({ d, p, curto, key: `${d}|${p}`, classe: `${classe}${i === 2 ? ' e' : ''}` })));

const CelulasDaLinha = ({ linha, dias, faseEm }) => porPeriodo(dias, ({ d, p, key, classe }) => {
  const letra = LETRA[faseEm(linha, d, p)] || '';
  return <td key={key} className={`c${classe}${letra && ` ${letra}`}`} data-dia={d} data-per={p}>{letra}</td>;
});

function LinhaMarcos({ marcos, dias }) {
  const porCelula = marcosPorPeriodo(marcos);
  return (
    <tr className="marcos">
      <td className="n"><div className="nn"><div><b>Marcos do evento</b><span>vêm de Artístico e Documentação</span></div></div></td>
      {porPeriodo(dias, ({ key, classe }) => { const m = porCelula.get(key); return <td key={key} className={`c${classe}${m ? ' mk' : ''}`} title={m?.texto}>{m?.simbolos}</td>; })}
    </tr>
  );
}

/** Linha sem dias para marcar (carregando, vazio). */
const LinhaTexto = ({ colunas, children }) => <tr className="it l2"><td className="n"><div className="nn"><span className="muted">{children}</span></div></td><td colSpan={colunas} /></tr>;

/** Embaixo do nome da atividade avulsa: a situação da tarefa dela. */
function SituacaoTarefa({ linha, tarefa: t, nomeDe, acoes }) {
  if (!t) return <>atividade avulsa · <button type="button" className="btn-link sem-print" onClick={() => acoes.criarTarefa(linha)}>+ Criar tarefa</button></>;
  const feita = t.status === 'concluida', atrasada = !feita && t.prazo < hoje();
  return (
    <button type="button" className={`btn-link tar-ativ${feita ? ' ok' : ''}${atrasada ? ' atrasada' : ''}`} title="Abrir a tarefa" onClick={() => acoes.abrirTarefa(t)}>
      {feita ? `✓ feita · ${nomeDe(t.responsavel_id)}` : `☐ ${nomeDe(t.responsavel_id)} · até ${dataCurta(t.prazo)}${atrasada ? ' (atrasada)' : ''}`}
    </button>
  );
}

/** item: o da planilha; sem ele é uma atividade avulsa. aberta: undefined quando não há memória para abrir. */
function Linha({ linha: l, item, aberta, tarefa, eventoId, nomeDe, acoes, children }) {
  const comMemoria = aberta !== undefined, feita = tarefa?.status === 'concluida';
  const resumo = item && [Number(item.quantidade_final) > 0 && `${numBr(item.quantidade_final)} ${item.unidade || ''}`.trim(), item.fornecedor_nome].filter(Boolean).join(' · ');
  return (
    <tr className={`it${item ? '' : ' act'}${feita ? ' feita' : ''}`} data-linha={l.id}>
      <td className="n"><div className="nn">
        {comMemoria ? <button type="button" className="ar" aria-expanded={aberta} title="Linhas da memória" onClick={() => acoes.abrir(l)}>{aberta ? '▾' : '▸'}</button> : <span className="ar" />}
        <div>
          <b>{!item ? <button type="button" className="btn-link ativ-nome" title="Editar a atividade" onClick={() => acoes.editarAtividade(l)}>{feita && '✓ '}{l.titulo}</button>
            : comMemoria ? <a href={`memoria.html?id=${eventoId}&tipo=${item.tipo_memoria}&item=${item.id}`}>{item.item_nome}</a> : item.item_nome}</b>
          <span>{item ? resumo : <SituacaoTarefa linha={l} tarefa={tarefa} nomeDe={nomeDe} acoes={acoes} />}</span>
        </div>
        <button type="button" className="x-linha sem-print" data-pode="apagar" title="Tirar do cronograma" aria-label="Tirar do cronograma" onClick={() => acoes.apagarLinha(l)}>×</button>
      </div></td>
      {children}
    </tr>
  );
}

function CabecalhoSetor({ setor: s, quantas, primeiro, ultimo, colunas, acoes }) {
  return (
    <tr className="sec">
      <td className="n"><div className="nn"><b>{s.nome}</b>
        <span className="cnt">{plural(quantas, 'linha', 'linhas')}</span>
        <span className="mv sem-print">
          <button type="button" aria-label="Mover setor para cima" disabled={primeiro} onClick={() => acoes.moverSetor(s, -1)}>↑</button>
          <button type="button" aria-label="Mover setor para baixo" disabled={ultimo} onClick={() => acoes.moverSetor(s, 1)}>↓</button>
          <button type="button" title="Renomear setor" onClick={() => acoes.renomearSetor(s)}>✎</button>
          <button type="button" title="Adicionar estrutura neste setor" onClick={() => acoes.novaEstrutura(s.id)}>+</button>
          <button type="button" data-pode="apagar" title="Apagar setor" onClick={() => acoes.apagarSetor(s)}>×</button>
        </span></div></td>
      <td colSpan={colunas} />
    </tr>
  );
}

const Regras = () => (
  <div className="regras sem-print">
    <div><b>Clique</b> numa célula para marcar: vazio → M → O → D → vazio. <b>Arraste</b> na linha para marcar vários períodos de uma vez.</div>
    <div><b>▸</b> abre as linhas da memória de cálculo do item, cada uma com seus próprios dias.</div>
    <div><b>Só estruturas:</b> itens de Staff ficam fora (vão para a aba Mão de obra). ◆ prazo de documento · ♪ passagem de som · ★ show.</div>
    <div>As marcações guardam o dia relativo (D-x): se a data do evento mudar, o cronograma acompanha.</div>
  </div>
);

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

// Aba "Lista de frete" do evento (?id=; #saida e #retorno abrem a janela direto): o que vai no caminhão, do estoque ou avulso.
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { etapaFrete, ETAPAS_FRETE } from '../app/js/estoque-regras.js';
import { dataPorExtenso, faltam, lerNumero, numBr, quandoFoi } from '../app/js/util.js';
import { abrirAba, CaminhoEvento } from './comum/evento.jsx';
import { Confirmar, Pergunta } from './comum/janela.jsx';
import { Aviso, Cabecalho, Chips, Kpi } from './comum/pecas.jsx';
import { plural } from './comum/texto.js';
import { contar } from './estoque-pecas.jsx';
import { buscarLista, listaDoEvento } from './frete-dados.js';
import { JanelaCopiar, JanelaRetorno, JanelaSaida } from './frete-janelas.jsx';
import { FILTROS, melhorDeposito, ordemDoGrupo, resumoDaLista } from './frete-regras.js';
import { TabelaFrete } from './frete-tabela.jsx';

// ---------- partes ----------
function Subtitulo({ evento: e }) {
  const falta = faltam(e), onde = [e.local, e.cidade].filter(Boolean).join(', ');
  return <>{dataPorExtenso(new Date(`${e.data_evento}T12:00`))}{onde && ` · ${onde}`} · {falta.tag ? <span className={`tag ${falta.tag}`}>{falta.texto}</span> : falta.texto}</>;
}

function Etapas({ etapa }) {
  const atual = ETAPAS_FRETE.findIndex((e) => e.codigo === etapa.codigo);
  const contas = { separando: [etapa.separados, etapa.total], saiu: [etapa.saiu, etapa.estoque], voltou: [etapa.voltou, etapa.estoque] };
  return (
    <ol className="passos frete-etapas" aria-label="Etapas da lista">
      {ETAPAS_FRETE.map(({ codigo, nome }, i) => {
        const [feitos, de] = contas[codigo] || [];
        return <li key={codigo} className={i < atual ? 'feito' : i === atual ? 'on' : ''} aria-current={i === atual ? 'step' : undefined}>{nome}{i <= atual && de > 0 && ` · ${feitos} de ${de}`}</li>;
      })}
    </ol>
  );
}

const Indicadores = ({ dados, etapa, resumo: r }) => (
  <div className="kpis">
    <Kpi titulo="Itens na lista" valor={numBr(dados.linhas.length)} sub={plural(dados.grupos.length, 'grupo', 'grupos')} />
    <Kpi titulo="Do estoque" valor={numBr(r.doEstoque)} sub={contar(r.reservadas, 'peça reservada', 'peças reservadas')} />
    <Kpi titulo="Avulsos" valor={numBr(r.avulsos)} sub="compra · não mexe no estoque" />
    <Kpi titulo="Saíram" valor={`${etapa.saiu} / ${etapa.estoque}`} sub={r.fora ? contar(r.fora, 'peça fora', 'peças fora') : 'itens do estoque'} />
    <Kpi titulo="Voltaram" valor={`${etapa.voltou} / ${etapa.estoque}`} sub="itens do estoque" />
  </div>
);

const ComoFunciona = () => (
  <section className="box frete-ajuda"><h2>Como funciona</h2><ul>
    <li><b>Item do estoque</b> entra reservado no depósito escolhido em “Sai de”. Ao registrar a saída, a reserva vira saída (baixa a reserva).</li>
    <li><b>Item avulso</b> (bebidas, copos, compras) não mexe no estoque: só aparece na imagem e na folha.</li>
    <li><b>Separado</b> é o check do pessoal do depósito enquanto separa. <b>Saiu</b> e <b>Voltou</b> vêm de Registrar saída e Registrar retorno.</li>
    <li>Imagem p/ celular e Imprimir folha A4 usam esta lista, na ordem dos grupos.</li></ul></section>
);

// ---------- tela ----------
function Frete({ usuario, evento, abas, dados: inicial }) {
  const [dados, setDados] = useState(inicial);
  const [filtro, setFiltro] = useState('tudo');
  const [aviso, setAviso] = useState(null);
  const [janela, setJanela] = useState(null);   // { qual, grupo? }
  const campoNovo = useRef(null), alto = useRef(null);
  const lista = listaDoEvento(evento.id);
  const { grupos, linhas, base } = dados;
  const etapa = etapaFrete(linhas), resumo = resumoDaLista(linhas);
  const ativos = base.itens.filter((i) => i.situacao === 'ativo');

  useEffect(() => { if (aviso) alto.current?.scrollIntoView({ block: 'nearest' }); }, [aviso]);
  useEffect(() => {   // vindo de Estoque → Registrar retorno
    const qual = { '#saida': resumo.pendentes && 'saida', '#retorno': resumo.fora && 'retorno' }[location.hash];
    if (!location.hash) return;
    history.replaceState(null, '', location.pathname + location.search);
    if (qual) setJanela({ qual });
  }, []);

  const avisarErro = (texto) => setAviso({ tipo: 'erro', texto });
  /** Grava e busca a lista de novo. Devolve se deu certo. */
  async function gravar(agir, texto) {
    try { await agir?.(); setDados({ ...dados, ...await buscarLista(evento.id) }); setAviso(texto ? { texto } : null); return true; } catch (e) { avisarErro(e.message); return false; }
  }
  const avulso = (nome, quantidade, grupoId) => gravar(() => lista.adicionar({ grupo_id: grupoId, quantidade, nome }, linhas), `${nome} entrou como avulso.`);
  const lerQuantidade = (texto) => { const q = lerNumero(texto); if (q > 0) return q; avisarErro('Quantidade maior que zero.'); return null; };

  const acoes = {
    avisarErro,
    mudar(linha, campos) {
      if (!('quantidade' in campos)) return gravar(() => lista.atualizar(linha.id, campos));
      const quantidade = lerQuantidade(campos.quantidade);
      return quantidade && gravar(() => lista.atualizar(linha.id, { quantidade }));
    },
    apagar: (linha) => gravar(() => lista.apagar(linha.id), `${linha.item_nome} saiu da lista.`),
    adicionar(texto, qtd, grupoId) {
      const quantidade = lerQuantidade(qtd);
      if (!quantidade) return false;
      const item = ativos.find((i) => i.nome.toLowerCase() === texto.toLowerCase());
      if (!item) return avulso(texto, quantidade, grupoId);
      return gravar(() => lista.adicionar({ grupo_id: grupoId, quantidade, estoque_item_id: item.id, deposito_id: melhorDeposito(base, item.id) }, linhas), `${item.nome} reservado.`);
    },
    ordenar(ids, grupoId) {
      const mudancas = ordemDoGrupo(ids, grupoId, linhas);
      setDados({ ...dados, linhas: linhas.map((l) => ({ ...l, ...mudancas.find((m) => m.id === l.id) })) });   // já mostra no lugar novo
      return gravar(() => lista.reordenar(mudancas));
    },
    moverGrupo: (grupo, vizinho, passo) => gravar(() => lista.trocarGrupos(grupo, vizinho, passo)),
    renomearGrupo: (grupo) => setJanela({ qual: 'renomear', grupo }),
    apagarGrupo: (grupo) => setJanela({ qual: 'apagarGrupo', grupo }),
  };
  async function abrirImagem() {
    const { janelaImagem } = await import('../app/js/frete-imagem.js');
    await janelaImagem({ dados: { ...dados, evento }, acoes: lista });
    await gravar();
  }

  const fechar = { aoFechar: () => setJanela(null) }, daLista = { ...fechar, evento, dados, usuario, aoRegistrar: (texto) => gravar(null, texto) };
  const janelas = {
    saida: () => <JanelaSaida {...daLista} />,
    retorno: () => <JanelaRetorno {...daLista} />,
    copiar: () => <JanelaCopiar {...fechar} lista={lista} grupos={grupos} aoCopiar={(texto) => gravar(null, texto)} />,
    avulso: () => <Pergunta {...fechar} titulo="Item avulso" rotulo="Nome (bebida, copo, compra…)" aoResponder={(nome) => avulso(nome, 1, null)} />,
    novoGrupo: () => <Pergunta {...fechar} titulo="Novo grupo" rotulo="Nome do grupo" exemplo="Ex.: Estrutura e equipamentos" aoResponder={(nome) => gravar(() => lista.criarGrupo(nome, grupos), 'Grupo criado.')} />,
    renomear: ({ grupo }) => <Pergunta {...fechar} titulo="Renomear grupo" rotulo="Nome do grupo" valor={grupo.nome} aoResponder={(nome) => gravar(() => lista.renomearGrupo(grupo.id, nome))} />,
    apagarGrupo: ({ grupo }) => <Confirmar {...fechar} titulo="Apagar grupo" botao="Apagar grupo" aoConfirmar={() => gravar(() => lista.apagarGrupo(grupo.id), 'Grupo apagado.')}>
      Apagar o grupo <b>{grupo.nome}</b>? Os itens dele continuam na lista, sem grupo.</Confirmar>,
  };
  const botao = (texto, aoClicar) => <button type="button" className="btn btn-ghost btn-sm" onClick={aoClicar}>{texto}</button>;
  return (
    <>
      <Cabecalho titulo="Lista de frete" acima={<CaminhoEvento evento={evento} />} lado={<>
        <button type="button" className="btn btn-ghost" disabled={!linhas.length} onClick={abrirImagem}>Imagem p/ celular</button>
        <a className="btn btn-ghost" href={`frete-folha.html?id=${evento.id}`} target="_blank" rel="noopener">Imprimir folha A4</a>
        <button type="button" className="btn btn-ghost" disabled={!resumo.fora} title={resumo.fora ? undefined : 'Nada fora agora'} onClick={() => setJanela({ qual: 'retorno' })}>Registrar retorno</button>
        <button type="button" className="btn btn-primary" disabled={!resumo.pendentes} title={resumo.pendentes ? undefined : 'Nada do estoque para sair'} onClick={() => setJanela({ qual: 'saida' })}>Registrar saída</button>
      </>}><Subtitulo evento={evento} /></Cabecalho>
      {aviso && <div ref={alto}><Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso></div>}
      {!dados.ligada && <div className="msg msg-info">A tela Lista de frete está desligada no checklist deste evento: a lista continua aqui e reserva o material. Para ligar, use “Editar evento”.</div>}
      {abas}
      <Etapas etapa={etapa} />
      <div className="muted frete-ultima">{resumo.ultima ? `Última alteração: ${dados.usuarios.get(resumo.ultima.alterado_por) || '—'} · ${quandoFoi(resumo.ultima.alterado_em)}` : 'Lista vazia: adicione itens do estoque ou avulsos.'}</div>
      <Indicadores dados={dados} etapa={etapa} resumo={resumo} />
      <div className="frete-barra">
        <div className="frete-botoes">
          {botao('+ Do estoque', () => { flushSync(() => setFiltro('tudo')); campoNovo.current.focus(); campoNovo.current.scrollIntoView({ block: 'center' }); })}
          {botao('+ Item avulso', () => setJanela({ qual: 'avulso' }))}
          {botao('+ Grupo', () => setJanela({ qual: 'novoGrupo' }))}
          {botao('Copiar de outro evento', () => setJanela({ qual: 'copiar' }))}
        </div>
        <Chips rotulo="Mostrar" valor={filtro} opcoes={Object.entries(FILTROS).map(([k, f]) => [k, f.nome])} aoEscolher={setFiltro} />
      </div>
      <section className="box"><TabelaFrete dados={dados} filtro={filtro} acoes={acoes} campoNovo={campoNovo} /></section>
      <datalist id="frete-estq">{ativos.map((i) => <option key={i.id} value={i.nome}>{`${numBr(base.saldo.get(i.id)?.disponivel || 0)} disponível`}</option>)}</datalist>
      <ComoFunciona />
      {janela && janelas[janela.qual](janela)}
    </>
  );
}

abrirAba('frete', {
  titulo: 'Lista de frete',
  colunas: 'id, nome, data_evento, data_fim, hora_inicio, hora_fim, local, cidade, status',
  Tela: Frete,
  buscar: async (evento, usuario, ativos) => ({ ...await buscarLista(evento.id), ligada: ativos.includes('frete') }),
  erro: 'Não foi possível carregar a lista de frete. Recarregue a página em instantes.',
});

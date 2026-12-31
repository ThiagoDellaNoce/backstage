// Aba Artístico do evento: atrações e, da escolhida, custos (itens da planilha), hospedagem, roomlist e transporte. Também a Lineup.
import { useEffect, useState } from 'react';
import { pode } from '../app/js/permissoes.js';
import { supabase } from '../app/js/supabase.js';
import { brl, numBr, SITUACAO } from '../app/js/util.js';
import { janelaAtracao, janelaCusto, janelaHospedagem, janelaImportarRoomlist, janelaNaGrade, janelaTrecho } from './artistico-janelas.js';
import { arquivoRoomlist, atracoesEmOrdem, camposDaAtracao, camposDoCusto, camposDoTrecho, chegada, daAtracao, dataHoraBr, diaMes, erroNaAtracao, horaBr, lerRoomlist, naoNecessario, noites, quando, soma, TIPO_ATRACAO, totalDo, travado, TRECHO, trocarNecessario, vaiJunto, VEICULO } from './artistico-regras.js';
import { abrirAba, CaminhoEvento } from './comum/evento.jsx';
import { Aviso, Cabecalho, Chips, comoBotao, Escolha, Kpi, Vazio } from './comum/pecas.jsx';
import { ok } from './comum/tela.jsx';
import { plural } from './comum/texto.js';
import { Lineup } from './lineup.jsx';
import { COLUNAS as COLUNAS_LINEUP, lineupParaExcel, PASSOS } from './lineup-regras.js';
import { Roomlist } from './roomlist.jsx';

const ITEM = 'id, atracao_id, catalogo_item_id, artistico, item_nome, descritivo, fornecedor_nome, fornecedor_id, responsavel_id, unidade, quantidade, quantidade_final, frequencia, valor_unitario, valor_total, situacao, ordem';
const HOTEL = 'id, nome, cidade, endereco, contato, ativo';

async function buscar({ id }, usuario, ativos) {
  const [atracoes, hoteis, fornecedores, custos, usuarios] = await Promise.all([
    supabase.from('atracoes').select('*').eq('evento_id', id).then(ok),
    supabase.from('hoteis').select(HOTEL).order('nome').then(ok),
    supabase.from('fornecedores').select('id, nome').eq('ativo', true).order('nome').then(ok),
    supabase.from('v_planilha').select(ITEM).eq('evento_id', id).not('atracao_id', 'is', null).then(ok),
    supabase.from('usuarios').select('id, nome').then(ok),
  ]);
  /** Linhas de uma tabela ligadas às de cima; sem nenhuma em cima, nem pergunta. */
  const ligadas = (tabela, coluna, acima) => (acima.length ? supabase.from(tabela).select('*').in(coluna, acima.map((x) => x.id)).then(ok) : []);
  const [hospedagens, transportes] = await Promise.all([ligadas('hospedagens', 'atracao_id', atracoes), ligadas('transportes', 'atracao_id', atracoes)]);
  return { atracoes, hoteis, fornecedores, custos, usuarios, hospedagens, transportes, roomlist: await ligadas('roomlist', 'hospedagem_id', hospedagens), ligada: ativos.includes('artistico') };
}

const banco = {
  criar: async (tabela, campos, colunas = '*') => ok(await supabase.from(tabela).insert(campos).select(colunas).single()),
  criarVarios: async (tabela, linhas) => ok(await supabase.from(tabela).insert(linhas).select('*')),
  salvar: async (tabela, id, campos) => ok(await supabase.from(tabela).update(campos).eq('id', id).select('*').single()),
  apagar: async (tabela, id) => ok(await supabase.from(tabela).delete().eq('id', id)),
  itensDa: async (atracaoId) => ok(await supabase.from('v_planilha').select(ITEM).eq('atracao_id', atracaoId)),
  /** Grava na planilha e lê de volta com as contas feitas. */
  async salvarItem(id, campos) {
    ok(await supabase.from('planilha_itens').update(campos).eq('id', id));
    return ok(await supabase.from('v_planilha').select(ITEM).eq('id', id).single());
  },
};

function baixar({ nome, texto }) {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' })), download: nome });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** Escolha que fica guardada neste navegador. */
function useGuardado(chave, inicial) {
  const [valor, setValor] = useState(() => localStorage.getItem(chave) ?? inicial);
  return [valor, (v) => { localStorage.setItem(chave, v); setValor(v); }];
}

const Miudo = ({ children }) => <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>{children}</div>;
const BotaoMais = ({ children, aoClicar }) => <button type="button" className="btn btn-ghost btn-sm" onClick={aoClicar}>{children}</button>;

/** Caixa com título e tabela. colunas: [nome, é número?]; vazio: texto quando não há linhas. */
const Quadro = ({ titulo, lado, colunas, vazio, classe = 'art-tab', depois, pe, children }) => (
  <section className="box">
    <div className="cab-box"><h3>{titulo}</h3>{lado}</div>
    {children.length ? <><div className="tw"><table className={classe}>
      <thead><tr>{colunas.map(([nome, num], i) => <th key={i} className={num ? 'num' : undefined}>{nome}</th>)}</tr></thead>
      <tbody>{children}</tbody>{pe}</table></div>{depois}</> : <Vazio>{vazio}</Vazio>}
  </section>
);
/** Linha de tabela que age como botão. */
const linhaBotao = (aoAgir) => ({ ...comoBotao(aoAgir), role: undefined });

function Indicadores({ dados: d }) {
  const caches = soma(d.custos.filter((c) => c.artistico === 'cache'));
  return (
    <div className="kpis sem-print">
      <Kpi titulo="Atrações" valor={d.atracoes.length} />
      {pode('valores') && <Kpi titulo="Custo do artístico" valor={brl.format(soma(d.custos))} sub={caches > 0 && <span style={{ fontSize: 12 }}>cachês {brl.format(caches)}</span>} />}
      <Kpi titulo="Hóspedes na roomlist" valor={d.roomlist.length} />
      <Kpi titulo="Trechos de transporte" valor={d.transportes.length} />
    </div>
  );
}

const CartaoAtracao = ({ atracao: a, escolhida, aoEscolher }) => (
  <button type="button" className={`at${escolhida ? ' on' : ''}`} aria-current={escolhida || undefined} onClick={aoEscolher}>
    <b>{a.nome}</b>{a.tipo !== 'artistico' && <> <span className="tag">{TIPO_ATRACAO[a.tipo]}</span></>}
    <span className="muted">{a.show_em ? `Show ${dataHoraBr(a.show_em)}` : 'Show sem horário'}{a.passagem_som_em && ` · passagem ${horaBr(a.passagem_som_em)}`}</span>
  </button>
);

const Horario = ({ rotulo, em, min, dataEvento }) => <div><span className="muted">{rotulo}</span><b>{quando(em, dataEvento)}{min ? ` · ${min} min` : ''}</b></div>;

const FichaAtracao = ({ atracao: a, dataEvento, aoEditar }) => (
  <section className="box art-cab">
    <div><h2>{a.nome} <span className="tag">{TIPO_ATRACAO[a.tipo]}</span></h2>
      <div className="muted">Contato produção: {a.contato_producao || '—'}{a.telefone_producao && ` · ${a.telefone_producao}`}</div></div>
    <div className="art-horas">
      <Horario rotulo="♪ Passagem de som" em={a.passagem_som_em} min={a.passagem_som_min} dataEvento={dataEvento} />
      <Horario rotulo="★ Show" em={a.show_em} min={a.duracao_min} dataEvento={dataEvento} />
      <BotaoMais aoClicar={aoEditar}>✎ Editar</BotaoMais>
    </div>
  </section>
);

function Situacao({ custo: c, admin, aoAprovar }) {
  const [indo, setIndo] = useState(false);
  if (naoNecessario(c)) return <span className="muted">—</span>;
  if (c.situacao !== 'orcado') return <span className={`selo-sit sit-${c.situacao}`}>{SITUACAO[c.situacao]?.nome || c.situacao}</span>;
  if (!admin) return <span className="selo-sit sit-orcado" title="Esperando aprovação do gestor/planejamento">Aguardando aprovação</span>;
  return <button type="button" className="selo-sit sit-orcado btn-aprovar" title="Aprovar o valor negociado" disabled={indo}
    onClick={async (e) => { e.stopPropagation(); setIndo(true); await aoAprovar(c); setIndo(false); }}>✓ Aprovar</button>;
}

function Custos({ eventoId, custos, usuarios, admin, acoes }) {
  const veValores = pode('valores');
  const item = custos.find((c) => !naoNecessario(c)) ?? custos[0];
  const responsavel = usuarios.find((u) => u.id === item?.responsavel_id)?.nome;
  return (
    <Quadro titulo={`${veValores ? 'Custos' : 'Itens'} do artista`} classe="art-tab art-custos" vazio="Os itens de custo ainda não foram criados para esta atração."
      lado={<a className="muted" style={{ fontSize: 12 }} href={`planilha.html?id=${eventoId}`}>Na Planilha de trabalho (categoria Artístico) ↗</a>}
      colunas={[['Item'], ['Necessário?'], ['Fornecedor'], ['Qtd', true], ['Diárias', true], ...(veValores ? [['Unitário', true], ['Total', true]] : []), ['Situação']]}
      pe={veValores && <tfoot><tr><td colSpan={6}>Total (sem os não necessários)</td><td className="num"><b>{brl.format(soma(custos))}</b></td><td /></tr></tfoot>}
      depois={<Miudo>Tarefas destes itens: {responsavel ? <><b>{responsavel}</b> (produtor de logística)</> : <><b>Planejamento</b> (o evento não tem produtor de logística na equipe)</>}.
        {veValores && ' Os valores andam junto com a planilha e as tarefas (Negociar → Aprovar → Contratar → Pagamento).'}</Miudo>}>
      {custos.map((c) => {
        const nao = naoNecessario(c);
        const linha = nao ? { className: 'nao-nec' } : veValores ? { className: 'clicavel', title: 'Editar valores', ...linhaBotao(() => acoes.editarCusto(c)) } : {};
        return (
          <tr key={c.id} {...linha}>
            <td><b>{c.item_nome}</b></td>
            <td><button type="button" className={`nec${nao ? '' : ' on'}`} aria-pressed={!nao} title={nao ? 'Marcar como necessário' : 'Marcar como não necessário (fica Cancelado na planilha)'}
              onClick={(e) => { e.stopPropagation(); acoes.trocarNecessario(c); }}>{nao ? 'Não necessário' : '✓ Necessário'}</button></td>
            <td>{c.fornecedor_nome || '—'}</td>
            <td className="num">{!nao && <>{numBr(c.quantidade_final)} <span className="muted">{c.unidade}</span></>}</td>
            <td className="num">{!nao && numBr(c.frequencia)}</td>
            {veValores && <><td className="num">{!nao && Number(c.valor_unitario) ? brl.format(c.valor_unitario) : ''}</td><td className="num"><b>{!nao && brl.format(totalDo(c))}</b></td></>}
            <td><Situacao custo={c} admin={admin} aoAprovar={acoes.aprovar} /></td>
          </tr>
        );
      })}
    </Quadro>
  );
}

const Hospedagens = ({ hospedagens, hotel, hospedesDe, escolhida, aoEscolher, aoEditar }) => (
  <Quadro titulo="Hospedagem" lado={<BotaoMais aoClicar={() => aoEditar()}>+ Hotel</BotaoMais>} vazio="Nenhuma hospedagem. Use “+ Hotel”."
    colunas={[['Hotel'], ['Quem'], ['Check-in / out'], ['Hóspedes', true], ['']]}>
    {hospedagens.map((h) => (
      <tr key={h.id} className={`clicavel${h === escolhida ? ' sel' : ''}`} title="Ver a roomlist" {...linhaBotao(() => aoEscolher(h.id))}>
        <td><b>{hotel(h)}</b>{h.observacao && <div className="muted">{h.observacao}</div>}</td><td>{h.quem || '—'}</td>
        <td>{diaMes(h.checkin) || '—'} – {diaMes(h.checkout) || '—'}{noites(h) != null && <> <span className="muted">· {plural(noites(h), 'noite', 'noites')}</span></>}</td>
        <td className="num">{hospedesDe(h).length}</td>
        <td className="dir"><button type="button" className="btn btn-ghost btn-sm" title="Editar hospedagem" onClick={(e) => { e.stopPropagation(); aoEditar(h); }}>✎</button></td>
      </tr>
    ))}
  </Quadro>
);

const Transportes = ({ transportes, fornecedor, aoEditar }) => (
  <Quadro titulo="Transporte" lado={<BotaoMais aoClicar={() => aoEditar()}>+ Trecho</BotaoMais>}
    vazio="Nenhum trecho. Chegada na cidade, ida e volta da passagem de som, ida e volta do show, saída da cidade."
    colunas={[['Trecho'], ['Veículo'], ['Saída'], ['Chegada'], ['Origem → destino'], ['Pax', true], ['Fornecedor / motorista (ou voo)']]}>
    {transportes.map((t) => (
      <tr key={t.id} className="clicavel" title="Editar" {...linhaBotao(() => aoEditar(t))}>
        <td>{TRECHO[t.trecho]}</td><td>{VEICULO[t.veiculo]}</td><td>{dataHoraBr(t.saida_em)}</td><td>{chegada(t)}</td><td>{t.origem || '?'} → {t.destino || '?'}</td>
        <td className="num">{t.passageiros ?? '—'}</td><td>{[fornecedor(t), t.motorista, t.voo_localizador && `Voo ${t.voo_localizador}`].filter(Boolean).join(' · ') || '—'}</td>
      </tr>
    ))}
  </Quadro>
);

function Artistico({ usuario, evento, abas, dados }) {
  const [d, setD] = useState(dados);
  const [atId, setAtId] = useState(() => Number(new URLSearchParams(location.search).get('at')));
  const [hospId, setHospId] = useState(null);
  const [ver, setVer] = useGuardado('backstage-artistico-ver', 'atracoes');
  const [passoEscolhido, setPasso] = useGuardado('backstage-lineup-passo', 10);
  const [aviso, setAviso] = useState(null);

  const admin = usuario.admin, passo = Number(passoEscolhido), naLineup = ver === 'lineup';
  const lista = atracoesEmOrdem(d.atracoes);
  const a = lista.find((x) => x.id === atId) ?? lista[0];
  const dela = daAtracao(d, a?.id);
  const hosp = dela.hospedagens.find((h) => h.id === hospId) ?? dela.hospedagens[0];
  const nomeHotel = (h) => d.hoteis.find((x) => x.id === h.hotel_id)?.nome || 'Hotel';
  const hospedesDe = (h) => d.roomlist.filter((r) => r.hospedagem_id === h.id).sort((x, y) => x.id - y.id);

  useEffect(() => {   // o endereço guarda a atração aberta
    if (naLineup) return;
    const url = new URL(location.href);
    if (a) url.searchParams.set('at', a.id); else url.searchParams.delete('at');
    history.replaceState(null, '', url);
  }, [naLineup, a?.id]);

  // ---------- o que está na tela ----------
  const incluir = (tabela, ...linhas) => setD((x) => ({ ...x, [tabela]: [...x[tabela], ...linhas] }));
  const trocar = (tabela, linha) => setD((x) => ({ ...x, [tabela]: x[tabela].map((l) => (l.id === linha.id ? { ...l, ...linha } : l)) }));
  const tirar = (tabela, sai) => setD((x) => ({ ...x, [tabela]: x[tabela].filter((l) => !sai(l)) }));

  const recusar = (texto) => { setAviso({ tipo: 'erro', texto }); };
  /** Faz a ação e mostra o texto que ela devolve, se devolver. false se deu erro (que vai para o aviso do topo). */
  async function tentar(agir, falhou) {
    try { const texto = await agir(); if (texto) setAviso({ texto }); return true; }
    catch (e) { console.error(e); recusar(`${falhou} ${e?.message || ''}`.trim()); return false; }
  }

  // ---------- atrações ----------
  async function criarAtracao(campos) {
    const nova = await banco.criar('atracoes', { evento_id: evento.id, ordem: d.atracoes.length, ...campos });
    const itens = await banco.itensDa(nova.id).catch(() => []);   // o banco cria os 6 itens na planilha
    incluir('atracoes', nova); incluir('custos', ...itens);
    return nova;
  }
  const salvarHorario = (x, campos) => tentar(async () => { trocar('atracoes', await banco.salvar('atracoes', x.id, campos)); return `${x.nome}: horário salvo.`; }, 'Não foi possível salvar o horário.');

  async function novaAtracao() {
    const r = await janelaAtracao();
    if (!r) return;
    if (erroNaAtracao(r)) return recusar(erroNaAtracao(r));
    await tentar(async () => {
      const nova = await criarAtracao(camposDaAtracao(r));
      setAtId(nova.id);
      return `${nova.nome} adicionada. Os custos (hotel, van, ônibus, aérea, cachê e alimentação) já estão na planilha.`;
    }, 'Não foi possível adicionar a atração.');
  }
  async function editarAtracao(x) {
    const r = await janelaAtracao(x);
    if (r === 'apagar') return apagarAtracao(x);
    if (!r) return;
    if (erroNaAtracao(r)) return recusar(erroNaAtracao(r));
    await tentar(async () => { trocar('atracoes', await banco.salvar('atracoes', x.id, camposDaAtracao(r))); return `${r.nome} salva.`; }, 'Não foi possível salvar a atração.');
  }
  async function apagarAtracao(x) {
    const dele = daAtracao(d, x.id), junto = vaiJunto(dele);
    if (!confirm(`Apagar ${x.nome}?${junto && `\nVai junto: ${junto}.`}\nNão dá para desfazer.`)) return;
    await tentar(async () => {
      await banco.apagar('atracoes', x.id);
      const daqui = (l) => l.atracao_id === x.id, hospedagens = new Set(dele.hospedagens.map((h) => h.id));
      tirar('roomlist', (l) => hospedagens.has(l.hospedagem_id));
      for (const tabela of ['custos', 'transportes', 'hospedagens']) tirar(tabela, daqui);
      tirar('atracoes', (l) => l.id === x.id);
      return `${x.nome} apagada.`;
    }, 'Não foi possível apagar a atração.');
  }

  /** Marcou um horário na grade: escolhe quem toca (ou passa o som) nele. */
  async function marcarNaGrade(col, { ini, dur }) {
    const r = await janelaNaGrade(col, { ini, dur }, lista);
    if (!r) return;
    const c = COLUNAS_LINEUP[col], campos = { [c.ini]: new Date(ini).toISOString(), [c.dur]: dur };
    if (r.at !== '__nova') return salvarHorario(d.atracoes.find((x) => x.id === Number(r.at)), campos);
    await tentar(async () => `${(await criarAtracao({ nome: r.nome, ...campos })).nome} adicionada na grade.`, 'Não foi possível salvar o horário.');
  }
  const copiarLineup = () => tentar(async () => { await navigator.clipboard.writeText(lineupParaExcel(evento, d.atracoes, passo)); return 'Lineup copiada: é só colar no Excel.'; }, 'Não foi possível copiar.');

  // ---------- custos ----------
  const salvarCusto = (c, campos, feito) => tentar(async () => { trocar('custos', await banco.salvarItem(c.id, campos)); return feito; }, `Não foi possível salvar ${c.item_nome}.`);
  const custos = {
    aprovar: (c) => salvarCusto(c, { situacao: 'aprovado' }, `${c.item_nome} aprovado: ${brl.format(Number(c.valor_total) || 0)}.`),
    trocarNecessario(c) {
      if (travado(c, admin)) return recusar(`${c.item_nome} já foi aprovado: só gestor e planejamento podem marcar como não necessário.`);
      return salvarCusto(c, { situacao: trocarNecessario(c, pode('valores')) }, naoNecessario(c) ? `${c.item_nome}: necessário de novo.` : `${c.item_nome}: não necessário (Cancelado na planilha).`);
    },
    async editarCusto(c) {
      if (travado(c, admin)) return recusar(`${c.item_nome} já foi aprovado: só gestor e planejamento alteram o valor.`);
      const r = await janelaCusto(c, { admin, fornecedores: d.fornecedores.map((f) => f.nome) });
      if (!r) return;
      if (r.frequencia != null && !(r.frequencia > 0)) return recusar('Diárias precisa ser maior que zero.');
      await salvarCusto(c, camposDoCusto(c, r), `${c.item_nome} salvo.`);
    },
  };

  // ---------- hospedagem ----------
  async function editarHospedagem(h) {
    const hoteis = d.hoteis.filter((x) => x.ativo !== false || x.id === h?.hotel_id);
    if (!hoteis.length && !admin) return recusar('Nenhum hotel cadastrado. Peça ao gestor ou ao planejamento para cadastrar o hotel.');
    const r = await janelaHospedagem(h, { evento, hoteis, criaHotel: admin, quem: dela.hospedagens.length ? 'Equipe' : 'Artista' });
    if (!r) return;
    if (r === 'apagar') {
      const n = hospedesDe(h).length;
      if (n && !confirm(`Apagar esta hospedagem e os ${n} hóspedes da roomlist?`)) return;
      await tentar(async () => {
        await banco.apagar('hospedagens', h.id);
        tirar('hospedagens', (x) => x.id === h.id); tirar('roomlist', (x) => x.hospedagem_id === h.id);
        return 'Hospedagem apagada.';
      }, 'Não foi possível apagar a hospedagem.');
      return;
    }
    if (r.checkin && r.checkout && r.checkout < r.checkin) return recusar('O check-out não pode ser antes do check-in.');
    await tentar(async () => {
      const { novo_nome: nome, novo_cidade: cidade, hotel_id: escolhido, ...campos } = r;
      let hotel_id = Number(escolhido);
      if (escolhido === '__novo') {
        const novo = await banco.criar('hoteis', { empresa_id: usuario.empresa_id, nome, cidade }, HOTEL);
        setD((x) => ({ ...x, hoteis: [...x.hoteis, novo].sort((p, q) => p.nome.localeCompare(q.nome)) }));
        hotel_id = novo.id;
      }
      if (h) trocar('hospedagens', await banco.salvar('hospedagens', h.id, { hotel_id, ...campos }));
      else {
        const nova = await banco.criar('hospedagens', { atracao_id: a.id, hotel_id, ...campos });
        incluir('hospedagens', nova); setHospId(nova.id);
      }
      return 'Hospedagem salva.';
    }, 'Não foi possível salvar a hospedagem.');
  }

  const roomlist = {
    async criar(campos) {
      let id;
      await tentar(async () => {
        const limpos = Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, v || null]));
        const r = await banco.criar('roomlist', { hospedagem_id: hosp.id, ...limpos });
        incluir('roomlist', r); id = r.id;
      }, 'Não foi possível incluir o hóspede.');
      return id;
    },
    salvar(r, campos) {
      if ('hospede' in campos && !campos.hospede) return recusar('O hóspede precisa de nome. Para tirar da lista, use o ×.');
      return tentar(async () => { trocar('roomlist', await banco.salvar('roomlist', r.id, campos)); }, 'Não foi possível salvar.');
    },
    tirar: (r) => tentar(async () => { await banco.apagar('roomlist', r.id); tirar('roomlist', (x) => x.id === r.id); return `${r.hospede} saiu da roomlist.`; }, 'Não foi possível tirar o hóspede.'),
    pedirLista: janelaImportarRoomlist,
    async importar(texto) {
      const linhas = lerRoomlist(texto), semTipo = linhas.filter((l) => !l.tipo_quarto).length;
      if (!linhas.length) return false;
      return tentar(async () => {
        const novos = await banco.criarVarios('roomlist', linhas.map((l) => ({ hospedagem_id: hosp.id, ...l })));
        incluir('roomlist', ...novos);
        return `${plural(novos.length, 'hóspede importado', 'hóspedes importados')}.${semTipo ? ` ${semTipo} sem tipo de quarto reconhecido: confira.` : ''}`;
      }, 'Não foi possível importar a roomlist.');
    },
    exportar: () => baixar(arquivoRoomlist({ evento: evento.nome, atracao: a.nome, hotel: nomeHotel(hosp), hospedagem: hosp, hospedes: hospedesDe(hosp) })),
  };

  // ---------- transporte ----------
  async function editarTrecho(t) {
    const r = await janelaTrecho(t, { transportes: dela.transportes, fornecedores: d.fornecedores.map((f) => [f.id, f.nome]) });
    if (!r) return;
    if (r === 'apagar') return tentar(async () => { await banco.apagar('transportes', t.id); tirar('transportes', (x) => x.id === t.id); return 'Trecho apagado.'; }, 'Não foi possível apagar o trecho.');
    if (r.saida_em && r.chegada_em && r.chegada_em < r.saida_em) return recusar('A chegada não pode ser antes da saída.');
    await tentar(async () => {
      if (t) trocar('transportes', await banco.salvar('transportes', t.id, camposDoTrecho(r)));
      else incluir('transportes', await banco.criar('transportes', { atracao_id: a.id, ...camposDoTrecho(r) }));
      return `${TRECHO[r.trecho]} salvo.`;
    }, 'Não foi possível salvar o trecho.');
  }

  return (
    <>
      <Cabecalho acima={<CaminhoEvento evento={evento} />} titulo={evento.nome} lado={<button type="button" className="btn btn-primary" onClick={novaAtracao}>+ Atração</button>} />
      {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}
      {!d.ligada && <div className="msg msg-info">A tela Artístico está desligada neste evento: os dados ficam guardados. Para ligar, use “Editar evento”.</div>}
      {abas}
      <Indicadores dados={d} />
      <Chips className="sem-print" rotulo="Ver" opcoes={[['atracoes', 'Atrações'], ['lineup', 'Lineup (grade de horários)']]} valor={naLineup ? ver : 'atracoes'} aoEscolher={setVer}>
        <span className="espaco" />
        {naLineup && (
          <span className="lu-ferr">
            <label className="muted" style={{ fontSize: 13 }}>Faixas de <Escolha rotulo="Tamanho da faixa" valor={passo} opcoes={PASSOS.map((p) => [p, `${p} min`])} aoMudar={setPasso} /></label>
            <button type="button" className="btn btn-ghost btn-sm" title="Copia a grade para colar no Excel" onClick={copiarLineup}>Copiar p/ Excel</button>
            <BotaoMais aoClicar={() => window.print()}>Imprimir</BotaoMais>
          </span>
        )}
      </Chips>
      {naLineup ? <Lineup evento={evento} atracoes={d.atracoes} passo={passo} aoAbrir={editarAtracao} aoMover={salvarHorario} aoMarcar={marcarNaGrade} /> : (
        <div className="art">
          {!a ? <div className="box vazio" style={{ padding: 24 }}>Nenhuma atração neste evento ainda. Use “+ Atração” para cadastrar artistas, horários de passagem de som e show, hospedagem e transporte.</div> : <>
            <div className="art-lista">{lista.map((x) => <CartaoAtracao key={x.id} atracao={x} escolhida={x === a} aoEscolher={() => setAtId(x.id)} />)}</div>
            <div className="art-det">
              <FichaAtracao atracao={a} dataEvento={evento.data_evento} aoEditar={() => editarAtracao(a)} />
              <Custos eventoId={evento.id} custos={dela.custos} usuarios={d.usuarios} admin={admin} acoes={custos} />
              <Hospedagens hospedagens={dela.hospedagens} hotel={nomeHotel} hospedesDe={hospedesDe} escolhida={hosp} aoEscolher={setHospId} aoEditar={editarHospedagem} />
              {hosp && <Roomlist key={hosp.id} hotel={nomeHotel(hosp)} quem={hosp.quem} hospedes={hospedesDe(hosp)} acoes={roomlist} />}
              <Transportes transportes={dela.transportes} fornecedor={(t) => d.fornecedores.find((f) => f.id === t.fornecedor_id)?.nome} aoEditar={editarTrecho} />
              <div className="muted" style={{ fontSize: 12 }}>Passagem de som e show aparecem como marcos no Cronograma.</div>
            </div>
          </>}
        </div>
      )}
    </>
  );
}

abrirAba('artistico', {
  titulo: 'Artístico', Tela: Artistico, buscar, colunas: 'id, nome, data_evento, data_fim, hora_inicio, hora_fim, cidade',
  erro: 'Não foi possível carregar o artístico. Recarregue a página em instantes.',
});

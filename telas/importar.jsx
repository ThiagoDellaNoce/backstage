// Importar planilha: arquivo → dados do evento → itens → telas e equipe → resumo.
// O .xlsx é lido no navegador; nada é gravado antes do último passo (fn_importar_planilha, uma transação só).
import { useMemo, useState } from 'react';
import { lerImportacao } from '../app/js/importar-ler.js';
import { montarPlano } from '../app/js/importar-montar.js';
import { NOME_MEMORIA } from '../app/js/importar-plano.js';
import { supabase } from '../app/js/supabase.js';
import { avisar, brl, dx, numBr, SITUACAO } from '../app/js/util.js';
import { lerXlsx } from '../app/js/xlsx-ler.js';
import { EVENTO_VAZIO, paraCriar, validarDados } from './comum/evento-regras.js';
import { Assistente, buscarCadastros, CampoCheck, DadosEvento, EquipeEvento, ResumoEvento, TelasEvento, textoContratos, useDados } from './comum/form-evento.jsx';
import { Cabecalho, Kpi } from './comum/pecas.jsx';
import { abrirTela, ok } from './comum/tela.jsx';

const LIMITE_MB = 25;

async function buscar() {
  const [cadastros, categorias, catalogo, fornecedores] = await Promise.all([
    buscarCadastros(),
    supabase.from('categorias').select('id, nome, ordem, entra_no_cronograma').then(ok),
    supabase.from('catalogo_itens').select('id, nome, categoria_id, tipo_memoria, ativo, artistico, unidade, ordem').then(ok),
    supabase.from('fornecedores').select('id, nome').eq('ativo', true).then(ok),
  ]);
  return { ...cadastros, categorias, catalogo, fornecedores };
}

async function lerArquivo(arquivo) {
  if (!/\.xlsx$/i.test(arquivo.name)) throw new Error('Use um arquivo .xlsx (no Excel: Salvar como → Pasta de Trabalho do Excel).');
  if (arquivo.size > LIMITE_MB * 1024 * 1024) throw new Error(`Arquivo grande demais (máximo ${LIMITE_MB} MB).`);
  const leitura = lerImportacao(await lerXlsx(await arquivo.arrayBuffer()));
  if (!leitura.planilha.linhas.length) throw new Error('Não achei itens: a planilha precisa de uma aba com as colunas Item e Quantidade (ou Valor).');
  return leitura;
}

const Linhas = ({ textos }) => textos.map((t, i) => <div key={i}>{t}</div>);

// ---------- 1. Arquivo ----------
function Arquivo({ nome, lendo, erro, aoEscolher, children }) {
  const [sobre, setSobre] = useState(false);
  const receber = (arquivos) => { if (arquivos[0]) aoEscolher(arquivos[0]); };
  return (
    <>
      <p className="muted" style={{ marginTop: 0 }}>
        Escolha a planilha de planejamento do evento (.xlsx, no modelo da <b>MOLDE - PLANILHA DE PLANEJAMENTO</b>).
        Vem do Google Planilhas? Use <b>Arquivo → Fazer download → Microsoft Excel (.xlsx)</b>.
        A importação sempre cria um <b>evento novo</b>; nada é gravado antes do último passo.
      </p>
      <label className={`soltar${sobre ? ' sobre' : ''}`} onDragOver={(e) => { e.preventDefault(); setSobre(true); }} onDragLeave={() => setSobre(false)}
        onDrop={(e) => { e.preventDefault(); setSobre(false); receber(e.dataTransfer.files); }}>
        <input type="file" id="arquivo" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => { receber(e.target.files); e.target.value = ''; }} />
        <b>{lendo ? 'Lendo a planilha…' : nome || 'Toque para escolher o arquivo'}</b>
        <span className="muted">{nome && !lendo ? 'Toque para trocar' : 'ou arraste o .xlsx até aqui'}</span>
      </label>
      {erro && <div className="msg msg-erro" role="alert" style={{ marginTop: 12 }}>{erro}</div>}
      {children}
    </>
  );
}

function OQueEncontrei({ leitura: { planilha, cronograma, avisos }, memorias }) {
  // conta só as linhas de memória que entram (as do molde sem medida ficam de fora)
  const porTipo = {};
  for (const m of memorias) porTipo[m.tipo] = (porTipo[m.tipo] || 0) + 1;
  const dias = cronograma?.dias.map((d) => d.dia).filter((d) => d != null) || [];
  return (
    <>
      <h2 style={{ marginTop: 18 }}>O que encontrei</h2>
      <ul className="lista-lida">
        <li><b>Planilha de trabalho</b> — aba “{planilha.aba}”, {planilha.linhas.length} linhas com item</li>
        <li><b>Memórias</b> — {Object.entries(porTipo).map(([t, n]) => `${NOME_MEMORIA[t]} (${n})`).join(', ') || 'nenhuma aba com linhas preenchidas'}</li>
        <li><b>Cronograma</b> — {cronograma ? `${cronograma.linhas.length} linhas${dias.length ? `, de ${dx(Math.min(...dias))} a ${dx(Math.max(...dias))}` : ''}` : 'não encontrado'}</li>
      </ul>
      {avisos.length > 0 && <div className="msg msg-aviso"><Linhas textos={avisos} /></div>}
    </>
  );
}

// ---------- 3. Itens ----------
function ForaDoCatalogo({ pendentes, categorias, catalogo, decisoes, aoDecidir }) {
  const grupos = [...categorias].sort((a, b) => a.ordem - b.ordem)
    .map((c) => ({ ...c, itens: catalogo.filter((i) => i.categoria_id === c.id && i.ativo && !i.artistico).sort((a, b) => a.nome.localeCompare(b.nome)) }))
    .filter((c) => c.itens.length);
  const escolha = ({ acao = 'criar', catalogo_item_id: id } = {}) => (acao === 'ligar' ? `ligar:${id}` : acao);
  const decisao = (v) => (v.startsWith('ligar:') ? { acao: 'ligar', catalogo_item_id: Number(v.slice(6)) } : { acao: v });
  return (
    <>
      <h2 className="h2-imp">Fora do catálogo</h2>
      <p className="muted" style={{ marginTop: 0 }}>Estes nomes não existem no catálogo. Escolha para cada um: criar no catálogo (na categoria da planilha), ligar a um item que já existe ou ignorar as linhas.</p>
      <div className="tw"><table className="tab-pend cartoes-movel">
        <thead><tr><th>Item na planilha</th><th>Categoria</th><th className="num">Linhas</th><th>O que fazer</th></tr></thead>
        <tbody>{pendentes.map((x) => (
          <tr key={x.chave}>
            <td data-rot="Item"><b>{x.nome}</b></td><td data-rot="Categoria">{x.categoria}</td><td data-rot="Linhas" className="num">{x.linhas}</td>
            <td data-rot="O que fazer">
              <select aria-label={`O que fazer com ${x.nome}`} value={escolha(decisoes[x.chave])} onChange={(e) => aoDecidir(x.chave, decisao(e.target.value))}>
                <option value="criar">Criar no catálogo ({x.categoria})</option>
                <option value="ignorar">Ignorar a linha</option>
                <option disabled value="">── ou ligar a um item do catálogo ──</option>
                {grupos.map((c) => <optgroup key={c.id} label={c.nome}>{c.itens.map((i) => <option key={i.id} value={`ligar:${i.id}`}>{i.nome}</option>)}</optgroup>)}
              </select>
            </td>
          </tr>
        ))}</tbody>
      </table></div>
    </>
  );
}

const MemoriasJuntadas = ({ juntados }) => (
  <>
    <h2 className="h2-imp">Memórias de cálculo</h2>
    <p className="muted" style={{ marginTop: 0 }}>
      As linhas de cada aba de memória entram no item do catálogo daquela memória. As linhas da planilha que puxam o total da aba viram esse item só, com o valor calculado pela memória (para não somar duas vezes).
    </p>
    <ul className="lista-lida">{juntados.map((j) => (
      <li key={j.aba}><b>{j.item}</b> — {j.linhasMemoria} linha(s) da aba “{j.aba}”{j.linhasPlanilha.length ? ` · junta: ${j.linhasPlanilha.join(' + ')}` : ' · item criado para receber a memória'}</li>
    ))}</ul>
  </>
);

function ListaDeItens({ itens, usuarios }) {
  const valorDe = (it, pelaMemoria) => (pelaMemoria ? 'pela memória' : it.situacao === 'cancelado' ? '—' : brl.format(it.quantidade * it.frequencia * it.valor_unitario));
  return (
    <details className="det-itens" style={{ marginTop: 14 }}>
      <summary>Ver os {itens.length} itens</summary>
      <div className="tw"><table className="cartoes-movel">
        <thead><tr><th>Linha</th><th>Item</th><th>Situação</th><th className="num">Qtd × diárias</th><th className="num">Valor</th><th>Fornecedor</th><th>Responsável</th></tr></thead>
        <tbody>{itens.map((it) => {
          const pelaMemoria = it.chave.startsWith('M:');
          return (
            <tr key={it.chave}>
              <td data-rot="Linha">{it._linha ?? '—'}</td>
              <td data-rot="Item"><b>{it._nome}</b>{it.descritivo && <><br /><span className="muted">{it.descritivo}</span></>}</td>
              <td data-rot="Situação">{SITUACAO[it.situacao]?.nome || it.situacao}</td>
              <td data-rot="Qtd" className="num">{pelaMemoria ? 'memória' : `${numBr(it.quantidade)} × ${numBr(it.frequencia)}`}</td>
              <td data-rot="Valor" className="num">{valorDe(it, pelaMemoria)}</td>
              <td data-rot="Fornecedor">{it.fornecedor_nome || '—'}</td>
              <td data-rot="Responsável">{usuarios.find((u) => u.id === it.responsavel_id)?.nome || '—'}</td>
            </tr>
          );
        })}</tbody>
      </table></div>
    </details>
  );
}

const Itens = ({ plano: { resumo: r, avisos }, dados, decisoes, aoDecidir }) => (
  <>
    <div className="kpis">
      <Kpi titulo="Itens a criar" valor={r.itens} sub={`de ${r.linhasLidas} linhas lidas`} />
      <Kpi titulo="Fora do catálogo" valor={r.pendentes.length} sub="decida abaixo" />
      <Kpi titulo="Linhas puladas" valor={r.vazias + r.ignoradas} sub={`${r.vazias} vazias do molde · ${r.ignoradas} ignoradas`} />
      <Kpi titulo="Valor na planilha" valor={brl.format(r.valorPlanilha)} sub="soma da coluna Valor total, sem Não contratado" />
    </div>
    {r.pendentes.length > 0 && <ForaDoCatalogo pendentes={r.pendentes} categorias={dados.categorias} catalogo={dados.catalogo} decisoes={decisoes} aoDecidir={aoDecidir} />}
    {r.juntados.length > 0 && <MemoriasJuntadas juntados={r.juntados} />}
    <h2 className="h2-imp">Situação dos itens</h2>
    <div className="chips">{Object.entries(r.situacoes).map(([k, n]) => <span key={k} className="tag">{SITUACAO[k]?.nome || k}: <b>{n}</b></span>)}</div>
    <p className="muted">
      CONTRATADO = Contratado (com Pagamento SOLICITADO = Pagamento solicitado; CONCLUIDO = Concluído) · CONTRATAR = Aprovado · ORÇADO e CONFIRMAR = Orçado · EM NEGOCIAÇÃO e PENDENTE = Estimado (Sem valor se não tem valor) · NÃO CONTRATADO = Cancelado.
    </p>
    {r.respSemCadastro.length > 0 && (
      <div className="msg msg-info">Responsáveis sem usuário no Backstage: <b>{r.respSemCadastro.join(', ')}</b>. O item fica sem responsável e o nome vai para a observação.</div>
    )}
    {avisos.length > 0 && <div className="msg msg-aviso" style={{ marginTop: 10 }}><Linhas textos={avisos} /></div>}
    <ListaDeItens itens={r.itensDetalhe} usuarios={dados.usuarios} />
  </>
);

// ---------- a tela ----------
function Importar({ usuario, dados }) {
  const { modulos, usuarios, parametros, modelos } = dados;
  const [arquivo, setArquivo] = useState({ nome: '', lendo: false, erro: '' });
  const [leitura, setLeitura] = useState(null);
  const [evento, mudar] = useDados(EVENTO_VAZIO);
  const [erros, setErros] = useState({});
  const [criarTarefas, setCriarTarefas] = useState(false);
  const [pularVazias, setPularVazias] = useState(true);
  const [decisoes, setDecisoes] = useState({});
  // Enquanto ninguém mexe, telas e equipe são as que a planilha pede
  const [telasEscolhidas, setTelas] = useState(null);
  const [equipeEscolhida, setEquipe] = useState(null);

  const ctx = useMemo(() => ({ ...dados, eu: usuario.id }), [dados, usuario]);
  const lidas = useMemo(() => leitura && montarPlano(leitura, ctx).payload.memorias, [leitura, ctx]);
  const plano = useMemo(() => leitura && montarPlano(leitura, ctx, evento, decisoes, { pularVazias }), [leitura, ctx, evento, decisoes, pularVazias]);
  const ligadas = telasEscolhidas ?? new Set(plano?.modulos);
  const equipe = equipeEscolhida ?? plano?.equipe ?? [];

  async function escolher(novo) {
    setArquivo({ nome: novo.name, lendo: true, erro: '' });
    setLeitura(null);
    try {
      const lida = await lerArquivo(novo);
      // sugestões para o evento (só preenche o que está vazio)
      const { data_evento: data, publico } = lida.sugestao;
      if (!evento.nome) mudar('nome', novo.name.replace(/\.xlsx$/i, '').replace(/^(MOLDE|PLANILHA)\s*[-–]\s*/i, '').trim());
      if (!evento.data_evento && data) mudar('data_evento', data);
      if (!evento.publico_estimado && publico) mudar('publico_estimado', String(Math.round(publico)));
      setDecisoes({}); setTelas(null); setEquipe(null);
      setLeitura(lida);
      setArquivo({ nome: novo.name, lendo: false, erro: '' });
    } catch (e) {
      console.warn(e);
      setArquivo({ nome: novo.name, lendo: false, erro: e.message || 'Não consegui ler o arquivo.' });
    }
  }
  function decidir(chave, decisao) {
    setDecisoes((d) => ({ ...d, [chave]: decisao }));
    setTelas(null);
  }
  function dadosCertos() {
    const e = validarDados(evento);
    setErros(e);
    return !Object.keys(e).length;
  }
  async function importar() {
    const novo = paraCriar(evento);
    const { catalogo, itens, setores, memorias, cronograma } = plano.payload;
    const id = ok(await supabase.rpc('fn_importar_planilha', {
      p_evento: novo, p_modulos: [...ligadas], p_equipe: equipe, p_criar_tarefas: criarTarefas,
      p_catalogo: catalogo, p_itens: itens, p_setores: setores, p_memorias: memorias, p_cronograma: cronograma,
    }));
    avisar(`Planilha importada: evento “${novo.nome}” criado com ${itens.length} itens.`);
    location.href = `evento.html?id=${id}`;
  }

  const r = plano?.resumo;
  const novos = plano?.payload.catalogo.length;
  const passos = [
    { nome: 'Arquivo', travado: !leitura, conteudo: (
      <Arquivo {...arquivo} aoEscolher={escolher}>{leitura && <OQueEncontrei leitura={leitura} memorias={lidas} />}</Arquivo>
    ) },
    { nome: 'Dados do evento', podeSair: dadosCertos, conteudo: (
      <>
        <DadosEvento evento={evento} aoMudar={mudar} erros={erros} parametros={parametros} />
        <div className="form-grid" style={{ marginTop: 14 }}>
          <CampoCheck id="c-tarefas" rotulo="Criar as tarefas automáticas dos itens" marcado={criarTarefas} aoMudar={setCriarTarefas}>
            Negociar → Aprovar → Contratar → Pagamento, conforme a situação de cada item. Desmarcado (evento passado, por exemplo), os itens entram sem tarefas; elas voltam a nascer quando a situação de um item mudar.
          </CampoCheck>
          <CampoCheck id="c-vazias" rotulo="Pular as linhas do molde que ninguém preencheu" marcado={pularVazias} aoMudar={setPularVazias}>
            Linhas com status Pendente e sem valor, quantidade, fornecedor, descritivo nem responsável.
          </CampoCheck>
        </div>
      </>
    ) },
    { nome: 'Itens', conteudo: plano && <Itens plano={plano} dados={dados} decisoes={decisoes} aoDecidir={decidir} /> },
    { nome: 'Telas e equipe', conteudo: (
      <>
        <TelasEvento modulos={modulos} ligadas={ligadas} aoMudar={setTelas} modelos={modelos}>
          Já marquei as telas que a planilha usa (memórias com itens e o cronograma). Desligar depois só esconde, nada é apagado.
        </TelasEvento>
        <h2 style={{ marginTop: 20 }}>Equipe</h2>
        <EquipeEvento usuario={usuario} usuarios={usuarios} equipe={equipe} aoMudar={setEquipe}>
          Já coloquei quem aparece como responsável na planilha. Quem está na equipe vê e edita o evento.
        </EquipeEvento>
      </>
    ) },
    { nome: 'Resumo', conteudo: plano && (
      <>
        <ResumoEvento {...{ usuario, usuarios, evento, modulos, ligadas, equipe }} tituloNome="Evento (novo)" campos={[
          ['Arquivo', arquivo.nome],
          ['Contratos', textoContratos(evento)],
          ['Itens', `${r.itens} itens${novos ? ` · ${novos} novo(s) no catálogo` : ''} · ${criarTarefas ? 'com tarefas automáticas' : 'sem tarefas'}`],
          ['Memórias e cronograma', `${r.memoriaLinhas} linha(s) de memória · ${r.cronogramaLinhas} linha(s) no cronograma (${r.cronogramaDias} dia(s) marcados) · ${r.setores} setor(es)`],
        ]} />
        <div className="muted">
          Tudo é gravado de uma vez: se algo der errado, nada fica pela metade. No cronograma, cada dia marcado vale manhã, tarde e noite; antes do dia 0 é Montagem, do dia 0 ao término é Operação e depois é Desmontagem.
        </div>
      </>
    ) },
  ];
  return (
    <>
      <Cabecalho titulo="Importar planilha" acima={<a href="eventos.html" className="muted">← Eventos</a>} />
      <Assistente passos={passos} concluir={importar} botao={['Importar', 'Importando…']} falha="Não foi possível importar. Nada foi gravado." />
    </>
  );
}

abrirTela('eventos', {
  Tela: Importar,
  buscar,
  titulo: 'Importar planilha',
  podeVer: (usuario) => usuario.admin,
  semAcesso: 'Só gestor e planejamento podem importar planilhas.',
  voltar: ['eventos.html', 'Voltar para Eventos'],
  erro: 'Não foi possível carregar a importação. Recarregue a página em instantes.',
});

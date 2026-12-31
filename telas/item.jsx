// Detalhe do item da planilha (?id=evento&item=): contratação, situação, quantidade e valor, memória, cronograma e anexos.
import { useEffect, useRef, useState } from 'react';
import { pode } from '../app/js/permissoes.js';
import { editaveis, precisaContrato } from '../app/js/planilha-view.js';
import { avisar, brl, dx, FASE, FECHADO, LIMITE_CONTRATO, MEMORIA_COM_VALOR, MEMORIAS, numBr, quandoCompleto, quandoFoi, SITUACAO, STATUS_ETAPA } from '../app/js/util.js';
import { Anexos } from './comum/anexos.jsx';
import { abrirAba } from './comum/evento.jsx';
import { CampoForm, useForm } from './comum/formulario.jsx';
import { Aviso, Cabecalho, Vazio } from './comum/pecas.jsx';
import { plural } from './comum/texto.js';
import { buscarItem, cadastrarFornecedor, gravarItem, lerItem } from './item-dados.js';
import { camposDoItem, emEtapas, motivoTrava, mudancas, resumoCronograma } from './item-regras.js';

const ITEM = Number(new URLSearchParams(location.search).get('item'));
const UNIDADES = ['UND', 'M²', 'ML', 'PCT', 'PACOTE', 'Diária'];
const SELOS = { estimado: 'Liberado para negociar', orcado: 'Esperando aprovação', aprovado: 'Aprovado', contratado: 'Contratado', pagamento_solicitado: 'Pagamento solicitado', concluido: 'Concluído', cancelado: 'Cancelado' };
const reais = (v) => brl.format(Number(v) || 0);
const COLUNA = { display: 'flex', flexDirection: 'column', gap: 16 };

// ---------- partes ----------
const Linha = ({ rotulo, children }) => <div className="linha-info"><span>{rotulo}</span><b>{children}</b></div>;

function Contratacao({ campo, form, item, usuarios, fornecedores, aoCadastrar }) {
  const forn = campo('fornecedor_nome', 'i-forn');
  return (
    <section className="box">
      <h2>Contratação</h2>
      <div className="form-grid">
        <CampoForm {...campo('descritivo', 'i-desc')} rotulo="Descritivo da contratação" largo placeholder="Ex.: Tenda piramidal com calha" />
        <div className="campo"><label htmlFor="i-forn">Fornecedor</label>
          <div className="forn">{item.fornecedor_sem_cadastro && <span className="sem-cad" title="Fornecedor sem cadastro: pode seguir assim e cadastrar depois">⚠</span>}
            <input id={forn.id} name={forn.name} readOnly={forn.readOnly} className={forn.className} list="i-lista-forn" placeholder="Nome do fornecedor" style={{ flex: 1 }}
              value={form.v.fornecedor_nome} onChange={(e) => form.mudar('fornecedor_nome', e.target.value)} /></div>
          <datalist id="i-lista-forn">{fornecedores.map((f) => <option key={f.id} value={f.nome} />)}</datalist>
          <span className="dica">{item.fornecedor_sem_cadastro && 'Sem cadastro: pode seguir assim. '}{aoCadastrar && <button type="button" className="link-btn" onClick={aoCadastrar}>+ Cadastrar fornecedor</button>}</span></div>
        <CampoForm {...campo('responsavel_id', 'i-resp')} rotulo="Responsável" tipo="escolha" vazio="—" opcoes={usuarios.map((u) => [u.id, u.nome])} />
        <CampoForm {...campo('observacao', 'i-obs')} rotulo="Observação" tipo="area" rows={3} largo placeholder="Ex.: Montagem até D-7, entrada pelo portão 2" />
      </div>
    </section>
  );
}

function QuantidadeEValor({ campo, item, unidadeTravada, children }) {
  const pelaMemoria = MEMORIA_COM_VALOR.has(item.tipo_memoria), diferenca = Number(item.valor_total) - Number(item.valor_estimado);
  return (
    <section className="box">
      <h2>Quantidade{pode('valores') && ' e valor'}</h2>
      <div className="form-grid" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))' }}>
        <CampoForm {...campo('quantidade', 'i-qtd')} rotulo="Quantidade" inputMode="decimal" />
        <CampoForm {...campo('unidade', 'i-und')} rotulo="Unidade" tipo="escolha" disabled={unidadeTravada} opcoes={[...new Set([...UNIDADES, item.unidade])].filter(Boolean).map((u) => [u, u])} />
        <CampoForm {...campo('frequencia', 'i-freq')} rotulo="Frequência (diárias)" inputMode="decimal" />
        {pode('valores') && <CampoForm {...campo('valor_unitario', 'i-unit')} rotulo="Valor unitário (R$)" largo inputMode="decimal" placeholder={pelaMemoria ? 'vem da memória' : undefined} />}
      </div>
      {pode('valores') && <>
        <div className="conta">
          <span className="muted">{pelaMemoria ? `Valor calculado pela memória ${MEMORIAS[item.tipo_memoria]}` : `${numBr(item.quantidade_final)} × ${numBr(item.frequencia)} × ${reais(item.valor_unitario)}`}</span>
          <b>{reais(item.valor_total)}</b>
        </div>
        {item.situacao !== 'estimado' && item.valor_estimado != null && <div className="muted" style={{ marginTop: 6 }}>
          Estimado: {reais(item.valor_estimado)}{diferenca !== 0 && ` · diferença ${diferenca < 0 ? '−' : '+'}${reais(Math.abs(diferenca))}`}</div>}
      </>}
      {!Number(item.quantidade_final) && Number(item.valor_unitario) > 0 && !pelaMemoria && <div className="falta-qtd" style={{ marginTop: 8 }}>⚠ Falta a quantidade: o total fica zero.</div>}
      {children}
    </section>
  );
}

const Contrato = ({ anexado, aoSubir }) => (anexado
  ? <div className="alerta-contrato contrato-ok" style={{ marginTop: 8 }}>📄 Contrato anexado ✓</div>
  : <div className="alerta-contrato" style={{ marginTop: 8 }}>📄 Acima de {reais(LIMITE_CONTRATO)}: precisa de contrato formalizado ·{' '}
    <button type="button" className="link-btn" onClick={aoSubir}>Subir contrato assinado</button></div>
);

function Memoria({ evento, item, linhas }) {
  const nome = MEMORIAS[item.tipo_memoria];
  return (
    <section className="box">
      <div className="cab-box"><h2>Memória de cálculo</h2>{nome && <a className="btn btn-ghost btn-sm" href={`memoria.html?id=${evento.id}&tipo=${item.tipo_memoria}&item=${item.id}`}>Abrir memória →</a>}</div>
      {nome ? <>
        <Linha rotulo={nome}>{plural(linhas, 'linha', 'linhas')}</Linha>
        <Linha rotulo={<span className="muted">Resultado que sobe para a planilha</span>}>{numBr(item.quantidade_final)} {item.unidade}{MEMORIA_COM_VALOR.has(item.tipo_memoria) && pode('valores') && ` · ${reais(item.valor_total)}`}</Linha>
      </> : item.mao_obra ? <>
        <Linha rotulo="Mão de obra">{item.tem_dias ? plural(item.tem_dias, 'dia marcado', 'dias marcados') : 'nenhum dia marcado'}</Linha>
        <a href={`mao-de-obra.html?id=${evento.id}`}>Abrir a aba Mão de obra →</a>
      </> : <Vazio>Este item não usa memória de cálculo: quantidade e valor são digitados.</Vazio>}
    </section>
  );
}

function NoCronograma({ linhas }) {
  const fases = resumoCronograma(linhas);
  return (
    <section className="box">
      <div className="cab-box"><h2>No cronograma</h2><span className="breve" title="Tela do cronograma: em breve">em breve</span></div>
      {fases.length ? fases.map(({ fase, de, ate }) => <Linha key={fase} rotulo={FASE[fase]}>{de === ate ? dx(de) : `${dx(de)} a ${dx(ate)}`}</Linha>) : <Vazio>Ainda não está no cronograma.</Vazio>}
    </section>
  );
}

// ---------- tela ----------
/** Avisa antes de sair da página com algo por salvar. Devolve a função que libera a saída. */
function useAvisoAoSair(temMudanca) {
  const agora = useRef(false);
  agora.current = temMudanca;
  const liberado = useRef(false);
  useEffect(() => {
    const avisarSaida = (e) => { if (agora.current && !liberado.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', avisarSaida);
    return () => window.removeEventListener('beforeunload', avisarSaida);
  }, []);
  return (sim) => { liberado.current = sim; };
}

function Item({ usuario, evento, dados }) {
  const [item, setItem] = useState(dados.item);
  const [fornecedores, setFornecedores] = useState(dados.fornecedores);
  const [alteracao, setAlteracao] = useState(dados.alteracao);
  const [anexos, setAnexos] = useState(null);
  const [aviso, setAviso] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const blocoAnexos = useRef(null), secaoAnexos = useRef(null);
  const form = useForm(camposDoItem(dados.item));
  const { admin } = usuario, ed = editaveis(item, admin), soConsulta = !pode('item.editar');
  const mudou = mudancas(item, form.v, ed), sujo = Object.keys(mudou).length > 0;
  const liberarSaida = useAvisoAoSair(sujo);
  const temContrato = !!anexos?.some((a) => a.tipo === 'contrato'), aprovadoParaOutros = FECHADO.has(item.situacao) && !admin;

  useEffect(() => { if (anexos && location.hash === '#anexos') secaoAnexos.current.scrollIntoView({ block: 'start' }); }, [!anexos]);

  const falha = (oque, e) => { console.error(e); setAviso({ tipo: 'erro', texto: `${oque} ${e?.message || ''}`.trim() }); };
  /** Lê o item de novo e põe na tela (o formulário não muda). */
  const reler = async (atual) => { const novo = { ...atual, ...await lerItem(item.id, evento.id) }; setItem(novo); return novo; };

  async function salvar(aprovar) {
    if (mudou.erro) { setAviso({ tipo: 'erro', texto: mudou.erro }); return; }
    setSalvando(true);
    liberarSaida(true);
    try {
      const campos = aprovar ? { ...mudou, situacao: 'aprovado' } : mudou;
      let novo = item;
      const gravar = async (etapa) => { await gravarItem(item.id, evento.id, etapa); novo = await reler(novo); };
      for (const etapa of emEtapas(campos, item.situacao)) await gravar(etapa);
      if (!campos.situacao && novo.situacao === 'sem_valor' && Number(novo.valor_total) > 0) await gravar({ situacao: 'estimado' });
      form.trocar(camposDoItem(novo));
      setAlteracao({ em: new Date().toISOString(), por: usuario.nome });
      setAviso({ texto: aprovar ? `Aprovado: ${reais(novo.valor_total)}.` : 'Alterações salvas.' });
    } catch (e) { falha('Não foi possível salvar.', e); }
    liberarSaida(false);
    setSalvando(false);
  }
  async function tirar() {
    if (!confirm(`Tirar "${item.item_nome}" da planilha?\n\nO item é arquivado (não é apagado): se for adicionado de novo pelo catálogo, volta com os dados que tinha.`)) return;
    liberarSaida(true);
    try {
      await gravarItem(item.id, evento.id, { arquivado: true });
      avisar('Item tirado da planilha.');
      location.href = `planilha.html?id=${evento.id}`;
    } catch (e) { liberarSaida(false); falha('Não foi possível tirar o item.', e); }
  }
  async function cadastrar() {
    try {
      const novo = await cadastrarFornecedor(form.v.fornecedor_nome.trim(), item.categoria_id, usuario.empresa_id);
      if (!novo) return;
      if (!fornecedores.some((f) => f.id === novo.id)) setFornecedores([...fornecedores, novo]);
      const igual = (a, b) => a.trim().toLowerCase() === String(b || '').trim().toLowerCase();
      if (!sujo && igual(novo.nome, item.fornecedor_nome)) {   // nome já gravado no item: o banco ligou sozinho
        form.trocar(camposDoItem(await reler(item)));
        setAviso({ texto: `"${novo.nome}" cadastrado e ligado a este item.` });
      } else {
        form.mudar('fornecedor_nome', novo.nome);
        setAviso({ texto: `"${novo.nome}" cadastrado. Salve o item para ligar.` });
      }
    } catch (e) { falha('Não foi possível cadastrar o fornecedor.', e); }
  }

  /** O que todo campo recebe. Quem só consulta tem todos travados. */
  const campo = (nome, id) => {
    const lista = ['situacao', 'status_producao', 'responsavel_id', 'unidade'].includes(nome), travado = soConsulta || (nome in ed && !ed[nome]);
    return { form, nome, id, name: nome, dica: nome in ed && !lista ? motivoTrava(item, ed, nome) : '',
      ...(lista ? { disabled: travado } : { readOnly: travado, className: travado ? 'travado' : undefined }) };
  };
  const opcoesSituacao = Object.entries(SITUACAO).map(([k, { nome }]) => [k, k === 'aprovado' && !admin ? `${nome} (gestor)` : nome, FECHADO.has(k) && !admin && !FECHADO.has(item.situacao)]);
  return (
    <>
      <Cabecalho acima={<><a href={`planilha.html?id=${evento.id}`}>← Planilha</a> · {evento.nome} · {item.categoria_nome}</>}
        titulo={<>{item.item_nome} {SELOS[item.situacao] && <span className={`selo-sit sit-${item.situacao}`}>{SELOS[item.situacao]}</span>}</>}
        lado={ed.remover && pode('item.tirar-detalhe') && <button type="button" className="btn btn-ghost" onClick={tirar}>Tirar da planilha</button>}>
        {alteracao && <div className="ultima-geral">Última alteração: <b title={quandoCompleto(alteracao.em)}>{quandoFoi(alteracao.em)}</b>{alteracao.por && ` por ${alteracao.por}`}</div>}
      </Cabecalho>
      {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}

      <div className="st-linha box">
        <CampoForm {...campo('situacao', 'i-sit')} rotulo="Situação" tipo="escolha" opcoes={opcoesSituacao} className={`sel-sit sit-${item.situacao}`} title={ed.situacao ? undefined : 'Item aprovado: só gestor e planejamento alteram'} />
        {item.situacao === 'orcado' && admin && <button type="button" className="btn btn-primary" disabled={salvando} onClick={() => salvar(true)}>✓ Aprovar valor</button>}
        <CampoForm {...campo('status_producao', 'i-prod')} rotulo="Produção" tipo="escolha" opcoes={Object.entries(STATUS_ETAPA).map(([k, v]) => [k, v.nome])} />
      </div>

      <div className="linha2">
        <div style={COLUNA}>
          <Contratacao campo={campo} form={form} item={item} usuarios={dados.usuarios} fornecedores={fornecedores} aoCadastrar={admin && cadastrar} />
          <QuantidadeEValor campo={campo} item={item} unidadeTravada={soConsulta || aprovadoParaOutros}>
            {precisaContrato(item, evento) && pode('contratos') && <Contrato anexado={temContrato} aoSubir={() => blocoAnexos.current.escolherArquivo('contrato')} />}
          </QuantidadeEValor>
        </div>
        <div style={COLUNA}>
          <Memoria evento={evento} item={item} linhas={dados.linhasMemoria} />
          <NoCronograma linhas={dados.cronograma} />
          <section className="box" id="anexos" ref={secaoAnexos}>
            <div className="cab-box"><h2>Anexos</h2></div>
            <Anexos ref={blocoAnexos} dono={{ eventoId: evento.id, entidade: 'planilha_item', entidadeId: item.id }} usuarios={dados.usuarios} aoMudar={setAnexos}
              tipos={pode('contratos') ? undefined : ['foto']} tipoPadrao={!pode('contratos') ? 'foto' : precisaContrato(item, evento) ? 'contrato' : 'orcamento'}
              podeApagar={(a) => a.tipo === 'foto' || pode('contratos.apagar')} />
          </section>
        </div>
      </div>

      {!soConsulta && <div className="rodape-fixo">
        <span className="muted">{sujo && 'Alterações não salvas'}</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <a className="btn btn-ghost" href={`planilha.html?id=${evento.id}`}>Voltar</a>
          <button type="button" className="btn btn-primary" disabled={!sujo || salvando} onClick={() => salvar()}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </div>}
    </>
  );
}

const NaoEncontrado = ({ evento }) => <div className="msg msg-info">Item não encontrado (pode ter sido tirado da planilha), ou você não está na equipe do evento. <a href={`planilha.html?id=${evento.id}`}>Voltar</a></div>;

abrirAba('planilha', {
  titulo: 'Item da planilha',
  colunas: 'id, nome, exige_contratos',
  Tela: (t) => (t.dados ? <Item {...t} /> : <NaoEncontrado {...t} />),
  async buscar(evento) {
    const dados = await buscarItem(ITEM, evento.id);
    if (dados?.item.atracao_id) {   // custo do artista só se edita no Artístico
      location.replace(`artistico.html?id=${evento.id}&at=${dados.item.atracao_id}`);
      return new Promise(() => {});
    }
    if (dados) document.title = `Backstage · ${dados.item.item_nome} · ${evento.nome}`;
    return dados;
  },
  erro: 'Não foi possível carregar o item. Recarregue a página em instantes.',
});

// Item do estoque: ?id= para consultar e editar, ?novo para cadastrar. Só a gestão edita; todos registram movimento.
import { useState } from 'react';
import { nomeSeguro, validarArquivo } from '../app/js/anexos-nome.js';
import { carregarBase, conferir, gravarMovimentos } from '../app/js/estoque-dados.js';
import { abrirMovimento } from '../app/js/estoque-movimento.js';
import { statusItem, TIPOS_ITEM } from '../app/js/estoque-regras.js';
import { pode } from '../app/js/permissoes.js';
import { supabase } from '../app/js/supabase.js';
import { avisar, brl, dinBr, lerAviso, lerNumero, numBr } from '../app/js/util.js';
import { CampoForm, textoOuNulo, useForm } from './comum/formulario.jsx';
import { Confirmar } from './comum/janela.jsx';
import { Aviso, Cabecalho, Kpi, Vazio } from './comum/pecas.jsx';
import { abrirTela } from './comum/tela.jsx';
import { contar, lugarDoMovimento, Quando, TipoMovimento } from './estoque-pecas.jsx';
import { guardadoEm, materialPorEvento, N } from './estoque-regras.js';

const ID = Number(new URLSearchParams(location.search).get('id')) || null;
const fotos = () => supabase.storage.from('anexos');
const posicoes = () => supabase.from('estoque_posicoes');

// ---------- dados ----------
async function buscar() {
  const base = await carregarBase();
  if (!ID) return { base };
  const item = base.itens.find((i) => i.id === ID);
  if (!item) return null;
  const [movimentos, reservas, usuarios, foto] = await Promise.all([
    supabase.from('estoque_movimentos').select('*').eq('estoque_item_id', ID).order('data', { ascending: false }).then(conferir),
    supabase.from('v_estoque_reservas').select('*').eq('estoque_item_id', ID).then(conferir),
    supabase.from('usuarios').select('id, nome').then(conferir),
    item.foto_caminho ? fotos().createSignedUrl(item.foto_caminho, 600) : null,
  ]);
  return { base, item, movimentos, reservas, usuarios: new Map(usuarios.map((u) => [u.id, u.nome])), foto: foto?.data?.signedUrl || null };
}

/** Grava os dados, os lugares e a entrada das peças dos lugares novos. Devolve o id. */
async function salvarItem(campos, lugares, entradas, empresaId) {
  const id = ID ?? conferir(await supabase.from('estoque_itens').insert({ ...campos, empresa_id: empresaId }).select('id').single()).id;
  if (ID) conferir(await supabase.from('estoque_itens').update(campos).eq('id', id).select('id'));
  for (const l of lugares) {
    conferir(await posicoes().upsert({ estoque_item_id: id, deposito_id: l.deposito_id, local: l.local || null, prateleira: l.prateleira || null, caixa: l.caixa || null },
      { onConflict: 'estoque_item_id,deposito_id' }).select('id'));
  }
  await gravarMovimentos(entradas.map((e) => ({ tipo: 'entrada', estoque_item_id: id, para_deposito_id: e.deposito_id, quantidade: e.quantidade, observacao: ID ? 'Guardado em outro depósito' : 'Cadastro do item' })));
  return id;
}

async function trocarFoto(arquivo, antiga) {
  const erro = validarArquivo(arquivo) || (!arquivo.type.startsWith('image/') && 'Envie uma imagem (foto).');
  if (erro) throw new Error(erro);
  const caminho = `estoque/${ID}/${Date.now().toString(36)}-${nomeSeguro(arquivo.name)}`;
  const envio = await fotos().upload(caminho, arquivo, { contentType: arquivo.type });
  if (envio.error) throw new Error(envio.error.message);
  conferir(await supabase.from('estoque_itens').update({ foto_caminho: caminho }).eq('id', ID).select('id'));
  if (antiga) await fotos().remove([antiga]);
}

/** Os lugares saem junto; se o item tiver movimentos, o banco recusa e nada se perde. */
async function excluirItem() {
  if (!conferir(await supabase.from('estoque_itens').delete().eq('id', ID).select('id')).length) throw new Error('Você não tem permissão para excluir itens.');
  avisar('Item excluído.');
  location.href = 'estoque.html';
}

// ---------- dados do item ----------
const TEXTOS = ['tipo', 'tipo_produto', 'grupo', 'subgrupo', 'lote', 'validade', 'observacao'];
const paraForm = (i = {}) => ({ situacao: 'ativo', ...i, unidade: i.unidade || 'UND', valor: i.valor != null ? dinBr(i.valor) : '', custo_unitario: i.custo_unitario != null ? dinBr(i.custo_unitario) : '' });
const dinheiro = (v) => { const n = lerNumero(v); return Number.isNaN(n) ? null : n; };
const paraBanco = (v) => ({ nome: textoOuNulo(v.nome), ...Object.fromEntries(TEXTOS.map((c) => [c, textoOuNulo(v[c])])),
  valor: dinheiro(v.valor), custo_unitario: dinheiro(v.custo_unitario), situacao: v.situacao, unidade: textoOuNulo(v.unidade) || 'UND' });

function DadosDoItem({ form, total, foto, aoEnviarFoto }) {
  const custo = dinheiro(form.v.custo_unitario), { tipo } = form.v;
  const tipos = tipo && !TIPOS_ITEM.includes(tipo) ? [...TIPOS_ITEM, tipo] : TIPOS_ITEM;
  return (
    <section className="box"><h2>Dados do item</h2>
      <div className="form-grid">
        <CampoForm form={form} id="i-nome" nome="nome" rotulo="Nome do item" largo />
        <CampoForm form={form} id="i-tipo" nome="tipo" rotulo="Tipo" tipo="escolha" vazio="—" opcoes={tipos.map((t) => [t, t])} />
        <CampoForm form={form} id="i-tprod" nome="tipo_produto" rotulo="Tipo de produto" />
        <CampoForm form={form} id="i-grupo" nome="grupo" rotulo="Grupo" />
        <CampoForm form={form} id="i-sub" nome="subgrupo" rotulo="Subgrupo" />
        {pode('valores') && <>
          <CampoForm form={form} id="i-valor" nome="valor" rotulo="Valor (R$)" inputMode="decimal" />
          <CampoForm form={form} id="i-custo" nome="custo_unitario" rotulo="Custo und. (R$)" inputMode="decimal" dica={<>Custo total: <b>{ID && custo != null ? brl.format(custo * N(total)) : '—'}</b></>} />
        </>}
        <CampoForm form={form} id="i-sit" nome="situacao" rotulo="Status" tipo="escolha" opcoes={[['ativo', 'Ativo'], ['baixado', 'Baixado (não usa mais)']]} dica="Em manutenção aparece sozinho quando há peças em manutenção." />
        <CampoForm form={form} id="i-unid" nome="unidade" rotulo="Unidade" />
        <CampoForm form={form} id="i-lote" nome="lote" rotulo="Lote" />
        <CampoForm form={form} id="i-val" nome="validade" rotulo="Validade" tipo="date" />
        <CampoForm form={form} id="i-obs" nome="observacao" rotulo="Observação" tipo="area" largo />
        {ID && <div className="campo largo"><label>Foto</label><div className="estq-foto">
          {foto ? <img src={foto} alt={`Foto de ${form.v.nome}`} /> : <span className="muted">Sem foto.</span>}{' '}
          {!form.travado && <label className="btn btn-ghost btn-sm">{foto ? 'Trocar foto' : 'Enviar foto'}
            <input type="file" accept="image/*" hidden onChange={(e) => { const [arquivo] = e.target.files; e.target.value = ''; if (arquivo) aoEnviarFoto(arquivo); }} /></label>}
        </div></div>}
      </div>
    </section>
  );
}

// ---------- onde está guardado ----------
const CAMPOS_LUGAR = ['local', 'prateleira', 'caixa'];
const lugarNovo = (deposito) => ({ deposito_id: deposito?.id, local: '', prateleira: '', caixa: '', qtd: '', novo: true });
const lugaresDoItem = ({ porDeposito, depositos }) => (ID
  ? guardadoEm(porDeposito, ID).map((p) => ({ deposito_id: p.deposito_id, local: p.local || '', prateleira: p.prateleira || '', caixa: p.caixa || '', qtd: N(p.qtd), disponivel: N(p.disponivel), reservado: N(p.reservado) }))
  : [lugarNovo(depositos.find((d) => d.ativo))]);

function LinhaLugar({ lugar: l, travado, nomeDeposito, depositos, mudar, aoTirar }) {
  return (
    <tr>
      <td>{l.novo ? <select aria-label="Depósito" value={l.deposito_id} onChange={(e) => mudar({ deposito_id: Number(e.target.value) })}>{depositos.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</select>
        : <b>{nomeDeposito(l.deposito_id)}</b>}</td>
      {CAMPOS_LUGAR.map((c) => <td key={c}><input aria-label={c} value={l[c]} disabled={travado} onChange={(e) => mudar({ [c]: e.target.value })} /></td>)}
      <td className="dir">{l.novo ? <input inputMode="decimal" placeholder="0" aria-label="Quantidade" style={{ maxWidth: 90 }} value={l.qtd} onChange={(e) => mudar({ qtd: e.target.value })} /> : numBr(l.qtd)}</td>
      {ID && <td className="dir">{!l.novo && <>{numBr(l.disponivel)}{l.reservado > 0 && <> <span className="muted">({numBr(l.reservado)} res.)</span></>}</>}</td>}
      <td className="dir">{aoTirar && <button type="button" className="btn-x" aria-label="Tirar este depósito" title="Tirar este depósito" onClick={aoTirar}>×</button>}</td>
    </tr>
  );
}

function Lugares({ lugares, setLugares, base, nomeDeposito, travado, aoTransferir, aoTirar, avisar: aviso }) {
  const livres = base.depositos.filter((d) => d.ativo && !lugares.some((l) => l.deposito_id === d.id));
  const mudar = (k) => (mudou) => setLugares((ls) => ls.map((l, i) => (i === k ? { ...l, ...mudou } : l)));
  const podeTirar = (l) => ID && !travado && (l.novo || (l.qtd === 0 && l.reservado === 0));
  const tirar = (l) => (l.novo ? setLugares((ls) => ls.filter((x) => x !== l)) : aoTirar(l.deposito_id));
  const outro = () => (livres.length ? setLugares((ls) => [...ls, lugarNovo(livres[0])]) : aviso('O item já está em todos os depósitos ativos.'));
  return (
    <section className="box"><div className="cab-box"><h2>Onde está guardado</h2>{ID && <button type="button" className="btn btn-ghost btn-sm" onClick={aoTransferir}>Transferir</button>}</div>
      <div className="tw"><table className="cartoes-movel">
        <thead><tr><th>Depósito</th><th>Local</th><th>Prateleira / gaveta</th><th>Caixa</th><th className="dir">Qtd</th>{ID && <th className="dir">Disponível</th>}<th /></tr></thead>
        <tbody>
          {lugares.map((l, k) => <LinhaLugar key={k} lugar={l} travado={travado} nomeDeposito={nomeDeposito} mudar={mudar(k)} aoTirar={podeTirar(l) ? () => tirar(l) : null}
            depositos={base.depositos.filter((d) => d.id === l.deposito_id || livres.includes(d))} />)}
          {!lugares.length && <tr><td colSpan={7} className="vazio">Ainda não está em nenhum depósito.</td></tr>}
        </tbody>
      </table></div>
      {ID && !travado && <button type="button" className="btn-link" onClick={outro}>+ Guardar em outro depósito</button>}
      <p className="muted" style={{ margin: '8px 0 0' }}>{ID ? 'O total do item é a soma dos depósitos. Mudar de lugar = Transferir (fica no histórico).' : 'A quantidade entra como "Entrada" no depósito escolhido.'}</p>
    </section>
  );
}

/** Peças dos lugares novos; null se alguma quantidade não vale. */
function entradasDe(lugares) {
  const novas = lugares.filter((l) => l.novo).map((l) => ({ deposito_id: l.deposito_id, quantidade: lerNumero(l.qtd) ?? 0 }));
  return novas.some((e) => !(e.quantidade >= 0)) ? null : novas.filter((e) => e.quantidade > 0);
}

// ---------- reservas, saídas e histórico ----------
function Reservas({ dados: { base, movimentos, reservas }, nomeDeposito }) {
  const fora = materialPorEvento({ eventos: base.eventos, movimentos, reservas: [], lugares: base.lugares.filter((l) => l.item_id === ID) });
  return (
    <section className="box"><h2>Reservas e saídas</h2>
      {reservas.length + fora.length > 0 ? <div className="tw"><table className="cartoes-movel">
        <thead><tr><th>Evento</th><th className="dir">Qtd</th><th>Situação</th><th>De onde</th></tr></thead>
        <tbody>
          {reservas.map((r) => <tr key={r.frete_item_id}><td>{r.evento_nome} <span className="muted">· lista de frete</span></td><td className="dir">{numBr(r.reservado)}</td><td><span className="tag">Reservado</span></td><td>{nomeDeposito(r.deposito_id)}</td></tr>)}
          {fora.map((e) => <tr key={`fora-${e.id}`}><td>{e.nome}</td><td className="dir">{numBr(e.fora)}</td><td><span className="tag warn">Fora</span></td><td>—</td></tr>)}
        </tbody>
      </table></div> : <Vazio>Nada reservado nem fora.</Vazio>}
    </section>
  );
}

const Historico = ({ movimentos, usuarios, nomeDeposito }) => (
  <section className="box"><h2>Histórico</h2>
    {movimentos.length > 0 ? <div className="tw"><table className="cartoes-movel">
      <thead><tr><th>Data</th><th>Tipo</th><th className="dir">Qtd</th><th>Depósito</th><th>Evento</th><th>Responsável</th></tr></thead>
      <tbody>{movimentos.map((m) => (
        <tr key={m.id} title={`Lançado por ${usuarios.get(m.usuario_id) || '—'}${m.observacao ? ` · ${m.observacao}` : ''}`}>
          <Quando data={m.data} /><td><TipoMovimento tipo={m.tipo} /></td><td className="dir">{numBr(m.quantidade)}</td>
          <td>{lugarDoMovimento(m, nomeDeposito)}</td><td>{m.evento_nome || '—'}</td><td>{m.responsavel || '—'}</td>
        </tr>
      ))}</tbody>
    </table></div> : <Vazio>Nenhum movimento ainda.</Vazio>}
  </section>
);

function Saldos({ saldo: s, reservas }) {
  const eventos = [...new Set(reservas.map((r) => r.evento_nome))];
  return (
    <div className="kpis">
      <Kpi titulo="Total" valor={numBr(s.total || 0)} sub="soma dos depósitos" />
      <Kpi titulo="Disponível" valor={numBr(s.disponivel || 0)} sub="para novas listas" />
      <Kpi titulo="Reservado" valor={numBr(s.reservado || 0)} sub={eventos.slice(0, 2).join(' · ') || 'em listas de frete'} />
      <Kpi titulo="Fora em evento" valor={numBr(s.fora || 0)} />
      <Kpi titulo="Em manutenção" valor={numBr(s.manutencao || 0)} sub={N(s.perdido) > 0 && contar(s.perdido, 'perdida', 'perdidas')} />
    </div>
  );
}

// ---------- tela ----------
function Item({ usuario, dados, aviso, setAviso, recarregar }) {
  const { base, item } = dados, travado = !usuario.admin;
  const form = useForm(() => paraForm(item), travado);
  const [lugares, setLugares] = useState(() => lugaresDoItem(base));
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const saldo = base.saldo.get(ID) || {}, status = statusItem(saldo, item);
  const nomeDeposito = (id) => base.depositos.find((d) => d.id === id)?.nome || '—';

  const avisarErro = (texto) => setAviso({ tipo: 'erro', texto });
  const falhou = (e) => avisarErro(e.message);   // o que o banco recusa já é registrado por captura-bugs.js
  const gravar = async (agir, texto) => { try { await agir(); await recarregar(texto); } catch (e) { falhou(e); } };
  const movimento = async (opcoes) => { if (await abrirMovimento(base, usuario, { itemId: ID, ...opcoes })) await recarregar('Movimento registrado.'); };
  async function salvar() {
    const campos = paraBanco(form.v), entradas = entradasDe(lugares);
    if (!campos.nome) return avisarErro('Dê um nome ao item.');
    if (!entradas) return avisarErro('Quantidade inválida.');
    setSalvando(true);
    await gravar(async () => {
      const id = await salvarItem(campos, lugares, entradas, usuario.empresa_id);
      if (!ID) { avisar('Item cadastrado.'); location.href = `estoque-item.html?id=${id}`; }
    }, 'Item salvo.');
    setSalvando(false);
  }
  return (
    <>
      <div className="cabecalho">
        <div><div className="muted"><a href="estoque.html">Estoque</a> / {item ? `Item ${ID}` : 'Novo item'}</div>
          <h1>{item ? item.nome : 'Novo item'}</h1>{item && <span className={`tag ${status.tag}`}>{status.nome}</span>}</div>
        <div className="lado">
          {item && <><button type="button" className="btn btn-ghost" onClick={() => movimento({ tipo: 'manutencao' })}>Mandar p/ manutenção</button>
            <button type="button" className="btn btn-ghost" onClick={() => movimento()}>Registrar movimento</button></>}
          {!travado && <button type="button" className="btn btn-primary" disabled={salvando} onClick={salvar}>{item ? 'Salvar' : 'Cadastrar item'}</button>}
        </div>
      </div>
      {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}
      {item && <Saldos saldo={saldo} reservas={dados.reservas} />}
      <DadosDoItem form={form} total={saldo.total} foto={dados.foto} aoEnviarFoto={(arquivo) => gravar(() => { setAviso({ texto: 'Enviando foto…' }); return trocarFoto(arquivo, item.foto_caminho); }, 'Foto salva.')} />
      <Lugares lugares={lugares} setLugares={setLugares} base={base} nomeDeposito={nomeDeposito} travado={travado} avisar={(texto) => setAviso({ texto })} aoTransferir={() => movimento({ tipo: 'transferencia' })}
        aoTirar={(deposito) => gravar(async () => conferir(await posicoes().delete().eq('estoque_item_id', ID).eq('deposito_id', deposito).select('id')), 'Depósito tirado do item.')} />
      {item && <div className="linha2"><Reservas dados={dados} nomeDeposito={nomeDeposito} /><Historico movimentos={dados.movimentos} usuarios={dados.usuarios} nomeDeposito={nomeDeposito} /></div>}
      {item && !travado && <div><button type="button" className="btn btn-ghost btn-sm" onClick={() => setExcluindo(true)}>Excluir item</button> <span className="muted">Só para item nunca movimentado; senão, marque como Baixado.</span></div>}
      {excluindo && <Confirmar titulo="Excluir item" botao="Excluir" aoFechar={() => setExcluindo(false)} aoConfirmar={() => excluirItem().catch(falhou)}>
        Excluir <b>{item.nome}</b> do estoque? Só funciona se o item nunca foi movimentado nem entrou numa lista de frete; senão, marque como <b>Baixado</b>.</Confirmar>}
    </>
  );
}

/** Cada recarga monta o formulário de novo, com o que está no banco. */
function TelaItem({ usuario, dados: inicial }) {
  const [{ dados, vez }, setEstado] = useState({ dados: inicial, vez: 0 });
  const [aviso, setAviso] = useState(() => { const texto = lerAviso(); return texto && { texto }; });
  if (!dados) return <div className="msg msg-info">Item não encontrado. <a href="estoque.html">Voltar para o Estoque</a></div>;
  document.title = `Backstage · ${dados.item?.nome || 'Novo item'} · Estoque`;
  const recarregar = async (texto) => { if (!ID) return; const novos = await buscar(); setEstado({ dados: novos, vez: vez + 1 }); setAviso({ texto }); };
  return <Item key={vez} usuario={usuario} dados={dados} aviso={aviso} setAviso={setAviso} recarregar={recarregar} />;
}

abrirTela('estoque', {
  Tela: TelaItem,
  buscar,
  podeVer: (usuario) => ID || usuario.admin,
  semAcesso: 'Só gestor e planejamento cadastram itens.',
  voltar: ['estoque.html', 'Voltar para o Estoque'],
  erro: 'Não foi possível carregar o item. Recarregue a página em instantes.',
});

// Estoque · aba Depósitos: um cartão por depósito e a janela para criar ou editar (gestão).
import { useState } from 'react';
import { conferir } from '../app/js/estoque-dados.js';
import { supabase } from '../app/js/supabase.js';
import { numBr } from '../app/js/util.js';
import { CampoForm, textoOuNulo, useForm } from './comum/formulario.jsx';
import { JanelaCadastro } from './comum/janela.jsx';
import { Vazio } from './comum/pecas.jsx';
import { N, somar } from './estoque-regras.js';

const salvar = async (id, campos, empresaId) => conferir(id
  ? await supabase.from('estoque_depositos').update(campos).eq('id', id).select('id')
  : await supabase.from('estoque_depositos').insert({ ...campos, empresa_id: empresaId }).select('id'));

function JanelaDeposito({ deposito, proximaOrdem, empresaId, aoFechar, aoSalvar }) {
  const form = useForm({ ativo: true, ordem: proximaOrdem, ...deposito });
  const gravar = async () => {
    const { v } = form, nome = textoOuNulo(v.nome);
    if (!nome) return 'Dê um nome ao depósito.';
    await salvar(deposito.id, { nome, responsavel: textoOuNulo(v.responsavel), endereco: textoOuNulo(v.endereco), contato: textoOuNulo(v.contato),
      como_chegar: textoOuNulo(v.como_chegar), ativo: v.ativo, ordem: N(v.ordem) }, empresaId);
    aoFechar();
    aoSalvar(deposito.id ? 'Depósito salvo.' : 'Depósito criado.');
  };
  return (
    <JanelaCadastro titulo={deposito.id ? 'Editar depósito' : 'Novo depósito'} botao="Salvar" aoSalvar={gravar} aoFechar={aoFechar}>
      <div className="form-grid">
        <CampoForm form={form} nome="nome" rotulo="Nome" maxLength={60} />
        <CampoForm form={form} nome="responsavel" rotulo="Responsável" />
        <CampoForm form={form} nome="endereco" rotulo="Endereço" largo />
        <CampoForm form={form} nome="contato" rotulo="Contato" placeholder="Telefone, WhatsApp…" />
        <CampoForm form={form} nome="ordem" rotulo="Ordem nas listas" tipo="number" />
        <CampoForm form={form} nome="como_chegar" rotulo="Como chegar / chave" tipo="area" largo />
        <label className="campo largo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={form.v.ativo} onChange={(e) => form.mudar('ativo', e.target.checked)} /> Ativo (aparece nas listas)</label>
      </div>
      <p className="muted" style={{ margin: 0 }}>Renomear muda o nome em todos os itens. Só dá para desativar um depósito vazio: antes, transfira o que estiver nele.</p>
    </JanelaCadastro>
  );
}

function Cartao({ deposito: d, porDeposito, aoVer, aoEditar }) {
  const cheios = porDeposito.filter((p) => p.deposito_id === d.id && N(p.qtd) > 0), pecas = somar(cheios, (p) => p.qtd);
  return (
    <section className={`box card estq-dep${d.ativo ? '' : ' apagado'}`}>
      <div className="topo"><h2 style={{ margin: 0 }}>{d.nome}</h2><span className={`tag ${d.ativo ? 'ok' : ''}`}>{d.ativo ? 'Ativo' : 'Inativo'}</span></div>
      {d.endereco && <div className="muted">{d.endereco}</div>}
      <div className="muted">Responsável: {d.responsavel || '—'}{d.contato && ` · ${d.contato}`}</div>
      {d.como_chegar && <div className="muted">{d.como_chegar}</div>}
      <div className="estq-dep-n"><span><b>{numBr(cheios.length)}</b> {cheios.length === 1 ? 'item' : 'itens'}</span><span><b>{numBr(pecas)}</b> {pecas === 1 ? 'peça' : 'peças'}</span></div>
      <div className="acoes"><button type="button" className="btn btn-ghost btn-sm" onClick={aoVer}>Ver itens</button>{' '}
        {aoEditar && <button type="button" className="btn btn-ghost btn-sm" onClick={aoEditar}>Editar</button>}</div>
    </section>
  );
}

export function Depositos({ dados: { depositos, porDeposito }, usuario, gravar, verDeposito, criando, fecharNovo }) {
  const [editando, setEditando] = useState(null);
  const aberto = criando ? {} : editando;
  return (
    <>
      <div className="cards">
        {depositos.map((d) => <Cartao key={d.id} deposito={d} porDeposito={porDeposito} aoVer={() => verDeposito(d.id)} aoEditar={usuario.admin && (() => setEditando(d))} />)}
        {!depositos.length && <Vazio>Nenhum depósito cadastrado.</Vazio>}
      </div>
      {aberto && <JanelaDeposito deposito={aberto} proximaOrdem={depositos.length + 1} empresaId={usuario.empresa_id}
        aoFechar={() => { setEditando(null); fecharNovo(); }} aoSalvar={(texto) => gravar(null, texto)} />}
    </>
  );
}

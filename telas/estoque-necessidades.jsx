// Estoque · aba Necessidades: a lista de compras do depósito.
import { conferir } from '../app/js/estoque-dados.js';
import { SITUACAO_NEC } from '../app/js/estoque-regras.js';
import { pode } from '../app/js/permissoes.js';
import { supabase } from '../app/js/supabase.js';
import { quandoFoi } from '../app/js/util.js';
import { CampoForm, textoOuNulo, useForm } from './comum/formulario.jsx';
import { JanelaCadastro } from './comum/janela.jsx';
import { Chips, Escolha, Vazio } from './comum/pecas.jsx';

const tabela = () => supabase.from('estoque_necessidades');
const SITUACOES = Object.entries(SITUACAO_NEC).map(([k, s]) => [k, s.nome]);

/** curta: só o resumo da aba Itens, sem mudar nada. */
export function TabelaNecessidades({ lista, usuarios, curta, aoMudar, aoApagar }) {
  if (!lista.length) return <Vazio>Nada para comprar agora.</Vazio>;
  return (
    <div className="tw"><table className="cartoes-movel">
      <thead><tr><th>O que falta</th><th>Para quê</th>{!curta && <><th>Pedido por</th><th>Quando</th></>}<th>Situação</th>{!curta && <th />}</tr></thead>
      <tbody>{lista.map((n) => (
        <tr key={n.id}>
          <td><b>{n.nome}</b></td>
          <td>{n.para_que || '—'}</td>
          {!curta && <><td>{usuarios.get(n.criado_por) || '—'}</td><td>{quandoFoi(n.criado_em)}</td></>}
          <td>{curta ? <span className={`tag ${SITUACAO_NEC[n.situacao].tag}`}>{SITUACAO_NEC[n.situacao].nome}</span>
            : <Escolha rotulo="Situação" valor={n.situacao} opcoes={SITUACOES} aoMudar={(s) => aoMudar(n, s)} />}</td>
          {!curta && <td className="dir">{pode('apagar') && <button type="button" className="btn-x" aria-label="Apagar" title="Apagar" onClick={() => aoApagar(n)}>×</button>}</td>}
        </tr>
      ))}</tbody>
    </table></div>
  );
}

function NovaNecessidade({ empresaId, aoFechar, aoSalvar }) {
  const form = useForm({});
  const salvar = async () => {
    const nome = textoOuNulo(form.v.nome);
    if (!nome) return 'Diga o que falta.';
    conferir(await tabela().insert({ nome, para_que: textoOuNulo(form.v.para_que), empresa_id: empresaId }).select('id'));
    aoFechar();
    aoSalvar();
  };
  return (
    <JanelaCadastro titulo="Nova necessidade" botao="Adicionar" aoSalvar={salvar} aoFechar={aoFechar}>
      <CampoForm form={form} nome="nome" rotulo="O que falta" placeholder="Ex.: Caixa para copos" />
      <CampoForm form={form} nome="para_que" rotulo="Para quê" placeholder="Ex.: guardar copos no depósito" />
    </JanelaCadastro>
  );
}

export function Necessidades({ dados: { necessidades, usuarios }, usuario, filtro, filtrar, gravar, criando, fecharNovo }) {
  const da = (situacao) => necessidades.filter((n) => !situacao || n.situacao === situacao);
  return (
    <>
      <Chips rotulo="Situação" valor={filtro.situacao} aoEscolher={(situacao) => filtrar({ situacao })} opcoes={[...SITUACOES, ['', 'Todas']].map(([k, nome]) => [k, `${nome} · ${da(k).length}`])} />
      <section className="box">
        <TabelaNecessidades lista={da(filtro.situacao)} usuarios={usuarios}
          aoMudar={(n, situacao) => gravar(async () => conferir(await tabela().update({ situacao }).eq('id', n.id).select('id')))}
          aoApagar={(n) => gravar(async () => conferir(await tabela().delete().eq('id', n.id).select('id')), 'Necessidade apagada.')} />
      </section>
      {criando && <NovaNecessidade empresaId={usuario.empresa_id} aoFechar={fecharNovo} aoSalvar={() => { filtrar({ situacao: 'a_comprar' }); gravar(null, 'Necessidade adicionada.'); }} />}
    </>
  );
}

// Janelas da Lista de frete: Registrar saída, Registrar retorno e Copiar de outro evento.
import { useEffect, useState } from 'react';
import { gravarMovimentos, mapaNoDeposito } from '../app/js/estoque-dados.js';
import { agoraLocal } from '../app/js/estoque-movimento.js';
import { linhasSaida, movimentosRetorno, movimentosSaida, ordenarFrete } from '../app/js/estoque-regras.js';
import { dataCurta, lerNumero, numBr, paraIso } from '../app/js/util.js';
import { CampoForm, useForm } from './comum/formulario.jsx';
import { JanelaCadastro } from './comum/janela.jsx';
import { Vazio } from './comum/pecas.jsx';
import { plural } from './comum/texto.js';
import { contar } from './estoque-pecas.jsx';
import { N, somar } from './estoque-regras.js';

const naOrdem = ({ grupos, linhas }) => ordenarFrete(grupos, linhas).flatMap((b) => b.linhas);
/** Lista editável: [itens, (posição, mudou) => void, setItens]. */
function useItens(inicial) {
  const [itens, setItens] = useState(inicial);
  return [itens, (k, mudou) => setItens((l) => l.map((x, i) => (i === k ? { ...x, ...mudou } : x))), setItens];
}
const Celula = ({ largura, ...campo }) => <input inputMode="decimal" style={{ maxWidth: largura }} {...campo} />;

export function JanelaSaida({ evento, dados, usuario, aoFechar, aoRegistrar }) {
  const [itens, mudar] = useItens(() => linhasSaida(naOrdem(dados), mapaNoDeposito(dados.base.porDeposito)).map((e) => ({ ...e, qtd: numBr(e.qtd) })));
  const form = useForm({ data: agoraLocal(), volta_prevista: evento.data_fim || evento.data_evento });
  const escolhas = itens.map((e) => ({ ...e, qtd: lerNumero(e.qtd) || 0 }));
  const marcadas = escolhas.filter((e) => e.marcado && e.qtd > 0), pecas = somar(marcadas, (e) => e.qtd);
  const avulsos = dados.linhas.filter((l) => !l.estoque_item_id).length;
  const nomeDeposito = (id) => dados.base.depositos.find((d) => d.id === id)?.nome || '—';

  const salvar = async () => {
    const demais = escolhas.find((e) => e.marcado && (e.qtd < 0 || e.qtd > e.max));
    if (demais) return `"${demais.nome}": no máximo ${numBr(demais.max)} (o que há no depósito e falta sair).`;
    await gravarMovimentos(movimentosSaida(escolhas, { ...form.v, evento_id: evento.id, data: paraIso(form.v.data) }));
    aoFechar();
    aoRegistrar(`Saída registrada: ${plural(marcadas.length, 'item', 'itens')}, ${contar(pecas, 'peça', 'peças')}.`);
  };
  return (
    <JanelaCadastro larga titulo={`Registrar saída · ${evento.nome}`} nota={`Lançado por ${usuario.nome}`} travado={!marcadas.length} aoSalvar={salvar} aoFechar={aoFechar}
      botao={marcadas.length ? `Registrar saída · ${plural(marcadas.length, 'item', 'itens')}, ${numBr(pecas)} peças` : 'Registrar saída'}>
      <div className="form-grid">
        <CampoForm form={form} nome="responsavel" rotulo="Responsável (quem levou)" placeholder="Nome de quem pegou no depósito" />
        <CampoForm form={form} nome="data" rotulo="Data e hora" tipo="datetime-local" />
        <CampoForm form={form} nome="transporte" rotulo="Transporte" placeholder="Ex.: caminhão Jean, carro da Yasmini" />
        <CampoForm form={form} nome="volta_prevista" rotulo="Volta prevista" tipo="date" />
      </div>
      {itens.length > 0 ? <div className="tw"><table className="cartoes-movel frete-saida">
        <thead><tr><th /><th>Item</th><th className="dir">Na lista</th><th>Sai de</th><th className="dir">Qtd que saiu</th><th>No depósito</th></tr></thead>
        <tbody>{itens.map((e, k) => (
          <tr key={e.id}>
            <td><input type="checkbox" aria-label="Saiu" checked={e.marcado} disabled={!e.max} onChange={(x) => mudar(k, { marcado: x.target.checked })} /></td>
            <td><b>{e.nome}</b></td>
            <td className="dir">{numBr(e.pendente)}</td>
            <td>{nomeDeposito(e.deposito_id)}</td>
            <td className="dir"><Celula largura={80} aria-label="Quantidade que saiu" value={e.qtd} disabled={!e.max} onChange={(x) => mudar(k, { qtd: x.target.value })} /></td>
            <td>{e.aviso ? <span className="txt-bad">{e.aviso}</span> : <span className="muted">ok</span>}</td>
          </tr>
        ))}</tbody>
      </table></div> : <Vazio>Nada do estoque esperando para sair.</Vazio>}
      <p className="muted" style={{ margin: 0 }}>Desmarcado continua reservado.{avulsos > 0 && ` ${plural(avulsos, 'item avulso', 'itens avulsos')} (bebidas, copos, compras) não ${avulsos === 1 ? 'entra' : 'entram'} aqui: não mexem no estoque.`}</p>
    </JanelaCadastro>
  );
}

const PARTES = ['ok', 'avaria', 'perda'];
const resumoDoRetorno = ({ ok, avaria, perda, fica }) => `Retorno registrado: ${numBr(ok)} de volta ao depósito${avaria ? `, ${numBr(avaria)} em manutenção` : ''}${perda ? `, ${contar(perda, 'perdida', 'perdidas')}` : ''}${fica ? `; ${contar(fica, 'continua', 'continuam')} fora` : ''}.`;

export function JanelaRetorno({ evento, dados, usuario, aoFechar, aoRegistrar }) {
  const [itens, mudar, setItens] = useItens(() => naOrdem(dados).filter((l) => l.estoque_item_id && N(l.fora) > 0)
    .map((linha) => ({ linha, ok: '', avaria: '', perda: '', para_deposito_id: linha.deposito_id, obs: '' })));
  const form = useForm({ data: agoraLocal() });
  const depositos = dados.base.depositos.filter((d) => d.ativo);
  const digitado = (e, parte) => lerNumero(e[parte] || '0');
  const soma = (parte) => somar(itens, (e) => digitado(e, parte));
  const fica = somar(itens, (e) => Math.max(0, N(e.linha.fora) - somar(PARTES, (p) => digitado(e, p))));

  const salvar = async () => {
    const entradas = itens.map((e) => ({ ...e, ...Object.fromEntries(PARTES.map((p) => [p, digitado(e, p)])) }));
    const { erro, movs, resumo } = movimentosRetorno(entradas, { evento_id: evento.id, responsavel: form.v.responsavel, data: paraIso(form.v.data) });
    if (erro) return erro;
    await gravarMovimentos(movs);
    aoFechar();
    aoRegistrar(resumoDoRetorno(resumo));
  };
  return (
    <JanelaCadastro larga titulo={`Registrar retorno · ${evento.nome}`} nota={`Lançado por ${usuario.nome}`} botao="Registrar retorno" aoSalvar={salvar} aoFechar={aoFechar}>
      <div className="form-grid">
        <CampoForm form={form} nome="responsavel" rotulo="Responsável (quem devolveu)" placeholder="Nome de quem trouxe de volta" />
        <CampoForm form={form} nome="data" rotulo="Data e hora" tipo="datetime-local" />
      </div>
      <div><button type="button" className="btn btn-ghost btn-sm" onClick={() => setItens((l) => l.map((e) => ({ ...e, ok: numBr(e.linha.fora) })))}>Marcar tudo como voltou ok</button></div>
      <div className="tw"><table className="cartoes-movel frete-retorno">
        <thead><tr><th>Item</th><th className="dir">Fora</th><th className="dir">Voltou ok</th><th className="dir">Com avaria → manutenção</th><th className="dir">Não voltou → perda</th><th>Volta para</th><th>Obs.</th></tr></thead>
        <tbody>{itens.map((e, k) => (
          <tr key={e.linha.id}>
            <td><b>{e.linha.item_nome}</b></td>
            <td className="dir">{numBr(e.linha.fora)}</td>
            {PARTES.map((p) => <td key={p} className="dir"><Celula largura={70} placeholder="0" aria-label={p} value={e[p]} onChange={(x) => mudar(k, { [p]: x.target.value })} /></td>)}
            <td><select aria-label="Volta para" value={e.para_deposito_id} onChange={(x) => mudar(k, { para_deposito_id: Number(x.target.value) })}>{depositos.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</select></td>
            <td><input placeholder="Ex.: tela trincada" aria-label="Observação" value={e.obs} onChange={(x) => mudar(k, { obs: x.target.value })} /></td>
          </tr>
        ))}</tbody>
      </table></div>
      <p className="muted" style={{ margin: 0 }}>Resumo: {contar(soma('ok'), 'volta', 'voltam')} ao depósito · {numBr(soma('avaria'))} para manutenção · {numBr(soma('perda'))} perda · {contar(fica, 'continua', 'continuam')} fora. Em branco = continua fora (retorno parcial).</p>
    </JanelaCadastro>
  );
}

export function JanelaCopiar({ lista, grupos, aoFechar, aoCopiar }) {
  const [eventos, setEventos] = useState(null);
  const [erro, setErro] = useState('');
  const form = useForm({});
  useEffect(() => { lista.outrasListas().then((l) => { setEventos(l); form.mudar('evento', l[0]?.id); }, (e) => setErro(e.message)); }, []);
  const salvar = async () => {
    const n = await lista.copiarDe(Number(form.v.evento), grupos);
    aoFechar();
    aoCopiar(`${plural(n, 'item copiado', 'itens copiados')}.`);
  };
  return (
    <JanelaCadastro titulo="Copiar lista de outro evento" botao="Copiar" travado={!eventos?.length} aoSalvar={salvar} aoFechar={aoFechar}>
      {erro ? <div className="msg msg-erro">{erro}</div> : !eventos ? <div className="muted">Carregando eventos…</div> : !eventos.length ? <Vazio>Nenhum outro evento com lista de frete.</Vazio> : <>
        <CampoForm form={form} nome="evento" rotulo="Evento" tipo="escolha" opcoes={eventos.map((e) => [e.id, [e.nome, e.data && dataCurta(e.data), plural(e.n, 'item', 'itens')].filter(Boolean).join(' · ')])} />
        <p className="muted" style={{ margin: 0 }}>Os grupos e itens entram no fim desta lista, sem marcar separado. Itens do estoque já entram reservados.</p>
      </>}
    </JanelaCadastro>
  );
}

// Aba Artístico do evento: atrações e, da escolhida, custos (itens da planilha), hospedagem, roomlist e transporte. Também a Lineup.
import { useEffect, useState } from 'react';
import { atracoesEmOrdem, daAtracao } from './artistico-regras.js';
import { abrirAba, CaminhoEvento } from './comum/evento.jsx';
import { Aviso, Cabecalho, Chips } from './comum/pecas.jsx';
import { Lineup } from './lineup.jsx';
import { Roomlist } from './roomlist.jsx';
import { buscar } from './artistico-dados.js';
import { Indicadores, CartaoAtracao, FichaAtracao, Custos, Hospedagens, Transportes, BarraDaLineup } from './artistico-quadros.jsx';
import { acoesDeAtracao, acoesDeCusto, acoesDeTransporte } from './artistico-acoes.js';
import { acoesDeHospedagem, acoesDaRoomlist } from './artistico-hospedagem.js';

/** Escolha que fica guardada neste navegador. */
function useGuardado(chave, inicial) {
  const [valor, setValor] = useState(() => localStorage.getItem(chave) ?? inicial);
  return [valor, (v) => { localStorage.setItem(chave, v); setValor(v); }];
}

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
  const { salvarHorario, novaAtracao, editarAtracao, marcarNaGrade, copiarLineup } = acoesDeAtracao({ evento, d, incluir, tentar, trocar, recusar, setAtId, tirar, lista, passo });

  // ---------- custos ----------
  const { custos } = acoesDeCusto({ tentar, trocar, admin, recusar, d });

  // ---------- hospedagem ----------
  const { editarHospedagem } = acoesDeHospedagem({ d, admin, recusar, evento, dela, hospedesDe, tentar, tirar, usuario, setD, trocar, a, incluir, setHospId });

  const roomlist = acoesDaRoomlist({ tentar, hosp, incluir, recusar, trocar, tirar, evento, a, nomeHotel, hospedesDe });

  // ---------- transporte ----------
  const { editarTrecho } = acoesDeTransporte({ dela, d, tentar, tirar, recusar, trocar, incluir, a });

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
          <BarraDaLineup passo={passo} setPasso={setPasso} copiarLineup={copiarLineup} />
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

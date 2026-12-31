// Editar evento (?id=): dados e telas do evento, com um "Salvar" só.
import { useEffect, useState } from 'react';
import { pode } from '../app/js/permissoes.js';
import { supabase } from '../app/js/supabase.js';
import { avisar } from '../app/js/util.js';
import { CaminhoEvento, montarMenuDoEvento, SemEvento } from './comum/evento.jsx';
import { limparDados, validarDados } from './comum/evento-regras.js';
import { buscarModulos, buscarParametros, DadosEvento, TelasEvento, useDados } from './comum/form-evento.jsx';
import { Cabecalho } from './comum/pecas.jsx';
import { abrirTela, ok } from './comum/tela.jsx';

const id = Number(new URLSearchParams(location.search).get('id'));

async function buscar(usuario) {
  const evento = id ? ok(await supabase.from('eventos').select('*').eq('id', id).maybeSingle()) : null;
  if (!evento) return null;
  const [ligadas, modulos, parametros] = await Promise.all([
    supabase.from('evento_modulos').select('modulo').eq('evento_id', id).eq('ativo', true).then(ok),
    buscarModulos(),
    buscarParametros(),
  ]);
  const ativos = ligadas.map((m) => m.modulo);
  document.title = `Backstage · Editar ${evento.nome}`;
  montarMenuDoEvento(usuario, evento, ativos, null);
  return { evento, ativos: new Set(ativos), modulos, parametros };
}

/** Como o evento aparece nos campos: sem nulos e com a hora sem os segundos. */
const paraCampos = (e) => ({
  ...Object.fromEntries(['nome', 'contratante', 'local', 'cidade', 'data_evento', 'data_fim', 'publico_estimado', 'status'].map((c) => [c, e[c] ?? ''])),
  hora_inicio: e.hora_inicio?.slice(0, 5) ?? '', hora_fim: e.hora_fim?.slice(0, 5) ?? '', exige_contratos: !!e.exige_contratos,
});

async function salvar(usuario, evento, telas, mudouData) {
  const r = await supabase.from('eventos').update(evento, { count: 'exact' }).eq('id', id);
  ok(r);
  if (!r.count) throw new Error('Você não tem permissão para editar este evento.');
  if (telas.length) {
    const alterado = { evento_id: id, alterado_por: usuario.id, alterado_em: new Date().toISOString() };
    const { error } = await supabase.from('evento_modulos').upsert(telas.map((t) => ({ ...alterado, ...t })), { onConflict: 'evento_id,modulo' });
    if (error) throw new Error(`Os dados foram salvos, mas as telas não: ${error.message}`);
  }
  // Mudou a data: o agente Mudança de data (migration 47) já deixou as sugestões prontas
  const { count } = mudouData
    ? await supabase.from('agente_sugestoes').select('id', { count: 'exact', head: true }).eq('evento_id', id).eq('agente', 'mudanca_data').eq('status', 'pendente')
    : {};
  avisar(`Alterações salvas.${count ? ` ${count} ${count === 1 ? 'data' : 'datas'} de hotel, transporte ou show ${count === 1 ? 'espera' : 'esperam'} sua aprovação na aba Agentes.` : ''}`);
  location.href = `evento.html?id=${id}`;
}

function EditarEvento({ usuario, dados }) {
  const { evento: original, ativos, modulos, parametros } = dados;
  const [evento, mudar] = useDados(() => paraCampos(original));
  const [ligadas, setLigadas] = useState(ativos);
  const [erros, setErros] = useState({});
  const [sujo, setSujo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const mudouData = evento.data_evento && evento.data_evento !== original.data_evento;

  // Avisa antes de sair com alterações não salvas
  useEffect(() => {
    if (!sujo || salvando) return undefined;
    const segurar = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', segurar);
    return () => window.removeEventListener('beforeunload', segurar);
  }, [sujo, salvando]);

  async function aoSalvar() {
    const novos = validarDados(evento);
    setErros(novos);
    if (Object.keys(novos).length) return;
    const telas = modulos.filter((m) => !m.sempre_ativo && m.disponivel && ligadas.has(m.codigo) !== ativos.has(m.codigo))
      .map((m) => ({ modulo: m.codigo, ativo: ligadas.has(m.codigo) }));
    setSalvando(true); setErro('');
    try { await salvar(usuario, { ...limparDados(evento), status: evento.status }, telas, mudouData); } catch (e) {
      console.error(e);
      setErro(`Não foi possível salvar. ${e?.message || ''}`.trim());
      setSalvando(false);
    }
  }
  return (
    <>
      <Cabecalho titulo="Editar evento" acima={<><CaminhoEvento evento={original} /> / Editar</>} />
      <section className="box">
        <h2>Dados do evento</h2>
        <DadosEvento evento={evento} aoMudar={(campo, valor) => { setSujo(true); mudar(campo, valor); }} erros={erros} parametros={parametros} comStatus />
        {mudouData && (
          <div className="msg msg-info" style={{ marginTop: 12 }}>
            A data do evento (dia 0) mudou: prazos de documentos e o cronograma acompanham a nova data, porque são guardados como D-x.
          </div>
        )}
      </section>
      <section className="box">
        <h2>Telas do evento</h2>
        <TelasEvento modulos={modulos} ligadas={ligadas} aoMudar={(novas) => { setSujo(true); setLigadas(novas); }}>
          Desligar uma tela só a esconde: nada é apagado e, ao religar, tudo volta. Ligar a Documentação cria os documentos padrão que faltarem.
        </TelasEvento>
      </section>
      {erro && <div className="msg msg-erro" role="alert">{erro}</div>}
      <div className="acoes">
        <div className="dir">
          <a className="btn btn-ghost" href={`evento.html?id=${id}`}>Cancelar</a>
          <button type="button" className="btn btn-primary" disabled={salvando} onClick={aoSalvar}>{salvando ? 'Salvando…' : 'Salvar alterações'}</button>
        </div>
      </div>
    </>
  );
}

abrirTela('eventos', {
  Tela: ({ usuario, dados }) => (dados ? <EditarEvento usuario={usuario} dados={dados} /> : <SemEvento />),
  buscar,
  podeVer: () => pode('evento.editar'),
  semAcesso: 'Editar evento é só para gestores e planejamento.',
  erro: 'Não foi possível carregar o evento. Recarregue a página em instantes.',
});

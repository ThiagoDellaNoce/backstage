// Telas que são abas de um evento (?id=): confere o evento, monta o submenu e as abas, busca os dados e desenha.
import { supabase } from '../../app/js/supabase.js';
import { abasDoEvento, montarLayout } from '../../app/js/layout.js';
import { MEMORIAS } from '../../app/js/util.js';
import { abrirTela, ok } from './tela.jsx';
import { Abas } from './pecas.jsx';

export const SemEvento = () => <div className="msg msg-info">Evento não encontrado, ou você não está na equipe dele. <a href="eventos.html">Voltar para Eventos</a></div>;

/** Menu lateral com o submenu do evento. ativos: telas ligadas; aba: a que está aberta. Devolve as abas. */
export function montarMenuDoEvento(usuario, evento, ativos, aba) {
  const abas = abasDoEvento(ativos);
  montarLayout(usuario, 'eventos', { evento, abas, aba, memorias: Object.keys(MEMORIAS).filter((k) => ativos.includes(k)) });
  return abas;
}

/**
 * @param {string} aba  código da aba (app/js/abas-evento.js)
 * @param {object} t
 * @param {string} t.titulo        nome da aba, no título da página e nos avisos
 * @param {Function} t.Tela        componente; recebe { usuario, evento, abas, dados }
 * @param {Function} [t.buscar]    async (evento, usuario, ativos) => dados da tela; ativos: telas ligadas no evento
 * @param {string} [t.colunas]     colunas do evento
 * @param {Function} [t.podeVer]   (usuario) => boolean
 * @param {string} [t.semAcesso]   aviso para quem não pode ver
 * @param {object} [t.bloqueio]   { podeVer, semAcesso } conferido antes de buscar o evento; o aviso volta para o Painel
 * @param {string|Function} [t.erro]
 */
export const abrirAba = (aba, { titulo, Tela, buscar, colunas = 'id, nome, data_evento, data_fim, publico_estimado, status', podeVer = () => true, semAcesso, bloqueio, erro }) => abrirTela('eventos', {
  ...bloqueio,
  erro,
  async buscar(usuario) {
    const id = Number(new URLSearchParams(location.search).get('id'));
    const evento = id ? ok(await supabase.from('eventos').select(colunas).eq('id', id).maybeSingle()) : null;
    if (!evento) return { aviso: <SemEvento /> };
    if (!podeVer(usuario)) return { aviso: <><h1>{titulo}</h1><div className="msg msg-info">{semAcesso} <a href={`evento.html?id=${id}`}>Voltar para o evento</a></div></> };
    const modulos = ok(await supabase.from('evento_modulos').select('modulo, ativo').eq('evento_id', id));
    const ativos = modulos.filter((m) => m.ativo).map((m) => m.modulo);
    document.title = `Backstage · ${titulo} · ${evento.nome}`;
    const itens = montarMenuDoEvento(usuario, evento, ativos, aba).map((a) => ({ href: `${a.href}?id=${id}`, nome: a.nome, ativa: a.codigo === aba }));
    return { evento, abas: <Abas rotulo="Seções do evento" itens={itens} />, dados: await buscar?.(evento, usuario, ativos) };
  },
  Tela: ({ usuario, dados: { aviso, ...resto } }) => aviso ?? <Tela usuario={usuario} {...resto} />,
});

/** Caminho de volta, no alto da aba: Eventos / nome do evento. */
export const CaminhoEvento = ({ evento }) => <><a href="eventos.html">Eventos</a> / <a href={`evento.html?id=${evento.id}`}>{evento.nome}</a></>;

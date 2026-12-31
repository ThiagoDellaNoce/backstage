// O que as telas de tarefas têm em comum: a linha da lista e as ações (abrir, concluir, criar).
// O painel lateral e a janela de nova tarefa são de app/js/tarefa-painel.js e tarefas-comum.js, usados também pelas telas antigas.
import { useEffect, useState } from 'react';
import {
  janelaTarefa, nomeResponsavel, podeResponder, prazoInfo, resumoItem, tarefasBanco, textoErro, TIPO, tituloCurto,
} from '../../app/js/tarefas-comum.js';
import { abrirTarefa } from '../../app/js/tarefa-painel.js';
import { dataCurta } from '../../app/js/util.js';
import { Abas, comoBotao } from './pecas.jsx';
import { plural } from './texto.js';

export const AbasControle = ({ ativa }) => (
  <Abas rotulo="Controle de tarefas" itens={[
    { href: 'controle-tarefas.html', nome: 'Todas as tarefas', ativa: ativa === 'lista' },
    { href: 'desempenho.html', nome: 'Desempenho', ativa: ativa === 'desempenho' },
  ]} />
);

/**
 * As tarefas da tela e o que dá para fazer com elas. Tudo que muda no banco busca a lista de novo.
 * @param {object} o  { usuario, usuarios: [{id, nome}], inicial: v_tarefas[], buscar: async () => v_tarefas[] }
 */
export function useTarefas({ usuario, usuarios, inicial, buscar }) {
  const [tarefas, setTarefas] = useState(inicial);
  const recarregar = async () => { try { setTarefas(await buscar()); } catch (e) { console.error(e); } };
  const tentar = async (oQue, agir) => {
    try { return await agir(); } catch (e) { console.error(e); alert(`Não foi possível ${oQue}. ${textoErro(e)}`); return null; }
  };
  useEffect(() => {   // criada pelo botão + (app/js/flutuante.js)
    document.addEventListener('backstage:tarefa-criada', recarregar);
    return () => document.removeEventListener('backstage:tarefa-criada', recarregar);
  }, []);

  const abrir = (t) => abrirTarefa(t.id, usuario, { usuarios, aoMudar: recarregar });
  return {
    tarefas,
    abrir,
    concluir: (t) => tentar(`concluir "${tituloCurto(t)}"`, async () => { await tarefasBanco.responder(t.id, 'concluir'); await recarregar(); }),
    /** contexto: { evento } fixo ou { eventos } para escolher; usuarios que podem receber */
    async criar(contexto) {
      const campos = await janelaTarefa({ usuarios, eu: usuario, ...contexto });
      if (campos) await tentar('criar a tarefa', async () => { const id = await tarefasBanco.criar(campos); await recarregar(); abrir({ id }); });
    },
  };
}

function Marca({ tarefa: t, usuario, aoConcluir }) {
  const [salvando, setSalvando] = useState(false);
  if (t.status === 'cancelada') return <span className="t-check ok" title="Cancelada" aria-hidden="true">–</span>;
  if (t.status !== 'aberta') return <span className="t-check ok" title="Concluída" aria-hidden="true">✓</span>;
  if (t.tipo !== 'manual' || !podeResponder(t, usuario)) return <span className="t-check" title="Abra para responder" aria-hidden="true" />;
  const concluir = async (e) => { e.stopPropagation(); setSalvando(true); await aoConcluir(t); setSalvando(false); };
  return <button type="button" className="t-check" title="Concluir" aria-label="Concluir" disabled={salvando} onClick={concluir} />;
}

/** Uma linha da lista. comEvento: título com o nome do evento (lista que mistura eventos). */
export function LinhaTarefa({ tarefa: t, usuario, comEvento = false, aoAbrir, aoConcluir }) {
  const p = prazoInfo(t), feita = t.status !== 'aberta';
  const quando = feita ? `${t.status === 'cancelada' ? 'cancelada' : 'feita'} ${dataCurta((t.concluida_em || '').slice(0, 10))}` : p.texto;
  return (
    <div className={`tarefa${feita ? ' feita' : ''}${p.atrasada ? ' atrasada' : ''}`} aria-label={`Abrir tarefa: ${t.titulo_final}`} {...comoBotao(() => aoAbrir(t))}>
      <Marca tarefa={t} usuario={usuario} aoConcluir={aoConcluir} />
      <div className="t-txt"><b>{comEvento ? t.titulo_final : tituloCurto(t)}</b><span className="muted">{resumoItem(t)}</span></div>
      <span className={`selo-tarefa tt-${t.tipo}`}>{TIPO[t.tipo].nome}</span>
      <span className="muted t-resp">{nomeResponsavel(t)}</span>
      <span className={`t-prazo ${p.cls}`}>{quando}</span>
    </div>
  );
}

/** Gavetas recolhidas, guardadas no navegador em `chave`: [Set, (chaves, recolher) => void]. */
export function useRecolhidos(chave) {
  const [recolhidos, setRecolhidos] = useState(() => { try { return new Set(JSON.parse(localStorage.getItem(chave))); } catch { return new Set(); } });
  const recolher = (chaves, fechar) => {
    const novo = new Set(recolhidos);
    for (const k of chaves) if (fechar) novo.add(k); else novo.delete(k);
    setRecolhidos(novo);
    try { localStorage.setItem(chave, JSON.stringify([...novo])); } catch { /* sem localStorage */ }
  };
  return [recolhidos, recolher];
}

/** "Recolher todos" ou "Abrir todos"; só aparece com mais de uma gaveta. */
export function BotaoGavetas({ chaves, recolhidos, recolher }) {
  if (chaves.length < 2) return null;
  const fechadas = chaves.every((k) => recolhidos.has(k));
  return <button type="button" className="btn btn-ghost btn-sm" onClick={() => recolher(chaves, !fechadas)}>{fechadas ? '▾ Abrir todos' : '▸ Recolher todos'}</button>;
}

/** Um grupo de tarefas que abre e fecha. resumo: textos depois do nome; eventoId: mostra o link para as tarefas do evento; o resto vai para cada LinhaTarefa. */
export function GavetaTarefas({ chave, nome, resumo, eventoId, tarefas, recolhidos, recolher, ...linha }) {
  const fechada = recolhidos.has(chave), atrasadas = tarefas.filter((t) => prazoInfo(t).atrasada).length;
  return (
    <>
      <div className={`tarefas-grupo${fechada ? ' recolhido' : ''}`}>
        <button type="button" className="grupo-gaveta" aria-expanded={!fechada} title={`${fechada ? 'Mostrar' : 'Recolher'} estas tarefas`} onClick={() => recolher([chave], !fechada)}>
          <span className="seta" aria-hidden="true">{fechada ? '▸' : '▾'}</span><b>{nome}</b>{' '}
          <span className="muted">· {[...resumo, plural(tarefas.length, 'tarefa', 'tarefas')].filter(Boolean).join(' · ')}
            {atrasadas > 0 && <> · <span className="txt-bad">{plural(atrasadas, 'atrasada', 'atrasadas')}</span></>}</span>
        </button>
        {eventoId && <a href={`tarefas.html?id=${eventoId}`} style={{ fontSize: 13 }}>Tarefas do evento →</a>}
      </div>
      {!fechada && tarefas.map((t) => <LinhaTarefa key={t.id} tarefa={t} {...linha} />)}
    </>
  );
}

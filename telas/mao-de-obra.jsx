// Mão de obra do evento ?id=: 5 quadros (fornecedor × dia D-x) com quantas pessoas vão em cada dia, valor unitário e valor final.
// Cada linha é um item da planilha (categoria Staff); os dias ficam em mao_obra_dias (migration 43) e o banco sobe a soma para a planilha.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { pode } from '../app/js/permissoes.js';
import { supabase } from '../app/js/supabase.js';
import { brl, diasEntre, dinBr, FECHADO, hoje, lerNumero, numBr, SITUACAO } from '../app/js/util.js';
import { abrirAba, CaminhoEvento } from './comum/evento.jsx';
import { Cabecalho } from './comum/pecas.jsx';
import { ok } from './comum/tela.jsx';
import { diaDaGrade, diarias, lerPessoas, periodo, QUADROS, totais, valorFinal } from './mao-de-obra-regras.js';

// ---------- banco ----------
const id = Number(new URLSearchParams(location.search).get('id'));
const COLUNAS = 'id, catalogo_item_id, fornecedor_nome, fornecedor_sem_cadastro, quantidade, frequencia, valor_unitario, situacao, ordem';

async function buscar(evento, usuario, ativos) {
  const [cat, pla, dias, fornecedores, equipe, resp] = (await Promise.all([
    supabase.from('catalogo_itens').select('id, mao_obra').not('mao_obra', 'is', null),
    supabase.from('v_planilha').select(COLUNAS).eq('evento_id', id),
    supabase.from('mao_obra_dias').select('planilha_item_id, dia_relativo, quantidade').eq('evento_id', id),
    supabase.from('fornecedores').select('id, nome').eq('ativo', true).order('nome'),
    supabase.from('evento_equipe').select('usuario_id, usuarios(nome, ativo)').eq('evento_id', id),
    supabase.from('mao_obra_responsaveis').select('quadro, usuario_id').eq('evento_id', id),
  ])).map(ok);
  const quadroDe = new Map(cat.map((c) => [c.id, c.mao_obra]));
  const linhas = pla.filter((i) => quadroDe.has(i.catalogo_item_id)).map((i) => ({ ...i, quadro: quadroDe.get(i.catalogo_item_id), dias: new Map() }));
  const porId = new Map(linhas.map((l) => [l.id, l]));
  for (const d of dias) porId.get(d.planilha_item_id)?.dias.set(d.dia_relativo, d.quantidade);
  return {
    ligada: ativos.includes('mao_de_obra'), linhas, fornecedores,
    catalogo: Object.fromEntries(cat.map((c) => [c.mao_obra, c.id])),   // quadro → item do catálogo
    equipe: equipe.filter((e) => e.usuarios?.ativo).map((e) => ({ id: e.usuario_id, nome: e.usuarios.nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    responsaveis: Object.fromEntries(resp.map((r) => [r.quadro, r.usuario_id])),
  };
}

const banco = {
  /** Grava as pessoas dos dias de uma linha: [{ dia, pessoas }] (0 = apaga o dia). */
  async marcar(itemId, lista) {
    const gravar = lista.filter((x) => x.pessoas > 0).map((x) => ({ evento_id: id, planilha_item_id: itemId, dia_relativo: x.dia, quantidade: x.pessoas }));
    const apagar = lista.filter((x) => !x.pessoas).map((x) => x.dia);
    if (gravar.length) ok(await supabase.from('mao_obra_dias').upsert(gravar, { onConflict: 'planilha_item_id,dia_relativo' }));
    if (apagar.length) ok(await supabase.from('mao_obra_dias').delete().eq('planilha_item_id', itemId).in('dia_relativo', apagar));
  },
  /** Novo fornecedor no quadro = novo item na planilha. */
  async criar(catalogoItemId, fornecedor) {
    const n = ok(await supabase.from('planilha_itens').insert({ evento_id: id, catalogo_item_id: catalogoItemId, fornecedor_nome: fornecedor,
      unidade: 'Diária', quantidade: 0, frequencia: 1, valor_unitario: 0 }).select('id').single());
    return this.ler(n.id);
  },
  async ler(itemId) { return ok(await supabase.from('v_planilha').select(COLUNAS).eq('id', itemId).single()); },
  async salvar(itemId, campos) {
    ok(await supabase.from('planilha_itens').update(campos).eq('id', itemId).eq('evento_id', id));
    return this.ler(itemId);
  },
  /** Quem recebe a tarefa diária do quadro (vazio = Planejamento). */
  async responsavel(quadro, usuarioId) {
    if (usuarioId) ok(await supabase.from('mao_obra_responsaveis').upsert({ evento_id: id, quadro, usuario_id: usuarioId }, { onConflict: 'evento_id,quadro' }));
    else ok(await supabase.from('mao_obra_responsaveis').delete().eq('evento_id', id).eq('quadro', quadro));
  },
  /** Tira da planilha (arquiva, como na Planilha de trabalho). */
  async tirar(itemId) { ok(await supabase.from('planilha_itens').update({ arquivado: true }).eq('id', itemId).eq('evento_id', id)); },
};

// ---------- peças ----------
/** Campo que só grava ao sair dele. aoMudar(texto) pode demorar: até lá fica o que foi digitado; depois vale `valor` (o salvo). */
function Campo({ valor, aoMudar, ...resto }) {
  const [texto, setTexto] = useState(null);
  async function sair() {
    if (texto === null) return;
    if (texto !== valor) await aoMudar(texto);
    setTexto((atual) => (atual === texto ? null : atual));
  }
  return <input value={texto ?? valor} onChange={(e) => setTexto(e.target.value)} onFocus={(e) => e.target.select()} onBlur={sair} {...resto} />;
}

const Resumo = ({ total: t }) => <>{numBr(t.diarias)} {t.diarias === 1 ? 'diária' : 'diárias'}{pode('valores') && <> · <b>{brl.format(t.valor)}</b></>}</>;

function ValorFinal({ linha: l }) {
  const digitado = !l.dias.size && Number(l.quantidade) > 0;
  const dica = digitado ? `Digitado na planilha: ${numBr(l.quantidade)} × ${numBr(l.frequencia)}. Ao marcar o 1º dia, passa a valer a soma dos dias.` : 'Valor final: diárias × valor unitário';
  return <b title={dica}>{digitado && 'ⓘ '}{brl.format(valorFinal(l))}</b>;
}

/** Quem recebe a tarefa das 16h deste quadro. Só gente da equipe do evento; ninguém escolhido = Planejamento. */
function Responsavel({ quadro: q, equipe, escolhido, aoEscolher }) {
  const dica = 'Recebe todo dia, às 16h, a tarefa de definir este quadro para o dia seguinte';
  if (!pode('tarefa.criar')) return <span className="mo-resp muted">Responsável: {equipe.find((u) => u.id === escolhido)?.nome || 'Planejamento'}</span>;
  return (
    <label className="mo-resp" title={dica}>Responsável{' '}
      <select aria-label={`Responsável por ${q.nome}. ${dica}`} value={equipe.some((u) => u.id === escolhido) ? escolhido : ''} onChange={(e) => aoEscolher(e.target.value || null)}>
        <option value="">Planejamento</option>
        {equipe.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
      </select></label>
  );
}

function Linha({ linha: l, evento, dias, travada, previa, aoMudarDia, aoMudarCampo, aoTirar }) {
  const nome = l.fornecedor_nome || 'fornecedor';
  const trava = travada ? { disabled: true, title: 'Item aprovado: só gestor e planejamento alteram' } : {};
  return (
    <tr data-id={l.id} className={l.situacao === 'cancelado' ? 'cancelada' : ''}>
      <td className="n"><div className="mo-lin">
        <div className="mo-forn">
          <Campo className="cel" list="mo-fornecedores" valor={l.fornecedor_nome || ''} aoMudar={(t) => aoMudarCampo(l, 'fornecedor_nome', t)} placeholder="Fornecedor" aria-label="Fornecedor" title={l.fornecedor_nome || ''} />
          <a className="sem-print" href={`${pode('valores') ? 'item' : 'planilha'}.html?id=${evento.id}&item=${l.id}`} title={`Abrir o item · ${SITUACAO[l.situacao]?.nome || ''}`} aria-label={`Abrir o item de ${nome}`}>↗</a>
          {!travada && pode('item.tirar') && <button type="button" className="x-linha sem-print" data-tirar="" title="Tirar (sai também da planilha)" aria-label={`Tirar ${nome}`} onClick={() => aoTirar(l)}>×</button>}
        </div>
        {pode('valores') && (
          <div className="mo-valor"><label><span data-diarias="">{diarias(l.dias)}</span> × <Campo className="cel num" data-unit="" inputMode="decimal" valor={Number(l.valor_unitario) ? dinBr(l.valor_unitario) : ''}
            aoMudar={(t) => aoMudarCampo(l, 'valor_unitario', t)} placeholder="unitário" aria-label={`Valor unitário de ${nome} (por pessoa, por dia)`} {...trava} /></label><span data-final=""><ValorFinal linha={l} /></span></div>
        )}
      </div></td>
      {dias.map(({ d, nome: rotulo, data, classe }) => {
        const n = previa?.dias.has(d) ? previa.pessoas : l.dias.get(d);
        return (
          <td key={d} className={`c${classe}${n ? ' tem' : ''}`} data-rot={rotulo} data-data={data}>
            <Campo data-dia={d} inputMode="numeric" maxLength={4} autoComplete="off" valor={n ? String(n) : ''} aoMudar={(t) => aoMudarDia(l, d, t)} aria-label={`${nome}, ${rotulo}`} {...trava} /></td>
        );
      })}
    </tr>
  );
}

/** Última linha do quadro: escrever o nome cria o fornecedor (e o item na planilha). */
function NovoFornecedor({ quadro: q, aoCriar }) {
  const [nome, setNome] = useState(''), [salvando, setSalvando] = useState(false);
  async function criar() {
    if (!nome.trim()) return;
    setSalvando(true);
    if (await aoCriar(q, nome.trim())) setNome('');
    setSalvando(false);
  }
  return <input className="cel" list="mo-fornecedores" placeholder="+ Fornecedor" aria-label={`Novo fornecedor em ${q.nome}`} value={nome} disabled={salvando} onChange={(e) => setNome(e.target.value)} onBlur={criar} />;
}

function Quadro({ quadro: q, evento, dias, linhas, catalogo, equipe, responsavel, travada, arrasto, acoes }) {
  const t = totais(linhas), adiciona = pode('item.adicionar') && catalogo[q.id];
  return (
    <section className="box mo-quadro" data-quadro={q.id} aria-label={q.nome}>
      <div className="cab-box"><h2>{q.nome}</h2><Responsavel quadro={q} equipe={equipe} escolhido={responsavel} aoEscolher={(u) => acoes.responsavel(q, u)} /><span className="muted" data-resumo=""><Resumo total={t} /></span></div>
      <div className="tw"><table className="mo">
        <thead><tr>
          <th className="n"><div className="mo-lin"><span>Fornecedor</span>{pode('valores') && <div className="mo-valor"><span>Diárias × unitário</span><span>Valor final</span></div>}</div></th>
          {dias.map((x) => <th key={x.d} className={x.classe}>{x.nome}<small>{x.data}</small></th>)}
        </tr></thead>
        <tbody>
          {linhas.map((l) => <Linha key={l.id} linha={l} evento={evento} dias={dias} travada={travada(l)} previa={arrasto?.id === l.id ? arrasto : null} aoMudarDia={acoes.mudarDia} aoMudarCampo={acoes.mudarCampo} aoTirar={acoes.tirar} />)}
          {adiciona ? <tr className="nova sem-print"><td className="n"><NovoFornecedor quadro={q} aoCriar={acoes.criar} /></td><td colSpan={dias.length} /></tr>
            : !linhas.length && <tr><td className="n vazio">Nenhum fornecedor ainda.</td><td colSpan={dias.length} /></tr>}
        </tbody>
        <tfoot><tr><td className="n">Pessoas no dia</td>{dias.map((x) => <td key={x.d} className={`c${x.classe}`} data-rot={x.nome} data-soma={x.d}>{t.porDia.get(x.d) || ''}</td>)}</tr></tfoot>
      </table></div>
    </section>
  );
}

// ---------- a grade: rolagem, teclado e arrastar ----------
/** Se os dias não couberem, os 5 quadros rolam juntos: o mesmo dia fica sempre na mesma posição. */
function useRolagemJunta(quadros) {
  const mandadas = useRef(new WeakMap());   // onde a tela pôs cada quadro: o scroll que ela mesma causa não puxa os outros (os largos param antes)
  function rolar(x, menos) {
    for (const r of quadros.current.querySelectorAll('.tw')) if (r !== menos) { r.scrollLeft = x; mandadas.current.set(r, r.scrollLeft); }
  }
  return {
    rolar,
    aoRolar({ target: r }) {
      if (!r.matches?.('.tw') || Math.abs((mandadas.current.get(r) ?? -9) - r.scrollLeft) < 1) return;
      mandadas.current.delete(r);
      rolar(r.scrollLeft, r);
    },
  };
}

/** Enter e ↓ descem, ↑ sobe, ← → mudam de dia. Fora dos dias, Enter só confirma o campo. */
function andarNaGrade(e) {
  const el = e.target;
  if (!el.matches('input') || !['Enter', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  if (el.dataset.dia == null) { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } return; }
  e.preventDefault();
  const dia = Number(el.dataset.dia), tr = el.closest('tr');
  const alvo = e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? tr.querySelector(`[data-dia="${dia + (e.key === 'ArrowRight' ? 1 : -1)}"]`)
    : (e.key === 'ArrowUp' ? tr.previousElementSibling : tr.nextElementSibling)?.querySelector(`[data-dia="${dia}"]`);
  if (alvo) alvo.focus(); else el.blur();
}

/** Arrastar com o mouse repete o número nos outros dias da mesma linha. aoSoltar(id da linha, [{ dia, pessoas }]). */
function useRepetirDias(aoSoltar) {
  const [arrasto, setArrasto] = useState(null);   // { id, de, pessoas, dias: Set }
  const agora = useRef(null), soltar = useRef(aoSoltar);
  soltar.current = aoSoltar;
  const mudar = (a) => { agora.current = a; setArrasto(a); };
  useEffect(() => {
    const fim = () => {
      const a = agora.current;
      if (!a) return;
      mudar(null);
      if (a.dias.size) soltar.current(a.id, [...a.dias].map((dia) => ({ dia, pessoas: a.pessoas })));
    };
    document.addEventListener('mouseup', fim);
    return () => document.removeEventListener('mouseup', fim);
  }, []);
  const linhaDe = (el) => Number(el.closest('tr').dataset.id);
  return [arrasto, {
    onMouseDown(e) {
      const el = e.target.closest('[data-dia]');
      const n = el && !el.disabled && e.button === 0 ? lerPessoas(el.value) : 0;
      mudar(n > 0 ? { id: linhaDe(el), de: Number(el.dataset.dia), pessoas: n, dias: new Set() } : null);
    },
    onMouseOver(e) {
      const a = agora.current, el = a && e.buttons & 1 ? e.target.closest('td')?.querySelector('[data-dia]') : null;
      if (!el || linhaDe(el) !== a.id) return;
      const fim = Number(el.dataset.dia);
      if (fim === a.de && !a.dias.size) return;
      document.activeElement?.blur();
      getSelection()?.removeAllRanges();
      const dias = new Set(a.dias);
      for (let d = Math.min(a.de, fim); d <= Math.max(a.de, fim); d++) if (d !== a.de) dias.add(d);
      mudar({ ...a, dias });
    },
    onDragStart: (e) => e.preventDefault(),   // senão o navegador arrasta o texto selecionado da célula
  }];
}

// ---------- a tela ----------
function MaoDeObra({ usuario, evento, abas, dados }) {
  const [linhas, setLinhas] = useState(dados.linhas);
  const [responsaveis, setResponsaveis] = useState(dados.responsaveis);
  const [aviso, setAviso] = useState(null);
  const [{ de, ate, duracao }, setPeriodo] = useState(() => periodo(evento, dados.linhas));
  const quadros = useRef(null), atual = useRef(linhas), irPara = useRef(null), focar = useRef(null);
  const { rolar, aoRolar } = useRolagemJunta(quadros);
  const [arrasto, eventosDoArrasto] = useRepetirDias((linhaId, lista) => marcar(linhaId, lista));

  // `atual` acompanha o que já mudou, para as gravações que terminam depois de outra mudança
  const trocar = (novas) => { atual.current = novas; setLinhas(novas); };
  const ler = (linhaId) => atual.current.find((l) => l.id === linhaId);
  const mudarLinha = (linhaId, campos) => trocar(atual.current.map((l) => (l.id === linhaId ? { ...l, ...campos } : l)));
  const erro = (e, texto) => { console.error(e); setAviso(`${texto} ${e?.message || ''}`.trim()); };
  const travada = (l) => FECHADO.has(l.situacao) && !usuario.admin;   // mesma trava das memórias

  function irParaDia(d) {
    const th = quadros.current.querySelector('table.mo thead th:nth-child(2)');
    rolar(Math.max(0, d - de) * (th?.offsetWidth || 36));
  }
  // Abre em hoje, se estiver no período; senão no primeiro dia marcado; sem nada marcado, em D-3
  useLayoutEffect(() => {
    const h = diasEntre(evento.data_evento, hoje()), marcados = linhas.flatMap((l) => [...l.dias.keys()]);
    irParaDia(irPara.current ?? (h >= de && h <= ate ? h : marcados.length ? Math.min(...marcados) : -3));
  }, [de, ate]);
  useEffect(() => {
    if (!focar.current) return;
    quadros.current.querySelector(`tr[data-id="${focar.current}"] ${pode('valores') ? '[data-unit]' : '[data-dia]'}`)?.focus({ preventScroll: true });
    focar.current = null;
  }, [linhas]);
  const mostrarDia = (novo) => { irPara.current = novo.de ?? novo.ate; setPeriodo((p) => ({ ...p, ...novo })); };

  /** Ganhou valor: vira "Estimado" (liberado para negociar), como na planilha. */
  async function estimar(linhaId) {
    const l = ler(linhaId);
    if (l && pode('valores') && l.situacao === 'sem_valor' && valorFinal(l) > 0) mudarLinha(linhaId, await banco.salvar(linhaId, { situacao: 'estimado' }));
  }
  const comDias = (dias, lista) => {
    const novos = new Map(dias);
    for (const x of lista) if (x.pessoas) novos.set(x.dia, x.pessoas); else novos.delete(x.dia);
    return novos;
  };
  /** Mostra na hora e grava; se o banco recusar, só estes dias voltam ao que eram. */
  async function marcar(linhaId, lista) {
    const antes = ler(linhaId).dias;
    mudarLinha(linhaId, { dias: comDias(antes, lista) });
    try {
      await banco.marcar(linhaId, lista);
      if (!antes.size && ler(linhaId)?.dias.size) mudarLinha(linhaId, { frequencia: 1 });   // o banco faz o mesmo no 1º dia marcado
      await estimar(linhaId);
      setAviso(null);
    } catch (e) {
      const l = ler(linhaId);
      if (l) mudarLinha(linhaId, { dias: comDias(l.dias, lista.map((x) => ({ dia: x.dia, pessoas: antes.get(x.dia) || 0 }))) });
      erro(e, 'Não foi possível salvar.');
    }
  }

  const acoes = {
    async mudarDia(l, dia, texto) {
      const pessoas = lerPessoas(texto);
      if (Number.isNaN(pessoas)) setAviso('Use só número inteiro de pessoas (ex.: 7).');
      else if (pessoas !== (l.dias.get(dia) || 0)) await marcar(l.id, [{ dia, pessoas }]);
    },
    async mudarCampo(l, campo, texto) {
      const valor = campo === 'valor_unitario' ? lerNumero(texto) ?? 0 : texto.trim() || null;
      if (campo === 'valor_unitario' && (Number.isNaN(valor) || valor < 0)) { setAviso('Use só números no valor (ex.: 180,00).'); return; }
      if (campo === 'valor_unitario' ? Number(l.valor_unitario) === valor : l.fornecedor_nome === valor) return;
      try {
        mudarLinha(l.id, await banco.salvar(l.id, { [campo]: valor }));
        await estimar(l.id);
        setAviso(null);
      } catch (e) { erro(e, 'Não foi possível salvar.'); }
    },
    /** true quando entrou. */
    async criar(q, nome) {
      try {
        const nova = { ...(await banco.criar(dados.catalogo[q.id], nome)), quadro: q.id, dias: new Map() };
        focar.current = nova.id;
        trocar([...atual.current, nova]);
        setAviso(null);
        return true;
      } catch (e) { erro(e, 'Não foi possível adicionar o fornecedor.'); return false; }
    },
    async tirar(l) {
      const q = QUADROS.find((x) => x.id === l.quadro);
      if (!confirm(`Tirar "${l.fornecedor_nome || 'este fornecedor'}" de ${q.nome}?\n\nO item sai também da Planilha de trabalho (é arquivado, não apagado).`)) return;
      try { await banco.tirar(l.id); trocar(atual.current.filter((x) => x.id !== l.id)); setAviso(null); }
      catch (e) { erro(e, 'Não foi possível tirar o fornecedor.'); }
    },
    async responsavel(q, usuarioId) {
      const antes = responsaveis[q.id];
      const por = (u) => setResponsaveis((r) => ({ ...r, [q.id]: u }));
      por(usuarioId);
      try { await banco.responsavel(q.id, usuarioId); setAviso(null); }
      catch (e) { por(antes); erro(e, 'Não foi possível mudar o responsável.'); }
    },
  };

  const dias = Array.from({ length: ate - de + 1 }, (_, i) => diaDaGrade(evento, de + i, duracao, hoje()));
  const doQuadro = (q) => linhas.filter((l) => l.quadro === q).sort((a, b) => (a.ordem || 1e9) - (b.ordem || 1e9) || a.id - b.id);
  return (
    <>
      <Cabecalho acima={<CaminhoEvento evento={evento} />} titulo={evento.nome} lado={<button type="button" className="btn btn-ghost" onClick={() => window.print()}>Imprimir</button>} />
      {aviso && <div className="msg msg-erro sem-print" role="status">{aviso}</div>}
      <div className="sem-print">{abas}</div>
      {!dados.ligada && <div className="msg msg-info sem-print">A tela Mão de obra está desligada neste evento. Gestão e planejamento ligam em Editar evento.</div>}
      <div className="crono-barra mo-barra">
        <span>Mão de obra do evento: <b id="mo-geral"><Resumo total={totais(linhas)} /></b></span>
        <span className="espaco" />
        <button type="button" className="btn-link sem-print" onClick={() => mostrarDia({ de: de - 1 })}>◀ mostrar dia antes</button>
        <button type="button" className="btn-link sem-print" onClick={() => mostrarDia({ ate: ate + 1 })}>mostrar dia depois ▶</button>
      </div>
      <div className="mo-quadros" ref={quadros} onScrollCapture={aoRolar} onKeyDown={andarNaGrade} {...eventosDoArrasto}>
        {QUADROS.map((q) => <Quadro key={q.id} quadro={q} evento={evento} dias={dias} linhas={doQuadro(q.id)} catalogo={dados.catalogo} equipe={dados.equipe} responsavel={responsaveis[q.id]} travada={travada} arrasto={arrasto} acoes={acoes} />)}
      </div>
      <datalist id="mo-fornecedores">{dados.fornecedores.map((f) => <option key={f.id} value={f.nome} />)}</datalist>
      <div className="regras sem-print">
        <div><b>Digite</b> quantas pessoas vão em cada dia. <span className="so-mouse"><b>Arraste</b> a partir de um número para repetir nos outros dias. Enter desce, setas andam pela grade.</span></div>
        <div>Cada linha é um item da <a href={`planilha.html?id=${evento.id}`}>Planilha de trabalho</a>: a soma dos dias vira a quantidade{pode('valores') && ' e o valor final sobe sozinho'}.</div>
        <div><b>Responsável</b> do quadro recebe, todo dia às 16h, a tarefa de definir o dia seguinte. Sem responsável, ela vai para o Planejamento. Só aparece quem está na equipe do evento.</div>
      </div>
    </>
  );
}

abrirAba('mao_de_obra', {
  titulo: 'Mão de obra',
  Tela: MaoDeObra,
  buscar,
  colunas: 'id, nome, data_evento, data_fim',
  erro: 'Não foi possível carregar a mão de obra. Recarregue a página em instantes.',
});

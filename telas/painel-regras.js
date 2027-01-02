// Contas do Painel (sem acesso ao banco nem à tela).
import { dataCurta, diasEntre, dx, FASE, hoje, PERIODO, somarDias } from '../app/js/util.js';

/** Status de evento que ainda está em andamento. */
export const ATIVOS = ['planejamento', 'montagem', 'operacao', 'desmontagem'];

/** Frase do dia: a mesma o dia todo, muda no dia seguinte. */
export function fraseDoDia(frases, data = hoje()) {
  if (!frases.length) return null;
  const n = Math.floor(Date.UTC(+data.slice(0, 4), +data.slice(5, 7) - 1, +data.slice(8, 10)) / 86400000);
  const lista = [...frases].sort((a, b) => a.id - b.id);
  return lista[n % lista.length].texto;
}

/** Monta a lista de pontos de atenção (levantados de prioridade alta, documentos e cronograma de hoje). */
export function pontosDeAtencao({ eventos, documentos, cronogramaHoje, pontosLevantados = [] }, h = hoje()) {
  const ev = Object.fromEntries(eventos.map((e) => [e.id, e]));
  const pontos = [];

  // Levantados pela equipe (abertos, prioridade 70+): entram no topo, da maior prioridade para a menor
  for (const p of pontosLevantados) {
    const e = ev[p.evento_id];
    if (!e) continue;
    pontos.push({ ordem: -2000 - p.prioridade, tag: 'bad', selo: `☠ ${p.prioridade}`, texto: `${p.mensagem} · ${e.nome}`,
      href: `pontos.html?id=${e.id}${p.planilha_item_id ? `&item=${p.planilha_item_id}` : ''}` });
  }

  for (const d of documentos) {
    const e = ev[d.evento_id];
    if (!e) continue;
    const nome = d.tipos_documento?.nome || d.descricao || 'Documento';
    if (d.status === 'indeferido') {
      pontos.push({ ordem: -1000, tag: 'bad', selo: 'Indeferido', texto: `${nome} · ${e.nome}` });
      continue;
    }
    if (d.prazo_dia_relativo == null) continue;
    const prazo = somarDias(e.data_evento, d.prazo_dia_relativo);
    const n = diasEntre(h, prazo);
    if (n < 0) pontos.push({ ordem: n, tag: 'bad', selo: 'Atrasado', texto: `${nome} · ${e.nome} · prazo ${dx(d.prazo_dia_relativo)} (${dataCurta(prazo, h)})` });
    else if (n === 0) pontos.push({ ordem: 0, tag: 'warn', selo: 'Vence hoje', texto: `${nome} · ${e.nome}` });
    else if (n <= 5) pontos.push({ ordem: n, tag: 'warn', selo: `Vence em ${n}d`, texto: `${nome} · ${e.nome} · ${dataCurta(prazo, h)}` });
  }

  // Cronograma de hoje: uma linha por evento + fase, juntando os setores
  const grupos = new Map();
  for (const c of cronogramaHoje) {
    if (!ev[c.evento_id] || !c.fase) continue;
    const k = `${c.evento_id}|${c.fase}`;
    if (!grupos.has(k)) grupos.set(k, { e: ev[c.evento_id], fase: c.fase, itens: new Set(), periodos: new Set() });
    const g = grupos.get(k);
    g.itens.add(c.titulo);
    if (c.periodo) g.periodos.add(c.periodo);
  }
  for (const g of grupos.values()) {
    const itens = [...g.itens];
    const resumo = itens.length > 3 ? `${itens.slice(0, 3).join(', ')} +${itens.length - 3}` : itens.join(', ');
    const per = ['manha', 'tarde', 'noite'].filter((p) => g.periodos.has(p)).map((p) => PERIODO[p]).join(', ');
    pontos.push({ ordem: 1, tag: 'info', selo: 'Hoje', texto: `${FASE[g.fase]}: ${resumo} · ${g.e.nome}${per ? ` · ${per}` : ''}` });
  }

  return pontos.sort((a, b) => a.ordem - b.ordem);
}

/** Segunda e domingo da semana de `h`. */
export function semana(h = hoje()) {
  const dow = new Date(h + 'T12:00').getDay(); // 0 = domingo
  const seg = somarDias(h, dow === 0 ? -6 : 1 - dow);
  return { inicio: seg, fim: somarDias(seg, 6) };
}

/** Eventos ativos que acontecem (ao menos um dia) nesta semana. */
export function eventosDaSemana(eventos, h = hoje()) {
  const { inicio, fim } = semana(h);
  return eventos.filter((e) => ATIVOS.includes(e.status) && e.data_evento <= fim && (e.data_fim || e.data_evento) >= inicio);
}

/** Fatos do banco → mesmo formato do resumo (quando a função não está publicada). */
export function prioridadesDosFatos(fatos, max = 6) {
  const ordem = { alta: 0, media: 1, info: 2 };
  const todos = (fatos?.eventos || []).flatMap((e) => (e.fatos || []).map((f) => ({ e, f })));
  todos.sort((a, b) => (ordem[a.f.gravidade] ?? 9) - (ordem[b.f.gravidade] ?? 9) || a.e.dias_para_evento - b.e.dias_para_evento);
  return todos.slice(0, max).map(({ e, f }) => ({ evento_id: e.id, texto: `${e.nome}: ${f.texto}`, gravidade: f.gravidade }));
}

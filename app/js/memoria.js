// Memória de cálculo: memoria.html?id=<evento>&tipo=<piso_fechamento|gradil_tenda…>[&item=<planilha_item>]
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout, abasDoEvento } from './layout.js';
import { esc, MEMORIAS } from './util.js';
import { MEMORIAS_CONFIG, semValores } from './memoria-config.js';
import { pode } from './permissoes.js';
import { desenharMemoria } from './memoria-view.js';

const usuario = await exigirLogin();
let main = montarLayout(usuario, 'eventos');
const p = new URLSearchParams(location.search);
const id = Number(p.get('id')), tipo = p.get('tipo');
const cfg = MEMORIAS_CONFIG[tipo] && !pode('valores') ? semValores(MEMORIAS_CONFIG[tipo]) : MEMORIAS_CONFIG[tipo];

async function carregar() {
  const [ev, mod, itens, set] = await Promise.all([
    supabase.from('eventos').select('id, nome, publico_estimado').eq('id', id).maybeSingle(),
    supabase.from('evento_modulos').select('modulo, ativo').eq('evento_id', id),
    supabase.from('v_planilha').select('id, item_nome, situacao').eq('evento_id', id).eq('tipo_memoria', tipo).order('id'),
    supabase.from('setores').select('id, nome, ordem').eq('evento_id', id).order('ordem'),
  ]);
  for (const r of [ev, mod, itens, set]) if (r.error) throw r.error;
  if (!ev.data) return null;
  const ativos = mod.data.filter((m) => m.ativo).map((m) => m.modulo);
  const itemId = Number(p.get('item')) || itens.data[0]?.id || null;
  let linhas = [];
  if (itemId) {
    const l = await supabase.from(cfg.tabela).select('*').eq('planilha_item_id', itemId).order('ordem');
    if (l.error) throw l.error;
    linhas = l.data;
  }
  const item = itens.data.find((i) => i.id === itemId);
  // Extras de algumas memórias: fornecedores (Mobília) e necessário pelo público (Banheiros)
  const extra = {};
  let fornecedores = [];
  if (cfg.colunas.some((c) => c.tipo === 'fornecedor')) {
    const f = await supabase.from('fornecedores').select('id, nome').eq('ativo', true).order('nome');
    if (f.error) throw f.error;
    fornecedores = f.data;
  }
  if (tipo === 'banheiro' && ev.data.publico_estimado) {
    const pr = await supabase.from('parametros_dimensionamento').select('pessoas_por_unidade').eq('codigo', 'banheiros').maybeSingle();
    if (pr.data) {
      extra.publico = ev.data.publico_estimado;
      extra.pessoasPorBanheiro = Number(pr.data.pessoas_por_unidade);
      extra.necessarioBanheiros = Math.ceil(extra.publico / extra.pessoasPorBanheiro);
    }
  }
  return {
    evento: ev.data, abas: abasDoEvento(ativos), ativos, tipo, cfg,
    itensPlanilha: itens.data, itemId, linhas, setores: set.data, fornecedores, extra,
    somenteLeitura: ['aprovado', 'contratado', 'pagamento_solicitado', 'concluido'].includes(item?.situacao) && !usuario.admin,
  };
}

function acoes(itemId) {
  return {
    async atualizar(linhaId, campos) {
      const r = await supabase.from(cfg.tabela).update(campos).eq('id', linhaId).eq('planilha_item_id', itemId).select().single();
      if (r.error) throw r.error;
      return r.data;
    },
    async inserir(campos) {
      const r = await supabase.from(cfg.tabela).insert({ ...campos, evento_id: id, planilha_item_id: itemId }).select().single();
      if (r.error) throw r.error;
      return r.data;
    },
    async apagar(linhaId) {
      const r = await supabase.from(cfg.tabela).delete().eq('id', linhaId).eq('planilha_item_id', itemId);
      if (r.error) throw r.error;
    },
    async novoSetor(nome) {
      const r = await supabase.from('setores').insert({ evento_id: id, nome }).select('id, nome, ordem').single();
      if (r.error) throw r.error.code === '23505' ? new Error(`Já existe um setor "${nome}".`) : r.error;
      return r.data;
    },
    trocarItem(novo) { location.href = `memoria.html?id=${id}&tipo=${tipo}&item=${novo}`; },
    async estimar() {
      const r = await supabase.from('planilha_itens').update({ situacao: 'estimado' }).eq('id', itemId).eq('situacao', 'sem_valor');
      if (r.error) throw r.error;
    },
  };
}

/** O evento ainda não tem o item desta memória na planilha. */
async function semItem(dados) {
  const cat = !pode('item.adicionar') ? { data: [] } : await supabase.from('catalogo_itens').select('id, nome').eq('tipo_memoria', tipo).eq('ativo', true);
  main.innerHTML = `<div class="muted"><a href="planilha.html?id=${id}">← Planilha de trabalho</a></div>
    <h1>${esc(cfg.nome)}</h1>
    <section class="box"><p style="margin-top:0">A planilha deste evento ainda não tem um item que use a memória <b>${esc(cfg.nome)}</b>.${pode('item.adicionar') ? '' : ' Peça a um produtor ou à gestão para adicionar.'}</p>
      ${(cat.data || []).map((c) => `<button type="button" class="btn btn-primary" data-cat="${c.id}">+ Adicionar “${esc(c.nome)}” à planilha</button>`).join(' ')}
      <div id="erro" class="msg msg-erro" hidden style="margin-top:12px"></div></section>`;
  main.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', async () => {
    b.disabled = true;
    const r = await supabase.from('planilha_itens').insert({ evento_id: id, catalogo_item_id: Number(b.dataset.cat) }).select('id').single();
    if (r.error) { const e = main.querySelector('#erro'); e.textContent = r.error.message; e.hidden = false; b.disabled = false; return; }
    location.href = `memoria.html?id=${id}&tipo=${tipo}&item=${r.data.id}`;
  }));
}

try {
  const dados = id && cfg ? await carregar() : null;
  if (!cfg) {
    main.innerHTML = `<div class="msg msg-info">A tela da memória ${esc(MEMORIAS[tipo] || tipo || '')} ainda não existe. <a href="planilha.html?id=${id}">Voltar para a planilha</a></div>`;
  } else if (!dados) {
    main.innerHTML = '<div class="msg msg-info">Evento não encontrado, ou você não está na equipe dele. <a href="eventos.html">Voltar para Eventos</a></div>';
  } else {
    document.title = `Backstage · ${cfg.nome} · ${dados.evento.nome}`;
    main = montarLayout(usuario, 'eventos', { evento: dados.evento, abas: dados.abas, aba: `mem:${tipo}`, memorias: Object.keys(MEMORIAS).filter((k) => dados.ativos.includes(k) || k === tipo) });
    if (!dados.itemId) await semItem(dados);
    else desenharMemoria(main, usuario, dados, acoes(dados.itemId));
  }
} catch (e) {
  console.error(e);
  main.innerHTML = '<div class="msg msg-erro">Não foi possível carregar a memória. Recarregue a página em instantes.</div>';
}

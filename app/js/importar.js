// Importar planilha: carrega os cadastros e grava pelo fn_importar_planilha (uma transação só, migrations 36 e 37).
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout } from './layout.js';
import { avisar } from './util.js';
import { desenharImportar } from './importar-view.js';

const usuario = await exigirLogin();
const main = montarLayout(usuario, 'eventos');

async function carregar() {
  const [mod, usu, par, mdl, cat, cil, frn] = await Promise.all([
    supabase.from('modulos').select('codigo, nome, grupo, pergunta, sempre_ativo, disponivel, ordem'),
    supabase.from('usuarios').select('id, nome, papel').eq('ativo', true),
    supabase.from('parametros_dimensionamento').select('nome, pessoas_por_unidade, unidade, ordem'),
    supabase.from('modelos_evento').select('id, nome, modelo_modulos(modulo)'),
    supabase.from('categorias').select('id, nome, ordem, entra_no_cronograma'),
    supabase.from('catalogo_itens').select('id, nome, categoria_id, tipo_memoria, ativo, artistico, unidade, ordem'),
    supabase.from('fornecedores').select('id, nome').eq('ativo', true),
  ]);
  for (const r of [mod, usu, par, mdl, cat, cil, frn]) if (r.error) throw r.error;
  return {
    modulos: mod.data, usuarios: usu.data, parametros: par.data,
    modelos: mdl.data.map((m) => ({ id: m.id, nome: m.nome, modulos: m.modelo_modulos.map((x) => x.modulo) })),
    categorias: cat.data, catalogo: cil.data, fornecedores: frn.data,
  };
}

async function importar({ evento, modulos, equipe, criarTarefas, payload }) {
  const { data, error } = await supabase.rpc('fn_importar_planilha', {
    p_evento: evento, p_modulos: modulos, p_equipe: equipe, p_criar_tarefas: criarTarefas,
    p_catalogo: payload.catalogo, p_itens: payload.itens, p_setores: payload.setores,
    p_memorias: payload.memorias, p_cronograma: payload.cronograma,
  });
  if (error) throw error;
  avisar(`Planilha importada: evento “${evento.nome}” criado com ${payload.itens.length} itens.`);
  location.href = `evento.html?id=${data}`;
}

if (!usuario.admin) {
  main.innerHTML = `<h1>Importar planilha</h1>
    <div class="msg msg-info">Só gestor e planejamento podem importar planilhas. <a href="eventos.html">Voltar para Eventos</a></div>`;
} else {
  try {
    desenharImportar(main, usuario, await carregar(), importar);
  } catch (e) {
    console.error(e);
    main.innerHTML = '<div class="msg msg-erro">Não foi possível carregar a importação. Recarregue a página em instantes.</div>';
  }
}

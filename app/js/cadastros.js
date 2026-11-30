// Cadastros (por enquanto só a aba Catálogo de itens). Todos leem; só gestor/planejamento editam.
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout } from './layout.js';
import { catalogoBanco } from './catalogo-comum.js';
import { desenharCadastros } from './cadastros-view.js';

const usuario = await exigirLogin();
const main = montarLayout(usuario, 'cadastros');

try {
  const [cat, itens, ultimos] = await Promise.all([
    supabase.from('categorias').select('id, nome, ordem').order('ordem'),
    supabase.from('catalogo_itens').select('id, nome, unidade, tipo_memoria, categoria_id, ativo, ordem'),
    catalogoBanco.ultimosValores(),
  ]);
  for (const r of [cat, itens]) if (r.error) throw r.error;
  desenharCadastros(main, usuario, { categorias: cat.data, catalogo: itens.data, ultimos });
} catch (e) {
  console.error(e);
  main.innerHTML = '<div class="msg msg-erro">Não foi possível carregar os cadastros. Recarregue a página em instantes.</div>';
}

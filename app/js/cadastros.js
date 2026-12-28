// Cadastros: abas Catálogo de itens, Fornecedores e Hotéis (?aba=). Todos leem; só gestor/planejamento editam.
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout } from './layout.js';
import { catalogoBanco } from './catalogo-comum.js';
import { desenharCadastros } from './cadastros-view.js';
import { desenharFornecedores, desenharHoteis } from './cadastros-parceiros.js';
import { fornecedoresBanco, hoteisBanco } from './cadastros-dados.js';

const usuario = await exigirLogin();
const main = montarLayout(usuario, 'cadastros');
const aba = new URLSearchParams(location.search).get('aba') || 'catalogo';

try {
  if (aba === 'fornecedores') {
    document.title = 'Backstage · Fornecedores';
    const [cat, fornecedores, uso] = await Promise.all([
      supabase.from('categorias').select('id, nome, ordem').order('ordem'),
      fornecedoresBanco.listar(),
      fornecedoresBanco.uso(),
    ]);
    if (cat.error) throw cat.error;
    desenharFornecedores(main, usuario, { categorias: cat.data, fornecedores, uso }, {
      salvarFornecedor: (campos, categorias, id) => fornecedoresBanco.salvar(campos, categorias, id, usuario.empresa_id),
      ativoFornecedor: fornecedoresBanco.ativo,
      ligados: fornecedoresBanco.ligados,
    });
  } else if (aba === 'hoteis') {
    document.title = 'Backstage · Hotéis';
    const [hoteis, uso] = await Promise.all([hoteisBanco.listar(), hoteisBanco.uso()]);
    desenharHoteis(main, usuario, { hoteis, uso }, {
      salvarHotel: (campos, id) => hoteisBanco.salvar(campos, id, usuario.empresa_id),
      ativoHotel: hoteisBanco.ativo,
    });
  } else {
    const [cat, itens, ultimos, precos] = await Promise.all([
      supabase.from('categorias').select('id, nome, ordem').order('ordem'),
      supabase.from('catalogo_itens').select('id, nome, unidade, tipo_memoria, categoria_id, ativo, ordem'),
      catalogoBanco.ultimosValores(),
      catalogoBanco.precosFechados(),
    ]);
    for (const r of [cat, itens]) if (r.error) throw r.error;
    desenharCadastros(main, usuario, { categorias: cat.data, catalogo: itens.data, ultimos, precos });
  }
} catch (e) {
  console.error(e);
  main.innerHTML = '<div class="msg msg-erro">Não foi possível carregar os cadastros. Recarregue a página em instantes.</div>';
}

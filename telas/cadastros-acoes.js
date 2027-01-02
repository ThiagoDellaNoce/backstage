// Cadastros: o que os botões do catálogo fazem.
import { catalogoBanco, janelaItemCatalogo } from '../app/js/catalogo-comum.js';

/** Cadastrar, mudar, tirar e voltar itens do catálogo. */
export function acoesDoCatalogo({ usuario, categorias, filtro, guardar, avisar, ultimos }) {
  async function criar() {
    const r = await janelaItemCatalogo(null, { usuario, categorias, categoriaPadrao: filtro.cat, nomePadrao: filtro.q.trim() });
    if (!r) return;
    guardar(r.item);
    avisar(`"${r.item.nome}" cadastrado no catálogo.`);
  }
  async function editar(item) {
    const r = await janelaItemCatalogo(item, { usuario, categorias, ultimo: ultimos.get(item.id) });
    if (!r) return;
    guardar(r.tirado ? { ...item, ativo: false } : r.item);
    avisar(r.tirado ? `"${item.nome}" saiu do catálogo (continua nas planilhas que já o usam).` : `"${r.item.nome}" salvo.`);
  }
  async function voltar(item) {
    try {
      guardar(await catalogoBanco.editar(item.id, { ativo: true }));
      avisar(`"${item.nome}" voltou ao catálogo.`);
    } catch (e) { console.error(e); avisar(e.message || 'Não foi possível voltar o item.', 'erro'); }
  }

  return { criar, editar, voltar };
}

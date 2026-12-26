// Fornecedores e hotéis no banco (migration 35). Usado pela tela Cadastros e pelo Detalhe do item (+ Cadastrar fornecedor).
import { supabase } from './supabase.js';

const ok = (r) => { if (r.error) throw r.error; return r.data; };
const COLS_F = 'id, nome, cnpj, cidade, contato, telefone, email, pix, dados_bancarios, observacao, ativo';   // CNPJ, PIX e banco vêm vazios para quem não vê (r_fornecedores)
const COLS_H = 'id, nome, cidade, endereco, contato, telefone, email, observacao, ativo';

export const fornecedoresBanco = {
  async listar() {
    const [f, c] = await Promise.all([
      supabase.from('fornecedores').select(COLS_F).order('nome'),
      supabase.from('fornecedor_categorias').select('fornecedor_id, categoria_id'),
    ]);
    const cats = new Map();
    for (const x of ok(c)) cats.set(x.fornecedor_id, [...(cats.get(x.fornecedor_id) || []), x.categoria_id]);
    return ok(f).map((x) => ({ ...x, categorias: cats.get(x.id) || [] }));
  },

  /** Itens da planilha (e eventos) ligados a cada fornecedor, dentro do que a pessoa enxerga. */
  async uso() {
    const linhas = ok(await supabase.from('planilha_itens').select('fornecedor_id, evento_id').not('fornecedor_id', 'is', null).eq('arquivado', false));
    const m = new Map();
    for (const l of linhas) {
      const u = m.get(l.fornecedor_id) || { itens: 0, ev: new Set() };
      u.itens += 1; u.ev.add(l.evento_id); m.set(l.fornecedor_id, u);
    }
    return new Map([...m].map(([k, u]) => [k, { itens: u.itens, eventos: u.ev.size }]));
  },

  /** Cria ou edita o fornecedor e acerta as categorias. Devolve o fornecedor como a lista usa. */
  async salvar(campos, categorias, id, empresaId) {
    const f = id
      ? ok(await supabase.from('fornecedores').update(campos).eq('id', id).select('id').single())
      : ok(await supabase.from('fornecedores').insert({ ...campos, empresa_id: empresaId }).select('id').single());
    const antes = id ? ok(await supabase.from('fornecedor_categorias').select('categoria_id').eq('fornecedor_id', f.id)).map((c) => c.categoria_id) : [];
    const tirar = antes.filter((c) => !categorias.includes(c)), por = categorias.filter((c) => !antes.includes(c));
    if (tirar.length) ok(await supabase.from('fornecedor_categorias').delete().eq('fornecedor_id', f.id).in('categoria_id', tirar));
    if (por.length) ok(await supabase.from('fornecedor_categorias').insert(por.map((c) => ({ fornecedor_id: f.id, categoria_id: c }))));
    return { ...ok(await supabase.from('fornecedores').select(COLS_F).eq('id', f.id).single()), categorias: [...categorias] };
  },

  async ativo(id, ativo) { ok(await supabase.from('fornecedores').update({ ativo }).eq('id', id)); },

  /** Quantos itens da planilha estão ligados ao fornecedor (para avisar depois de cadastrar). */
  async ligados(id) {
    const r = await supabase.from('planilha_itens').select('id', { count: 'exact', head: true }).eq('fornecedor_id', id).eq('arquivado', false);
    return r.error ? 0 : r.count || 0;
  },
};

export const hoteisBanco = {
  async listar() { return ok(await supabase.from('hoteis').select(COLS_H).order('nome')); },
  async uso() {
    // hospedagem é da atração; o evento vem dela
    const linhas = ok(await supabase.from('hospedagens').select('hotel_id, atracoes(evento_id)')).map((l) => ({ hotel_id: l.hotel_id, evento_id: l.atracoes?.evento_id }));
    const m = new Map();
    for (const l of linhas) {
      const u = m.get(l.hotel_id) || { hospedagens: 0, ev: new Set() };
      u.hospedagens += 1; u.ev.add(l.evento_id); m.set(l.hotel_id, u);
    }
    return new Map([...m].map(([k, u]) => [k, { hospedagens: u.hospedagens, eventos: u.ev.size }]));
  },
  async salvar(campos, id, empresaId) {
    return id
      ? ok(await supabase.from('hoteis').update(campos).eq('id', id).select(COLS_H).single())
      : ok(await supabase.from('hoteis').insert({ ...campos, empresa_id: empresaId }).select(COLS_H).single());
  },
  async ativo(id, ativo) { ok(await supabase.from('hoteis').update({ ativo }).eq('id', id)); },
};

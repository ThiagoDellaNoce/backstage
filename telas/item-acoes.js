// Detalhe do item: o que os botões fazem.
import { avisar } from '../app/js/util.js';
import { cadastrarFornecedor, gravarItem } from './item-dados.js';
import { camposDoItem, emEtapas, reais } from './item-regras.js';

/** Salvar, tirar da planilha e cadastrar o fornecedor. */
export function acoesDoItem({ mudou, setAviso, setSalvando, liberarSaida, item, evento, reler, form, setAlteracao, usuario, falha, fornecedores, setFornecedores, sujo }) {
  async function salvar(aprovar) {
    if (mudou.erro) { setAviso({ tipo: 'erro', texto: mudou.erro }); return; }
    setSalvando(true);
    liberarSaida(true);
    try {
      const campos = aprovar ? { ...mudou, situacao: 'aprovado' } : mudou;
      let novo = item;
      const gravar = async (etapa) => { await gravarItem(item.id, evento.id, etapa); novo = await reler(novo); };
      for (const etapa of emEtapas(campos, item.situacao)) await gravar(etapa);
      if (!campos.situacao && novo.situacao === 'sem_valor' && Number(novo.valor_total) > 0) await gravar({ situacao: 'estimado' });
      form.trocar(camposDoItem(novo));
      setAlteracao({ em: new Date().toISOString(), por: usuario.nome });
      setAviso({ texto: aprovar ? `Aprovado: ${reais(novo.valor_total)}.` : 'Alterações salvas.' });
    } catch (e) { falha('Não foi possível salvar.', e); }
    liberarSaida(false);
    setSalvando(false);
  }
  async function tirar() {
    if (!confirm(`Tirar "${item.item_nome}" da planilha?\n\nO item é arquivado (não é apagado): se for adicionado de novo pelo catálogo, volta com os dados que tinha.`)) return;
    liberarSaida(true);
    try {
      await gravarItem(item.id, evento.id, { arquivado: true });
      avisar('Item tirado da planilha.');
      location.href = `planilha.html?id=${evento.id}`;
    } catch (e) { liberarSaida(false); falha('Não foi possível tirar o item.', e); }
  }
  async function cadastrar() {
    try {
      const novo = await cadastrarFornecedor(form.v.fornecedor_nome.trim(), item.categoria_id, usuario.empresa_id);
      if (!novo) return;
      if (!fornecedores.some((f) => f.id === novo.id)) setFornecedores([...fornecedores, novo]);
      const igual = (a, b) => a.trim().toLowerCase() === String(b || '').trim().toLowerCase();
      if (!sujo && igual(novo.nome, item.fornecedor_nome)) {   // nome já gravado no item: o banco ligou sozinho
        form.trocar(camposDoItem(await reler(item)));
        setAviso({ texto: `"${novo.nome}" cadastrado e ligado a este item.` });
      } else {
        form.mudar('fornecedor_nome', novo.nome);
        setAviso({ texto: `"${novo.nome}" cadastrado. Salve o item para ligar.` });
      }
    } catch (e) { falha('Não foi possível cadastrar o fornecedor.', e); }
  }

  return { salvar, tirar, cadastrar };
}

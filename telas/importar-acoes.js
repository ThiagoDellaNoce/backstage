// Importar planilha: o que os passos do assistente fazem.
import { lerImportacao } from '../app/js/importar-ler.js';
import { supabase } from '../app/js/supabase.js';
import { avisar } from '../app/js/util.js';
import { lerXlsx } from '../app/js/xlsx-ler.js';
import { paraCriar, validarDados } from './comum/evento-regras.js';
import { ok } from './comum/tela.jsx';

export const LIMITE_MB = 25;

export async function lerArquivo(arquivo) {
  if (!/\.xlsx$/i.test(arquivo.name)) throw new Error('Use um arquivo .xlsx (no Excel: Salvar como → Pasta de Trabalho do Excel).');
  if (arquivo.size > LIMITE_MB * 1024 * 1024) throw new Error(`Arquivo grande demais (máximo ${LIMITE_MB} MB).`);
  const leitura = lerImportacao(await lerXlsx(await arquivo.arrayBuffer()));
  if (!leitura.planilha.linhas.length) throw new Error('Não achei itens: a planilha precisa de uma aba com as colunas Item e Quantidade (ou Valor).');
  return leitura;
}

/** Escolher o arquivo, decidir o que fica fora do catálogo, conferir e gravar. */
export function acoesDaImportacao({ setArquivo, setLeitura, evento, mudar, setDecisoes, setTelas, setEquipe, setErros, plano, ligadas, equipe, criarTarefas }) {
  async function escolher(novo) {
    setArquivo({ nome: novo.name, lendo: true, erro: '' });
    setLeitura(null);
    try {
      const lida = await lerArquivo(novo);
      // sugestões para o evento (só preenche o que está vazio)
      const { data_evento: data, publico } = lida.sugestao;
      if (!evento.nome) mudar('nome', novo.name.replace(/\.xlsx$/i, '').replace(/^(MOLDE|PLANILHA)\s*[-–]\s*/i, '').trim());
      if (!evento.data_evento && data) mudar('data_evento', data);
      if (!evento.publico_estimado && publico) mudar('publico_estimado', String(Math.round(publico)));
      setDecisoes({}); setTelas(null); setEquipe(null);
      setLeitura(lida);
      setArquivo({ nome: novo.name, lendo: false, erro: '' });
    } catch (e) {
      console.warn(e);
      setArquivo({ nome: novo.name, lendo: false, erro: e.message || 'Não consegui ler o arquivo.' });
    }
  }
  function decidir(chave, decisao) {
    setDecisoes((d) => ({ ...d, [chave]: decisao }));
    setTelas(null);
  }
  function dadosCertos() {
    const e = validarDados(evento);
    setErros(e);
    return !Object.keys(e).length;
  }
  async function importar() {
    const novo = paraCriar(evento);
    const { catalogo, itens, setores, memorias, cronograma } = plano.payload;
    const id = ok(await supabase.rpc('fn_importar_planilha', {
      p_evento: novo, p_modulos: [...ligadas], p_equipe: equipe, p_criar_tarefas: criarTarefas,
      p_catalogo: catalogo, p_itens: itens, p_setores: setores, p_memorias: memorias, p_cronograma: cronograma,
    }));
    avisar(`Planilha importada: evento “${novo.nome}” criado com ${itens.length} itens.`);
    location.href = `evento.html?id=${id}`;
  }

  return { escolher, decidir, dadosCertos, importar };
}

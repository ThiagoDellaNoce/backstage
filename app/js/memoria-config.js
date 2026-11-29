// Configuração de cada memória de cálculo (colunas, regras e o que sobe para a planilha).
// A tela (memoria-view.js) é a mesma para todas; aqui só muda o que é próprio de cada uma.
//
// Tipos de coluna: item (lista do tipo), setor (setores do evento), texto, lista (opcoes), num, din (R$),
//   calc (calculado pelo banco, nunca editável), calc_din (calculado, em R$).
// ativo(linha) → false deixa a célula bloqueada ("em branco para este item").

const soma = (linhas, campo) => linhas.reduce((s, l) => s + (Number(l[campo]) || 0), 0);

export const MEMORIAS_CONFIG = {
  piso_fechamento: {
    nome: 'Piso e fechamentos',
    tabela: 'mem_piso_fechamento',
    itens: [
      { v: 'piso', n: 'Piso' }, { v: 'escada', n: 'Escada' }, { v: 'arquibancada', n: 'Arquibancada' },
      { v: 'rampa', n: 'Rampa' }, { v: 'fechamento', n: 'Fechamento' },
    ],
    colunas: [
      { campo: 'item', tipo: 'item', titulo: 'Item' },
      { campo: 'setor_id', tipo: 'setor', titulo: 'Setor' },
      { campo: 'posicionamento', tipo: 'texto', titulo: 'Posicionamento' },
      { campo: 'altura', tipo: 'num', titulo: 'Altura' },
      { campo: 'quantidade', tipo: 'num', titulo: 'Qtd' },
      { campo: 'largura', tipo: 'num', titulo: 'Largura' },
      { campo: 'comprimento', tipo: 'num', titulo: 'Compr.' },
      { campo: 'area_m2', tipo: 'num', titulo: 'Área M²', ativo: (l) => l.item !== 'fechamento', dica: 'Sugere qtd × largura × comprimento; dá para ajustar' },
      { campo: 'metragem_linear', tipo: 'num', titulo: 'Metr. linear', ativo: (l) => l.item === 'fechamento' },
      { campo: 'valor_unitario', tipo: 'din', titulo: 'Valor unit.' },
      { campo: 'valor', tipo: 'calc_din', titulo: 'Valor' },
    ],
    totais: { area_m2: 'm²', metragem_linear: 'm', valor: 'R$' },
    novaLinha: () => ({ quantidade: 1 }),
    /** Ajustes automáticos quando um campo muda (devolve campos extras a gravar junto). */
    aoMudar(l, campo, valor) {
      const extra = {};
      const novo = { ...l, [campo]: valor };
      const sug = (x) => (Number(x.quantidade) || 0) * (Number(x.largura) || 0) * (Number(x.comprimento) || 0);
      if (campo === 'item') {
        if (valor === 'fechamento') extra.area_m2 = null;
        else {
          extra.metragem_linear = null;
          if (l.area_m2 == null && sug(novo) > 0) extra.area_m2 = Math.round(sug(novo) * 100) / 100;
        }
      }
      // Área segue a sugestão enquanto ninguém ajustou à mão
      if (['quantidade', 'largura', 'comprimento'].includes(campo) && novo.item !== 'fechamento') {
        const antes = Math.round(sug(l) * 100) / 100;
        if (l.area_m2 == null || Number(l.area_m2) === antes) extra.area_m2 = Math.round(sug(novo) * 100) / 100;
      }
      return extra;
    },
    resultado: (linhas) => ({ quantidade: soma(linhas, 'area_m2'), unidade: 'm²', valor: soma(linhas, 'valor'), comValor: true }),
    indicadores: (linhas) => [
      { t: 'Área total', v: soma(linhas, 'area_m2'), u: 'm²' },
      { t: 'Metragem linear', v: soma(linhas, 'metragem_linear'), u: 'm' },
      { t: 'Linhas', v: linhas.length, u: '' },
    ],
    regras: [
      '<b>Área M²</b> só para Piso, Escada, Arquibancada e Rampa: sugere qtd × largura × comprimento e aceita ajuste.',
      '<b>Metragem linear</b> só para Fechamento.',
      '<b>Valor</b> = valor unitário × área (ou × metragem linear no Fechamento).',
      'Sobe para a planilha: a soma dos valores; a quantidade é a área total.',
    ],
  },

  gradil_tenda: {
    nome: 'Gradil e tendas',
    tabela: 'mem_gradil_tenda',
    itens: [
      { v: 'tenda', n: 'Tenda' }, { v: 'balcao', n: 'Balcão' }, { v: 'gradil', n: 'Gradil' }, { v: 'fechamento_lona', n: 'Fechamento em lona' },
    ],
    colunas: [
      { campo: 'item', tipo: 'item', titulo: 'Item' },
      { campo: 'setor_id', tipo: 'setor', titulo: 'Setor' },
      { campo: 'posicionamento', tipo: 'texto', titulo: 'Posicionamento' },
      { campo: 'estilo', tipo: 'lista', titulo: 'Estilo', opcoes: [
        { v: 'tubular', n: 'Tubular' }, { v: 'balcao', n: 'Balcão' }, { v: 'gradil', n: 'Gradil' }, { v: 'lona', n: 'Lona' },
        { v: 'calhada', n: 'Calhada' }, { v: 'arco', n: 'Arco' }, { v: 'avance', n: 'Avance' }] },
      { campo: 'quantidade', tipo: 'num', titulo: 'Qtd' },
      { campo: 'largura', tipo: 'num', titulo: 'Largura (ML)', ativo: (l) => ['tenda', 'fechamento_lona'].includes(l.item) },
      { campo: 'comprimento', tipo: 'num', titulo: 'Compr. (ML)', ativo: (l) => l.item === 'tenda' },
      { campo: 'altura', tipo: 'num', titulo: 'Altura', ativo: (l) => ['tenda', 'fechamento_lona'].includes(l.item) },
      { campo: 'tendas_m2', tipo: 'calc', titulo: 'Tendas (M²)', ativo: (l) => l.item === 'tenda' },
      { campo: 'lonas_m2', tipo: 'calc', titulo: 'Lonas (M²)', ativo: (l) => l.item === 'fechamento_lona' },
      { campo: 'gradil_ml', tipo: 'calc', titulo: 'Gradil (ML)', ativo: (l) => l.item === 'gradil' },
      { campo: 'valor_unitario', tipo: 'din', titulo: 'Valor unit.' },
      { campo: 'valor_total', tipo: 'calc_din', titulo: 'Valor total' },
    ],
    totais: { tendas_m2: 'm²', lonas_m2: 'm²', gradil_ml: 'ML', valor_total: 'R$' },
    novaLinha: () => ({ quantidade: 1 }),
    aoMudar(l, campo, valor) {
      const extra = {};
      if (campo === 'item') {
        // limpa as medidas que não valem para o item novo e sugere o estilo
        if (valor !== 'tenda') extra.comprimento = null;
        if (!['tenda', 'fechamento_lona'].includes(valor)) { extra.largura = null; extra.altura = null; }
        if (valor === 'fechamento_lona' && l.altura == null) extra.altura = 2.7;
        const estilo = { gradil: 'gradil', balcao: 'balcao', fechamento_lona: 'lona' }[valor];
        if (estilo && !l.estilo) extra.estilo = estilo;
      }
      return extra;
    },
    resultado: (linhas) => ({ quantidade: soma(linhas, 'tendas_m2'), unidade: 'm² de tenda', valor: soma(linhas, 'valor_total'), comValor: true }),
    indicadores: (linhas) => [
      { t: 'Tendas', v: soma(linhas, 'tendas_m2'), u: 'm²' },
      { t: 'Fechamento em lona', v: soma(linhas, 'lonas_m2'), u: 'm²' },
      { t: 'Gradil', v: soma(linhas, 'gradil_ml'), u: 'ML' },
    ],
    regras: [
      '<b>Tendas (M²)</b> só para Tenda: qtd × largura × comprimento.',
      '<b>Lonas (M²)</b> só para Fechamento em lona: qtd × largura × 2,70.',
      '<b>Gradil (ML)</b> só para Gradil: qtd × 2. As três colunas nunca são editáveis.',
      '<b>Valor total</b>: Tenda e Balcão = qtd × unitário · Lona = M² × unitário · Gradil = ML × unitário.',
      'Sobe para a planilha: a soma dos valores; a quantidade é o m² de tenda.',
    ],
  },
};

/** Memórias que já têm tela. As outras aparecem "em breve". */
export const MEMORIAS_PRONTAS = new Set(Object.keys(MEMORIAS_CONFIG));

// Configuração de cada memória de cálculo (colunas, regras e o que sobe para a planilha).
// A tela (telas/memoria.jsx) é a mesma para todas; aqui só muda o que é próprio de cada uma.
//
// Tipos de coluna: item (lista do tipo), setor (setores do evento), texto, lista (opcoes), num, din (R$),
//   calc (calculado pelo banco, nunca editável), calc_din (calculado, em R$).
// ativo(linha) → false deixa a célula bloqueada ("em branco para este item").

import { numBr } from './util.js';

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
      // Lona: valor total pode ser digitado (vazio = calculado). Demais itens: só o calculado.
      { campo: 'valor_manual', tipo: 'din', titulo: 'Valor total', ativo: (l) => l.item === 'fechamento_lona', senao: 'valor_final', calculado: 'valor_final',
        dica: 'Fechamento em lona: digite o valor total para substituir o cálculo (m² × unitário). Apague para voltar ao cálculo.' },
    ],
    totais: { tendas_m2: 'm²', lonas_m2: 'm²', gradil_ml: 'ML', valor_manual: { campo: 'valor_final', u: 'R$' } },
    novaLinha: () => ({ quantidade: 1 }),
    aoMudar(l, campo, valor) {
      const extra = {};
      if (campo === 'item') {
        // limpa as medidas que não valem para o item novo e sugere o estilo
        if (valor !== 'tenda') extra.comprimento = null;
        if (!['tenda', 'fechamento_lona'].includes(valor)) { extra.largura = null; extra.altura = null; }
        if (valor !== 'fechamento_lona') extra.valor_manual = null;   // só a lona aceita valor digitado
        if (valor === 'fechamento_lona' && l.altura == null) extra.altura = 2.7;
        const estilo = { gradil: 'gradil', balcao: 'balcao', fechamento_lona: 'lona' }[valor];
        if (estilo && !l.estilo) extra.estilo = estilo;
      }
      if (campo === 'valor_manual' && l.item !== 'fechamento_lona') extra.valor_manual = null;   // colado em linha que não é lona
      return extra;
    },
    resultado: (linhas) => ({ quantidade: soma(linhas, 'tendas_m2'), unidade: 'm² de tenda', valor: soma(linhas, 'valor_final'), comValor: true }),
    // Valor de cada tipo (todas as linhas do tipo somadas, de qualquer estilo) e a medida embaixo
    indicadores: (linhas) => {
      const doItem = (it) => linhas.filter((l) => l.item === it);
      const ind = [
        { t: 'Tendas', v: soma(doItem('tenda'), 'valor_final'), din: true, sub: `${numBr(soma(linhas, 'tendas_m2'))} m²` },
        { t: 'Fechamento em lona', v: soma(doItem('fechamento_lona'), 'valor_final'), din: true, sub: `${numBr(soma(linhas, 'lonas_m2'))} m²` },
        { t: 'Gradil', v: soma(doItem('gradil'), 'valor_final'), din: true, sub: `${numBr(soma(linhas, 'gradil_ml'))} ML` },
      ];
      const balcoes = doItem('balcao');
      if (balcoes.length) ind.push({ t: 'Balcão', v: soma(balcoes, 'valor_final'), din: true, sub: `${numBr(soma(balcoes, 'quantidade'))} un` });
      return ind;
    },
    regras: [
      '<b>Tendas (M²)</b> só para Tenda: qtd × largura × comprimento.',
      '<b>Lonas (M²)</b> só para Fechamento em lona: qtd × largura × 2,70.',
      '<b>Gradil (ML)</b> só para Gradil: qtd × 2. As três colunas nunca são editáveis.',
      '<b>Valor total</b>: Tenda e Balcão = qtd × unitário · Lona = M² × unitário (ou digitado: vale no lugar do cálculo; apague para voltar) · Gradil = ML × unitário.',
      'Sobe para a planilha: a soma dos valores; a quantidade é o m² de tenda.',
    ],
  },
  com_visual: {
    nome: 'Comunicação visual',
    tabela: 'mem_com_visual',
    chave: 'item', chaveObrigatoria: true,
    colunas: [
      { campo: 'item', tipo: 'texto', titulo: 'Item', obrigatorio: true, novo: 'Nova peça' },
      { campo: 'setor_id', tipo: 'setor', titulo: 'Setor' },
      { campo: 'codigo', tipo: 'texto', titulo: 'Código' },
      { campo: 'largura', tipo: 'num', titulo: 'Largura (m)' },
      { campo: 'altura', tipo: 'num', titulo: 'Altura (m)' },
      { campo: 'm2', tipo: 'calc', titulo: 'M²' },
      { campo: 'valor_total', tipo: 'din', titulo: 'Valor total' },
    ],
    totais: { m2: 'm²', valor_total: 'R$' },
    novaLinha: () => ({}),
    resultado: (linhas) => ({ quantidade: soma(linhas, 'm2'), unidade: 'm²', valor: soma(linhas, 'valor_total'), comValor: true }),
    indicadores: (linhas) => [{ t: 'Peças', v: linhas.length, u: '' }, { t: 'Área total', v: soma(linhas, 'm2'), u: 'm²' }],
    regras: [
      '<b>M²</b> = largura × altura (calculado).',
      'O <b>valor total</b> é digitado por linha.',
      'Sobe para a planilha: a soma dos valores; a quantidade é a soma dos m².',
    ],
  },

  forracao: {
    nome: 'Forração',
    tabela: 'mem_forracao',
    chave: 'item', chaveObrigatoria: true,
    colunas: [
      { campo: 'item', tipo: 'texto', titulo: 'Item', obrigatorio: true, novo: 'Nova forração' },
      { campo: 'setor_id', tipo: 'setor', titulo: 'Setor' },
      { campo: 'codigo', tipo: 'texto', titulo: 'Código' },
      { campo: 'estilo', tipo: 'texto', titulo: 'Estilo' },
      { campo: 'largura', tipo: 'num', titulo: 'Largura' },
      { campo: 'altura', tipo: 'num', titulo: 'Altura' },
      { campo: 'm2', tipo: 'calc', titulo: 'M²' },
      { campo: 'preco_unitario', tipo: 'din', titulo: 'Preço und.' },
      { campo: 'quantidade', tipo: 'num', titulo: 'Qtd' },
      { campo: 'total', tipo: 'calc_din', titulo: 'Total' },
      { campo: 'local_aplicacao', tipo: 'texto', titulo: 'Local de aplicação' },
      { campo: 'cor', tipo: 'texto', titulo: 'Cor' },
    ],
    totais: { m2: 'm²', total: 'R$' },
    novaLinha: () => ({ quantidade: 1 }),
    resultado: (linhas) => ({ quantidade: soma(linhas, 'm2'), unidade: 'm²', valor: soma(linhas, 'total'), comValor: true }),
    indicadores: (linhas) => [{ t: 'Linhas', v: linhas.length, u: '' }, { t: 'Área total', v: soma(linhas, 'm2'), u: 'm²' }],
    regras: [
      '<b>M²</b> = largura × altura.',
      '<b>Total</b> = M² × preço und. × quantidade.',
      'Sobe para a planilha: a soma dos totais; a quantidade é a soma dos m².',
    ],
  },

  cenografia: {
    nome: 'Cenografia geral',
    tabela: 'mem_cenografia',
    chave: 'item', chaveObrigatoria: true,
    colunas: [
      { campo: 'item', tipo: 'texto', titulo: 'Item', obrigatorio: true, novo: 'Nova peça' },
      { campo: 'setor_id', tipo: 'setor', titulo: 'Setor' },
      { campo: 'descritivo', tipo: 'texto', titulo: 'Descritivo' },
      { campo: 'preco_unitario', tipo: 'din', titulo: 'Preço und.' },
      { campo: 'quantidade', tipo: 'num', titulo: 'Qtd' },
      { campo: 'total', tipo: 'calc_din', titulo: 'Total' },
      { campo: 'teto_orcamentario', tipo: 'din', titulo: 'Teto orçamentário' },
      { campo: 'acima_do_teto', tipo: 'calc_flag', titulo: 'Teto', sim: 'Acima', nao: 'Dentro', ativo: (l) => l.teto_orcamentario != null },
      { campo: 'local_aplicacao', tipo: 'texto', titulo: 'Local de aplicação' },
      { campo: 'cor', tipo: 'texto', titulo: 'Cor' },
    ],
    totais: { total: 'R$', teto_orcamentario: 'R$' },
    novaLinha: () => ({ quantidade: 1 }),
    resultado: (linhas) => ({ quantidade: soma(linhas, 'quantidade'), unidade: 'peças', valor: soma(linhas, 'total'), comValor: true }),
    indicadores: (linhas) => {
      const acima = linhas.filter((l) => l.acima_do_teto).length;
      return [
        { t: 'Teto orçamentário somado', v: soma(linhas, 'teto_orcamentario').toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) },
        { t: 'Acima do teto', v: `${acima} ${acima === 1 ? 'item' : 'itens'}`, cor: acima ? 'var(--danger)' : undefined },
      ];
    },
    regras: [
      '<b>Total</b> = preço und. × quantidade.',
      'Selo <b>Acima</b> quando o total passa do teto orçamentário da linha.',
      'Sobe para a planilha: a soma dos totais.',
    ],
  },

  banheiro: {
    nome: 'Banheiros químicos',
    tabela: 'mem_banheiro',
    chave: 'referencial',
    colunas: [
      { campo: 'referencial', tipo: 'texto', titulo: 'Referencial', novo: 'Novo referencial' },
      { campo: 'setor_id', tipo: 'setor', titulo: 'Setor' },
      { campo: 'local', tipo: 'texto', titulo: 'Local' },
      { campo: 'quantidade', tipo: 'int', titulo: 'Qtd normal' },
      { campo: 'valor_unit_normal', tipo: 'din', titulo: 'Unit. normal' },
      { campo: 'quantidade_pne', tipo: 'int', titulo: 'Qtd PNE' },
      { campo: 'valor_unit_pne', tipo: 'din', titulo: 'Unit. PNE' },
      { campo: 'total', tipo: 'calc', titulo: 'Total (un)' },
      { campo: 'valor_normal', tipo: 'calc_din', titulo: 'Valor normais' },
      { campo: 'valor_pne', tipo: 'calc_din', titulo: 'Valor PNE' },
      { campo: 'valor_total', tipo: 'calc_din', titulo: 'Valor total' },
    ],
    totais: { quantidade: 'un', quantidade_pne: 'un', total: 'un', valor_normal: 'R$', valor_pne: 'R$', valor_total: 'R$' },
    novaLinha: () => ({}),
    resultado: (linhas) => ({ quantidade: soma(linhas, 'total'), unidade: 'unidades', valor: soma(linhas, 'valor_total'), comValor: true }),
    indicadores: (linhas, extra) => {
      const total = soma(linhas, 'total');
      const nec = extra.necessarioBanheiros;
      const ind = [{ t: 'Unidades', v: total, u: '', sub: `${soma(linhas, 'quantidade')} comuns + ${soma(linhas, 'quantidade_pne')} PNE` }];
      if (nec) {
        const dif = total - nec;
        ind.push({ t: `Necessário pelo público (${extra.publico.toLocaleString('pt-BR')} ÷ ${extra.pessoasPorBanheiro})`, v: nec, u: '',
          sub: dif >= 0 ? `Atende · sobram ${dif}` : `Faltam ${-dif}`, cor: dif >= 0 ? 'var(--ok)' : 'var(--danger)' });
      } else ind.push({ t: 'Necessário pelo público', v: '—', sub: 'informe o público do evento' });
      return ind;
    },
    regras: [
      '<b>Total (un)</b> = quantidade normal + PNE.',
      '<b>Valor normais</b> = qtd normal × unit. normal · <b>Valor PNE</b> = qtd PNE × unit. PNE · <b>Valor total</b> = normais + PNE.',
      'Compara com o necessário pelo público do evento (1 banheiro a cada 80 pessoas, arredondando para cima).',
      'Sobe para a planilha: o valor total (normais + PNE) como valor do item, e o total de unidades como quantidade.',
    ],
  },

  barricada: {
    nome: 'Barricadas',
    tabela: 'mem_barricada',
    chave: 'tipo_peca', chaveObrigatoria: true,
    colunas: [
      { campo: 'tipo_peca', tipo: 'lista', titulo: 'Tipo de peça', opcoes: [
        { v: 'reta', n: 'Barricada reta' }, { v: 'curva_direita', n: 'Curva direita' }, { v: 'curva_esquerda', n: 'Curva esquerda' }] },
      { campo: 'setor_id', tipo: 'setor', titulo: 'Setor' },
      { campo: 'quantidade', tipo: 'int', titulo: 'Quantidade' },
    ],
    totais: { quantidade: 'peças' },
    novaLinha: () => ({}),
    resultado: (linhas) => ({ quantidade: soma(linhas, 'quantidade'), unidade: 'peças', comValor: false }),
    indicadores: (linhas) => [
      { t: 'Retas', v: soma(linhas.filter((l) => l.tipo_peca === 'reta'), 'quantidade'), u: '' },
      { t: 'Curvas direita', v: soma(linhas.filter((l) => l.tipo_peca === 'curva_direita'), 'quantidade'), u: '' },
      { t: 'Curvas esquerda', v: soma(linhas.filter((l) => l.tipo_peca === 'curva_esquerda'), 'quantidade'), u: '' },
    ],
    regras: [
      'O resumo por tipo de peça (acima) é o que vai para o fornecedor.',
      'Sobe para a planilha: o total de peças.',
    ],
  },

  painel_led: {
    nome: 'Painel de LED',
    tabela: 'mem_painel_led',
    chave: 'local',
    colunas: [
      { campo: 'local', tipo: 'texto', titulo: 'Local', novo: 'Novo painel (local)' },
      { campo: 'setor_id', tipo: 'setor', titulo: 'Setor' },
      { campo: 'descricao', tipo: 'texto', titulo: 'Descrição' },
      { campo: 'largura', tipo: 'num', titulo: 'Largura (m)' },
      { campo: 'altura', tipo: 'num', titulo: 'Altura (m)' },
      { campo: 'metros_totais', tipo: 'calc', titulo: 'Metros totais (m²)' },
    ],
    totais: { metros_totais: 'm²' },
    novaLinha: () => ({}),
    resultado: (linhas) => ({ quantidade: soma(linhas, 'metros_totais'), unidade: 'm²', comValor: false }),
    indicadores: (linhas) => [{ t: 'Painéis', v: linhas.length, u: '' }, { t: 'Área de LED', v: soma(linhas, 'metros_totais'), u: 'm²' }],
    regras: [
      '<b>Metros totais</b> = largura × altura (calculado).',
      'Sobe para a planilha: o total de m².',
    ],
  },

  mesas_cadeiras: {
    nome: 'Mesas e cadeiras',
    tabela: 'mem_mesas_cadeiras',
    chave: 'local',
    colunas: [
      { campo: 'local', tipo: 'texto', titulo: 'Local', novo: 'Novo local' },
      { campo: 'setor_id', tipo: 'setor', titulo: 'Setor' },
      { campo: 'descricao', tipo: 'texto', titulo: 'Descrição' },
      { campo: 'mesas', tipo: 'int', titulo: 'Mesas' },
      { campo: 'cadeiras', tipo: 'int', titulo: 'Cadeiras' },
      { campo: 'tipo', tipo: 'lista', titulo: 'Tipo', opcoes: [{ v: 'madeira', n: 'Madeira' }, { v: 'plastico', n: 'Plástico' }] },
    ],
    totais: { mesas: 'mesas', cadeiras: 'cadeiras' },
    novaLinha: () => ({}),
    resultado: (linhas) => ({ quantidade: soma(linhas, 'mesas') + soma(linhas, 'cadeiras'), unidade: 'peças (mesas + cadeiras)', comValor: false }),
    indicadores: (linhas) => {
      const por = (t) => linhas.filter((l) => l.tipo === t);
      return [
        { t: 'Mesas · Cadeiras', v: `${soma(linhas, 'mesas')} · ${soma(linhas, 'cadeiras')}` },
        { t: 'Madeira', v: `${soma(por('madeira'), 'mesas')} mesas · ${soma(por('madeira'), 'cadeiras')} cadeiras` },
        { t: 'Plástico', v: `${soma(por('plastico'), 'mesas')} mesas · ${soma(por('plastico'), 'cadeiras')} cadeiras` },
      ];
    },
    regras: [
      'Resumo por tipo (Madeira / Plástico) no topo.',
      'Sobe para a planilha: mesas + cadeiras somadas (pendência 4: confirmar se vira dois itens).',
    ],
  },

  mobilia: {
    nome: 'Mobília',
    tabela: 'mem_mobilia',
    chave: 'item', chaveObrigatoria: true,
    colunas: [
      { campo: 'item', tipo: 'texto', titulo: 'Item', obrigatorio: true, novo: 'Nova peça' },
      { campo: 'setor_id', tipo: 'setor', titulo: 'Setor' },
      { campo: 'local', tipo: 'texto', titulo: 'Local' },
      { campo: 'quantidade', tipo: 'int', titulo: 'Quantidade' },
      { campo: 'fornecedor_id', tipo: 'fornecedor', titulo: 'Fornecedor' },
    ],
    totais: { quantidade: 'peças' },
    novaLinha: () => ({ quantidade: 1 }),
    resultado: (linhas) => ({ quantidade: soma(linhas, 'quantidade'), unidade: 'peças', comValor: false }),
    indicadores: (linhas) => [
      { t: 'Peças', v: soma(linhas, 'quantidade'), u: '' },
      { t: 'Fornecedores', v: new Set(linhas.map((l) => l.fornecedor_id).filter(Boolean)).size, u: '' },
    ],
    regras: [
      'O <b>fornecedor</b> vem do cadastro da empresa (cadastro de fornecedores em breve).',
      'Sobe para a planilha: o total de peças.',
    ],
  },
};

/** Memórias que já têm tela. As outras aparecem "em breve". */
export const MEMORIAS_PRONTAS = new Set(Object.keys(MEMORIAS_CONFIG));

const EM_REAIS = /valor|preco|teto/;
const semReais = (campos) => Object.fromEntries(Object.entries(campos).filter(([k]) => !EM_REAIS.test(k)));

/** A mesma memória sem nenhum valor em R$ (freelancer): só medidas e quantidades. O banco também não entrega os valores. */
export function semValores(cfg) {
  const fica = (c) => !['din', 'calc_din'].includes(c.tipo) && !EM_REAIS.test(c.campo) && !(c.tipo === 'calc_flag' && c.campo === 'acima_do_teto');
  const colunas = cfg.colunas.filter(fica);
  return {
    ...cfg, colunas,
    totais: semReais(Object.fromEntries(Object.entries(cfg.totais).filter(([k, t]) => (t.u || t) !== 'R$' && colunas.some((c) => c.campo === k)))),
    novaLinha: () => semReais(cfg.novaLinha()),
    aoMudar: (l, campo, valor) => semReais(cfg.aoMudar?.(l, campo, valor) || {}),
    resultado: (linhas) => ({ ...cfg.resultado(linhas), valor: 0, comValor: false }),
    indicadores: (linhas, extra) => cfg.indicadores(linhas, extra).filter((i) => !i.din && !/teto|valor|R\$/i.test(i.t)),
    regras: cfg.regras.filter((r) => !/valor|preço|total<\/b> =|teto|R\$/i.test(r)),
  };
}

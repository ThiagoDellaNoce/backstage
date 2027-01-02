// Aba Artístico: o que os botões fazem com atrações, custos e transporte.
import { pode } from '../app/js/permissoes.js';
import { brl } from '../app/js/util.js';
import { janelaAtracao, janelaCusto, janelaNaGrade, janelaTrecho } from './artistico-janelas.js';
import { camposDaAtracao, camposDoCusto, camposDoTrecho, daAtracao, erroNaAtracao, naoNecessario, travado, TRECHO, trocarNecessario, vaiJunto } from './artistico-regras.js';
import { COLUNAS as COLUNAS_LINEUP, lineupParaExcel } from './lineup-regras.js';
import { banco } from './artistico-dados.js';

/** Atrações: criar, editar, apagar, mudar o horário e copiar a Lineup. */
export function acoesDeAtracao({ evento, d, incluir, tentar, trocar, recusar, setAtId, tirar, lista, passo }) {
  async function criarAtracao(campos) {
    const nova = await banco.criar('atracoes', { evento_id: evento.id, ordem: d.atracoes.length, ...campos });
    const itens = await banco.itensDa(nova.id).catch(() => []);   // o banco cria os 6 itens na planilha
    incluir('atracoes', nova); incluir('custos', ...itens);
    return nova;
  }
  const salvarHorario = (x, campos) => tentar(async () => { trocar('atracoes', await banco.salvar('atracoes', x.id, campos)); return `${x.nome}: horário salvo.`; }, 'Não foi possível salvar o horário.');

  async function novaAtracao() {
    const r = await janelaAtracao();
    if (!r) return;
    if (erroNaAtracao(r)) return recusar(erroNaAtracao(r));
    await tentar(async () => {
      const nova = await criarAtracao(camposDaAtracao(r));
      setAtId(nova.id);
      return `${nova.nome} adicionada. Os custos (hotel, van, ônibus, aérea, cachê e alimentação) já estão na planilha.`;
    }, 'Não foi possível adicionar a atração.');
  }
  async function editarAtracao(x) {
    const r = await janelaAtracao(x);
    if (r === 'apagar') return apagarAtracao(x);
    if (!r) return;
    if (erroNaAtracao(r)) return recusar(erroNaAtracao(r));
    await tentar(async () => { trocar('atracoes', await banco.salvar('atracoes', x.id, camposDaAtracao(r))); return `${r.nome} salva.`; }, 'Não foi possível salvar a atração.');
  }
  async function apagarAtracao(x) {
    const dele = daAtracao(d, x.id), junto = vaiJunto(dele);
    if (!confirm(`Apagar ${x.nome}?${junto && `\nVai junto: ${junto}.`}\nNão dá para desfazer.`)) return;
    await tentar(async () => {
      await banco.apagar('atracoes', x.id);
      const daqui = (l) => l.atracao_id === x.id, hospedagens = new Set(dele.hospedagens.map((h) => h.id));
      tirar('roomlist', (l) => hospedagens.has(l.hospedagem_id));
      for (const tabela of ['custos', 'transportes', 'hospedagens']) tirar(tabela, daqui);
      tirar('atracoes', (l) => l.id === x.id);
      return `${x.nome} apagada.`;
    }, 'Não foi possível apagar a atração.');
  }

  /** Marcou um horário na grade: escolhe quem toca (ou passa o som) nele. */
  async function marcarNaGrade(col, { ini, dur }) {
    const r = await janelaNaGrade(col, { ini, dur }, lista);
    if (!r) return;
    const c = COLUNAS_LINEUP[col], campos = { [c.ini]: new Date(ini).toISOString(), [c.dur]: dur };
    if (r.at !== '__nova') return salvarHorario(d.atracoes.find((x) => x.id === Number(r.at)), campos);
    await tentar(async () => `${(await criarAtracao({ nome: r.nome, ...campos })).nome} adicionada na grade.`, 'Não foi possível salvar o horário.');
  }
  const copiarLineup = () => tentar(async () => { await navigator.clipboard.writeText(lineupParaExcel(evento, d.atracoes, passo)); return 'Lineup copiada: é só colar no Excel.'; }, 'Não foi possível copiar.');

  return { salvarHorario, novaAtracao, editarAtracao, marcarNaGrade, copiarLineup };
}

/** Custos do artista (itens da planilha). */
export function acoesDeCusto({ tentar, trocar, admin, recusar, d }) {
  const salvarCusto = (c, campos, feito) => tentar(async () => { trocar('custos', await banco.salvarItem(c.id, campos)); return feito; }, `Não foi possível salvar ${c.item_nome}.`);
  const custos = {
    aprovar: (c) => salvarCusto(c, { situacao: 'aprovado' }, `${c.item_nome} aprovado: ${brl.format(Number(c.valor_total) || 0)}.`),
    trocarNecessario(c) {
      if (travado(c, admin)) return recusar(`${c.item_nome} já foi aprovado: só gestor e planejamento podem marcar como não necessário.`);
      return salvarCusto(c, { situacao: trocarNecessario(c, pode('valores')) }, naoNecessario(c) ? `${c.item_nome}: necessário de novo.` : `${c.item_nome}: não necessário (Cancelado na planilha).`);
    },
    async editarCusto(c) {
      if (travado(c, admin)) return recusar(`${c.item_nome} já foi aprovado: só gestor e planejamento alteram o valor.`);
      const r = await janelaCusto(c, { admin, fornecedores: d.fornecedores.map((f) => f.nome) });
      if (!r) return;
      if (r.frequencia != null && !(r.frequencia > 0)) return recusar('Diárias precisa ser maior que zero.');
      await salvarCusto(c, camposDoCusto(c, r), `${c.item_nome} salvo.`);
    },
  };

  return { custos };
}

/** Trechos do transporte. */
export function acoesDeTransporte({ dela, d, tentar, tirar, recusar, trocar, incluir, a }) {
  async function editarTrecho(t) {
    const r = await janelaTrecho(t, { transportes: dela.transportes, fornecedores: d.fornecedores.map((f) => [f.id, f.nome]) });
    if (!r) return;
    if (r === 'apagar') return tentar(async () => { await banco.apagar('transportes', t.id); tirar('transportes', (x) => x.id === t.id); return 'Trecho apagado.'; }, 'Não foi possível apagar o trecho.');
    if (r.saida_em && r.chegada_em && r.chegada_em < r.saida_em) return recusar('A chegada não pode ser antes da saída.');
    await tentar(async () => {
      if (t) trocar('transportes', await banco.salvar('transportes', t.id, camposDoTrecho(r)));
      else incluir('transportes', await banco.criar('transportes', { atracao_id: a.id, ...camposDoTrecho(r) }));
      return `${TRECHO[r.trecho]} salvo.`;
    }, 'Não foi possível salvar o trecho.');
  }

  return { editarTrecho };
}

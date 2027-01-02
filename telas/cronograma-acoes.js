// Cronograma: o que os botões fazem com setores, estruturas, atividades e tarefas.
import { janelaAtividade, janelaEditarAtividade, janelaEstrutura, janelaTarefaDaAtividade } from '../app/js/cronograma-janelas.js';
import { abrirTarefa } from '../app/js/tarefa-painel.js';
import { buscarTarefas } from './cronograma-dados.js';

/** Criar, renomear, mover e apagar setores; abrir a memória de uma linha. */
export function acoesDosSetores({ abertas, lerMemoria, setAbertas, tentar, gravar, setores, setSetores, linhas, setLinhas, filtro, setFiltro }) {
  return {
    abrir(l) {
      const novas = new Set(abertas);
      if (!novas.delete(l.id)) { novas.add(l.id); lerMemoria(l); }
      setAbertas(novas);
    },
    async novoSetor() {
      const nome = prompt('Nome do novo setor (ex.: Portaria, Palco, VIP):')?.trim();
      if (nome) await tentar(async () => { const s = await gravar.novoSetor(nome, setores.length + 1); setSetores((l) => [...l, s]); }, 'Não foi possível criar o setor.');
    },
    async renomearSetor(s) {
      const nome = prompt('Novo nome do setor:', s.nome)?.trim();
      if (nome && nome !== s.nome) await tentar(async () => { await gravar.renomearSetor(s.id, nome); setSetores((l) => l.map((x) => (x.id === s.id ? { ...x, nome } : x))); });
    },
    moverSetor: (s, passo) => tentar(async () => {
      const nova = setores.filter((x) => x.id !== s.id);
      nova.splice(setores.indexOf(s) + passo, 0, s);
      const ordenados = nova.map((x, i) => ({ ...x, ordem: i + 1 }));
      await gravar.ordenarSetores(ordenados);
      setSetores(ordenados);
    }),
    async apagarSetor(s) {
      const n = linhas.filter((l) => l.setor_id === s.id).length;
      if (!confirm(`Apagar o setor "${s.nome}"?${n ? `\n\nAs ${n} linha(s) dele no cronograma também saem. Nas memórias de cálculo, as linhas desse setor ficam sem setor (não são apagadas).` : ''}`)) return;
      await tentar(async () => {
        await gravar.apagarSetor(s.id);
        setSetores((l) => l.filter((x) => x.id !== s.id));
        setLinhas((l) => l.filter((x) => x.setor_id !== s.id));
        if (filtro === String(s.id)) setFiltro('');
      });
    },
  };
}

/** Estruturas da planilha e atividades avulsas, com a tarefa delas. */
export function acoesDasLinhas({ setores, setAviso, setorPadrao, dados, linhas, tentar, gravar, setLinhas, equipe, setTarefas, evento, nomeDe, tarefaDe, usuario, usuarios, atualizarTarefas }) {
  /** Sem setor não dá para pôr nada na grade. */
  function semSetor() {
    if (!setores.length) setAviso({ tipo: 'erro', texto: 'Crie um setor primeiro (“+ Setor”).' });
    return !setores.length;
  }
  return {
    async novaEstrutura(setorId = setorPadrao) {
      if (semSetor()) return;
      if (!dados.estruturas.length) { setAviso({ tipo: 'erro', texto: 'A planilha ainda não tem estruturas. Adicione itens do catálogo primeiro.' }); return; }
      const v = await janelaEstrutura({ itens: dados.estruturas, setores, setor: setorId });
      if (!v) return;
      const setor_id = Number(v.setor), planilha_item_id = Number(v.item), doSetor = linhas.filter((l) => l.setor_id === setor_id);
      if (doSetor.some((l) => l.planilha_item_id === planilha_item_id && !l.linha_pai_id)) { setAviso({ tipo: 'erro', texto: 'Esse item já está nesse setor.' }); return; }
      await tentar(async () => {
        const nova = await gravar.novaLinha({ setor_id, planilha_item_id, ordem: Math.max(0, ...doSetor.map((l) => l.ordem || 0)) + 1 });
        setLinhas((l) => [...l, nova]);
      }, 'Não foi possível adicionar.');
    },
    async novaAtividade() {
      if (semSetor()) return;
      const v = await janelaAtividade({ setores, setor: setorPadrao, equipe });
      if (!v) return;
      let nova;
      const criou = await tentar(async () => { nova = await gravar.novaLinha({ setor_id: Number(v.setor), titulo: v.titulo, ordem: 999 }); setLinhas((l) => [...l, nova]); }, 'Não foi possível criar a atividade.');
      if (criou) await tentar(async () => {
        await gravar.criarTarefa(nova.id, v.responsavel);
        setTarefas(await buscarTarefas(evento.id));
        return `Atividade criada. Tarefa para ${nomeDe(v.responsavel)}, prazo em 2 dias.`;
      }, 'A atividade foi criada, mas a tarefa não. Use “+ Criar tarefa” na linha.');
    },
    async editarAtividade(l) {
      const t = tarefaDe(l), v = await janelaEditarAtividade(l.titulo || '', t, equipe);
      if (v) await tentar(async () => {
        if (v.titulo !== l.titulo) { await gravar.renomearLinha(l.id, v.titulo); setLinhas((ls) => ls.map((x) => (x.id === l.id ? { ...x, titulo: v.titulo } : x))); }
        if (v.responsavel && v.responsavel !== t.responsavel_id) await gravar.trocarResponsavel(l.id, v.responsavel);
        setTarefas(await buscarTarefas(evento.id));
      }, 'Não foi possível salvar a atividade.');
    },
    async criarTarefa(l) {
      const v = await janelaTarefaDaAtividade(l.titulo, equipe);
      if (v) await tentar(async () => {
        await gravar.criarTarefa(l.id, v.responsavel);
        setTarefas(await buscarTarefas(evento.id));
        return `Tarefa criada para ${nomeDe(v.responsavel)}, prazo em 2 dias.`;
      }, 'Não foi possível criar a tarefa.');
    },
    abrirTarefa: (t) => abrirTarefa(t.id, usuario, { usuarios, aoMudar: atualizarTarefas }),
    async apagarLinha(l) {
      if (!confirm(l.planilha_item_id ? 'Tirar esta linha do cronograma? As marcações dela são apagadas (o item continua na planilha).'
        : `Apagar a atividade “${l.titulo || ''}” do cronograma? As marcações dela são apagadas${tarefaDe(l)?.status === 'aberta' ? ' e a tarefa aberta é cancelada' : ''}.`)) return;
      await tentar(async () => {
        await gravar.apagarLinha(l.id);
        setLinhas((ls) => ls.filter((x) => x.id !== l.id && x.linha_pai_id !== l.id));
        setTarefas((ts) => ts.filter((t) => t.cronograma_linha_id !== l.id));
      });
    },
  };
}

// Janelas do Cronograma: estrutura, atividade avulsa e tarefa da atividade. Não gravam: devolvem o que foi escolhido.
import { dataCurta, esc } from './util.js';
import { abrirJanela } from './janela.js';

const opcoes = (lista, atual) => lista.map(([v, nome]) => `<option value="${v}"${String(v) === String(atual ?? '') ? ' selected' : ''}>${esc(nome)}</option>`).join('');
const nomes = (lista) => lista.map((x) => [x.id, x.nome]);
const campoSetor = (setores, atual) => `<div class="campo"><label for="j-setor">Setor</label><select id="j-setor" name="setor">${opcoes(nomes(setores), atual)}</select></div>`;
const campoTitulo = (titulo = '') => `<div class="campo"><label for="j-tit">Atividade</label><input id="j-tit" name="titulo" value="${esc(titulo)}" placeholder="Ex.: Limpeza pré do espaço, Criação de material gráfico"></div>`;
const campoResponsavel = (equipe, atual, dica = 'Só quem está na equipe do evento. Vira uma tarefa com prazo de 2 dias.') => `<div class="campo"><label for="j-resp">Responsável</label>
  <select id="j-resp" name="responsavel"><option value="">Escolha…</option>${opcoes(nomes(equipe), atual)}</select><span class="dica">${dica}</span></div>`;

/** Todos os campos são obrigatórios; `falta` é o aviso. Devolve { nome do campo: texto }, ou undefined se cancelar. */
const janelaCampos = (titulo, html, { falta, sim = 'Adicionar' }) => abrirJanela({
  titulo, rodape: `<button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-primary" data-sim>${sim}</button>`,
}, (corpo, fechar, janela) => {
  corpo.innerHTML = `${html}<div class="msg msg-erro" hidden>${falta}</div>`;
  janela.querySelector('[data-nao]').addEventListener('click', () => fechar());
  janela.querySelector('[data-sim]').addEventListener('click', () => {
    const v = Object.fromEntries([...corpo.querySelectorAll('[name]')].map((el) => [el.name, el.value.trim()]));
    if (Object.values(v).every(Boolean)) fechar(v); else corpo.querySelector('.msg-erro').hidden = false;
  });
  setTimeout(() => corpo.querySelector('[name]')?.focus());
});

/** itens: os da planilha que entram no cronograma. */
export const janelaEstrutura = ({ itens, setores, setor }) => janelaCampos('Adicionar estrutura ao cronograma', `
  <div class="campo"><label for="j-item">Item da planilha</label><select id="j-item" name="item">${opcoes(itens.map((i) => [i.id, `${i.item_nome} · ${i.categoria_nome}`]))}</select>
    <span class="dica">Itens de Staff não entram (vão para Mão de obra).</span></div>${campoSetor(setores, setor)}`, { falta: 'Preencha os dois campos.' });

export const janelaAtividade = ({ setores, setor, equipe }) => janelaCampos('Nova atividade avulsa', campoTitulo() + campoSetor(setores, setor) + campoResponsavel(equipe), { falta: 'Preencha os três campos.' });

export const janelaTarefaDaAtividade = (titulo, equipe) => janelaCampos(`Criar tarefa · ${titulo || 'atividade'}`, campoResponsavel(equipe), { falta: 'Escolha o responsável.', sim: 'Criar tarefa' });

/** tarefa: a que aparece na atividade, se houver. Só devolve o responsável se ela estiver aberta. */
export const janelaEditarAtividade = (titulo, tarefa, equipe) => janelaCampos('Editar atividade', campoTitulo(titulo) + (tarefa?.status === 'aberta'
  ? campoResponsavel(equipe, tarefa.responsavel_id, `Responsável da tarefa aberta (prazo ${dataCurta(tarefa.prazo)}). Mudar o nome também muda o título da tarefa.`)
  : `<div class="muted">${tarefa ? 'A tarefa desta atividade já foi concluída.' : 'Esta atividade ainda não tem tarefa (use “+ Criar tarefa”).'}</div>`), { falta: 'Preencha os campos.', sim: 'Salvar' });

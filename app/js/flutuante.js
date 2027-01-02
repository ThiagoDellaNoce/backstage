// Botão flutuante (canto inferior direito) em todas as telas internas, com um menu de atalhos.
// Por enquanto: "Criar tarefa" (tarefa manual; dentro de um evento, já vem com ele escolhido).
import { supabase } from './supabase.js';

let usuario = null, eventoAtual = null, raiz = null;

/** Chamado pelo montarLayout em cada tela (e de novo quando a tela entra num evento). */
export function montarFlutuante(u, evento = null) {
  usuario = u;
  eventoAtual = evento;
  if (raiz) return;
  raiz = document.createElement('div');
  raiz.className = 'fab';
  raiz.innerHTML = `
    <div class="fab-menu" role="menu" aria-label="Atalhos" hidden>
      <button type="button" role="menuitem" data-acao="tarefa"><span class="fab-ic" aria-hidden="true">✓</span>Criar tarefa</button>
    </div>
    <button type="button" class="fab-btn" aria-haspopup="true" aria-expanded="false" title="Atalhos"><span aria-hidden="true">+</span></button>`;
  document.body.appendChild(raiz);

  const btn = raiz.querySelector('.fab-btn'), menu = raiz.querySelector('.fab-menu');
  const abrir = (sim) => {
    menu.hidden = !sim;
    btn.setAttribute('aria-expanded', String(sim));
    raiz.classList.toggle('aberto', sim);
    if (sim) menu.querySelector('button').focus();
  };
  btn.addEventListener('click', () => abrir(menu.hidden));
  document.addEventListener('click', (e) => { if (!menu.hidden && !raiz.contains(e.target)) abrir(false); });
  raiz.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { abrir(false); btn.focus(); } });
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-acao]');
    if (!b) return;
    abrir(false);
    if (b.dataset.acao === 'tarefa') criarTarefa();
  });
}

async function criarTarefa() {
  try {
    const [{ janelaTarefa, tarefasBanco, textoErro }, { abrirTarefa }, ev, usu] = await Promise.all([
      import('./tarefas-comum.js'),
      import('./tarefa-painel.js'),
      // o RLS já limita aos eventos que a pessoa pode ver
      supabase.from('eventos').select('id, nome').in('status', ['planejamento', 'montagem', 'operacao', 'desmontagem']).order('data_evento'),
      supabase.from('usuarios').select('id, nome').eq('ativo', true).order('nome'),
    ]);
    if (ev.error) throw ev.error;
    if (usu.error) throw usu.error;
    const eventos = ev.data;
    if (eventoAtual && !eventos.some((e) => e.id === eventoAtual.id)) eventos.unshift({ id: eventoAtual.id, nome: eventoAtual.nome });
    const r = await janelaTarefa({ eventos, eventoId: eventoAtual?.id, usuarios: usu.data, eu: usuario });
    if (!r) return;
    try {
      const id = await tarefasBanco.criar(r);
      // telas que listam tarefas podem se atualizar
      document.dispatchEvent(new CustomEvent('backstage:tarefa-criada', { detail: { id, evento_id: r.evento_id } }));
      abrirTarefa(id, usuario, { usuarios: usu.data });
    } catch (err) { console.error(err); alert(`Não foi possível criar a tarefa. ${textoErro(err)}`); }
  } catch (err) {
    console.error(err);
    alert(`Não foi possível abrir a criação de tarefa. ${err?.message || ''}`.trim());
  }
}

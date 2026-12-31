// Começo de toda tela em React: confere o login, monta o menu, busca os dados e só então desenha.
// Até lá o esqueleto do HTML (js/esqueleto.js) continua na tela.
import { createRoot } from 'react-dom/client';
import { exigirLogin } from '../../app/js/auth.js';
import { montarLayout } from '../../app/js/layout.js';

/**
 * @param {string} menu  id do item do menu (app/js/layout.js)
 * @param {object} t
 * @param {Function} t.Tela        componente; recebe { usuario, dados }
 * @param {Function} [t.buscar]    async (usuario) => dados da tela
 * @param {Function} [t.podeVer]   (usuario) => boolean; sem permissão nada é buscado
 * @param {string} [t.semAcesso]   aviso para quem não pode ver
 * @param {string} [t.titulo]      título acima desse aviso
 * @param {Array} [t.voltar]     [endereço, texto] do link desse aviso
 * @param {string|Function} [t.erro]  aviso quando a busca falha, ou (e) => aviso
 */
export async function abrirTela(menu, { Tela, buscar, podeVer = () => true, semAcesso, titulo, voltar = ['painel.html', 'Voltar para o Painel'], erro = 'Não foi possível carregar esta tela. Atualize a página.' }) {
  const usuario = await exigirLogin();
  const raiz = createRoot(montarLayout(usuario, menu));
  if (!podeVer(usuario)) {
    raiz.render(<>{titulo && <h1>{titulo}</h1>}<div className="msg msg-info">{semAcesso} <a href={voltar[0]}>{voltar[1]}</a></div></>);
    return;
  }
  try {
    const dados = await buscar?.(usuario);
    raiz.render(<Tela usuario={usuario} dados={dados} />);
  } catch (e) {
    console.error(e);
    raiz.render(<div className="msg msg-erro">{typeof erro === 'function' ? erro(e) : erro}</div>);
  }
}

/** Resposta do Supabase: devolve os dados ou lança o erro. */
export const ok = (r) => { if (r.error) throw r.error; return r.data; };

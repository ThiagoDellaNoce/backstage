// Login: só entra conta da EXP com cadastro. O cartão (logo, tema) está no index.html; aqui ficam o aviso e o botão.
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { entrarComGoogle, usuarioAtual } from '../app/js/auth.js';
import { configurado, supabase } from '../app/js/supabase.js';
import { avisoDoLogin, erroDaVolta } from './login-regras.js';

const SEM_CONFIGURACAO = { tipo: 'info', texto: 'Supabase ainda não configurado: preencha app/js/config.js.' };

/** Registra o pedido de acesso de quem tem conta da EXP e não tem cadastro. Devolve a situação do pedido, ou null. */
async function pedirAcesso() {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const eu = session?.user?.user_metadata || {};
    const { data, error } = await supabase.rpc('fn_pedir_acesso', { p_nome: eu.full_name || eu.name || null });
    return error ? null : data;
  } catch { return null; }
}

/** Quem pode entrar vai para o Painel (devolve 'entrou'). Quem não pode sai da conta e recebe o aviso; sem sessão, null. */
async function conferir() {
  const r = await usuarioAtual();
  if (r.usuario) { location.replace('painel.html'); return 'entrou'; }
  if (r.motivo === 'sem_sessao') return null;
  const pedido = r.motivo === 'nao_cadastrado' ? await pedirAcesso() : null;
  await supabase.auth.signOut();
  if (r.erro) console.error(r.erro);
  return avisoDoLogin(r, pedido);
}

const LogoGoogle = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

function Entrar({ volta }) {
  const [aviso, setAviso] = useState(volta || (configurado ? null : SEM_CONFIGURACAO));
  const [ocupado, setOcupado] = useState(!aviso);   // sem aviso, começa conferindo se a pessoa já entrou

  useEffect(() => {
    if (aviso) return;
    conferir().then((r) => { if (r !== 'entrou') { setAviso(r); setOcupado(false); } });
  }, []);

  const entrar = async () => {
    if (!configurado) { setAviso(SEM_CONFIGURACAO); return; }
    setOcupado(true);
    try { await entrarComGoogle(); } catch (e) {
      setOcupado(false);
      setAviso({ tipo: 'erro', texto: 'Não foi possível abrir o login do Google. Tente de novo.' });
      console.error(e);
    }
  };

  return (
    <>
      {aviso && <div className={`msg msg-${aviso.tipo}`} role="alert">{aviso.texto}</div>}
      <button id="google" className="btn btn-primary" type="button" disabled={ocupado} onClick={entrar}>
        <LogoGoogle /><span>{ocupado ? 'Entrando…' : 'Entrar com Google'}</span>
      </button>
    </>
  );
}

const volta = erroDaVolta(location);
if (volta) history.replaceState(null, '', location.pathname);
createRoot(document.getElementById('entrar')).render(<Entrar volta={volta} />);

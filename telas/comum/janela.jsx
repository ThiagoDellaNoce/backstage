// Janela modal em React, com a mesma aparência de app/js/janela.js (usada pelas telas antigas).
import { useEffect, useRef, useState } from 'react';

/** Enquanto estiver na tela, a janela fica aberta. rodape: botões; aoFechar: ×, Esc ou o que a janela chamar. */
export function Janela({ titulo, rodape, aoFechar, children }) {
  const dialogo = useRef(null);
  useEffect(() => { dialogo.current.showModal(); }, []);
  return (
    <dialog className="janela" ref={dialogo} onCancel={(e) => { e.preventDefault(); aoFechar(); }}>
      <div className="cab"><h2>{titulo}</h2><button type="button" className="btn-x" aria-label="Fechar" onClick={aoFechar}>×</button></div>
      <div className="corpo">{children}</div>
      {rodape && <div className="rodape">{rodape}</div>}
    </dialog>
  );
}

const Cancelar = ({ aoFechar }) => <button type="button" className="btn btn-ghost" onClick={aoFechar}>Cancelar</button>;

/** "Tem certeza?". botao: texto do botão que confirma; aoConfirmar roda depois de fechar. */
export const Confirmar = ({ titulo, botao, aoConfirmar, aoFechar, children }) => (
  <Janela titulo={titulo} aoFechar={aoFechar} rodape={<><Cancelar aoFechar={aoFechar} /><button type="button" className="btn btn-perigo" onClick={() => { aoFechar(); aoConfirmar(); }}>{botao}</button></>}>
    <p style={{ margin: 0 }}>{children}</p>
  </Janela>
);

/**
 * Janela de cadastro. aoSalvar: async () => string com o que falta preencher, ou nada se gravou; se der erro, ele aparece na janela, que continua aberta.
 */
export function JanelaCadastro({ titulo, botao, aoSalvar, aoFechar, children }) {
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const salvar = async () => {
    setSalvando(true);
    try { setErro(await aoSalvar() || ''); } catch (e) { setErro(e.message); }
    setSalvando(false);
  };
  return (
    <Janela titulo={titulo} aoFechar={aoFechar} rodape={<><Cancelar aoFechar={aoFechar} /><button type="button" className="btn btn-primary" disabled={salvando} onClick={salvar}>{botao}</button></>}>
      {children}
      {erro && <div className="msg msg-erro" role="alert">{erro}</div>}
    </Janela>
  );
}

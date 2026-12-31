// Janela modal em React, com a mesma aparência de app/js/janela.js (usada pelas telas antigas).
import { useEffect, useRef, useState } from 'react';

/** Enquanto estiver na tela, a janela fica aberta. rodape: botões; aoFechar: ×, Esc ou o que a janela chamar. */
export function Janela({ titulo, larga, rodape, aoFechar, children }) {
  const dialogo = useRef(null);
  useEffect(() => { dialogo.current.showModal(); }, []);
  return (
    <dialog className={`janela${larga ? ' janela-larga' : ''}`} ref={dialogo} onCancel={(e) => { e.preventDefault(); aoFechar(); }}>
      <div className="cab"><h2>{titulo}</h2><button type="button" className="btn-x" aria-label="Fechar" onClick={aoFechar}>×</button></div>
      <div className="corpo">{children}</div>
      {rodape && <div className="rodape">{rodape}</div>}
    </dialog>
  );
}

export const Cancelar = ({ aoFechar }) => <button type="button" className="btn btn-ghost" onClick={aoFechar}>Cancelar</button>;

/** "Tem certeza?". botao: texto do botão que confirma; aoConfirmar roda depois de fechar. */
export const Confirmar = ({ titulo, botao, aoConfirmar, aoFechar, children }) => (
  <Janela titulo={titulo} aoFechar={aoFechar} rodape={<><Cancelar aoFechar={aoFechar} /><button type="button" className="btn btn-perigo" onClick={() => { aoFechar(); aoConfirmar(); }}>{botao}</button></>}>
    <p style={{ margin: 0 }}>{children}</p>
  </Janela>
);

/**
 * Janela que grava. aoSalvar: async () => string com o que falta preencher, ou nada se gravou; se der erro, ele aparece na janela, que continua aberta.
 * nota: texto à esquerda dos botões; travado: não dá para gravar agora.
 */
export function JanelaCadastro({ titulo, larga, botao, nota, travado, aoSalvar, aoFechar, children }) {
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const salvar = async () => {
    setSalvando(true);
    try { setErro(await aoSalvar() || ''); } catch (e) { setErro(e.message); }
    setSalvando(false);
  };
  return (
    <Janela titulo={titulo} larga={larga} aoFechar={aoFechar} rodape={<>
      {nota && <span className="muted" style={{ marginRight: 'auto' }}>{nota}</span>}
      <Cancelar aoFechar={aoFechar} /><button type="button" className="btn btn-primary" disabled={salvando || travado} onClick={salvar}>{botao}</button></>}>
      {children}
      {erro && <div className="msg msg-erro" role="alert">{erro}</div>}
    </Janela>
  );
}

/** Pergunta um texto curto (nome de grupo, item avulso…). Vazio não passa. */
export function Pergunta({ titulo, rotulo, valor = '', exemplo, aoResponder, aoFechar }) {
  const [texto, setTexto] = useState(valor);
  const campo = useRef(null);
  useEffect(() => { campo.current.focus(); campo.current.select(); }, []);
  const responder = () => { if (!texto.trim()) { campo.current.focus(); return; } aoFechar(); aoResponder(texto.trim()); };
  return (
    <Janela titulo={titulo} aoFechar={aoFechar} rodape={<><Cancelar aoFechar={aoFechar} /><button type="button" className="btn btn-primary" onClick={responder}>OK</button></>}>
      <label className="campo"><span>{rotulo}</span><input ref={campo} value={texto} placeholder={exemplo} onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); responder(); } }} /></label>
    </Janela>
  );
}

// Célula de tabela que grava sozinha, como no Excel.
import { useState } from 'react';

/** Guarda o que foi digitado até `aoMudar(texto)` terminar de gravar; depois volta a valer `valor` (o salvo). */
function useRascunho(valor, aoMudar) {
  const [texto, setTexto] = useState(null);
  async function gravar(novo) {
    if (novo !== null && novo !== valor) await aoMudar(novo);
    setTexto((atual) => (atual === novo ? null : atual));   // já digitaram outra coisa? fica
  }
  return [texto ?? valor, setTexto, () => gravar(texto), (novo) => { setTexto(novo); gravar(novo); }];
}

/** Grava ao sair do campo. Entrar nele seleciona o que está escrito. */
export function Campo({ valor, aoMudar, ...resto }) {
  const [texto, digitar, sair] = useRascunho(valor, aoMudar);
  return <input value={texto} onChange={(e) => digitar(e.target.value)} onFocus={(e) => e.target.select()} onBlur={sair} {...resto} />;
}

/** Lista que grava ao escolher. */
export function CampoLista({ valor, aoMudar, children, ...resto }) {
  const [texto, , , escolher] = useRascunho(valor, aoMudar);
  return <select value={texto} onChange={(e) => escolher(e.target.value)} {...resto}>{children}</select>;
}

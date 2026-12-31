// Textos da aba Agentes (sem banco e sem tela).
import { ACOES } from '../app/js/agentes-comum.js';

/** Frase depois de rodar: "3 sugestões novas · 1 já tinha sido decidida". */
export function resumoRodada(r) {
  const n = r.novas || 0, p = r.ja_pendentes || 0, d = r.ja_decididas || 0;
  const partes = [];
  if (n) partes.push(`${n} ${n === 1 ? 'sugestão nova' : 'sugestões novas'}`);
  if (p) partes.push(`${p} já ${p === 1 ? 'esperava' : 'esperavam'} aprovação`);
  if (d) partes.push(`${d} já ${d === 1 ? 'tinha sido decidida' : 'tinham sido decididas'}`);
  return partes.length ? `${partes.join(' · ')}.` : r.saida?.aviso ? '' : 'Nada para sugerir agora.';
}

/** Depois de aprovar ou recusar. resposta: [{ id, erro? }] do banco. telas: [nome, endereço] do que mudou, sem repetir. */
export function resumoDecisao(sugestoes, resposta, aprovar) {
  const recusadas = resposta.filter((x) => x.erro), n = resposta.length - recusadas.length, e = recusadas.length;
  const feitas = new Set(resposta.filter((x) => !x.erro).map((x) => x.id));
  const telas = new Map();
  if (aprovar) for (const s of sugestoes) if (feitas.has(s.id) && ACOES[s.acao]?.href) telas.set(ACOES[s.acao].tela, ACOES[s.acao].href(s));
  const motivos = new Set(recusadas.map((x) => (/violates|constraint|null value/.test(x.erro) ? 'o banco não aceitou, confira na tela do evento.' : x.erro)));
  return {
    feitas: n ? `${n} ${aprovar ? 'aprovada' : 'recusada'}${n === 1 ? '' : 's'}.` : '',
    telas: [...telas],
    erros: e ? `${e} não ${e === 1 ? 'entrou' : 'entraram'}: ${[...motivos].join(' ')}` : '',
  };
}

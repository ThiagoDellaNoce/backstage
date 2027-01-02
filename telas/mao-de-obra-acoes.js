// Mão de obra: o que as células e os botões fazem.
import { pode } from '../app/js/permissoes.js';
import { lerNumero } from '../app/js/util.js';
import { lerPessoas, QUADROS, valorFinal } from './mao-de-obra-regras.js';
import { banco } from './mao-de-obra-dados.js';

/** Gravar os dias de uma linha e, quando ela ganha valor, a situação. */
export function acaoDeMarcar({ ler, mudarLinha, setAviso, erro }) {
  /** Ganhou valor: vira "Estimado" (liberado para negociar), como na planilha. */
  async function estimar(linhaId) {
    const l = ler(linhaId);
    if (l && pode('valores') && l.situacao === 'sem_valor' && valorFinal(l) > 0) mudarLinha(linhaId, await banco.salvar(linhaId, { situacao: 'estimado' }));
  }
  const comDias = (dias, lista) => {
    const novos = new Map(dias);
    for (const x of lista) if (x.pessoas) novos.set(x.dia, x.pessoas); else novos.delete(x.dia);
    return novos;
  };
  /** Mostra na hora e grava; se o banco recusar, só estes dias voltam ao que eram. */
  async function marcar(linhaId, lista) {
    const antes = ler(linhaId).dias;
    mudarLinha(linhaId, { dias: comDias(antes, lista) });
    try {
      await banco.marcar(linhaId, lista);
      if (!antes.size && ler(linhaId)?.dias.size) mudarLinha(linhaId, { frequencia: 1 });   // o banco faz o mesmo no 1º dia marcado
      await estimar(linhaId);
      setAviso(null);
    } catch (e) {
      const l = ler(linhaId);
      if (l) mudarLinha(linhaId, { dias: comDias(l.dias, lista.map((x) => ({ dia: x.dia, pessoas: antes.get(x.dia) || 0 }))) });
      erro(e, 'Não foi possível salvar.');
    }
  }

  return { estimar, marcar };
}

/** O que as células e os botões dos quadros fazem. */
export function acoesDosQuadros({ setAviso, marcar, mudarLinha, estimar, erro, dados, focar, trocar, atual, responsaveis, setResponsaveis }) {
  return {
    async mudarDia(l, dia, texto) {
      const pessoas = lerPessoas(texto);
      if (Number.isNaN(pessoas)) setAviso('Use só número inteiro de pessoas (ex.: 7).');
      else if (pessoas !== (l.dias.get(dia) || 0)) await marcar(l.id, [{ dia, pessoas }]);
    },
    async mudarCampo(l, campo, texto) {
      const valor = campo === 'valor_unitario' ? lerNumero(texto) ?? 0 : texto.trim() || null;
      if (campo === 'valor_unitario' && (Number.isNaN(valor) || valor < 0)) { setAviso('Use só números no valor (ex.: 180,00).'); return; }
      if (campo === 'valor_unitario' ? Number(l.valor_unitario) === valor : l.fornecedor_nome === valor) return;
      try {
        mudarLinha(l.id, await banco.salvar(l.id, { [campo]: valor }));
        await estimar(l.id);
        setAviso(null);
      } catch (e) { erro(e, 'Não foi possível salvar.'); }
    },
    /** true quando entrou. */
    async criar(q, nome) {
      try {
        const nova = { ...(await banco.criar(dados.catalogo[q.id], nome)), quadro: q.id, dias: new Map() };
        focar.current = nova.id;
        trocar([...atual.current, nova]);
        setAviso(null);
        return true;
      } catch (e) { erro(e, 'Não foi possível adicionar o fornecedor.'); return false; }
    },
    async tirar(l) {
      const q = QUADROS.find((x) => x.id === l.quadro);
      if (!confirm(`Tirar "${l.fornecedor_nome || 'este fornecedor'}" de ${q.nome}?\n\nO item sai também da Planilha de trabalho (é arquivado, não apagado).`)) return;
      try { await banco.tirar(l.id); trocar(atual.current.filter((x) => x.id !== l.id)); setAviso(null); }
      catch (e) { erro(e, 'Não foi possível tirar o fornecedor.'); }
    },
    async responsavel(q, usuarioId) {
      const antes = responsaveis[q.id];
      const por = (u) => setResponsaveis((r) => ({ ...r, [q.id]: u }));
      por(usuarioId);
      try { await banco.responsavel(q.id, usuarioId); setAviso(null); }
      catch (e) { por(antes); erro(e, 'Não foi possível mudar o responsável.'); }
    },
  };
}

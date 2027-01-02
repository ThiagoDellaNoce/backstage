// Memória de cálculo: o que as células e os botões fazem.
import { comRegras, editaveis, lerCelula, lerColagem, planoDaColagem, linhaNova } from './memoria-regras.js';

/** Gravar, incluir, mudar e apagar linhas da memória. */
export function acoesDasLinhas({ atual, cfg, banco, trocar, setSetores, setAviso, erro, listas, setSalvando, chave, colChave, focar }) {
  async function gravar(linhaId, campos) {
    const tudo = comRegras(atual.current.find((l) => l.id === linhaId), campos, cfg.aoMudar);
    if (!tudo) return;
    const nova = await banco.atualizar(linhaId, tudo);
    trocar(atual.current.map((l) => (l.id === linhaId ? { ...l, ...nova } : l)));
  }
  async function incluir(campos) {
    const ordem = atual.current.reduce((m, l) => Math.max(m, l.ordem || 0), 0) + 1;
    const l = await banco.inserir({ ...linhaNova(cfg, campos), ordem });
    trocar([...atual.current, l]);
    return l;
  }

  async function novoSetor(linhaId) {
    const nome = prompt('Nome do novo setor (ex.: Palco, Portaria, VIP):')?.trim();
    if (!nome) return;
    try {
      const s = await banco.novoSetor(nome);
      setSetores((l) => [...l, s].sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome)));
      await gravar(linhaId, { setor_id: s.id });
      setAviso({ tipo: 'info', texto: `Setor "${s.nome}" criado.` });
    } catch (e) { erro(e, 'Não foi possível criar o setor.'); }
  }
  async function mudarCelula(linhaId, c, txt) {
    if (txt === '__novo') { await novoSetor(linhaId); return; }
    const r = lerCelula(c, txt, listas);
    if (r.erro) { setAviso({ tipo: 'erro', texto: r.erro }); return; }
    setSalvando(linhaId);
    try { await gravar(linhaId, { [c.campo]: r.v }); setAviso(null); }
    catch (e) { erro(e, 'Não foi possível salvar.'); }
    setSalvando(null);
  }
  async function incluirPelaUltima(txt) {
    if (!txt.trim()) return;
    const cols = editaveis(cfg), proxima = cols[cols.findIndex((c) => c.campo === chave) + 1] || cols[0];
    try {
      const l = await incluir({ [chave]: lerCelula(colChave, txt, listas).v });
      focar.current = `tr[data-id="${l.id}"] [data-campo="${proxima.campo}"]`;
      setAviso(null);
    } catch (e) { erro(e, 'Não foi possível incluir a linha.'); }
  }
  async function apagar(linhaId) {
    if (!confirm('Apagar esta linha da memória?')) return;
    try { await banco.apagar(linhaId); trocar(atual.current.filter((l) => l.id !== linhaId)); }
    catch (e) { erro(e, 'Não foi possível apagar.'); }
  }

  return { gravar, incluir, mudarCelula, incluirPelaUltima, apagar };
}

/** Colar do Excel. */
export function acaoDeColar({ leitura, chave, listas, atual, gravar, incluir, setColagens, setAviso }) {
  /** Colar várias linhas e colunas do Excel, a partir da célula em que se está. */
  async function colar(e) {
    const matriz = leitura ? null : lerColagem(e.clipboardData?.getData('text') ?? '');
    if (!matriz) return;
    e.preventDefault();
    const linhaId = Number(e.target.closest('tr')?.dataset.id) || null, campo = e.target.dataset.campo || (e.target.id === 'nova-item' ? chave : null);
    let entraram = 0;
    const erros = [];
    for (const [i, x] of planoDaColagem(matriz, { ...listas, linhas: atual.current, campo, linhaId }).entries()) {
      try {
        if (x.campos) { await (x.id != null ? gravar(x.id, x.campos) : incluir(x.campos)); entraram += 1; }
      } catch (err) { x.erros.push(err?.message || 'erro ao salvar'); }
      erros.push(...x.erros.map((t) => `linha ${i + 1}: ${t}`));
    }
    setColagens((n) => n + 1);   // refaz a grade: some o que estava só digitado
    setAviso({
      tipo: erros.length ? 'erro' : 'info',
      texto: `${entraram} ${entraram === 1 ? 'linha colada' : 'linhas coladas'}.${erros.length ? ` Não entraram: ${erros.slice(0, 3).join(' · ')}${erros.length > 3 ? '…' : ''}` : ''}`,
    });
  }

  return { colar };
}

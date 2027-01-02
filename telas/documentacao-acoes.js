// Documentação: o que os botões fazem.
import { janelaDocumento, janelaNovoDocumento } from '../app/js/documento-janelas.js';
import { hoje } from '../app/js/util.js';
import { depende, etapaSeguinte, nomeDoc, STATUS_DOC } from './documentacao-regras.js';

/** O que os botões dos cartões fazem. */
export function acoesDosDocumentos({ doc, salvar, dataEvento, nomes, dados, docs, tentar, gravar, setDocs, setAnexando, tipos, usuario, setTipos }) {
  return {
    async protocolar(d) {
      const esperado = doc(d.depende_de_id);
      if (esperado && esperado.status !== 'aprovado' && !confirm(`${nomeDoc(esperado)} ainda não foi aprovado. Protocolar ${nomeDoc(d)} mesmo assim?`)) return;
      const numero = prompt(`Número do protocolo de ${nomeDoc(d)}:`)?.trim();
      if (numero == null) return;
      await salvar(d, { status: 'protocolado', protocolo: numero || null, data_solicitacao: d.data_solicitacao || hoje() }, `${nomeDoc(d)} protocolado.`);
    },
    avancar(d) {
      const status = etapaSeguinte(d.status);
      return salvar(d, { status }, `${nomeDoc(d)}: ${STATUS_DOC[status].nome}.`);
    },
    async editar(d) {
      const r = await janelaDocumento(d, {
        nome: nomeDoc(d), dataEvento, status: Object.entries(STATUS_DOC).map(([k, s]) => [k, s.nome]), usuarios: nomes(dados.usuarios),
        outros: docs.filter((x) => x.id !== d.id).map((x) => [x.id, nomeDoc(x)]), formaCiclo: (outroId) => depende(docs, outroId, d.id),
      });
      if (r === 'apagar') await tentar(async () => {
        await gravar.apagar(d.id);
        setDocs((l) => l.filter((x) => x.id !== d.id).map((x) => (x.depende_de_id === d.id ? { ...x, depende_de_id: null } : x)));
        return `${nomeDoc(d)} apagado.`;
      }, 'Não foi possível apagar.');
      else if (r) await salvar(d, r, `${nomeDoc(d)} salvo.`);
    },
    anexar: setAnexando,
    async adicionar() {
      const usados = new Set(docs.map((d) => d.tipo_id));
      const r = await janelaNovoDocumento({ tipos: nomes(tipos.filter((t) => !usados.has(t.id))), criaTipo: usuario.admin });
      if (r) await tentar(async () => {
        let tipoId = r.tipo;
        if (r.novo) { const t = await gravar.novoTipo(r.novo); setTipos((l) => [...l, t]); tipoId = t.id; }
        const d = await gravar.criar(tipoId);
        setDocs((l) => [...l, d]);
        return `${nomeDoc(d)} adicionado.`;
      }, 'Não foi possível adicionar o documento.');
    },
  };
}

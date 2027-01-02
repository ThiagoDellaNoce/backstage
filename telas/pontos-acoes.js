// Pontos de atenção: o que os botões fazem.
import { ICONE, janelaPonto, pontosBanco, STATUS_PONTO } from '../app/js/pontos-comum.js';

/** O que os botões dos cartões fazem. */
export function acoesDosPontos({ tentar, evento, setPontos, setAbertos, gravar, setComentarios }) {
  return {
    async levantar() {
      const campos = await janelaPonto(null, {});
      if (campos) await tentar(async () => {
        const p = await pontosBanco.criar({ evento_id: evento.id, ...campos });
        setPontos((l) => [...l, p]);
        setAbertos((a) => new Set(a).add(p.id));
      }, `${ICONE} Ponto de atenção levantado.`, 'Não foi possível levantar o ponto.');
    },
    async editar(p, doItem) {
      const campos = await janelaPonto(p, { itemNome: doItem?.item_nome });
      if (campos) await tentar(() => gravar(p, campos), 'Ponto de atenção atualizado.', 'Não foi possível salvar.');
    },
    mudarStatus: (p, novo) => tentar(() => gravar(p, { status: novo }), `Status: ${STATUS_PONTO[novo].nome}.`, 'Não foi possível mudar o status.'),
    async apagar(p) {
      if (!confirm('Apagar este ponto de atenção e os comentários dele? Não dá para desfazer.')) return;
      await tentar(async () => { await pontosBanco.apagar(p.id); setPontos((l) => l.filter((x) => x.id !== p.id)); }, 'Ponto de atenção apagado.', 'Não foi possível apagar.');
    },
    comentar: (p, texto) => tentar(async () => { const c = await pontosBanco.comentar(p.id, texto); setComentarios((l) => [...l, c]); }, null, 'Não foi possível comentar.'),
    async apagarComentario(c) {
      if (!confirm('Apagar este comentário?')) return;
      await tentar(async () => { await pontosBanco.apagarComentario(c.id); setComentarios((l) => l.filter((x) => x.id !== c.id)); }, null, 'Não foi possível apagar.');
    },
  };
}

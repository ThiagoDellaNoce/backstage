// Aba Artístico: o que os botões fazem com a hospedagem e a roomlist.
import { pode } from '../app/js/permissoes.js';
import { janelaHospedagem, janelaImportarRoomlist } from './artistico-janelas.js';
import { arquivoRoomlist, lerRoomlist } from './artistico-regras.js';
import { plural } from './comum/texto.js';
import { HOTEL, banco } from './artistico-dados.js';

export function baixar({ nome, texto }) {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' })), download: nome });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** Cadastrar, mudar e apagar a hospedagem da atração. */
export function acoesDeHospedagem({ d, recusar, evento, dela, hospedesDe, tentar, tirar, usuario, setD, trocar, a, incluir, setHospId }) {
  async function editarHospedagem(h) {
    const criaHotel = pode('parceiro.editar'), hoteis = d.hoteis.filter((x) => x.ativo !== false || x.id === h?.hotel_id);
    if (!hoteis.length && !criaHotel) return recusar('Nenhum hotel cadastrado. Peça a um produtor ou à gestão para cadastrar.');
    const r = await janelaHospedagem(h, { evento, hoteis, criaHotel, quem: dela.hospedagens.length ? 'Equipe' : 'Artista' });
    if (!r) return;
    if (r === 'apagar') {
      const n = hospedesDe(h).length;
      if (n && !confirm(`Apagar esta hospedagem e os ${n} hóspedes da roomlist?`)) return;
      await tentar(async () => {
        await banco.apagar('hospedagens', h.id);
        tirar('hospedagens', (x) => x.id === h.id); tirar('roomlist', (x) => x.hospedagem_id === h.id);
        return 'Hospedagem apagada.';
      }, 'Não foi possível apagar a hospedagem.');
      return;
    }
    if (r.checkin && r.checkout && r.checkout < r.checkin) return recusar('O check-out não pode ser antes do check-in.');
    await tentar(async () => {
      const { novo_nome: nome, novo_cidade: cidade, hotel_id: escolhido, ...campos } = r;
      let hotel_id = Number(escolhido);
      if (escolhido === '__novo') {
        const novo = await banco.criar('hoteis', { empresa_id: usuario.empresa_id, nome, cidade }, HOTEL);
        setD((x) => ({ ...x, hoteis: [...x.hoteis, novo].sort((p, q) => p.nome.localeCompare(q.nome)) }));
        hotel_id = novo.id;
      }
      if (h) trocar('hospedagens', await banco.salvar('hospedagens', h.id, { hotel_id, ...campos }));
      else {
        const nova = await banco.criar('hospedagens', { atracao_id: a.id, hotel_id, ...campos });
        incluir('hospedagens', nova); setHospId(nova.id);
      }
      return 'Hospedagem salva.';
    }, 'Não foi possível salvar a hospedagem.');
  }

  return { editarHospedagem };
}

/** Hóspedes da hospedagem aberta. */
export function acoesDaRoomlist({ tentar, hosp, incluir, recusar, trocar, tirar, evento, a, nomeHotel, hospedesDe }) {
  return {
    async criar(campos) {
      let id;
      await tentar(async () => {
        const limpos = Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, v || null]));
        const r = await banco.criar('roomlist', { hospedagem_id: hosp.id, ...limpos });
        incluir('roomlist', r); id = r.id;
      }, 'Não foi possível incluir o hóspede.');
      return id;
    },
    salvar(r, campos) {
      if ('hospede' in campos && !campos.hospede) return recusar('O hóspede precisa de nome. Para tirar da lista, use o ×.');
      return tentar(async () => { trocar('roomlist', await banco.salvar('roomlist', r.id, campos)); }, 'Não foi possível salvar.');
    },
    tirar: (r) => tentar(async () => { await banco.apagar('roomlist', r.id); tirar('roomlist', (x) => x.id === r.id); return `${r.hospede} saiu da roomlist.`; }, 'Não foi possível tirar o hóspede.'),
    pedirLista: janelaImportarRoomlist,
    async importar(texto) {
      const linhas = lerRoomlist(texto), semTipo = linhas.filter((l) => !l.tipo_quarto).length;
      if (!linhas.length) return false;
      return tentar(async () => {
        const novos = await banco.criarVarios('roomlist', linhas.map((l) => ({ hospedagem_id: hosp.id, ...l })));
        incluir('roomlist', ...novos);
        return `${plural(novos.length, 'hóspede importado', 'hóspedes importados')}.${semTipo ? ` ${semTipo} sem tipo de quarto reconhecido: confira.` : ''}`;
      }, 'Não foi possível importar a roomlist.');
    },
    exportar: () => baixar(arquivoRoomlist({ evento: evento.nome, atracao: a.nome, hotel: nomeHotel(hosp), hospedagem: hosp, hospedes: hospedesDe(hosp) })),
  };
}

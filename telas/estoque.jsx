// Estoque da empresa (?aba=): Itens, Saídas e retornos, Listas de frete, Depósitos e Necessidades.
import { useEffect, useState } from 'react';
import { carregarBase, conferir } from '../app/js/estoque-dados.js';
import { abrirMovimento } from '../app/js/estoque-movimento.js';
import { supabase } from '../app/js/supabase.js';
import { lerAviso } from '../app/js/util.js';
import { Abas, Aviso, Cabecalho } from './comum/pecas.jsx';
import { abrirTela } from './comum/tela.jsx';
import { Depositos } from './estoque-depositos.jsx';
import { Itens } from './estoque-itens.jsx';
import { Movimentos } from './estoque-movimentos.jsx';
import { ListasDeFrete } from './estoque-fretes.jsx';
import { Necessidades } from './estoque-necessidades.jsx';

const ABAS = {
  itens: { nome: 'Itens', sub: 'Material próprio da EXP guardado nos depósitos', Aba: Itens },
  movimentos: { nome: 'Saídas e retornos', sub: 'Tudo o que saiu, voltou, foi para manutenção ou se perdeu', Aba: Movimentos },
  fretes: { nome: 'Listas de frete', sub: 'Listas de frete dos eventos (cada uma fica na aba Lista de frete do evento)', Aba: ListasDeFrete },
  depositos: { nome: 'Depósitos', sub: 'Depósitos: os lugares físicos onde o material fica', Aba: Depositos },
  necessidades: { nome: 'Necessidades', sub: 'O que falta comprar para o depósito', Aba: Necessidades },
};

async function buscar() {
  const [base, movimentos, reservas, frete, necessidades, usuarios] = await Promise.all([
    carregarBase(),
    supabase.from('estoque_movimentos').select('*').order('data', { ascending: false }).limit(1000).then(conferir),
    supabase.from('v_estoque_reservas').select('*').then(conferir),
    supabase.from('v_frete_itens').select('id, evento_id, estoque_item_id, quantidade, saiu, voltou, manutencao, perda, fora, reservado, separado, alterado_em').then(conferir),
    supabase.from('estoque_necessidades').select('*').order('criado_em', { ascending: false }).then(conferir),
    supabase.from('usuarios').select('id, nome').then(conferir),
  ]);
  return { ...base, movimentos, reservas, frete, necessidades, usuarios: new Map(usuarios.map((u) => [u.id, u.nome])) };
}

function Estoque({ usuario, dados: inicial }) {
  const url = new URLSearchParams(location.search);
  const [dados, setDados] = useState(inicial);
  const [aba, setAba] = useState(() => (ABAS[url.get('aba')] ? url.get('aba') : 'itens'));
  // os filtros ficam aqui para continuarem ao trocar de aba
  const [filtros, setFiltros] = useState(() => ({
    itens: { busca: '', tipo: '', situacao: '', deposito: Number(url.get('dep')) || null },
    movimentos: { tipo: '', deposito: '', evento: '', periodo: '30' },
    necessidades: { situacao: 'a_comprar' },
  }));
  const [criando, setCriando] = useState(false);   // janela do botão "+" da aba
  const [aviso, setAviso] = useState(() => { const texto = lerAviso(); return texto && { texto }; });

  const { deposito } = filtros.itens;
  useEffect(() => { history.replaceState(null, '', `?aba=${aba}${aba === 'itens' && deposito ? `&dep=${deposito}` : ''}`); }, [aba, deposito]);

  const filtrar = (qual, mudou) => setFiltros((f) => ({ ...f, [qual]: { ...f[qual], ...mudou } }));
  const ir = (outra) => { setAba(outra); setAviso(null); };
  /** Grava e busca tudo de novo; sem `agir`, só busca. */
  async function gravar(agir, texto) {
    try { await agir?.(); setDados(await buscar()); setAviso(texto ? { texto } : null); } catch (e) { setAviso({ tipo: 'erro', texto: e.message }); }
  }
  const movimento = async (opcoes = {}) => { if (await abrirMovimento(dados, usuario, opcoes)) await gravar(null, 'Movimento registrado.'); };

  const { sub, Aba } = ABAS[aba];
  const mais = { depositos: usuario.admin && '+ Depósito', necessidades: '+ Necessidade' }[aba];
  return (
    <>
      <Cabecalho titulo="Estoque" lado={<>
        <a className="btn btn-ghost" href="frete-folha.html" target="_blank" rel="noopener">{aba === 'movimentos' ? 'Imprimir folha em branco' : 'Imprimir folha'}</a>
        <button type="button" className="btn btn-ghost" onClick={() => movimento()}>Registrar movimento</button>
        {aba === 'itens' && usuario.admin && <a className="btn btn-primary" href="estoque-item.html?novo">+ Item</a>}
        {mais && <button type="button" className="btn btn-primary" onClick={() => setCriando(true)}>{mais}</button>}
      </>}>{sub}</Cabecalho>
      <Abas rotulo="Seções do estoque" itens={Object.entries(ABAS).map(([id, { nome }]) => ({ href: `?aba=${id}`, nome, ativa: id === aba, aoAbrir: () => ir(id) }))} />
      {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}
      <div className="estq-conteudo">
        <Aba dados={dados} usuario={usuario} filtro={filtros[aba]} filtrar={(mudou) => filtrar(aba, mudou)} ir={ir} gravar={gravar} movimento={movimento}
          verDeposito={(id) => { filtrar('itens', { deposito: id }); ir('itens'); }} criando={criando} fecharNovo={() => setCriando(false)} />
      </div>
    </>
  );
}

abrirTela('estoque', {
  Tela: Estoque,
  buscar,
  erro: (e) => `Não foi possível carregar o estoque. ${/does not exist|schema cache/.test(e.message) ? 'O banco ainda não tem o módulo de estoque (migration 29).' : 'Recarregue a página em instantes.'}`,
});

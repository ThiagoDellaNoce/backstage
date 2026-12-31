// Novo evento: dados → telas → equipe → resumo. Grava tudo de uma vez (fn_criar_evento).
import { useState } from 'react';
import { supabase } from '../app/js/supabase.js';
import { avisar, numBr } from '../app/js/util.js';
import { EVENTO_VAZIO, paraCriar, publicoDe, validarDados } from './comum/evento-regras.js';
import { Assistente, buscarCadastros, DadosEvento, EquipeEvento, ResumoEvento, TelasEvento, textoContratos, useDados } from './comum/form-evento.jsx';
import { Cabecalho } from './comum/pecas.jsx';
import { abrirTela, ok } from './comum/tela.jsx';

function NovoEvento({ usuario, dados: { modulos, parametros, usuarios, modelos } }) {
  const [evento, mudar] = useDados(EVENTO_VAZIO);
  const [erros, setErros] = useState({});
  const [ligadas, setLigadas] = useState(new Set());
  const [equipe, setEquipe] = useState([]);

  function dadosCertos() {
    const e = validarDados(evento);
    setErros(e);
    return !Object.keys(e).length;
  }
  async function criar() {
    const novo = paraCriar(evento);
    ok(await supabase.rpc('fn_criar_evento', { p_evento: novo, p_modulos: [...ligadas], p_equipe: equipe }));
    avisar(`Evento “${novo.nome}” criado.`);
    location.href = 'eventos.html';
  }

  const passos = [
    { nome: 'Dados do evento', podeSair: dadosCertos, conteudo: <DadosEvento evento={evento} aoMudar={mudar} erros={erros} parametros={parametros} focar /> },
    { nome: 'Telas do evento', conteudo: (
      <TelasEvento modulos={modulos} ligadas={ligadas} aoMudar={setLigadas} modelos={modelos}>
        Marque o que este evento vai ter. Dá para mudar depois: desligar uma tela só a esconde, nada é apagado.
      </TelasEvento>
    ) },
    { nome: 'Equipe', conteudo: (
      <EquipeEvento usuario={usuario} usuarios={usuarios} equipe={equipe} aoMudar={setEquipe} trocaFuncao>
        Quem está na equipe vê e edita o evento. Gestor e planejamento já veem todos os eventos.
      </EquipeEvento>
    ) },
    { nome: 'Resumo', conteudo: (
      <>
        <ResumoEvento {...{ usuario, usuarios, evento, modulos, ligadas, equipe }} campos={[
          ['Local', [evento.local, evento.cidade].map((x) => x.trim()).filter(Boolean).join(', ') || '—'],
          ['Contratos', textoContratos(evento)],
          ['Contratante · Público', `${evento.contratante.trim() || '—'} · ${publicoDe(evento) ? `${numBr(publicoDe(evento))} pessoas` : '—'}`],
        ]} />
        <div className="muted">Status inicial: Planejamento.{ligadas.has('documentacao') && ' Os documentos padrão (CEMIG, AVCB, CODAU, Alvará) serão criados.'}</div>
      </>
    ) },
  ];
  return (
    <>
      <Cabecalho titulo="Novo evento" acima={<a href="eventos.html" className="muted">← Eventos</a>} />
      <Assistente passos={passos} concluir={criar} botao={['Criar evento', 'Criando…']} falha="Não foi possível criar o evento." />
    </>
  );
}

abrirTela('eventos', {
  Tela: NovoEvento,
  buscar: buscarCadastros,
  titulo: 'Novo evento',
  podeVer: (usuario) => usuario.admin,
  semAcesso: 'Só gestor e planejamento podem criar eventos.',
  voltar: ['eventos.html', 'Voltar para Eventos'],
  erro: 'Não foi possível carregar o formulário. Recarregue a página em instantes.',
});

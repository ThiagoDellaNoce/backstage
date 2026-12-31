// Formulário de evento em partes: dados, telas e equipe. Usado por Novo evento, Editar evento e Importar planilha.
import { Fragment, useEffect, useRef, useState } from 'react';
import { supabase } from '../../app/js/supabase.js';
import { brl, LIMITE_CONTRATO, numBr, PAPEL, STATUS_EVENTO } from '../../app/js/util.js';
import { datasDoEvento, dimensionar, publicoDe } from './evento-regras.js';
import { ok } from './tela.jsx';

// ---------- cadastros que o formulário usa ----------
export const buscarModulos = () => supabase.from('modulos').select('codigo, nome, grupo, pergunta, sempre_ativo, disponivel, ordem').then(ok);
export const buscarParametros = () => supabase.from('parametros_dimensionamento').select('nome, pessoas_por_unidade, unidade, ordem').then(ok);

/** Tudo o que é preciso para criar um evento: { modulos, parametros, usuarios, modelos }. */
export async function buscarCadastros() {
  const [modulos, parametros, usuarios, modelos] = await Promise.all([
    buscarModulos(),
    buscarParametros(),
    supabase.from('usuarios').select('id, nome, papel').eq('ativo', true).then(ok),
    supabase.from('modelos_evento').select('id, nome, modelo_modulos(modulo)').then(ok),
  ]);
  return { modulos, parametros, usuarios, modelos: modelos.map((m) => ({ id: m.id, nome: m.nome, modulos: m.modelo_modulos.map((x) => x.modulo) })) };
}

// ---------- dados ----------
/** Os campos preenchidos e a função que muda um deles: [evento, (campo, valor) => void]. */
export function useDados(inicial) {
  const [evento, setEvento] = useState(inicial);
  return [evento, (campo, valor) => setEvento((e) => ({ ...e, [campo]: valor }))];
}

export const CampoCheck = ({ id, rotulo, marcado, aoMudar, children }) => (
  <div className="campo largo campo-check">
    <label htmlFor={id}><input id={id} name={id.slice(2)} type="checkbox" checked={marcado} onChange={(e) => aoMudar(e.target.checked)} /> {rotulo}</label>
    <span className="dica">{children}</span>
  </div>
);

function Dimensionamento({ publico, parametros }) {
  const linhas = dimensionar(publico, parametros);
  return (
    <aside className="box" style={{ background: 'var(--bg)' }}>
      <h2>Dimensionamento</h2>
      <div className="dimens" id="dimens">
        {linhas.length ? <div className="muted">{numBr(publico)} pessoas</div> : <div className="vazio">Informe o público estimado para ver o dimensionamento.</div>}
        {linhas.map((l) => <div key={l.nome}><span>{l.nome}</span><b>{numBr(l.valor)}{l.unidade === 'm' && ' m'}</b></div>)}
      </div>
    </aside>
  );
}

/**
 * Campos de dados, com o dimensionamento ao lado. Quando `erros` muda, vai para o primeiro campo errado.
 * comStatus: mostra o campo Status; focar: começa no nome.
 */
export function DadosEvento({ evento, aoMudar, erros, parametros, comStatus, focar }) {
  const caixa = useRef(null);
  useEffect(() => { caixa.current.querySelector('.erro input')?.focus(); }, [erros]);

  const campo = (id, rotulo, { dica, largo, ...atributos } = {}) => (
    <div className={`campo${largo ? ' largo' : ''}${erros[id] ? ' erro' : ''}`}>
      <label htmlFor={`c-${id}`}>{rotulo}</label>
      <input id={`c-${id}`} name={id} type="text" value={evento[id]} onChange={(e) => aoMudar(id, e.target.value)} {...atributos} />
      {erros[id] ? <span className="msg-campo">{erros[id]}</span> : dica && <span className="dica">{dica}</span>}
    </div>
  );
  return (
    <div className="dados-lado" ref={caixa}>
      <div className="form-grid">
        {campo('nome', 'Nome do evento *', { largo: !comStatus, placeholder: 'Ex.: Festival de Verão 2027', autoFocus: focar })}
        {comStatus && (
          <div className="campo"><label htmlFor="c-status">Status</label>
            <select id="c-status" name="status" value={evento.status} onChange={(e) => aoMudar('status', e.target.value)}>
              {Object.entries(STATUS_EVENTO).map(([k, v]) => <option key={k} value={k}>{v.nome}</option>)}
            </select>
          </div>
        )}
        {campo('contratante', 'Contratante', { placeholder: 'Cliente ou produtor' })}
        {campo('publico_estimado', 'Público estimado', { placeholder: 'Ex.: 8000', inputMode: 'numeric' })}
        {campo('local', 'Local', { placeholder: 'Ex.: Parque do Lago' })}
        {campo('cidade', 'Cidade', { placeholder: 'Ex.: Uberaba' })}
        {campo('data_evento', 'Data do evento *', { type: 'date', dica: 'É o dia 0 (D0): prazos e cronograma contam a partir dele.' })}
        {campo('data_fim', 'Data de término', { type: 'date', dica: 'Só se durar mais de um dia.' })}
        {campo('hora_inicio', 'Horário de início', { type: 'time', dica: 'Abertura dos portões / início da programação.' })}
        {campo('hora_fim', 'Horário de término', { type: 'time', dica: 'Se for antes do início, é no dia seguinte (ex.: 22:00 às 08:00).' })}
        <CampoCheck id="c-exige_contratos" rotulo="Exigir contratos?" marcado={evento.exige_contratos} aoMudar={(v) => aoMudar('exige_contratos', v)}>
          Marcado: na Planilha e no Detalhe do item, itens acima de {brl.format(LIMITE_CONTRATO)} pedem o contrato assinado. Dá para mudar depois em Editar evento.
        </CampoCheck>
      </div>
      <Dimensionamento publico={publicoDe(evento)} parametros={parametros} />
    </div>
  );
}

// ---------- telas ----------
const GRUPOS = { modulo: 'Módulos', estrutura: 'Estruturas', tecnica_visual: 'Técnica e visual', mobiliario: 'Mobiliário' };

/** Checklist de telas. ligadas: Set de códigos; aoMudar recebe o Set novo; children: texto do alto. */
export function TelasEvento({ modulos, ligadas, aoMudar, modelos = [], children }) {
  const emOrdem = [...modulos].sort((a, b) => a.ordem - b.ordem);
  const opcionais = emOrdem.filter((m) => !m.sempre_ativo);
  const comTelas = modelos.filter((m) => m.modulos.length);
  const ligar = (quais) => aoMudar(new Set(opcionais.filter((m) => m.disponivel && quais(m.codigo)).map((m) => m.codigo)));

  const caixa = (m) => {
    const travada = m.sempre_ativo || !m.disponivel;
    return (
      <label key={m.codigo} className={`tela${travada ? ' travada' : ''}`}>
        <input type="checkbox" value={m.codigo} disabled={travada} checked={m.sempre_ativo || (m.disponivel && ligadas.has(m.codigo))}
          onChange={(e) => ligar((c) => (c === m.codigo ? e.target.checked : ligadas.has(c)))} />
        <span>
          <b>{m.nome}{!m.disponivel && <> <span className="breve" style={{ marginLeft: 6 }}>em breve</span></>}</b>
          {m.pergunta && <small>{m.pergunta}</small>}
        </span>
      </label>
    );
  };
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
        <div className="muted">{children}</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {comTelas.length > 0 && (
            <select id="modelo" aria-label="Começar de um modelo" defaultValue="" onChange={(e) => {
              const modelo = comTelas.find((m) => String(m.id) === e.target.value);
              if (modelo) ligar((c) => modelo.modulos.includes(c));
            }}>
              <option value="">Começar de um modelo…</option>
              {comTelas.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => ligar(() => true)}>Marcar todas</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => ligar(() => false)}>Limpar</button>
        </div>
      </div>
      <div className="grupo-telas">
        <h3>Sempre ligadas</h3>
        <div className="telas">{emOrdem.filter((m) => m.sempre_ativo).map(caixa)}</div>
        {Object.entries(GRUPOS).map(([grupo, nome]) => {
          const itens = opcionais.filter((m) => m.grupo === grupo);
          return itens.length > 0 && <Fragment key={grupo}><h3>{nome}</h3><div className="telas">{itens.map(caixa)}</div></Fragment>;
        })}
      </div>
    </>
  );
}

// ---------- equipe ----------
/** Quem entra na equipe: [{ usuario_id, papel }]. Quem cria já está nela. trocaFuncao: dá para escolher outra função. */
export function EquipeEvento({ usuario, usuarios, equipe, aoMudar, trocaFuncao, children }) {
  const dentro = new Set([usuario.id, ...equipe.map((e) => e.usuario_id)]);
  const lista = useRef(null);
  const livres = usuarios.filter((u) => !dentro.has(u.id)).sort((a, b) => a.nome.localeCompare(b.nome));
  const incluir = (id) => aoMudar([...equipe, { usuario_id: id, papel: usuarios.find((u) => u.id === id).papel }]);
  const mudarFuncao = (id, papel) => aoMudar(equipe.map((e) => (e.usuario_id === id ? { ...e, papel } : e)));
  return (
    <>
      <div className="muted" style={{ marginBottom: 12 }}>{children}</div>
      <div className="tw"><table>
        {trocaFuncao && <thead><tr><th>Pessoa</th><th>Função no evento</th><th /></tr></thead>}
        <tbody>
          <tr><td><b>{usuario.nome}</b> <span className="muted">(você)</span></td><td>{PAPEL[usuario.papel]}</td><td /></tr>
          {equipe.map((e) => (
            <tr key={e.usuario_id}>
              <td>{usuarios.find((u) => u.id === e.usuario_id)?.nome}</td>
              <td>{trocaFuncao ? (
                <select aria-label="Função" value={e.papel} onChange={(x) => mudarFuncao(e.usuario_id, x.target.value)}>
                  {Object.entries(PAPEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              ) : PAPEL[e.papel] || e.papel}</td>
              <td className="dir"><button type="button" className="btn-x" aria-label="Tirar da equipe" onClick={() => aoMudar(equipe.filter((x) => x !== e))}>×</button></td>
            </tr>
          ))}
        </tbody>
      </table></div>
      {livres.length ? (
        <div className="linha-add" style={{ marginTop: 12 }}>
          <select ref={lista} aria-label={trocaFuncao ? 'Pessoa' : 'Adicionar pessoa'} value="" onChange={(e) => incluir(e.target.value)}>
            <option value="">Adicionar pessoa…</option>
            {livres.map((u) => <option key={u.id} value={u.id}>{u.nome} · {PAPEL[u.papel]}</option>)}
          </select>
          {trocaFuncao && <button type="button" className="btn btn-ghost" onClick={() => lista.current.showPicker()}>+ Adicionar</button>}
        </div>
      ) : (
        <div className="vazio" style={{ marginTop: 8 }}>{usuarios.length > 1 ? 'Todas as pessoas cadastradas já estão na equipe.' : 'Ainda não há outras pessoas cadastradas no Backstage.'}</div>
      )}
    </>
  );
}

// ---------- assistente em passos ----------
/**
 * Passos, Voltar e Avançar; no último, grava.
 * passos: [{ nome, conteudo, podeSair: () => bool, travado }]; concluir: async () => void;
 * botao: [texto, texto enquanto grava]; falha: começo do aviso de erro.
 */
export function Assistente({ passos, concluir, botao, falha }) {
  const [passo, setPasso] = useState(0);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const { conteudo, podeSair, travado } = passos[passo];
  const ultimo = passo === passos.length - 1;
  const ir = (n) => { setErro(''); setPasso(n); window.scrollTo(0, 0); };

  async function avancar() {
    if (podeSair && !podeSair()) return;
    if (!ultimo) { ir(passo + 1); return; }
    setSalvando(true); setErro('');
    try { await concluir(); } catch (e) {
      console.error(e);
      setErro(`${falha} ${e?.message || ''}`.trim());
      setSalvando(false);
    }
  }
  return (
    <>
      <ol className="passos">
        {passos.map((p, i) => <li key={p.nome} className={i === passo ? 'on' : i < passo ? 'feito' : ''} aria-current={i === passo ? 'step' : undefined}>{p.nome}</li>)}
      </ol>
      <section className="box">{conteudo}</section>
      {erro && <div className="msg msg-erro" role="alert">{erro}</div>}
      <div className="acoes">
        <button type="button" className="btn btn-ghost" style={{ visibility: passo ? 'visible' : 'hidden' }} disabled={salvando} onClick={() => ir(passo - 1)}>← Voltar</button>
        <div className="dir">
          <a className="btn btn-ghost" href="eventos.html">Cancelar</a>
          <button type="button" className="btn btn-primary" disabled={salvando || travado} onClick={avancar}>{ultimo ? botao[salvando ? 1 : 0] : 'Avançar →'}</button>
        </div>
      </div>
    </>
  );
}

/** Ficha do resumo. campos: [[titulo, valor]]; telas e equipe vão na largura toda. */
export function ResumoEvento({ usuario, usuarios, evento, modulos, ligadas, equipe, campos, tituloNome = 'Evento' }) {
  const telas = modulos.filter((m) => m.sempre_ativo || ligadas.has(m.codigo)).sort((a, b) => b.sempre_ativo - a.sempre_ativo || a.ordem - b.ordem);
  const pessoas = [usuario, ...equipe.map((e) => ({ ...usuarios.find((u) => u.id === e.usuario_id), papel: e.papel }))];
  const largo = { gridColumn: '1/-1' };
  return (
    <dl className="resumo form-grid">
      <div><dt>{tituloNome}</dt><dd><b>{evento.nome.trim()}</b></dd></div>
      <div><dt>Data</dt><dd>{datasDoEvento(evento)}</dd></div>
      {campos.map(([titulo, valor]) => <div key={titulo}><dt>{titulo}</dt><dd>{valor}</dd></div>)}
      <div className="largo" style={largo}><dt>Telas ({telas.length})</dt><dd>{telas.map((m) => <span key={m.codigo} className="tag" style={{ margin: '0 4px 4px 0' }}>{m.nome}</span>)}</dd></div>
      <div className="largo" style={largo}><dt>Equipe</dt><dd>{pessoas.map((p) => `${p.nome} (${PAPEL[p.papel] || p.papel})`).join(' · ')}</dd></div>
    </dl>
  );
}

/** Texto do campo Contratos no resumo. */
export const textoContratos = (evento) => (evento.exige_contratos ? `Exige contrato acima de ${brl.format(LIMITE_CONTRATO)}` : 'Não exige');

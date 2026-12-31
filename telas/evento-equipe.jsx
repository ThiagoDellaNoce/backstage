// Cartão Equipe da Visão geral: quem está no evento; gestor e planejamento põem e tiram pessoas.
import { useRef, useState } from 'react';
import { supabase } from '../app/js/supabase.js';
import { PAPEL } from '../app/js/util.js';
import { Vazio } from './comum/pecas.jsx';
import { ok } from './comum/tela.jsx';

const equipeDoEvento = () => supabase.from('evento_equipe');
const porNome = (a, b) => (a.nome || '').localeCompare(b.nome || '');

function PorNaEquipe({ livres, aoAdicionar }) {
  const [pessoa, setPessoa] = useState('');
  const [papel, setPapel] = useState(Object.keys(PAPEL)[0]);
  const campo = useRef(null);
  const escolher = (id) => { setPessoa(id); setPapel(livres.find((u) => u.id === id)?.papel ?? papel); };
  return (
    <div className="linha-add" style={{ marginBottom: 12 }}>
      <select ref={campo} autoFocus aria-label="Pessoa" value={pessoa} onChange={(e) => escolher(e.target.value)}><option value="">Escolha a pessoa…</option>{livres.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}</select>
      <select aria-label="Função" value={papel} onChange={(e) => setPapel(e.target.value)}>{Object.entries(PAPEL).map(([k, nome]) => <option key={k} value={k}>{nome}</option>)}</select>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => (pessoa ? aoAdicionar(livres.find((u) => u.id === pessoa), papel) : campo.current.focus())}>Adicionar</button>
    </div>
  );
}

/** inicial: [{ usuario_id, papel, nome }] */
export function Equipe({ evento, inicial, usuarios, usuario, avisarErro }) {
  const [equipe, setEquipe] = useState(inicial);
  const [aberto, setAberto] = useState(false);
  const { admin } = usuario;
  const livres = usuarios.filter((u) => !equipe.some((e) => e.usuario_id === u.id)).sort(porNome);

  async function adicionar(u, papel) {
    try {
      ok(await equipeDoEvento().insert({ evento_id: evento.id, usuario_id: u.id, papel }));
      setEquipe([...equipe, { usuario_id: u.id, papel, nome: u.nome }]);
      setAberto(false);
    } catch (e) { console.error(e); avisarErro('Não foi possível adicionar a pessoa.'); }
  }
  async function tirar({ usuario_id, nome }) {
    if (!confirm(`Tirar ${nome || 'esta pessoa'} da equipe? Ela deixa de ver o evento (se não for gestor ou planejamento).`)) return;
    try {
      ok(await equipeDoEvento().delete().eq('evento_id', evento.id).eq('usuario_id', usuario_id));
      setEquipe(equipe.filter((e) => e.usuario_id !== usuario_id));
    } catch (e) { console.error(e); avisarErro('Não foi possível tirar a pessoa da equipe.'); }
  }
  return (
    <section className="box">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}><h2>Equipe</h2>
        {admin && livres.length > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAberto(!aberto)}>+ Adicionar</button>}</div>
      {aberto && livres.length > 0 && <PorNaEquipe livres={livres} aoAdicionar={adicionar} />}
      {equipe.length ? <div className="tw"><table>
        <thead><tr><th>Nome</th><th>Função no evento</th>{admin && <th />}</tr></thead>
        <tbody>{[...equipe].sort(porNome).map((e) => (
          <tr key={e.usuario_id}><td>{e.nome || '—'}{e.usuario_id === usuario.id && <span className="muted"> (você)</span>}</td><td>{PAPEL[e.papel] || e.papel}</td>
            {admin && <td className="dir"><button type="button" className="btn-x" aria-label={`Tirar ${e.nome} da equipe`} title="Tirar da equipe" onClick={() => tirar(e)}>×</button></td>}</tr>
        ))}</tbody>
      </table></div> : <Vazio>Ninguém na equipe ainda.</Vazio>}
    </section>
  );
}

// Administração → Novos usuários: pedidos de acesso (login do Google da EXP sem cadastro) e usuários com acesso.
// Só o planejamento vê; aceitar, recusar e revogar passam pelas funções do banco (migration 24).
import { useState } from 'react';
import { supabase } from '../app/js/supabase.js';
import { marcarConta } from '../app/js/movel.js';
import { PAPEL } from '../app/js/util.js';
import { abrirTela, ok } from './comum/tela.jsx';
import { Aviso, Cabecalho, Escolha } from './comum/pecas.jsx';

const quando = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
const chamar = async (funcao, args) => ok(await supabase.rpc(funcao, args));

async function buscar() {
  const [pedidos, usuarios, acessos] = await Promise.all([
    supabase.from('acesso_pedidos').select('*').order('pedido_em', { ascending: false }).then(ok),
    supabase.from('usuarios').select('id, nome, email, papel, ativo, criado_em').order('nome').then(ok),
    supabase.from('usuario_acessos').select('usuario_id, ultimo_acesso, acessos'),
  ]);
  return { pedidos, usuarios, acessos: new Map((acessos.data || []).map((a) => [a.usuario_id, a])) };   // sem os acessos a tela abre igual
}

/** "hoje 14:20", "ontem 09:10", "há 5 dias" (data e hora completas ao passar o mouse). */
function UltimoAcesso({ acesso }) {
  if (!acesso) return <span className="muted">nunca registrado</span>;
  const d = new Date(acesso.ultimo_acesso), h = new Date(); h.setHours(0, 0, 0, 0);
  const dias = Math.round((h - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return (
    <span title={`${quando(acesso.ultimo_acesso)} · ${acesso.acessos} acesso(s) registrados`} className={dias >= 30 ? 'txt-warn' : undefined}>
      {dias <= 0 ? `hoje ${hora}` : dias === 1 ? `ontem ${hora}` : dias < 30 ? `há ${dias} dias` : d.toLocaleDateString('pt-BR')}
    </span>
  );
}

const EscolhaPapel = ({ valor, aoMudar, vazio, ...resto }) => <Escolha rotulo="Papel" vazio={vazio} valor={valor} opcoes={Object.entries(PAPEL)} aoMudar={aoMudar} {...resto} />;

function Caixa({ titulo, colunas, lista, vazio, children }) {
  return (
    <section className="box nu-box">
      <h2>{titulo} <span className="muted">({lista.length})</span></h2>
      {!lista.length && <div className="muted">{vazio}</div>}
      {lista.length > 0 && (
        <table className="nu-tabela cartoes-movel">
          <thead><tr>{[...colunas, ''].map((c) => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{lista.map(children)}</tbody>
        </table>
      )}
    </section>
  );
}

/** Botão que fica travado enquanto a ação roda. */
function Botao({ aoClicar, className = '', children }) {
  const [ocupado, setOcupado] = useState(false);
  const clicar = async () => { setOcupado(true); try { await aoClicar(); } finally { setOcupado(false); } };
  return <button type="button" className={`btn ${className}`} disabled={ocupado} onClick={clicar}>{children}</button>;
}

function Pedido({ pedido: p, aceitar, recusar }) {
  const [nome, setNome] = useState(p.nome || '');
  const [papel, setPapel] = useState('');
  const quem = nome.trim();
  return (
    <tr data-id={p.id}>
      <td><input value={nome} placeholder={p.email.split('@')[0]} aria-label="Nome" onChange={(e) => setNome(e.target.value)} /></td>
      <td>{p.email}</td>
      <td>{quando(p.pedido_em)}</td>
      <td>{quando(p.ultimo_login)}{p.tentativas > 1 && <span className="muted"> · {p.tentativas} tentativas</span>}</td>
      <td><EscolhaPapel vazio="Escolha o papel…" valor={papel} aoMudar={setPapel} /></td>
      <td className="nu-acoes"><Botao className="btn-primary" aoClicar={() => aceitar(p.id, papel, quem || p.email, quem || null)}>Aceitar</Botao> <Botao aoClicar={() => recusar(p.id, quem || p.email)}>Recusar</Botao></td>
    </tr>
  );
}

function ComAcesso({ usuario: u, souEu, acesso, trocar, revogar }) {
  const [ocupado, setOcupado] = useState(false);
  const mudar = async (papel) => { setOcupado(true); await trocar(u, papel); setOcupado(false); };
  return (
    <tr data-id={u.id}>
      <td><b>{u.nome}</b>{souEu && <span className="muted"> (você)</span>}</td>
      <td>{u.email}</td>
      <td>{souEu ? PAPEL[u.papel] || u.papel : <EscolhaPapel valor={u.papel} aoMudar={mudar} disabled={ocupado} />}</td>
      <td><UltimoAcesso acesso={acesso} /></td>
      <td>{quando(u.criado_em)}</td>
      <td className="nu-acoes">{!souEu && <Botao className="nu-revogar" aoClicar={() => revogar(u)}>Revogar acesso</Botao>}</td>
    </tr>
  );
}

function Revogado({ usuario: u, acesso, aceitar }) {
  const [papel, setPapel] = useState(u.papel);
  return (
    <tr data-id={u.id}>
      <td>{u.nome}</td><td>{u.email}</td><td><UltimoAcesso acesso={acesso} /></td>
      <td><EscolhaPapel valor={papel} aoMudar={setPapel} /></td>
      <td className="nu-acoes"><Botao aoClicar={() => aceitar(u.id, papel, u.nome)}>Devolver acesso</Botao></td>
    </tr>
  );
}

function Recusado({ pedido: p, quemRecusou, aceitar }) {
  const [papel, setPapel] = useState('');
  return (
    <tr data-id={p.id}>
      <td>{p.nome || '—'}</td><td>{p.email}</td>
      <td>{quando(p.decidido_em)} <span className="muted">por {quemRecusou}</span>
        {p.ultimo_login > p.decidido_em && <span className="txt-warn"> · tentou de novo em {quando(p.ultimo_login)}</span>}</td>
      <td><EscolhaPapel vazio="Escolha o papel…" valor={papel} aoMudar={setPapel} /></td>
      <td className="nu-acoes"><Botao aoClicar={() => aceitar(p.id, papel, p.nome || p.email)}>Aceitar</Botao></td>
    </tr>
  );
}

function NovosUsuarios({ usuario, dados: iniciais }) {
  const [{ pedidos, usuarios, acessos }, setDados] = useState(iniciais);
  const [aviso, setAviso] = useState(null);

  async function agir(funcao, args, texto) {
    try {
      await chamar(funcao, args);
      setAviso({ tipo: 'ok', texto });
    } catch (e) {
      console.error(e);
      setAviso({ tipo: 'erro', texto: `Não foi possível: ${e.message || e}` });
    }
    const novos = await buscar();
    setDados(novos);
    const n = novos.pedidos.filter((p) => p.status === 'pendente').length;   // o selo do menu acompanha
    marcarConta('novos-usuarios.html', n, `${n} pedido(s) de acesso`);
  }

  const aceitar = async (id, papel, quem, nome = null) => {
    if (!papel) { setAviso({ tipo: 'erro', texto: 'Escolha o papel antes de aceitar.' }); return; }
    await agir('fn_aceitar_acesso', { p_usuario: id, p_papel: papel, p_nome: nome },
      `${quem}: acesso liberado como ${PAPEL[papel]}. Na próxima vez que entrar, já usa o Backstage.`);
  };
  const trocar = (u, papel) => agir('fn_aceitar_acesso', { p_usuario: u.id, p_papel: papel, p_nome: null }, `${u.nome}: papel trocado para ${PAPEL[papel]}.`);
  const recusar = async (id, quem) => {
    if (confirm(`Recusar o acesso de ${quem}?`)) await agir('fn_recusar_acesso', { p_usuario: id }, `${quem}: acesso recusado.`);
  };
  const revogar = async (u) => {
    if (!confirm(`Revogar o acesso de ${u.nome}?\n\nA pessoa deixa de entrar no Backstage. Nada do que ela fez é apagado e o acesso pode ser devolvido depois.`)) return;
    await agir('fn_revogar_acesso', { p_usuario: u.id }, `${u.nome}: acesso revogado.`);
  };
  const nomeDe = (id) => usuarios.find((u) => u.id === id)?.nome || '—';

  return (
    <>
      <Cabecalho titulo="Novos usuários">Quem entra com o Google da EXP e ainda não tem acesso aparece aqui. Escolha o papel e aceite, ou recuse. Só o planejamento vê esta tela.</Cabecalho>
      {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}
      <Caixa titulo="Esperando liberação" vazio="Nenhum pedido esperando." colunas={['Nome', 'E-mail', 'Pediu em', 'Último login', 'Papel']} lista={pedidos.filter((p) => p.status === 'pendente')}>
        {(p) => <Pedido key={p.id} pedido={p} aceitar={aceitar} recusar={recusar} />}
      </Caixa>
      <Caixa titulo="Usuários com acesso" vazio="Ninguém." colunas={['Nome', 'E-mail', 'Papel', 'Último acesso', 'Desde']} lista={usuarios.filter((u) => u.ativo)}>
        {(u) => <ComAcesso key={u.id} usuario={u} souEu={u.id === usuario.id} acesso={acessos.get(u.id)} trocar={trocar} revogar={revogar} />}
      </Caixa>
      <Caixa titulo="Acesso revogado" vazio="Ninguém com acesso revogado." colunas={['Nome', 'E-mail', 'Último acesso', 'Papel ao voltar']} lista={usuarios.filter((u) => !u.ativo)}>
        {(u) => <Revogado key={u.id} usuario={u} acesso={acessos.get(u.id)} aceitar={aceitar} />}
      </Caixa>
      <Caixa titulo="Recusados" vazio="Ninguém recusado." colunas={['Nome', 'E-mail', 'Recusado em', 'Papel']} lista={pedidos.filter((p) => p.status === 'recusado')}>
        {(p) => <Recusado key={p.id} pedido={p} quemRecusou={nomeDe(p.decidido_por)} aceitar={aceitar} />}
      </Caixa>
      <div className="muted" style={{ fontSize: 13 }}>Revogar não apaga nada: a pessoa só deixa de entrar e o que ela fez continua no sistema e no Histórico. Tudo o que muda aqui fica registrado no Histórico.</div>
    </>
  );
}

abrirTela('novos-usuarios', {
  Tela: NovosUsuarios,
  buscar,
  podeVer: (usuario) => usuario.papel === 'planejamento',
  semAcesso: 'Novos usuários é só para o planejamento.',
  erro: 'Não foi possível carregar os usuários. Se a migration 24 ainda não foi rodada no Supabase, rode e recarregue.',
});

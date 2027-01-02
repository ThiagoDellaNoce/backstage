// Bloco de anexos: lista, envio (botão ou soltar em cima), abrir e apagar. Usado no Detalhe do item e na Documentação.
import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { TIPO_ANEXO, tamanhoBr, validarArquivo } from '../../app/js/anexos-nome.js';
import { abrirAnexo, apagarAnexo, enviarAnexo, listarAnexos } from '../../app/js/anexos.js';
import { quandoCompleto, quandoFoi } from '../../app/js/util.js';
import { Vazio } from './pecas.jsx';

/** Registra o erro e devolve o texto para a tela. */
const falha = (oque, e) => { console.error(e); return { tipo: 'erro', texto: `${oque} ${e?.message || ''}`.trim() }; };

function Arquivo({ anexo: a, por, podeApagar, aoAbrir, aoApagar }) {
  const info = [a.tamanho_bytes && tamanhoBr(a.tamanho_bytes), quandoFoi(a.enviado_em), por].filter(Boolean).join(' · ');
  return (
    <li>
      <button type="button" className="anexo-nome" title={`Abrir ${a.nome_arquivo}`} onClick={aoAbrir}>{a.nome_arquivo}</button>{' '}
      <span className={`tag${a.tipo === 'contrato' ? ' ok' : ''}`}>{TIPO_ANEXO[a.tipo] || 'Outro'}</span>{' '}
      <span className="anexo-info" title={quandoCompleto(a.enviado_em)}>{info}</span>
      {podeApagar && <button type="button" className="btn-x" title="Apagar arquivo" aria-label={`Apagar ${a.nome_arquivo}`} onClick={aoApagar}>×</button>}
    </li>
  );
}

/**
 * dono: { eventoId, entidade, entidadeId } · tipos: só estes podem ser enviados (padrão: todos) · tipoPadrao: o que já vem escolhido
 * usuarios: [{ id, nome }] · podeApagar(anexo) · aoMudar(lista) a cada busca
 * ref: { escolherArquivo(tipo) } abre a escolha de arquivo de fora do bloco.
 */
export function Anexos({ dono, tipos = Object.keys(TIPO_ANEXO), tipoPadrao = 'outro', usuarios = [], podeApagar = () => true, aoMudar, ref }) {
  const [lista, setLista] = useState(null);
  const [tipo, setTipo] = useState(tipoPadrao);
  const [aviso, setAviso] = useState(null);   // { tipo, texto }
  const [soltando, setSoltando] = useState(false);
  const [semLista, setSemLista] = useState(null);
  const arquivo = useRef(null), tipoDoEnvio = useRef(tipo);
  tipoDoEnvio.current = tipo;

  async function buscar() {
    const nova = await listarAnexos(dono.eventoId, dono.entidade, [dono.entidadeId]);
    setLista(nova);
    aoMudar?.(nova);
  }
  useEffect(() => { buscar().catch((e) => setSemLista(falha('Não foi possível carregar os anexos.', e))); }, []);
  useImperativeHandle(ref, () => ({ escolherArquivo: (t) => { setTipo(t); arquivo.current.click(); } }));

  async function enviar(escolhidos) {
    const arquivos = [...escolhidos], bons = arquivos.filter((a) => !validarArquivo(a));
    if (!arquivos.length) return;
    const erros = arquivos.map(validarArquivo).filter(Boolean);
    for (const [i, a] of bons.entries()) {
      setAviso({ tipo: 'info', texto: bons.length > 1 ? `Enviando ${i + 1} de ${bons.length}…` : `Enviando ${a.name}…` });
      try { await enviarAnexo({ ...dono, arquivo: a, tipo: tipoDoEnvio.current }); } catch (e) { erros.push(falha(`${a.name}: não foi possível enviar.`, e).texto); }
    }
    setAviso(erros.length ? { tipo: 'erro', texto: erros.join(' ') } : { tipo: 'ok', texto: bons.length === 1 ? 'Arquivo enviado.' : `${bons.length} arquivos enviados.` });
    await buscar().catch((e) => setAviso(falha('Não foi possível atualizar a lista.', e)));
  }
  async function apagar(a) {
    if (!confirm(`Apagar ${a.nome_arquivo}?`)) return;
    try { await apagarAnexo(a); setAviso({ tipo: 'ok', texto: 'Arquivo apagado.' }); await buscar(); } catch (e) { setAviso(falha('Não foi possível apagar.', e)); }
  }
  const abrir = (a) => abrirAnexo(a).catch((e) => setAviso(falha('Não foi possível abrir o arquivo.', e)));

  return (
    <div className={`anexos${soltando ? ' soltar' : ''}`}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setSoltando(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setSoltando(false); }}
      onDrop={(e) => { e.preventDefault(); setSoltando(false); enviar(e.dataTransfer.files); }}>
      <div className="anexos-envio">
        <select aria-label="Tipo do arquivo" value={tipo} onChange={(e) => setTipo(e.target.value)}>{tipos.map((t) => <option key={t} value={t}>{TIPO_ANEXO[t]}</option>)}</select>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => arquivo.current.click()}>+ Arquivo</button>
        <input ref={arquivo} type="file" multiple hidden accept={tipos.join() === 'foto' ? 'image/*' : undefined} onChange={(e) => { const { target } = e; enviar(target.files).finally(() => { target.value = ''; }); }} />
        <span className="anexos-dica">ou solte os arquivos aqui · até 25 MB</span>
      </div>
      {aviso && <div className={`msg msg-${aviso.tipo}`} role={aviso.tipo === 'erro' ? 'alert' : 'status'}>{aviso.texto}</div>}
      {semLista ? <div className="msg msg-erro">{semLista.texto}</div>
        : !lista ? <Vazio>Carregando…</Vazio>
          : lista.length ? <ul className="anexos-lista">{lista.map((a) => <Arquivo key={a.id} anexo={a} por={usuarios.find((u) => u.id === a.enviado_por)?.nome} podeApagar={podeApagar(a)} aoAbrir={() => abrir(a)} aoApagar={() => apagar(a)} />)}</ul>
            : <Vazio>Nenhum arquivo ainda. {tipos.join() === 'foto' ? 'As fotos ficam aqui.' : 'Contratos, orçamentos e fotos ficam aqui.'}</Vazio>}
    </div>
  );
}

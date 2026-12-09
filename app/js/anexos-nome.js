// Anexos: nome seguro, caminho no Storage, validação e tamanho.
// Sem acesso ao banco (roda também no Node, para os testes em tests/js/).

/** Limite por arquivo: 25 MB (o bucket "anexos" tem o mesmo limite, migration 27). */
export const LIMITE_ANEXO = 26214400;

export const TIPO_ANEXO = { contrato: 'Contrato', orcamento: 'Orçamento', foto: 'Foto', outro: 'Outro' };

/** "Contrato – Seguranças.PDF" → "contrato-segurancas.pdf" (sem acento, sem barra, até 80 caracteres). */
export function nomeSeguro(nome) {
  const s = String(nome ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const m = s.match(/\.([a-z0-9]{1,8})$/);
  const ext = m ? m[1] : '';
  const base = (m ? s.slice(0, -m[0].length) : s).replace(/[^a-z0-9]+/g, '-').replace(/^[-.]+|[-.]+$/g, '') || 'arquivo';
  const max = 80 - (ext ? ext.length + 1 : 0);
  const corte = base.slice(0, max).replace(/-+$/, '') || 'arquivo';
  return ext ? `${corte}.${ext}` : corte;
}

/** Caminho no bucket: {evento}/{entidade}/{id}/{código}-{nome-seguro}. A 1ª pasta decide o acesso. */
export function caminhoAnexo({ eventoId, entidade, entidadeId, nome, uid }) {
  return `${eventoId}/${entidade}/${entidadeId}/${uid}-${nomeSeguro(nome)}`;
}

/** Mensagem de erro, ou null se o arquivo pode subir. */
export function validarArquivo(arquivo) {
  if (!arquivo?.size) return `${arquivo?.name || 'O arquivo'} está vazio.`;
  if (arquivo.size > LIMITE_ANEXO) return `${arquivo.name} tem mais de 25 MB.`;
  return null;
}

/** 500 → "500 B" · 2048 → "2 KB" · 3565158 → "3,4 MB" */
export function tamanhoBr(bytes) {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${Math.round(b / 1024)} KB`;
  return `${(b / 1048576).toFixed(1).replace('.', ',')} MB`;
}

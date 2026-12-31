// Textos: busca sem acento e plural.
export const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** O termo digitado aparece em algum dos campos? Sem termo, sempre sim. */
export const combina = (termo, campos) => semAcento(campos.filter(Boolean).join(' ')).includes(semAcento(termo).trim());

/** 1 item · 2 itens */
export const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

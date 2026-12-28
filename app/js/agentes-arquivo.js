// Prepara arquivos para os agentes que leem: PDF como está, foto diminuída, texto como texto.
// Foto de celular tem 4 a 12 MB; com 1600 px no maior lado ela passa a ~400 KB e continua legível para o Claude.
const LADO = 1600;
const LIMITE = 10 * 1024 * 1024;   // soma dos arquivos já preparados (a função confere de novo)

const extensao = (nome) => (String(nome || '').toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
/** 'imagem' | 'pdf' | 'texto' | null (não dá para ler) */
export function tipoLeitura(nome, mime = '') {
  const e = extensao(nome);
  if (mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif'].includes(e)) return 'imagem';
  if (mime === 'application/pdf' || e === 'pdf') return 'pdf';
  if (['txt', 'csv', 'md'].includes(e) || mime === 'text/plain') return 'texto';
  return null;
}

const paraBase64 = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(',')[1] || '');
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});

async function diminuir(blob, nome) {
  let img;
  try { img = await createImageBitmap(blob); } catch {
    throw new Error(`O navegador não abre a foto ${nome}. Se for HEIC do iPhone, mande em JPG.`);
  }
  const k = Math.min(1, LADO / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);   // PNG transparente não vira fundo preto
  g.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return new Promise((ok, ruim) => c.toBlob((b) => (b ? ok(b) : ruim(new Error(`Não foi possível preparar a foto ${nome}.`))), 'image/jpeg', 0.85));
}

/** @param lista [{ nome, blob }] → { arquivos: [{ nome, mime, base64 }], texto } */
export async function prepararArquivos(lista) {
  const arquivos = [];
  let texto = '', soma = 0;
  for (const { nome, blob } of lista) {
    const t = tipoLeitura(nome, blob.type);
    if (!t) throw new Error(`${nome}: só dá para ler PDF, foto ou texto. De Word ou e-mail, copie e cole o texto.`);
    if (t === 'texto') { texto += `\n\n${nome}:\n${await blob.text()}`; continue; }
    const b = t === 'imagem' ? await diminuir(blob, nome) : blob;
    soma += b.size;
    if (soma > LIMITE) throw new Error('Os arquivos somam mais de 10 MB. Mande menos páginas ou fotos por vez.');
    arquivos.push({ nome, mime: t === 'imagem' ? 'image/jpeg' : 'application/pdf', base64: await paraBase64(b) });
  }
  return { arquivos, texto: texto.trim() };
}

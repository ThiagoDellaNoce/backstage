// Imagem da lista de frete para o celular (papel de parede 1080 × 2340), desenhada em canvas no navegador.
// Mesmo desenho do artefato "Lista frete · papel de parede": logo, fita com o texto, régua, checklist e rodapé com a EXP.
// Canvas (e não print de HTML) para funcionar igual no iPhone e no Android.
import { esc } from './util.js';
import { abrirJanela } from './janela.js';
import { dadosImagem } from './estoque-regras.js';
import { escalaLista, encolherAteCaber } from './frete-imagem-calc.js';

const TEMAS = {
  escuro: { bg: '#121016', texto: '#f3f3f3', muted: '#b3adbd', dim: '#8d8698', linha: '#352f40', laranja: '#f1613a', fitaTexto: '#121016',
    roxo: 'rgba(107,62,146,.42)', brilho: 'rgba(241,97,58,.16)', caixa: 'rgba(255,255,255,.03)', logo: 'img/frete/backstage-logo.svg' },
  claro: { bg: '#f7f4fa', texto: '#1c1922', muted: '#4f4859', dim: '#7a7286', linha: '#d9d2e2', laranja: '#e4532c', fitaTexto: '#ffffff',
    roxo: 'rgba(107,62,146,.20)', brilho: 'rgba(241,97,58,.12)', caixa: 'rgba(0,0,0,.02)', logo: 'img/marca/logo-roxo-claro.svg' },
};
const F = { barlow: 'BS Barlow', mono: 'BS Mono', inter: 'BS Inter' };
let fontes = null;
const imagens = new Map();

function carregarFontes() {
  if (!fontes) {
    const lista = [
      new FontFace(F.barlow, 'url(fonts/barlow-condensed-600.woff2)', { weight: '600' }),
      new FontFace(F.barlow, 'url(fonts/barlow-condensed-800.woff2)', { weight: '800' }),
      new FontFace(F.mono, 'url(fonts/jetbrains-mono-500.woff2)', { weight: '500' }),
      new FontFace(F.mono, 'url(fonts/jetbrains-mono-700.woff2)', { weight: '700' }),
      new FontFace(F.inter, 'url(fonts/inter-500.woff2)', { weight: '500' }),
    ];
    fontes = Promise.all(lista.map((f) => f.load().then((x) => document.fonts.add(x))));
  }
  return fontes;
}
function imagem(src) {
  if (!imagens.has(src)) {
    imagens.set(src, new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = src; }));
  }
  return imagens.get(src);
}

// ---------- texto com espaçamento entre letras (canvas não tem em todos os celulares) ----------
function largura(ctx, s, esp) { return ctx.measureText(s).width + Math.max(0, [...s].length - 1) * esp; }
function escrever(ctx, s, x, y, esp = 0, alinhar = 'left') {
  const w = largura(ctx, s, esp);
  let cx = alinhar === 'right' ? x - w : alinhar === 'center' ? x - w / 2 : x;
  if (!esp) { ctx.fillText(s, cx, y); return w; }
  for (const c of s) { ctx.fillText(c, cx, y); cx += ctx.measureText(c).width + esp; }
  return w;
}

// ---------- fita com pontas rasgadas ----------
function rasgado(ctx, x, y, w, h, semente) {
  let s = semente;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const n = 9; const pts = [];
  for (let i = 0; i <= n; i++) pts.push([x + w * (((i % 2 ? 1.2 : 0) + rnd() * 1.1) / 100), y + (h * i) / n]);
  for (let i = n; i >= 0; i--) pts.push([x + w * ((100 - (i % 2 ? 1.2 : 0) - rnd() * 1.1) / 100), y + (h * i) / n]);
  ctx.beginPath(); pts.forEach(([px, py], k) => (k ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.closePath();
}
function fita(ctx, { x, y, w, h, giro, cor, sombra, semente }, conteudo) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2); ctx.rotate((giro * Math.PI) / 180); ctx.translate(-w / 2, -h / 2);
  ctx.save(); ctx.translate(3, 5); rasgado(ctx, 0, 0, w, h, semente); ctx.fillStyle = sombra; ctx.fill(); ctx.restore();
  rasgado(ctx, 0, 0, w, h, semente); ctx.fillStyle = cor; ctx.fill();
  conteudo(ctx);
  ctx.restore();
}

function fundo(ctx, W, H, t) {
  ctx.fillStyle = t.bg; ctx.fillRect(0, 0, W, H);
  const elipse = (cx, cy, rx, ry, cor) => {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, cor); g.addColorStop(0.7, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(-rx, -rx, rx * 2, rx * 2); ctx.restore();
  };
  elipse(W * 0.18, H * -0.04, 900, 620, t.roxo);
  elipse(W * 1.10, H * 1.04, 760, 520, t.brilho);
}

// ---------- as partes da imagem (tela = { ctx, t, H }: canvas, tema e altura); as que descem a página devolvem o y seguinte ----------
const W = 1080, X = 84, LARG = W - 2 * X;
const C1 = X, C1W = 92, C2 = X + 92, C2W = 64, C3 = X + 92 + 64 + 22, C3W = W - X - C3;   // colunas da lista: quantidade, caixa, nome

/** Largura toda, um pouco para a esquerda como no artefato. */
function desenharLogo({ ctx }, logo, y) {
  const lw = LARG + 14, lh = (lw * logo.naturalHeight) / logo.naturalWidth;
  ctx.drawImage(logo, X - 14, y, lw, lh);
  return y + lh + 44;
}

/** Fita com o texto e, ao lado, rótulo e valor. */
function desenharFita({ ctx, t }, d, y) {
  ctx.font = `800 76px "${F.barlow}"`;
  const fitaTxt = (d.fita || '').toUpperCase();
  const fw = Math.min(largura(ctx, fitaTxt, 0.76) + 80, LARG * 0.62), fh = 100;
  fita(ctx, { x: X, y, w: fw, h: fh, giro: -2, cor: t.laranja, sombra: 'rgba(0,0,0,.4)', semente: 7 }, (c) => {
    c.fillStyle = t.fitaTexto; c.font = `800 ${encolherAteCaber((s) => { c.font = `800 ${s}px "${F.barlow}"`; return largura(c, fitaTxt, 0.76); }, 76, fw - 80)}px "${F.barlow}"`;
    escrever(c, fitaTxt, 40, 14 + 66, 0.76);
  });
  const wx = X + fw + 34, ww = W - X - wx;
  const cy = y + fh / 2;
  if (d.cabLbl) {
    ctx.fillStyle = t.laranja; ctx.font = `700 19px "${F.mono}"`;
    escrever(ctx, d.cabLbl.toUpperCase(), wx, cy - 34 + 19, 19 * 0.14);
  }
  ctx.fillStyle = t.texto;
  const cv = (d.cabVal || '').toUpperCase();
  const tv = encolherAteCaber((s) => { ctx.font = `600 ${s}px "${F.barlow}"`; return largura(ctx, cv, s * 0.03); }, 42, ww, 20);
  ctx.font = `600 ${tv}px "${F.barlow}"`;
  escrever(ctx, cv, wx, cy + (d.cabLbl ? 35 : 15), tv * 0.03);
  return y + fh + 56;
}

/** ◆ SEÇÃO ───────── contagem */
function desenharRegua({ ctx, t }, d, y) {
  ctx.font = `700 19px "${F.mono}"`; ctx.fillStyle = t.dim;
  ctx.save(); ctx.translate(X + 7, y + 9); ctx.rotate(Math.PI / 4); ctx.fillStyle = t.laranja; ctx.fillRect(-7, -7, 14, 14); ctx.restore();
  let rx = X + 14 + 18;
  rx += escrever(ctx, (d.secao || '').toUpperCase(), rx, y + 16, 19 * 0.14) + 18;
  const cont = (d.contagem || '').toUpperCase();
  const cw = cont ? largura(ctx, cont, 19 * 0.14) : 0;
  if (cont) escrever(ctx, cont, W - X, y + 16, 19 * 0.14, 'right');
  ctx.fillStyle = t.linha; ctx.fillRect(rx, y + 8, Math.max(0, W - X - rx - (cont ? cw + 18 : 0)), 2);
  return y + 19 + 18;
}

function desenharGrupo({ ctx, t }, it, meio, k) {
  ctx.save(); ctx.translate(C2 + C2W / 2, meio); ctx.rotate(Math.PI / 4);
  ctx.fillStyle = t.bg; ctx.fillRect(-10, -10, 20, 20); ctx.lineWidth = 3; ctx.strokeStyle = t.laranja; ctx.strokeRect(-10, -10, 20, 20); ctx.restore();
  const nome = it.nome.toUpperCase();
  const tam = encolherAteCaber((s) => { ctx.font = `800 ${s}px "${F.barlow}"`; return largura(ctx, nome, s * 0.06); }, Math.round(46 * k), C3W - 120);
  ctx.font = `800 ${tam}px "${F.barlow}"`; ctx.fillStyle = t.laranja;
  const base = meio + tam * 0.36;
  const nw = escrever(ctx, nome, C3, base, tam * 0.06);
  if (it.n) { ctx.font = `700 ${Math.round(24 * k)}px "${F.mono}"`; ctx.fillStyle = t.dim; escrever(ctx, String(it.n), C3 + nw + 16, base, 24 * k * 0.1); }
}
function desenharItem({ ctx, t }, it, meio, k) {
  if (it.qtd) { ctx.font = `700 ${Math.round(36 * k)}px "${F.mono}"`; ctx.fillStyle = t.laranja; escrever(ctx, `${it.qtd}×`, C1 + C1W, meio + 36 * k * 0.36, 0, 'right'); }
  const q = 46 * k;
  ctx.beginPath(); ctx.roundRect(C2 + (C2W - q) / 2, meio - q / 2, q, q, 8); ctx.fillStyle = t.caixa; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = t.dim; ctx.stroke();
  const nome = (it.nome || '').toUpperCase();
  const tam = encolherAteCaber((s) => { ctx.font = `800 ${s}px "${F.barlow}"`; return largura(ctx, nome, s * 0.005); }, Math.round(62 * k), C3W);
  ctx.font = `800 ${tam}px "${F.barlow}"`; ctx.fillStyle = t.texto;
  escrever(ctx, nome, C3, meio + tam * 0.35, tam * 0.005);
}
function desenharLista(tela, itens, y, fim) {
  const { k, alturas } = escalaLista(itens.map((i) => ({ tipo: i.tipo === 'grupo' ? 'grupo' : 'item' })), fim - y);
  itens.forEach((it, n) => {
    const desenhar = it.tipo === 'grupo' ? desenharGrupo : desenharItem;
    desenhar(tela, it, y + alturas[n] / 2, k);
    y += alturas[n];
  });
}

/** Tamanho da fita da EXP e a altura do rodapé. */
function medirRodape(exp) {
  const ew = 250, eh = (ew * exp.naturalHeight) / exp.naturalWidth, efw = ew + 84, efh = eh + 42;
  return { ew, eh, efw, efh, altura: Math.max(61, efh) };
}
/** Mote + fita com a logo da EXP. */
function desenharRodape({ ctx, t, H }, d, exp, { ew, eh, efw, efh, altura }) {
  const ry = H - 96 - altura, rmeio = ry + altura / 2;
  ctx.font = `800 34px "${F.barlow}"`; ctx.fillStyle = t.muted; escrever(ctx, 'DO CHECK AO EVENTO.', X, rmeio - 4, 34 * 0.07);
  ctx.font = `500 17px "${F.mono}"`; ctx.fillStyle = t.dim; escrever(ctx, (d.rodape || '').toUpperCase(), X, rmeio + 24, 17 * 0.14);
  fita(ctx, { x: W - X - efw, y: rmeio - efh / 2, w: efw, h: efh, giro: -2.5, cor: '#f2efe9', sombra: 'rgba(0,0,0,.45)', semente: 11 }, (c) => {
    c.drawImage(exp, 42, 22, ew, eh);
  });
}

/**
 * Desenha o papel de parede. d = dadosImagem(...); opcoes = { altura: 2340 | 1920, tema: 'escuro' | 'claro' }.
 */
export async function desenharImagem(canvas, d, opcoes = {}) {
  const H = Number(opcoes.altura) || 2340, t = TEMAS[opcoes.tema] || TEMAS.escuro;
  await carregarFontes();
  const [logo, exp] = await Promise.all([imagem(t.logo), imagem('img/frete/exp-logo.png')]);
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d'), tela = { ctx, t, H };
  ctx.textBaseline = 'alphabetic';
  fundo(ctx, W, H, t);
  let y = desenharLogo(tela, logo, H > 2000 ? 170 : 120);
  y = desenharFita(tela, d, y);
  y = desenharRegua(tela, d, y);
  const rodape = medirRodape(exp);   // medido antes para saber onde a lista termina
  desenharLista(tela, d.itens, y, H - 96 - rodape.altura - 40);
  desenharRodape(tela, d, exp, rodape);
}

/** Janela "Imagem p/ celular": opções, prévia e Baixar / Copiar / Compartilhar. */
export function janelaImagem({ dados, acoes }) {
  const salvo = dados.imagem || {};
  const o = { fita: 'LISTA DE FRETE', secao: 'CARGA', cabLbl: 'CHECKLIST', cabVal: '', rodape: 'CHECKLIST DE FRETE',
    grupos: true, quantidades: true, avulsos: true, soPendentes: false, tema: 'escuro', altura: 2340, ...salvo };
  const nomeArq = `lista-frete-${dados.evento.nome.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`;
  return abrirJanela({ titulo: 'Imagem p/ celular',
    rodape: `<span class="muted" style="margin-right:auto">Gerada no navegador, com a lista desta tela.</span>
      <button type="button" class="btn btn-ghost" data-copiar>Copiar imagem</button>
      <button type="button" class="btn btn-ghost" data-compartilhar>Compartilhar</button>
      <button type="button" class="btn btn-primary" data-baixar>Baixar PNG</button>` },
  (corpo, fechar, d) => {
    d.classList.add('janela-larga');
    const campo = (id, rot, v) => `<div class="campo"><label for="${id}">${rot}</label><input id="${id}" value="${esc(v)}"></div>`;
    const caixa = (id, rot, v) => `<label class="img-caixa"><input type="checkbox" id="${id}"${v ? ' checked' : ''}> ${rot}</label>`;
    corpo.innerHTML = `<div class="img-frete">
      <div class="img-opcoes">
        ${campo('o-fita', 'Texto da fita', o.fita)}${campo('o-secao', 'Seção (régua)', o.secao)}
        <div class="form-grid">${campo('o-lbl', 'Rótulo ao lado', o.cabLbl)}${campo('o-val', 'Valor ao lado', o.cabVal)}</div>
        <span class="muted" style="font-size:12px;margin-top:-6px">Valor vazio = conta sozinho (ex.: 14 ITENS).</span>
        ${campo('o-rodape', 'Rodapé', o.rodape)}
        <div class="img-caixas">${caixa('o-grupos', 'Mostrar grupos', o.grupos)}${caixa('o-qtd', 'Mostrar quantidades', o.quantidades)}
          ${caixa('o-avulsos', 'Incluir avulsos', o.avulsos)}${caixa('o-pend', 'Só o que ainda não saiu', o.soPendentes)}</div>
        <div class="form-grid">
          <div class="campo"><label for="o-tema">Tema</label><select id="o-tema"><option value="escuro">Escuro</option><option value="claro"${o.tema === 'claro' ? ' selected' : ''}>Claro</option></select></div>
          <div class="campo"><label for="o-alt">Tamanho</label><select id="o-alt"><option value="2340">1080 × 2340 (celular)</option><option value="1920"${Number(o.altura) === 1920 ? ' selected' : ''}>1080 × 1920</option></select></div>
        </div>
        <div class="msg msg-erro" id="o-erro" hidden></div>
      </div>
      <div class="img-previa"><canvas id="o-canvas" aria-label="Prévia da imagem"></canvas></div></div>`;
    const $ = (s) => corpo.querySelector(s);
    const canvas = $('#o-canvas');
    const ler = () => Object.assign(o, { fita: $('#o-fita').value, secao: $('#o-secao').value, cabLbl: $('#o-lbl').value, cabVal: $('#o-val').value,
      rodape: $('#o-rodape').value, grupos: $('#o-grupos').checked, quantidades: $('#o-qtd').checked, avulsos: $('#o-avulsos').checked,
      soPendentes: $('#o-pend').checked, tema: $('#o-tema').value, altura: Number($('#o-alt').value) });
    let fila = Promise.resolve();
    const desenhar = () => {
      ler();
      fila = fila.then(() => desenharImagem(canvas, dadosImagem(dados.evento, dados.grupos, dados.linhas, o), o))
        .catch((e) => { console.error(e); $('#o-erro').textContent = 'Não foi possível desenhar a imagem.'; $('#o-erro').hidden = false; });
      return fila;
    };
    let mudou = false;
    corpo.addEventListener('input', () => { mudou = true; desenhar(); });
    const blob = async () => { await desenhar(); return new Promise((ok) => canvas.toBlob(ok, 'image/png')); };
    const guardar = () => { if (mudou) { mudou = false; acoes.salvarImagem({ ...o }).catch(() => {}); } };
    const msg = (t) => { $('#o-erro').textContent = t; $('#o-erro').hidden = false; };
    d.querySelector('[data-baixar]').onclick = async () => {
      const b = await blob(); const a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = nomeArq; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      guardar();
    };
    d.querySelector('[data-copiar]').onclick = async () => {
      try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob() })]); msg('Imagem copiada.'); $('#o-erro').className = 'msg msg-info'; guardar(); }
      catch { msg('Este navegador não deixa copiar imagem: use Baixar PNG.'); }
    };
    d.querySelector('[data-compartilhar]').onclick = async () => {
      const f = new File([await blob()], nomeArq, { type: 'image/png' });
      if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title: 'Lista de frete' }); guardar(); } catch {} }
      else msg('Compartilhar não funciona neste navegador: use Baixar PNG.');
    };
    d.addEventListener('close', guardar);
    desenhar();
  });
}

# Monta docs/Backstage_Documentacao_v0.5.pdf a partir da v0.4: tira o Asana, atualiza telas/módulos,
# acrescenta "Novidades da v0.5" e "O que falta desenvolver". Chrome headless desenha as partes novas.
import os, sys, subprocess, html, re
import pymupdf as fz
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from conteudo05 import *   # textos e desenhos

REPO = r'C:\Users\Thiago Della\Desktop\backstage\enviroment'
ORIG = os.path.join(REPO, 'docs', 'Backstage_Documentacao_v0.4.pdf')
SAIDA = os.path.join(REPO, 'docs', 'Backstage_Documentacao_v0.5.pdf')
CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
PROF = os.path.join(os.environ.get('TEMP', AQUI), 'backstage-chprof')
src = open(os.path.join(AQUI, 'montar04.py'), encoding='utf-8').read()
CSS = re.search(r"CSS = '''(.*?)'''", src, re.S).group(1) + CSS_EXTRA

def doc_html(paginas, orient):
    W, H, PAD = ('210mm', '297mm', '46pt 43pt 50pt') if orient == 'r' else ('297mm', '210mm', '33pt 37pt 40pt')
    css = CSS.replace('SIZE', 'A4' if orient == 'r' else 'A4 landscape').replace('W;', W + ';', 1).replace('H;', H + ';', 1).replace('PAD;', PAD + ';', 1)
    corpo = ''.join(f'<section class="pg">{p}</section>' for p in paginas)
    return f'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>{css}</style></head><body>{corpo}</body></html>'

def imprimir(nome, conteudo):
    h = os.path.join(AQUI, nome + '.html'); pdf = os.path.join(AQUI, nome + '.pdf')
    open(h, 'w', encoding='utf-8').write(conteudo)
    if os.path.exists(pdf): os.remove(pdf)
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', f'--user-data-dir={PROF}', '--no-pdf-header-footer',
                    '--virtual-time-budget=8000', f'--print-to-pdf={pdf}', 'file:///' + h.replace('\\', '/')], capture_output=True, timeout=180)
    return fz.open(pdf)

orig = fz.open(ORIG)
TOC = orig.get_toc()

# ------------------------------------------------------------------ 1. edições nas páginas da v0.4
def linhas(pg, rect):
    R = fz.Rect(rect); out = []
    for b in pg.get_text('dict')['blocks']:
        for l in b.get('lines', []):
            if fz.Rect(l['bbox']).intersects(R): out.append(l)
    return out

def apagar(n, retangulos, graficos=False, fundo=None):
    """Apaga texto (e, se graficos, desenhos que encostam) nos retângulos da página n (1-based)."""
    pg = orig[n - 1]
    rs = []
    for r in retangulos:
        rs += [x + (-1, -1, 1, 1) for x in pg.search_for(r)] if isinstance(r, str) else [fz.Rect(r)]
    for R in rs:
        if graficos:
            for d in pg.get_drawings():
                if d['rect'].intersects(R) and d['rect'].width < 600: print(f'  p{n} remove desenho', [round(x) for x in d['rect']])
        pg.add_redact_annot(R, fill=fundo if fundo else False)
    pg.apply_redactions(images=fz.PDF_REDACT_IMAGE_NONE,
                        graphics=fz.PDF_REDACT_LINE_ART_REMOVE_IF_TOUCHED if graficos else fz.PDF_REDACT_LINE_ART_NONE)

for n, rets, graf, fundo in APAGAR:
    apagar(n, rets, graf, fundo)

# capa
c = orig[0]
BG = (0x23 / 255, 0x13 / 255, 0x2e / 255)
for r in [fz.Rect(40, 372, 560, 409), fz.Rect(40, 748, 580, 792)]:
    c.add_redact_annot(r, fill=BG)
c.apply_redactions(images=fz.PDF_REDACT_IMAGE_NONE, graphics=fz.PDF_REDACT_LINE_ART_NONE)

# sobreposições (uma página HTML por página editada)
def orient(n): return 'r' if orig[n - 1].rect.height > orig[n - 1].rect.width else 'p'
SOBRE = dict(SOBREPOR); SOBRE[1] = CAPA
alvo = sorted(SOBRE)
for o in 'rp':
    ns = [n for n in alvo if orient(n) == o]
    if not ns: continue
    d = imprimir('sobre_' + o, doc_html([f'<div class="sob">{SOBRE[n]}</div>' for n in ns], o))
    assert len(d) == len(ns), (o, len(d), len(ns))
    for k, n in enumerate(ns):
        orig[n - 1].show_pdf_page(orig[n - 1].rect, d, k)

# ------------------------------------------------------------------ 2. páginas novas
dn = imprimir('novas05', doc_html([NOVIDADES, CHECKLIST], 'r'))
assert len(dn) == 2, len(dn)

# ordem final: capa, sumário (2), novidades v0.5, resto da v0.4 (pág. 4..127), checklist, anexo marca
N4 = len(orig)
ORDEM = [('o', 1), ('sum', 0), ('sum', 1), ('n', 0)] + [('o', k) for k in range(4, N4)] + [('n', 1), ('o', N4)]
pos = {x: i for i, x in enumerate(ORDEM)}
def nova_pag(p_antiga):  # 1-based antiga -> 1-based nova
    return pos[('o', p_antiga)] + 1

entradas = [(1, 'Novidades da v0.5', pos[('n', 0)] + 1, True), (2, 'O que mudou desde a v0.4', pos[('n', 0)] + 1, True)]
for nivel, t, p in TOC:
    t = RENOMEAR.get(t, t)
    if t.startswith('Anexo'):
        entradas.append((1, '9. O que falta desenvolver', pos[('n', 1)] + 1, True))
    entradas.append((nivel, t, nova_pag(p), p in ALTERADAS))

def sum_html(lista, titulo):
    itens = ''.join(f'<div class="n{n - 1}"><span>{html.escape(t)}{" <i class=novo>v0.5</i>" if novo else ""}</span><span>{p - 1}</span></div>' for n, t, p, novo in lista)
    return (f'<h1>Sumário</h1>' if titulo else '') + f'<div class="sum">{itens}</div>'
meio = 62
ds = imprimir('sumario05', doc_html([sum_html(entradas[:meio], True), sum_html(entradas[meio:], False)], 'r'))
assert len(ds) == 2, len(ds)

out = fz.open()
for t, x in ORDEM:
    if t == 'o': out.insert_pdf(orig, from_page=x - 1, to_page=x - 1)
    elif t == 'sum': out.insert_pdf(ds, from_page=x, to_page=x)
    else: out.insert_pdf(dn, from_page=x, to_page=x)
N = len(out)

# rodapés novos
rod_r, rod_p = [], []
for i in range(1, N):
    pg = out[i]; retrato = pg.rect.height > pg.rect.width
    y = '819pt' if retrato else '572pt'; x = '37pt'
    rod = f'<div class="rod" style="top:{y};left:{x};right:{x}"><span>Backstage · Documentação do sistema v0.5 · EXP Produções</span><span style="float:right">{i} / {N - 1}</span></div>'
    (rod_r if retrato else rod_p).append((i, rod))
drr = imprimir('rod5_r', doc_html([r for _, r in rod_r], 'r')); drp = imprimir('rod5_p', doc_html([r for _, r in rod_p], 'p'))
assert len(drr) == len(rod_r) and len(drp) == len(rod_p)
for lista, d in [(rod_r, drr), (rod_p, drp)]:
    for k, (i, _) in enumerate(lista):
        pg = out[i]; h = pg.rect.height
        pg.add_redact_annot(fz.Rect(30, h - 28, pg.rect.width - 30, h - 10), fill=(1, 1, 1))
        pg.apply_redactions(images=fz.PDF_REDACT_IMAGE_NONE, graphics=fz.PDF_REDACT_LINE_ART_NONE)
        pg.show_pdf_page(pg.rect, d, k)

out.set_metadata({'title': 'Backstage · Documentação do sistema v0.5', 'author': 'EXP Produções', 'producer': 'Backstage'})
out.set_toc([[n, t, p] for n, t, p, _ in entradas])
out.save(SAIDA, garbage=3, deflate=True)
print('ok', N, 'páginas', SAIDA)

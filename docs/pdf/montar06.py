# Monta docs/Backstage_Documentacao_v0.6.pdf a partir da v0.5: capa, sumário e rodapés novos, "Novidades da v0.6",
# páginas 7.39 (tela Bugs) e 7.40 (Vigias no Claude) e o checklist "9. O que falta desenvolver" atualizado.
# Rodar: python docs/pdf/montar06.py   (precisa de pymupdf e do Google Chrome; CHROME=caminho se não achar sozinho)
import os, sys, subprocess, html, re, shutil, tempfile
import pymupdf as fz
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from conteudo06 import *   # textos e desenhos

REPO = os.path.dirname(os.path.dirname(AQUI))
ORIG = os.path.join(REPO, 'docs', 'Backstage_Documentacao_v0.5.pdf')
SAIDA = os.path.join(REPO, 'docs', 'Backstage_Documentacao_v0.6.pdf')
CHROME = os.environ.get('CHROME') or next((c for c in [r'C:\Program Files\Google\Chrome\Application\chrome.exe',
                                                       shutil.which('google-chrome'), shutil.which('chromium')] if c and os.path.exists(c)), None)
PROF = os.path.join(tempfile.gettempdir(), 'backstage-chprof')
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
    subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--no-sandbox', f'--user-data-dir={PROF}', '--no-pdf-header-footer',
                    '--virtual-time-budget=8000', f'--print-to-pdf={pdf}', 'file:///' + h.replace('\\', '/').lstrip('/')], capture_output=True, timeout=180)
    return fz.open(pdf)

orig = fz.open(ORIG)
TOC = orig.get_toc()
N5 = len(orig)
pag = {t: p for _, t, p in TOC}
P_NAODES = pag['7.38 Telas ainda não desenhadas']   # depois dela entram 7.39 e 7.40
P_PEND = pag['8. Pendências e decisões em aberto']
P_CHK = pag['9. O que falta desenvolver']           # trocada pelo checklist novo
P_MARCA = pag['Anexo · Marca']
SUM5 = [2, 3]                                        # sumário da v0.5 (sai; entra o novo)

# ------------------------------------------------------------------ 1. capa
c = orig[0]
BG = (0x23 / 255, 0x13 / 255, 0x2e / 255)
for r in [fz.Rect(40, 368, 580, 409), fz.Rect(40, 744, 580, 792)]:
    c.add_redact_annot(r, fill=BG)
c.apply_redactions(images=fz.PDF_REDACT_IMAGE_NONE, graphics=fz.PDF_REDACT_LINE_ART_NONE)
dc = imprimir('capa06', doc_html([f'<div class="sob">{CAPA}</div>'], 'r'))
c.show_pdf_page(c.rect, dc, 0)

# ------------------------------------------------------------------ 2. páginas novas
dn = imprimir('novas06_r', doc_html([NOVIDADES, VIGIAS, CHECKLIST], 'r'))
assert len(dn) == 3, len(dn)
dt = imprimir('novas06_p', doc_html([TELA_BUGS], 'p'))
assert len(dt) == 1, len(dt)

# ordem final: capa, sumário (novo), novidades v0.6, v0.5 da pág. 4 até 7.38, 7.39 Bugs, 7.40 Vigias, 8. Pendências, checklist novo, anexo marca
ORDEM = [('o', 1), ('sum', 0), ('sum', 1), ('n', 0)] + [('o', k) for k in range(4, P_NAODES + 1) if k not in SUM5] \
        + [('t', 0), ('n', 1)] + [('o', k) for k in range(P_NAODES + 1, N5 + 1) if k != P_CHK and k != P_MARCA] + [('n', 2), ('o', P_MARCA)]
assert ('o', P_PEND) in ORDEM
pos = {x: i for i, x in enumerate(ORDEM)}
nova = lambda p: pos[('o', p)] + 1

entradas = [(1, 'Novidades da v0.6', pos[('n', 0)] + 1, True), (2, 'O que mudou desde a v0.5', pos[('n', 0)] + 1, True)]
for nivel, t, p in TOC:
    if p == P_CHK and t.startswith('9.'):
        entradas.append((1, t, pos[('n', 2)] + 1, True)); continue
    if t.startswith('8.'):
        entradas.append((2, '7.39 Controle geral · Bugs (publicada)', pos[('t', 0)] + 1, True))
        entradas.append((2, '7.40 Vigias no Claude (logins e bugs)', pos[('n', 1)] + 1, True))
    entradas.append((nivel, t, nova(p), False))

def sum_html(lista, titulo):
    itens = ''.join(f'<div class="n{n - 1}"><span>{html.escape(t)}{" <i class=novo>v0.6</i>" if novo else ""}</span><span>{p - 1}</span></div>' for n, t, p, novo in lista)
    return (f'<h1>Sumário</h1>' if titulo else '') + f'<div class="sum">{itens}</div>'
meio = 64
ds = imprimir('sumario06', doc_html([sum_html(entradas[:meio], True), sum_html(entradas[meio:], False)], 'r'))
assert len(ds) == 2, f'o sumário ocupou {len(ds)} páginas: ajuste "meio"'

out = fz.open()
for t, x in ORDEM:
    if t == 'o': out.insert_pdf(orig, from_page=x - 1, to_page=x - 1)
    elif t == 'sum': out.insert_pdf(ds, from_page=x, to_page=x)
    elif t == 't': out.insert_pdf(dt, from_page=x, to_page=x)
    else: out.insert_pdf(dn, from_page=x, to_page=x)
N = len(out)

# ------------------------------------------------------------------ 3. rodapés novos (v0.6 e numeração)
rod_r, rod_p = [], []
for i in range(1, N):
    pg = out[i]; retrato = pg.rect.height > pg.rect.width
    y = '819pt' if retrato else '572pt'; x = '37pt'
    rod = f'<div class="rod" style="top:{y};left:{x};right:{x}"><span>Backstage · Documentação do sistema v0.6 · EXP Produções</span><span style="float:right">{i} / {N - 1}</span></div>'
    (rod_r if retrato else rod_p).append((i, rod))
drr = imprimir('rod6_r', doc_html([r for _, r in rod_r], 'r')); drp = imprimir('rod6_p', doc_html([r for _, r in rod_p], 'p'))
assert len(drr) == len(rod_r) and len(drp) == len(rod_p)
for lista, d in [(rod_r, drr), (rod_p, drp)]:
    for k, (i, _) in enumerate(lista):
        pg = out[i]; h = pg.rect.height
        pg.add_redact_annot(fz.Rect(30, h - 28, pg.rect.width - 30, h - 10), fill=(1, 1, 1))
        pg.apply_redactions(images=fz.PDF_REDACT_IMAGE_NONE, graphics=fz.PDF_REDACT_LINE_ART_NONE)
        pg.show_pdf_page(pg.rect, d, k)

out.set_metadata({'title': 'Backstage · Documentação do sistema v0.6', 'author': 'EXP Produções', 'producer': 'Backstage'})
out.set_toc([[n, t, p] for n, t, p, _ in entradas])
out.save(SAIDA, garbage=3, deflate=True)
for f in os.listdir(AQUI):   # temporários
    if re.match(r'(capa06|novas06_[rp]|sumario06|rod6_[rp])\.(html|pdf)$', f): os.remove(os.path.join(AQUI, f))
print('ok', N, 'páginas', SAIDA)

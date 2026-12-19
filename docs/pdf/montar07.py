# Monta docs/Backstage_Documentacao_v0.7.pdf a partir da v0.6: capa, sumário e rodapés novos, "Novidades da v0.7", a conferência
# sistema × documentação × wireframe, 2.10 casos de uso, 4.10 mapa de navegação, 5.17 migrations, 6.4 permissões, 7.41 a 7.49 (telas novas,
# galeria e celular). As capturas estão em shots07/ (dados de exemplo).
# Rodar: python docs/pdf/montar07.py   (precisa de pymupdf e do Google Chrome; CHROME=caminho se não achar sozinho)
# A v0.6 fica no histórico do git: git show HEAD:docs/Backstage_Documentacao_v0.6.pdf > docs/Backstage_Documentacao_v0.6.pdf
import os, sys, subprocess, html, re, shutil, tempfile
import pymupdf as fz
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from conteudo07 import *

REPO = os.path.dirname(os.path.dirname(AQUI))
ORIG = os.path.join(REPO, 'docs', 'Backstage_Documentacao_v0.6.pdf')
SAIDA = os.path.join(REPO, 'docs', 'Backstage_Documentacao_v0.7.pdf')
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
                    '--virtual-time-budget=10000', f'--print-to-pdf={pdf}', 'file:///' + h.replace('\\', '/').lstrip('/')], capture_output=True, timeout=240)
    return fz.open(pdf)

orig = fz.open(ORIG)
TOC = orig.get_toc()
N6 = len(orig)
pag = {t: p for _, t, p in TOC}
SUM6 = [2, 3]   # sumário da v0.6 (sai; entra o novo)

# ------------------------------------------------------------------ 1. capa
c = orig[0]
BG = (0x23 / 255, 0x13 / 255, 0x2e / 255)
for r in [fz.Rect(40, 368, 580, 409), fz.Rect(40, 744, 580, 792)]:
    c.add_redact_annot(r, fill=BG)
c.apply_redactions(images=fz.PDF_REDACT_IMAGE_NONE, graphics=fz.PDF_REDACT_LINE_ART_NONE)
dc = imprimir('capa07', doc_html([f'<div class="sob">{CAPA}</div>'], 'r'))
c.show_pdf_page(c.rect, dc, 0)

# ------------------------------------------------------------------ 2. páginas novas
dr = imprimir('novas07_r', doc_html([NOVIDADES, CONFERENCIA, CASOS, MIGRATIONS, PERMISSOES], 'r'))
assert len(dr) == 5, f'retrato: {len(dr)} páginas (esperava 5)'
paisagem = [MAPA] + TELAS + GALERIA + [CELULAR]
dp = imprimir('novas07_p', doc_html(paisagem, 'p'))
assert len(dp) == len(paisagem), f'paisagem: {len(dp)} páginas (esperava {len(paisagem)})'
R = {'nov': 0, 'conf': 1, 'casos': 2, 'mig': 3, 'perm': 4}
P_MAPA, P_TELAS = 0, list(range(1, 1 + len(TELAS)))
P_GAL = list(range(1 + len(TELAS), 1 + len(TELAS) + len(GALERIA))); P_CEL = len(paisagem) - 1

depois = {pag['2.9 Casos de uso novos e alterados']: [('r', R['casos'])],
          pag['4.9 Estoque']: [('p', P_MAPA)],
          pag['5.16 Tabelas, colunas e regras novas']: [('r', R['mig'])],
          pag['6.3 Permissões que mudaram na v0.4']: [('r', R['perm'])],
          pag['7.40 Vigias no Claude (logins e bugs)']: [('p', k) for k in P_TELAS + P_GAL] + [('p', P_CEL)]}
ORDEM = [('o', 1), ('sum', 0), ('sum', 1), ('r', R['nov']), ('r', R['conf'])]
for k in range(2, N6 + 1):
    if k in SUM6: continue
    ORDEM.append(('o', k)); ORDEM += depois.get(k, [])
pos = {x: i for i, x in enumerate(ORDEM)}
nova = lambda p: pos[('o', p)] + 1

novas_toc = {  # entradas do sumário para as páginas novas, logo depois da entrada da página da v0.6
    '2.9 Casos de uso novos e alterados': [(2, '2.10 Casos de uso novos e alterados (v0.7)', ('r', R['casos']))],
    '4.9 Estoque': [(2, '4.10 Mapa de navegação (menu de 19/12/2026)', ('p', P_MAPA))],
    '5.16 Tabelas, colunas e regras novas': [(2, '5.17 Migrations 32 a 39', ('r', R['mig']))],
    '6.3 Permissões que mudaram na v0.4': [(2, '6.4 Permissões que mudaram na v0.7', ('r', R['perm']))],
    '7.40 Vigias no Claude (logins e bugs)': [(2, '7.41 Menu lateral em grupos', ('p', P_TELAS[0])),
        (2, '7.42 Eventos · Importar planilha', ('p', P_TELAS[1])), (2, '7.43 Evento · Relatório (beta)', ('p', P_TELAS[2])),
        (2, '7.44 Relatórios (beta)', ('p', P_TELAS[3])), (2, '7.45 Cadastros · Fornecedores e Hotéis', ('p', P_TELAS[4])),
        (2, '7.46 Cronograma · atividade vira tarefa', ('p', P_TELAS[5])), (2, '7.47 Novo evento · Exigir contratos?', ('p', P_TELAS[6])),
        (2, '7.48 Galeria das telas (34 telas)', ('p', P_GAL[0])), (2, '7.49 No celular', ('p', P_CEL))],
}
entradas = [(1, 'Novidades da v0.7', pos[('r', R['nov'])] + 1, True), (2, 'O que mudou desde a v0.6', pos[('r', R['nov'])] + 1, True),
            (2, 'Conferência de 19/12/2026', pos[('r', R['conf'])] + 1, True)]
for nivel, t, p in TOC:
    if p in SUM6: continue
    entradas.append((nivel, t, nova(p), False))
    for n2, t2, chave in novas_toc.get(t, []):
        entradas.append((n2, t2, pos[chave] + 1, True))

def sum_html(lista, titulo):
    itens = ''.join(f'<div class="n{n - 1}"><span>{html.escape(t)}{" <i class=novo>v0.7</i>" if novo else ""}</span><span>{p - 1}</span></div>' for n, t, p, novo in lista)
    return (f'<h1>Sumário</h1>' if titulo else '') + f'<div class="sum">{itens}</div>'
meio = 66
ds = imprimir('sumario07', doc_html([sum_html(entradas[:meio], True), sum_html(entradas[meio:], False)], 'r'))
assert len(ds) == 2, f'o sumário ocupou {len(ds)} páginas: ajuste "meio"'

out = fz.open()
for t, x in ORDEM:
    if t == 'o': out.insert_pdf(orig, from_page=x - 1, to_page=x - 1)
    elif t == 'sum': out.insert_pdf(ds, from_page=x, to_page=x)
    elif t == 'r': out.insert_pdf(dr, from_page=x, to_page=x)
    else: out.insert_pdf(dp, from_page=x, to_page=x)
N = len(out)

# ------------------------------------------------------------------ 3. rodapés novos (v0.7 e numeração)
rod_r, rod_p = [], []
for i in range(1, N):
    pg = out[i]; retrato = pg.rect.height > pg.rect.width
    y = '819pt' if retrato else '572pt'; x = '37pt'
    rod = f'<div class="rod" style="top:{y};left:{x};right:{x}"><span>Backstage · Documentação do sistema v0.7 · EXP Produções</span><span style="float:right">{i} / {N - 1}</span></div>'
    (rod_r if retrato else rod_p).append((i, rod))
drr = imprimir('rod7_r', doc_html([r for _, r in rod_r], 'r')); drp = imprimir('rod7_p', doc_html([r for _, r in rod_p], 'p'))
assert len(drr) == len(rod_r) and len(drp) == len(rod_p)
for lista, d in [(rod_r, drr), (rod_p, drp)]:
    for k, (i, _) in enumerate(lista):
        pg = out[i]; h = pg.rect.height
        pg.add_redact_annot(fz.Rect(30, h - 28, pg.rect.width - 30, h - 10), fill=(1, 1, 1))
        pg.apply_redactions(images=fz.PDF_REDACT_IMAGE_NONE, graphics=fz.PDF_REDACT_LINE_ART_NONE)
        pg.show_pdf_page(pg.rect, d, k)

out.set_metadata({'title': 'Backstage · Documentação do sistema v0.7', 'author': 'EXP Produções', 'producer': 'Backstage'})
out.set_toc([[n, t, p] for n, t, p, _ in entradas])
out.save(SAIDA, garbage=3, deflate=True)
for f in os.listdir(AQUI):   # temporários
    if re.match(r'(capa07|novas07_[rp]|sumario07|rod7_[rp])\.(html|pdf)$', f): os.remove(os.path.join(AQUI, f))
print('ok', N, 'páginas', SAIDA)

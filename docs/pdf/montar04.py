# Monta docs/Backstage_Documentacao_v0.4.pdf a partir da v0.3 + páginas novas (Chrome headless).
import os, sys, subprocess, html, re
import pymupdf as fz
sys.path.insert(0, os.path.dirname(__file__))
from conteudo import PAGINAS

AQUI = os.path.dirname(os.path.abspath(__file__))
REPO = r'C:\Users\Thiago Della\Desktop\backstage\enviroment'
ORIG = os.path.join(REPO, 'docs', 'Backstage_Documentacao_v0.3.pdf')
SAIDA = os.path.join(REPO, 'docs', 'Backstage_Documentacao_v0.4.pdf')
CHROME = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
PROF = os.path.join(AQUI, 'chprof')

CSS = '''
@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Barlow+Condensed:wght@800&display=swap");
@page { size: SIZE; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; font-family: Inter, sans-serif; color: #1d1a22; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.pg { width: W; height: H; overflow: hidden; position: relative; padding: PAD; break-after: page; }
.pg:last-child { break-after: auto; }
.k { color: #f1613a; font-size: 8.4pt; font-weight: 600; margin-bottom: 4pt; }
h1 { color: #2c1840; font-size: 24pt; font-weight: 700; margin: 0 0 10pt; letter-spacing: -.3pt; }
h1.p { font-size: 15pt; margin-bottom: 4pt; }
h2 { color: #6b3e92; font-size: 10.4pt; font-weight: 700; margin: 16pt 0 6pt; }
h3 { color: #6b3e92; font-size: 9.6pt; font-weight: 700; margin: 8pt 0 3pt; }
p, li { font-size: 9.2pt; line-height: 1.5; color: #4a4352; }
.lead { font-size: 9.9pt; line-height: 1.55; margin: 0 0 12pt; }
.sub { font-size: 8.4pt; color: #6f6878; margin: 0 0 10pt; line-height: 1.45; }
.nota { font-size: 8pt; color: #6f6878; margin-top: 8pt; }
ul { margin: 4pt 0; padding-left: 14pt; } li { margin-bottom: 2pt; }
code { font-family: "DejaVu Sans Mono", Consolas, monospace; font-size: .86em; color: #4b3a63; }
b { color: #1d1a22; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 8.3pt; }
th { text-align: left; color: #4b3a63; font-weight: 600; padding: 5pt 4pt; border-bottom: 1.2pt solid #6b3e92; }
td { padding: 5pt 4pt; border-bottom: .6pt solid #e4dfea; vertical-align: top; line-height: 1.4; color: #1d1a22; }
table.menor { font-size: 7.6pt; } table.menor td { padding: 4pt 4pt; }
.kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 7pt; margin: 4pt 0 6pt; }
.kpi { border: .7pt solid #ddd6e5; border-radius: 6pt; padding: 8pt 9pt; min-height: 62pt; }
.kpi b { display: block; color: #6b3e92; font-size: 19.8pt; font-weight: 700; line-height: 1.1; margin-bottom: 3pt; }
.kpi span { font-size: 8pt; color: #4a4352; line-height: 1.4; display: block; }
.novo { display: inline-block; font-size: 6.8pt; font-weight: 700; color: #fff; background: #f1613a; border-radius: 3pt; padding: 1pt 4pt; vertical-align: middle; letter-spacing: .2pt; }
h1 .novo { font-size: 8pt; vertical-align: 5pt; }
.ok { color: #1f8a4c; font-weight: 600; } .wa { color: #b87700; font-weight: 600; }
.tela { display: grid; grid-template-columns: 545pt 1fr; gap: 16pt; }
.cap { border-radius: 5pt; overflow: hidden; border: .6pt solid #2b2633; height: 380pt; background: #121016; }
.cap img { width: 100%; display: block; }
.ficha h3:first-child { margin-top: 0; } .ficha li { font-size: 8.4pt; line-height: 1.45; }
.temas { display: grid; grid-template-columns: 1fr 1fr; gap: 10pt 16pt; }
.temas figure { margin: 0; } .temas img { width: 100%; border-radius: 4pt; border: .6pt solid #2b2633; display: block; height: 190pt; object-fit: cover; object-position: top left; }
.temas figcaption { font-size: 8pt; color: #4a4352; margin-bottom: 3pt; order: -1; }
.temas figure { display: flex; flex-direction: column-reverse; }
/* sumário */
.sum { columns: 2; column-gap: 26pt; }
.sum div { display: flex; font-size: 8.3pt; line-height: 1.9; color: #1d1a22; break-inside: avoid; }
.sum div.n0 { font-weight: 700; color: #2c1840; margin-top: 5pt; }
.sum div.n1 { padding-left: 12pt; color: #4a4352; }
.sum div span:first-child { flex: 1; overflow: hidden; white-space: nowrap; }
.sum div span:first-child::after { content: " ................................................................................................................"; color: #c9c2d2; }
.sum div span:last-child { padding-left: 4pt; }
.sum .novo { font-size: 6pt; padding: 0 3pt; }
/* capa */
.capa { color: #cbbfd8; }
.rod { position: absolute; left: 0; right: 0; font-size: 7pt; color: #423e48; }
'''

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

def pagina(pid):
    p = PAGINAS[pid]
    return f'<div class="k">{p["kicker"]}</div>' + p['html']

# ---------------------------------------------------------------- ordem final
# ('o', n) = página n (1-based) do PDF original · ('n', id) = página nova · ('sum', k) = sumário
ORDEM = [('o', 1), ('sum', 0), ('sum', 1), ('n', 'nov1'), ('n', 'nov2'), ('n', 'visao')] + [('o', n) for n in range(5, 17)] + [('n', 'uc')] \
      + [('o', n) for n in range(17, 56)] + [('n', 'banco1'), ('n', 'banco2')] + [('o', n) for n in range(56, 59)] + [('n', 'perm')] \
      + [('o', 59), ('n', 'temas')] + [('o', n) for n in range(61, 111)] \
      + [('n', 'pub')] + [('n', 'tela-' + c) for c in ['painel', 'eventos', 'novo-evento', 'evento', 'pontos', 'planilha', 'memoria', 'cadastros', 'historico']] \
      + [('n', 'naodes'), ('n', 'pend'), ('o', 113)]

orig = fz.open(ORIG)

# 1. páginas novas (retrato e paisagem)
ret = [pid for t, pid in ORDEM if t == 'n' and PAGINAS[pid]['orient'] == 'r']
pai = [pid for t, pid in ORDEM if t == 'n' and PAGINAS[pid]['orient'] == 'p']
dr = imprimir('novas_r', doc_html([pagina(p) for p in ret], 'r'))
dp = imprimir('novas_p', doc_html([pagina(p) for p in pai], 'p'))
assert len(dr) == len(ret), (len(dr), len(ret)); assert len(dp) == len(pai), (len(dp), len(pai))
fonte = {pid: (dr, i) for i, pid in enumerate(ret)} | {pid: (dp, i) for i, pid in enumerate(pai)}

# 2. sumário: entradas da v0.3 com páginas remapeadas + entradas novas
num = {}  # posição final (0-based) de cada página
for i, (t, x) in enumerate(ORDEM): num[(t, x)] = i
def final_de_orig(n_antigo_rodape):  # rodapé antigo "k / 111" = página k+1 do PDF original
    k = n_antigo_rodape + 1
    subst = {4: 'visao', 60: 'temas', 111: 'naodes', 112: 'pend'}
    return num[('n', subst[k])] if k in subst else num[('o', k)]

txt = orig[1].get_text() + orig[2].get_text()
linhas = [l.strip() for l in txt.split('\n') if l.strip() and not l.startswith('Backstage ·') and not re.match(r'^\d+ / \d+$', l.strip()) and l.strip() != 'Sumário']
antigas = []
for a, b in zip(linhas[0::2], linhas[1::2]):
    antigas.append((0 if re.match(r'^\d+\. ', a) else 1, a, int(b)))
entradas = [(0, 'Novidades da v0.4', num[('n', 'nov1')], True), (1, 'O que mudou desde a v0.3', num[('n', 'nov1')], True), (1, 'Linha do tempo das entregas', num[('n', 'nov2')], True)]
for nivel, t, pg in antigas:
    pos = final_de_orig(pg)
    if t == '7.1 Temas Roxo e Verde': t = '7.1 Temas Roxo, Verde, Vermelho e P&B'; pos = num[('n', 'temas')]
    if t.startswith('7.28 Telas ainda'):
        k = 28
        entradas.append((1, '7.28 Telas publicadas (versão real)', num[('n', 'pub')], True))
        for c, nome in [('painel', 'Painel'), ('eventos', 'Eventos'), ('novo-evento', 'Novo evento'), ('evento', 'Evento · Visão geral'), ('pontos', 'Evento · Pontos de atenção'),
                        ('planilha', 'Evento · Planilha de trabalho'), ('memoria', 'Memória · Gradil e tendas'), ('cadastros', 'Cadastros · Catálogo de itens'), ('historico', 'Histórico')]:
            k += 1; entradas.append((1, f'7.{k} {nome} (publicada)', num[('n', 'tela-' + c)], True))
        entradas.append((1, f'7.{k + 1} Telas ainda não desenhadas', num[('n', 'naodes')], False)); continue
    if t.startswith('8. Pendências'):
        entradas.append((0, t, num[('n', 'pend')], False)); continue
    entradas.append((nivel, t, pos, False))
    if t.startswith('2.8 Descrição'): entradas.append((1, '2.9 Casos de uso novos e alterados', num[('n', 'uc')], True))
    if t.startswith('5.14 Listas fixas'):
        entradas.append((1, '5.15 Migrations da v0.4', num[('n', 'banco1')], True)); entradas.append((1, '5.16 Tabelas, colunas e regras novas', num[('n', 'banco2')], True))
    if t.startswith('6.2 Pontos de atenção'): entradas.append((1, '6.3 Permissões que mudaram na v0.4', num[('n', 'perm')], True))
entradas.append((0, 'Anexo · Marca', num[('o', 113)], False))

def sum_html(lista, titulo):
    itens = ''.join(f'<div class="n{n}"><span>{html.escape(t)}{" <i class=novo>v0.4</i>" if novo else ""}</span><span>{p}</span></div>' for n, t, p, novo in lista)
    return (f'<h1>Sumário</h1>' if titulo else '') + f'<div class="sum">{itens}</div>'
meio = 62
ds = imprimir('sumario', doc_html([sum_html(entradas[:meio], True), sum_html(entradas[meio:], False)], 'r'))
assert len(ds) == 2, len(ds)

# 3. capa: texto novo sobre a original
dc = imprimir('capa', doc_html(['''<div class="capa" style="position:absolute;left:45pt;top:372pt;font-size:11pt;line-height:1.45">
Documentação do sistema de controle de eventos · versão 0.4<br>banco, protótipo e sistema publicado</div>
<div class="capa" style="position:absolute;left:45pt;top:748pt;font-size:8pt;line-height:1.7">
26 de novembro de 2026 · atualizada em 30 de novembro de 2026<br>Sistema: backstage.thiago-2dd.workers.dev · Protótipo: claude.ai/artifact/C4QrBgZ2pkFH6iL799svZx<br>
Banco: PostgreSQL / Supabase · schema v0.3 + 13 migrations</div>'''], 'r').replace('background', 'background'))

# 4. junta
out = fz.open()
for t, x in ORDEM:
    if t == 'o': out.insert_pdf(orig, from_page=x - 1, to_page=x - 1)
    elif t == 'sum': out.insert_pdf(ds, from_page=x, to_page=x)
    else: d, i = fonte[x]; out.insert_pdf(d, from_page=i, to_page=i)
N = len(out)

# capa: apaga o texto antigo e sobrepõe o novo
c = out[0]
BG = (0x23 / 255, 0x13 / 255, 0x2e / 255)
for r in [fz.Rect(40, 372, 560, 409), fz.Rect(40, 748, 580, 792)]:
    c.add_redact_annot(r, fill=BG)
c.apply_redactions(images=fz.PDF_REDACT_IMAGE_NONE, graphics=fz.PDF_REDACT_LINE_ART_NONE)
c.show_pdf_page(c.rect, dc, 0)

# 5. rodapés: apaga o antigo e escreve o novo em todas as páginas (menos a capa)
rod_r, rod_p = [], []
for i in range(N):
    pg = out[i]
    retrato = pg.rect.height > pg.rect.width
    y = '819pt' if retrato else '572pt'; x = '37pt'
    rod = f'<div class="rod" style="top:{y};left:{x};right:{x}"><span>Backstage · Documentação do sistema v0.4 · EXP Produções</span><span style="float:right">{i} / {N - 1}</span></div>'
    (rod_r if retrato else rod_p).append((i, rod))
drr = imprimir('rod_r', doc_html([r for _, r in rod_r], 'r')); drp = imprimir('rod_p', doc_html([r for _, r in rod_p], 'p'))
assert len(drr) == len(rod_r) and len(drp) == len(rod_p)
for lista, d in [(rod_r, drr), (rod_p, drp)]:
    for k, (i, _) in enumerate(lista):
        if i == 0: continue
        pg = out[i]; h = pg.rect.height
        faixa = fz.Rect(30, h - 28, pg.rect.width - 30, h - 10)
        pg.add_redact_annot(faixa, fill=(1, 1, 1))
        if i == N - 1: pg.add_redact_annot(fz.Rect(30, 795, pg.rect.width - 30, 812), fill=(1, 1, 1))  # anexo: rodapé mais alto
        pg.apply_redactions(images=fz.PDF_REDACT_IMAGE_NONE, graphics=fz.PDF_REDACT_LINE_ART_NONE)
        pg.show_pdf_page(pg.rect, d, k)

out.set_metadata({'title': 'Backstage · Documentação do sistema v0.4', 'author': 'EXP Produções', 'producer': 'Backstage'})
out.set_toc([[1 + n, t, p + 1] for n, t, p, _ in entradas])
out.save(SAIDA, garbage=3, deflate=True)
print('ok', N, 'páginas', SAIDA)

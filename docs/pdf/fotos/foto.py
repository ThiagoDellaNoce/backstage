# Fotografa as telas do app com um cliente falso do Supabase (falso.js) e os dados exportados do banco.
# 1) No SQL Editor do Supabase, como o Della (planejamento), rode exportar-dados.sql e salve o resultado como dados.json
#    ({"tabela": [linhas]}); rpc.json = {"fn_ultimo_valor_orcado": [...], "fn_vigia_fatos": {...}}.
# 2) python anon.py  → dados-demo.json / rpc-demo.json (nomes trocados, valores × 0,87). Os .json NÃO vão para o git.
# 3) DEMO=1 HOJE=2026-12-01T10:00:00-03:00 python foto.py pc|cel|ambos [telas...]  → shots-demo/
#    Com DEMO=1 o script avisa se aparecer na tela algum nome real (nomes-reais.json).
# Uso: python3 foto.py [pc|cel|ambos] [nome ...]
import sys, os, json, subprocess, time, datetime
from playwright.sync_api import sync_playwright

AQUI = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(AQUI))), 'app')
DEMO = os.environ.get('DEMO') == '1'
SAI = os.path.join(AQUI, 'shots-demo' if DEMO else 'shots')
os.makedirs(SAI, exist_ok=True)
FALSO = open(os.path.join(AQUI, 'falso.js')).read()
DADOS = open(os.path.join(AQUI, 'dados-demo.json' if DEMO else 'dados.json'), 'rb').read()
RPC = open(os.path.join(AQUI, 'rpc-demo.json' if DEMO else 'rpc.json'), 'rb').read()
import re
REAIS = json.load(open(os.path.join(AQUI, 'nomes-reais.json'))) if DEMO else []
RE_REAIS = re.compile('|'.join(r'(?<![\wÀ-ÿ])' + re.escape(n) + r'(?![\wÀ-ÿ])' for n in sorted(REAIS, key=len, reverse=True)), re.I) if REAIS else None
HOJE = os.environ.get('HOJE', '2026-12-01T10:00:00-03:00')

E = 25
TELAS = [  # nome, url, altura no pc (None = 900), ação
    ('login', 'index.html', None, 'semsessao'),
    ('painel', 'painel.html', None, None),
    ('sugestoes', 'sugestoes.html', None, None),
    ('eventos', 'eventos.html', None, None),
    ('novo-evento', 'novo-evento.html', None, None),
    ('importar', 'importar.html', None, None),
    ('controle-tarefas', 'controle-tarefas.html', None, None),
    ('desempenho', 'desempenho.html', None, None),
    ('relatorios', 'relatorios.html', None, None),
    ('estoque', 'estoque.html', None, None),
    ('estoque-item', 'estoque-item.html?id=1', None, None),
    ('cad-catalogo', 'cadastros.html', None, None),
    ('cad-fornecedores', 'cadastros.html?aba=fornecedores', None, None),
    ('cad-hoteis', 'cadastros.html?aba=hoteis', None, None),
    ('novos-usuarios', 'novos-usuarios.html', None, None),
    ('historico', 'historico.html?dias=0', None, None),
    ('bugs', 'bugs.html', None, None),
    ('evento', f'evento.html?id={E}', None, None),
    ('editar-evento', f'editar-evento.html?id={E}', None, None),
    ('pontos', f'pontos.html?id={E}', None, None),
    ('evento-tarefas', f'tarefas.html?id={E}', None, None),
    ('planilha', f'planilha.html?id={E}', None, None),
    ('item', f'item.html?id={E}&item=96', None, None),
    ('adicionar-itens', f'adicionar-itens.html?id={E}', None, None),
    ('mem-gradil', f'memoria.html?id={E}&tipo=gradil_tenda', None, None),
    ('mem-painel-led', f'memoria.html?id={E}&tipo=painel_led', None, None),
    ('mem-banheiro', f'memoria.html?id={E}&tipo=banheiro', None, None),
    ('cronograma', f'cronograma.html?id={E}', None, None),
    ('artistico', f'artistico.html?id={E}&at=1', None, None),
    ('lineup', f'artistico.html?id={E}&at=1', None, 'lineup'),
    ('documentacao', f'documentacao.html?id={E}', None, None),
    ('frete', f'frete.html?id={E}', None, None),
    ('frete-folha', f'frete-folha.html?id={E}', None, None),
    ('relatorio', f'relatorio.html?id={E}', None, None),
    ('importar-1', 'importar.html', None, 'importar1'),
    ('importar-3', 'importar.html', None, 'importar3'),
    ('cronograma-atividade', f'cronograma.html?id={E}', None, 'atividade'),
    ('novo-evento-contratos', 'novo-evento.html', None, None),
]

def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else 'pc'
    so = set(sys.argv[2:])
    srv = subprocess.Popen(['python3', '-m', 'http.server', '8765'], cwd=APP, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    erros = {}
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox', '--lang=pt-BR'])
            tamanhos = {'pc': [('pc', 1440, 900, 1)], 'cel': [('cel', 390, 844, 2)]}
            tamanhos['ambos'] = tamanhos['pc'] + tamanhos['cel']
            for rot, w, h, esc in tamanhos[modo]:
                ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=esc, locale='pt-BR', timezone_id='America/Sao_Paulo')
                ctx.route('https://esm.sh/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FALSO))
                ctx.route('**/__dados.json', lambda r: r.fulfill(status=200, content_type='application/json', body=DADOS))
                ctx.route('**/__rpc.json', lambda r: r.fulfill(status=200, content_type='application/json', body=RPC))
                ctx.route('https://fonts.googleapis.com/**', lambda r: r.continue_())
                for nome, url, alt, acao in TELAS:
                    if so and nome not in so: continue
                    pg = ctx.new_page()
                    pg.clock.set_fixed_time(datetime.datetime.fromisoformat(HOJE))
                    msgs = []
                    pg.on('pageerror', lambda e, m=msgs: m.append('ERRO ' + str(e)))
                    pg.on('console', lambda c, m=msgs: m.append(c.type + ' ' + c.text) if c.type in ('error', 'warning') else None)
                    pg.add_init_script("localStorage.setItem('backstage-tema', localStorage.getItem('__tema') || 'roxo');" + ("localStorage.setItem('__semsessao','1');" if acao == 'semsessao' else "localStorage.removeItem('__semsessao');"))
                    try: pg.goto('http://localhost:8765/' + url, wait_until='domcontentloaded')
                    except Exception as e: msgs.append('goto: ' + str(e)[:100])
                    try: pg.wait_for_function("!document.querySelector('[aria-busy=true]')", timeout=8000)
                    except Exception: msgs.append('aviso: ainda carregando')
                    pg.wait_for_timeout(500)
                    if acao in ('importar1', 'importar3'):
                        pg.set_input_files('input[type=file]', os.path.join(AQUI, 'importar-demo.xlsx')); pg.wait_for_timeout(1500)
                        if acao == 'importar3':
                            for _ in range(2):
                                pg.get_by_role('button', name=re.compile('Avançar')).first.click(); pg.wait_for_timeout(700)
                    if acao == 'atividade':
                        pg.get_by_role('button', name='+ Atividade').first.click(); pg.wait_for_timeout(600)
                    if acao == 'lineup':
                        try: pg.get_by_role('button', name='Lineup').first.click(); pg.wait_for_timeout(500)
                        except Exception as e: msgs.append('lineup: ' + str(e)[:80])
                    if RE_REAIS:
                        txt = pg.evaluate("document.body.innerText + ' ' + [...document.querySelectorAll('input,textarea,select')].map(e => e.value).join(' ')")
                        achou = sorted(set(m.group(0) for m in RE_REAIS.finditer(txt)))
                        if achou: msgs.append('NOMES REAIS: ' + ', '.join(achou[:12]))
                    arq = os.path.join(SAI, f'{nome}-{rot}.png')
                    pg.screenshot(path=arq, full_page=True)
                    if msgs: erros[f'{nome}-{rot}'] = msgs[:6]
                    pg.close()
                ctx.close()
            b.close()
    finally:
        srv.terminate()
    for k, v in erros.items():
        print(k); [print('   ', x[:200]) for x in v]
    print('ok')

main()

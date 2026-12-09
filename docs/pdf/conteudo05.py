# Conteúdo da v0.5: o que apagar e o que escrever por cima em cada página da v0.4, e as páginas novas.
CSS_EXTRA = '''
.sob { position: static; }
.ab { position: absolute; }
.t { position: absolute; white-space: nowrap; color: #1d1a22; }
.cx { text-align: center; }
.cxb li { font-size: 8.6pt; }
.chk { list-style: none; padding-left: 0; margin: 0; }
.chk > li { position: relative; padding: 6pt 0 6pt 20pt; border-bottom: .6pt solid #e4dfea; font-size: 9.2pt; color: #1d1a22; margin: 0; }
.chk > li::before { content: ""; position: absolute; left: 2pt; top: 7.5pt; width: 9pt; height: 9pt; border: 1.1pt solid #6b3e92; border-radius: 2pt; }
.chk > li b { color: #2c1840; }
.chk > li span { display: block; font-size: 8.2pt; color: #6f6878; line-height: 1.45; margin-top: 1.5pt; }
.chk ul { margin: 3pt 0 0; padding-left: 12pt; } .chk ul li { font-size: 8.2pt; color: #4a4352; margin: 0 0 1pt; line-height: 1.4; }
.novo { font-style: normal; }
.pub { color: #1f8a4c; font-weight: 600; } .par { color: #b87700; font-weight: 600; }
'''

def T(x, y, txt, size=8.3, color='#1d1a22', peso=400, lh=1.4, w=None, alinhar=None):
    """Texto com o topo da caixa do glifo em y (mesmo y0 que o PyMuPDF informa)."""
    top = y - (lh - 1.21) * size / 2
    estilo = f'left:{x}pt;top:{top:.2f}pt;font-size:{size}pt;line-height:{lh};color:{color};font-weight:{peso};'
    if w: estilo += f'width:{w}pt;white-space:normal;'
    if alinhar: estilo += f'text-align:{alinhar};'
    return f'<div class="t" style="{estilo}">{txt}</div>'

def C(cx, y, txt, size, w=140, **k):  # centralizado em cx
    return T(cx - w / 2, y, txt, size, w=w, alinhar='center', **k)

def BLOCO(x, y, w, inner):
    return f'<div class="ab" style="left:{x}pt;top:{y}pt;width:{w}pt">{inner}</div>'

def SVG(corpo, retrato=True):
    W, H = (594.96, 841.92) if retrato else (841.92, 594.96)
    return (f'<svg class="ab" style="left:0;top:0" width="{W}pt" height="{H}pt" viewBox="0 0 {W} {H}" xmlns="http://www.w3.org/2000/svg" '
            f'font-family="Inter, sans-serif">'
            '<defs><marker id="s" viewBox="0 0 8 8" refX="7.4" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">'
            '<path d="M0,0 L8,4 L0,8 z" fill="#6f6878"/></marker></defs>' + corpo + '</svg>')

def tabela(colunas, linhas, classe=''):
    cab = ''.join(f'<th style="width:{w}">{t}</th>' for t, w in colunas)
    corpo = ''.join('<tr>' + ''.join(f'<td>{c}</td>' for c in l) + '</tr>' for l in linhas)
    return f'<table class="{classe}"><thead><tr>{cab}</tr></thead><tbody>{corpo}</tbody></table>'

def tabela_sem_cab(larguras, linhas):
    col = ''.join(f'<col style="width:{w}">' for w in larguras)
    corpo = ''.join('<tr>' + ''.join(f'<td>{c}</td>' for c in l) + '</tr>' for l in linhas)
    return f'<table><colgroup>{col}</colgroup><tbody>{corpo}</tbody></table>'

PUB = '<span class="pub">Publicado</span>'
ROXO = '#6b3e92'

# ---------------------------------------------------------------- p6 · O Backstage (cartões e módulos)
KPIS = [('20', 'telas publicadas no site'), ('40', 'casos de uso em 9 pacotes'), ('48', 'tabelas, 7 visões e 20 listas fixas'),
        ('10', 'memórias de cálculo com as contas feitas pelo banco'), ('27', 'migrations aplicadas'), ('8', 'papéis de usuário em 2 níveis de acesso'),
        ('7', 'temas visuais, escuros e claros'), ('33', 'regras automáticas (gatilhos) no banco')]
MODULOS = [
    ('Painel', 'Resumo do dia: frase do dia, eventos ativos e da semana, pontos de atenção, próximos eventos.', PUB),
    ('Eventos', 'Lista e filtros; criar (assistente), editar e excluir evento.', PUB),
    ('Visão geral do evento', 'Valores estimado/orçado/fechado, pontos de atenção, por responsável, dimensionamento.', PUB),
    ('Pontos de atenção', 'O que precisa de cuidado no evento: prioridade, status, comentários e gráficos.', PUB),
    ('Planilha de trabalho', 'Itens com fornecedor, quantidade, valor e situação; catálogo; detalhe do item com contrato e anexos.', PUB),
    ('Memórias de cálculo', '10 telas de detalhe; só o resultado sobe para a planilha.', PUB),
    ('Tarefas', 'Negociar → Aprovar → Contratar → Pagamento ligadas aos itens, tarefas manuais, controle e desempenho.', '<span class="pub">Publicado (novo)</span>'),
    ('Cronograma', 'Montagem, operação e desmontagem por setor, dia relativo (D-x) e período.', PUB),
    ('Documentação', 'CEMIG, AVCB, CODAU, Alvará: protocolo, status, prazo, dependências e anexos.', PUB),
    ('Artístico', 'Atrações, custos do artista, hospedagem, roomlist, transporte e Lineup.', PUB),
    ('Cadastros', 'Catálogo de itens (com último valor orçado). Fornecedores, hotéis e usuários em breve.', '<span class="par">Parcial</span>'),
    ('Histórico e Novos usuários', 'Quem criou, editou ou apagou o quê; pedidos de acesso. Só planejamento.', PUB),
    ('Conferência em campo', 'Contratado × recebido em cada fase.', 'Desenhado'),
    ('Estoque', 'Material próprio e movimentos por evento.', 'Desenhado'),
    ('Pagamentos', 'Segue no sistema atual da EXP (Apps Script).', 'Pausado'),
    ('Mão de obra', 'Staff fora do cronograma de estruturas.', 'Futuro'),
]
P6 = BLOCO(43, 172, 509,
           '<div class="kpis">' + ''.join(f'<div class="kpi"><b>{n}</b><span>{t}</span></div>' for n, t in KPIS) + '</div>'
           '<h2 style="margin-top:12pt">Módulos</h2>'
           + tabela([('Módulo', '24%'), ('O que faz', '57%'), ('Situação', '19%')], [(f'<b>{a}</b>', b, c) for a, b, c in MODULOS], 'menor'))

# ---------------------------------------------------------------- p7 · Tecnologia
P7 = BLOCO(43, 603, 509, tabela_sem_cab(['23.5%', '76.5%'], [
    ('<b>Telas</b>', 'HTML, CSS e JavaScript puro, desenhadas primeiro para desktop; sete temas (escuros e claros), escolhidos por pessoa.'),
    ('<b>Hospedagem</b>', 'Cloudflare Workers com os arquivos estáticos da pasta app; o site muda quando a main é levada para a branch deploy.'),
    ('<b>Banco e login</b>', 'Supabase: PostgreSQL com regras de acesso (RLS), gatilhos e visões; login Google; Storage para anexos.'),
    ('<b>Integrações</b>', 'Apps Script só para integrações Google (exportar para Sheets); sistema de pagamentos atual da EXP como referência externa. '
                          'As tarefas são um módulo do próprio Backstage.'),
]))

# ---------------------------------------------------------------- p8 · Arquitetura (diagrama novo)
def no(x, y, w, h, linhas, borda, tracejado=False, fundo='#ffffff', titulo_cor='#1d1a22'):
    d = ' stroke-dasharray="3 2"' if tracejado else ''
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="7" fill="{fundo}" stroke="{borda}" stroke-width=".8"{d}/>'
    cy = y + h / 2 - (len(linhas) - 1) * 3.6
    for i, t in enumerate(linhas):
        fs, peso, cor = (6.4, 700, titulo_cor) if i == 0 else (5.2, 400, '#4a4352')
        s += f'<text x="{x + w / 2}" y="{cy + i * 7 + 2}" text-anchor="middle" font-size="{fs}" font-weight="{peso}" fill="{cor}">{t}</text>'
    return s

def seta(d, rotulo=None, rx=0, ry=0, tracejado=False, pontilhado=False):
    est = ' stroke-dasharray="3 2"' if tracejado else (' stroke-dasharray="1 2"' if pontilhado else '')
    mk = '' if pontilhado else ' marker-end="url(#s)"'
    s = f'<path d="{d}" fill="none" stroke="#6f6878" stroke-width=".6"{est}{mk}/>'
    if rotulo: s += f'<text x="{rx}" y="{ry}" text-anchor="middle" font-size="4.8" fill="#6f6878" stroke="#fff" stroke-width="2" paint-order="stroke">{rotulo}</text>'
    return s

def paralelo(x, y, w, h, linhas):
    s = f'<path d="M{x + 10},{y} L{x + w},{y} L{x + w - 10},{y + h} L{x},{y + h} Z" fill="#fff" stroke="#8f879c" stroke-width=".8" stroke-dasharray="3 2"/>'
    for i, t in enumerate(linhas):
        s += f'<text x="{x + w / 2}" y="{y + h / 2 + 2 + i * 7}" text-anchor="middle" font-size="6.2" fill="#1d1a22">{t}</text>'
    return s

TEAL = '#1d877a'
P8 = SVG(
    f'<rect x="510" y="170" width="200" height="150" rx="9" fill="none" stroke="{TEAL}" stroke-width=".9"/>'
    f'<text x="610" y="182" text-anchor="middle" font-size="7" font-weight="700" fill="{TEAL}">Supabase</text>'
    + no(40, 272, 72, 28, ['GitHub', 'código e histórico'], '#8f879c')
    + no(158, 268, 124, 36, ['Cloudflare Workers', 'arquivos estáticos da pasta app', 'publica a branch deploy'], '#f1613a')
    + no(328, 268, 124, 36, ['Navegador', 'HTML · CSS · JavaScript puro', 'desktop primeiro · 7 temas'], ROXO)
    + no(580, 192, 60, 26, ['Auth', 'login Google'], TEAL)
    + no(570, 232, 80, 36, ['PostgreSQL', '48 tabelas · 7 visões', 'regras RLS · gatilhos'], TEAL)
    + no(575, 282, 70, 26, ['Storage', 'anexos (privado)'], TEAL)
    + no(700, 345, 100, 34, ['Sistema de pagamentos EXP', 'Apps Script atual', '(fora do MVP)'], '#8f879c', True)
    + no(566, 400, 88, 34, ['Apps Script', 'integrações Google', '(exportar para Sheets)'], '#8f879c', True)
    + paralelo(718, 452, 104, 24, ['Google Sheets'])
    + seta('M112,286 L156,286', 'deploy', 134, 282)
    + seta('M282,286 L326,286', 'páginas', 304, 282)
    + seta('M452,278 C500,250 540,210 578,205', 'login', 520, 228)
    + seta('M452,284 C500,270 530,252 568,250', 'dados (API)', 525, 260)
    + seta('M452,292 C500,295 540,295 573,295', 'arquivos', 512, 290)
    + seta('M430,304 C450,350 520,400 564,414', 'exportar', 488, 368, tracejado=True)
    + seta('M654,420 C690,430 720,445 744,451')
    + seta('M650,258 C700,280 740,300 750,344', None, pontilhado=True)
    + '<text x="742" y="300" text-anchor="middle" font-size="4.8" stroke="#fff" stroke-width="2" paint-order="stroke" fill="#6f6878">referência externa</text>', retrato=False)

# ---------------------------------------------------------------- p9 · Atores
ATORES = [
    ('<b>Usuário</b>', 'Qualquer pessoa cadastrada e ativa', 'Entrar, ver o painel e as próprias tarefas, escolher tema, consultar e movimentar estoque, consultar cadastros.'),
    ('<b>Membro da equipe</b>', 'Arquiteto, produtores (bar, palco, geral, logística), freelance', 'Tudo do Usuário, mais trabalhar nos eventos em que está na equipe: planilha, memórias, tarefas, cronograma, documentação, artístico, conferência.'),
    ('<b>Administrador</b>', 'Gestor e planejamento', 'Tudo do Membro em todos os eventos da empresa, mais criar e excluir eventos, ligar e desligar telas, aprovar, manter cadastros e usuários, consultar o histórico.'),
    ('<b>Google</b> <span class="x">externo</span>', 'Login da conta da EXP', 'Autentica as pessoas.'),
    ('<b>Google Sheets</b> <span class="x">externo</span>', 'Planilhas Google', 'Recebe a exportação da planilha de trabalho.'),
    ('<b>Sistema de pagamentos EXP</b> <span class="x">externo</span>', 'Apps Script atual', 'Segue controlando os pagamentos; o Backstage guarda a referência.'),
]
P9 = BLOCO(43, 175, 509,
           '<style>.x{font-size:6.8pt;color:#6f6878;background:#efeaf4;border-radius:2pt;padding:0 3pt;font-weight:400}</style>'
           + tabela([('Ator', '22%'), ('Quem é', '26%'), ('O que pode, em resumo', '52%')], ATORES)
           + '<h2>Como ler os diagramas</h2><ul>'
             '<li>Boneco: ator. Retângulo com borda pontilhada: sistema externo.</li>'
             '<li>Elipse: caso de uso, com o código (UC01…).</li>'
             '<li>Seta com triângulo vazado: herança entre atores.</li>'
             '<li>«include»: o caso de uso sempre inclui o outro. «extend»: estende o outro quando há condição (ex.: o item tem memória).</li></ul>'
             '<p class="nota">As tarefas são um módulo do próprio Backstage (UC03 e UC04).</p>')

# ---------------------------------------------------------------- p10 · Visão geral dos casos de uso
def uc_linha(x, y, cod, nome):
    return T(x, y, f'<b style="color:{ROXO}">{cod}</b>&nbsp; {nome}', 5.52)
P10 = (uc_linha(228, 176, 'UC03', 'Criar e concluir tarefas') + uc_linha(228, 185, 'UC04', 'Consultar minhas tarefas')
       + uc_linha(228, 194, 'UC05', 'Escolher tema'))

# ---------------------------------------------------------------- p11 · Acesso, painel e estoque
P11 = (T(37, 71, 'Usuário: entrada, painel, tarefas, tema e estoque. Administrador cadastra materiais.', 9.9, '#4a4352')
       + C(431.5, 241, 'Criar e concluir tarefas', 7.16) + C(431.5, 278, 'Consultar minhas tarefas', 7.16) + C(430.5, 315, 'Escolher tema', 7.16))

# ---------------------------------------------------------------- p16 · Descrição dos casos de uso
def cel(x, y, w, txt, peso=400):
    return T(x, y, txt, 8.3, w=w, peso=peso)
P16 = (cel(268, 155, 200, 'Frase do dia, minhas tarefas (para hoje, atrasadas, na fila), próximos eventos e pontos de atenção.')
       + cel(80, 214, 106, 'Criar e concluir tarefas', 700) + cel(192, 214, 70, 'Usuário')
       + cel(268, 214, 200, 'Cria tarefas manuais e conclui as suas; as automáticas nascem dos itens da planilha.')
       + cel(473, 214, 82, 'Minhas tarefas, painel lateral')
       + cel(80, 260, 106, 'Consultar minhas tarefas', 700) + cel(192, 260, 70, 'Usuário')
       + cel(268, 260, 200, 'Lista as tarefas da pessoa (para hoje, atrasadas, na fila) com prazo, evento e item.')
       + cel(473, 260, 82, 'Minhas tarefas, Painel')
       + cel(80, 306, 106, 'Escolher tema', 700)
       + cel(268, 306, 200, 'Sete temas, escuros e claros (Roxo dark e light, Palmeiras, Flamengo, Corinthians, Timeline, Cruzeiro). A escolha fica salva no navegador.'))

# ---------------------------------------------------------------- p19, p22, p31, p56, p62
P19 = T(266, 311.1, '70+ no topo da lista; minhas tarefas.', 7.6) + T(266, 329.9, 'Sete temas, escuros e claros.', 7.6)
P22 = (T(37, 71, 'Empresa (com filiais), usuários e papéis, integrações, regras de dimensionamento, frases do dia e histórico.', 9.9, '#4a4352')
       + T(609, 318, '+ desconectar()', 6.6, '#4b3a63'))
P31 = T(194, 178, 'Da entrada ao painel, com a decisão de quem vê o quê e as tarefas da pessoa.', 8.3)
MONO = 'font-family:DejaVu Sans Mono,Consolas,monospace'
P56 = f'<div class="t" style="left:177.3pt;top:609.4pt;font-size:7.74pt;color:#4b3a63;{MONO}">sem uso (reservada)</div>'
P62 = (T(40.1, 112.4, 'Ver e concluir as próprias tarefas', 7.34)
       + f'<div class="t" style="left:634.5pt;top:113pt;font-size:6.15pt;color:#4b3a63;{MONO}">tarefas</div>')

# ---------------------------------------------------------------- p32 · Mapa de navegação
P32 = (SVG('<rect x="271" y="258" width="47" height="19" rx="5" fill="#fff" stroke="#6b3e92" stroke-width=".64"/>'
           '<text x="294.5" y="269.6" text-anchor="middle" font-size="5.31" fill="#1d1a22">Minhas tarefas</text>')
       + T(214.5, 249.7, 'menu lateral', 4.52, '#6f6878'))

# ---------------------------------------------------------------- p33 · Login e controle de acesso
P33 = (C(305.5, 428, '(tema escolhido)', 6.6, w=80)
       + SVG('<path d="M296,575 L258,626" fill="none" stroke="#6f6878" stroke-width=".66" marker-end="url(#s)"/>'
             '<rect x="160" y="627" width="180" height="27" rx="8" fill="#f4f2f7" stroke="#b9b2c4" stroke-width=".66"/>'
             '<text x="250" y="638.5" text-anchor="middle" font-size="6.6" fill="#1d1a22">Cards: minhas tarefas · próximos eventos</text>'
             '<text x="250" y="647" text-anchor="middle" font-size="6.6" fill="#1d1a22">· pontos de atenção</text>'
             '<path d="M235,654 C225,685 205,695 202.5,719.5" fill="none" stroke="#6f6878" stroke-width=".66"/>'))

# ---------------------------------------------------------------- p69 · Painel (ficha do protótipo)
P69 = (BLOCO(312, 159.4, 236, '<p style="margin:0;font-size:9.1pt;line-height:1.53;color:#1d1a22"><b>Minhas tarefas:</b> Três cartões: '
                               'Tarefas para hoje (com quantas já concluídas), Tarefas atrasadas (a mais antiga há N dias) e Na sua fila '
                               '(em aberto atribuídas à pessoa), com link para Minhas tarefas.</p>')
       + T(312, 362, 'Minhas tarefas, seletor de tema e Sair.', 9.1, lh=1.5)
       + T(626.5, 90.2, 'Minhas tarefas', 7.3, '#4b3a63')
       + BLOCO(575, 157.6, 200, '<p style="margin:0;font-size:9.1pt;line-height:1.53;color:#1d1a22">As tarefas vêm do módulo Tarefas do próprio Backstage.</p>')
       + f'<div class="t" style="left:562pt;top:242.4pt;font-size:7.7pt;color:#4b3a63;{MONO}">eventos, frases_do_dia, tarefas,</div>')

# ---------------------------------------------------------------- p117 · Telas publicadas
TELAS = [
    ('Login', 'index.html', '<span class="pub">Publicada</span> · só Google'),
    ('Painel', 'painel.html', '<span class="pub">Publicada</span> · minhas tarefas'),
    ('Eventos', 'eventos.html', '<span class="pub">Publicada</span>'),
    ('Novo evento · Editar evento', 'novo-evento.html · editar-evento.html', '<span class="pub">Publicadas</span>'),
    ('Evento · Visão geral', 'evento.html', '<span class="pub">Publicada</span>'),
    ('Evento · Pontos de atenção', 'pontos.html', '<span class="pub">Publicada</span>'),
    ('Evento · Planilha de trabalho', 'planilha.html', '<span class="pub">Publicada</span> · Conferência e Sheets em breve'),
    ('Adicionar itens do catálogo · Novo item', 'adicionar-itens.html', '<span class="pub">Publicada</span>'),
    ('Detalhe do item', 'item.html', '<span class="pub">Publicada</span> · contrato e anexos'),
    ('10 memórias de cálculo', 'memoria.html?tipo=', '<span class="pub">Publicadas</span>'),
    ('Evento · Cronograma', 'cronograma.html', '<span class="pub">Publicada</span>'),
    ('Evento · Documentação', 'documentacao.html', '<span class="pub">Publicada</span> · com anexos'),
    ('Evento · Artístico', 'artistico.html', '<span class="pub">Publicada</span> · atrações, custos, hospedagem, transporte, Lineup'),
    ('Minhas tarefas', 'tarefas.html', '<span class="pub">Publicada</span> · nova'),
    ('Controle de tarefas · Desempenho', 'controle-tarefas.html · desempenho.html', '<span class="pub">Publicadas</span> · novas, gestor e planejamento'),
    ('Cadastros · Catálogo de itens', 'cadastros.html', '<span class="par">Parcial</span> · demais abas em breve'),
    ('Histórico', 'historico.html', '<span class="pub">Publicada</span> · só planejamento'),
    ('Novos usuários', 'novos-usuarios.html', '<span class="pub">Publicada</span> · nova, só planejamento'),
    ('Conferência em campo', '—', 'Desenhada, não publicada'),
    ('Estoque', '—', 'Desenhada (“em breve” no menu)'),
    ('Evento · Pagamentos', '—', 'Desabilitada (sistema atual da EXP)'),
    ('Mapa do banco', '—', 'Só no protótipo'),
]
P117 = BLOCO(43, 59, 509,
             '<h1>Telas publicadas <i class="novo">v0.5</i></h1>'
             '<p class="lead">Situação de cada tela em 09/12/2026. As fichas das páginas anteriores (protótipo) continuam valendo como '
             'especificação; as próximas páginas mostram telas reais com dados de exemplo (capturas de 30/11/2026).</p>'
             + tabela([('Tela', '36%'), ('Arquivo', '30%'), ('Situação', '34%')], TELAS, 'menor'))

# ---------------------------------------------------------------- p118 · Painel publicado
P118 = (T(612, 238.1, 'Sem pagamentos (fora do MVP). Estoque aparece', 8.4, '#4a4352') + T(612, 250.1, '“em breve”.', 8.4, '#4a4352')
        + T(612, 297.3, 'Histórico — só planejamento) · Tema ·', 8.4, '#4a4352'))

# ---------------------------------------------------------------- p127 · Telas ainda não desenhadas
P127 = BLOCO(43, 99, 509,
             '<p class="lead">Atualizado em 09/12/2026.</p>'
             + tabela([('Tela', '30%'), ('O que terá', '70%')], [
                 ('<b>Cadastros · Fornecedores, Hotéis, Usuários</b>', 'Abas que faltam em Cadastros (o Catálogo já está pronto). Usuários: papel, ativo/inativo.'),
                 ('<b>Administração da empresa</b>', 'Cadastros, usuários, parâmetros e histórico num lugar só. Só gestor e planejamento.'),
                 ('<b>Configuração do dimensionamento</b>', 'Quantas pessoas por baia, banheiro, segurança e metro de bar (hoje só no banco).'),
                 ('<b>Mão de obra</b>', 'Staff fora do cronograma de estruturas.'),
                 ('<b>Relatório do evento</b>', 'Contratos anexados, fotos da conferência, tarefas concluídas e resumos de cronograma, financeiro e mão de obra.'),
                 ('<b>Versão celular</b>', 'Uso principal será no celular; hoje o layout é desktop primeiro.'),
             ]))

# ---------------------------------------------------------------- p128 · Pendências (item 14)
P128 = T(174, 549, 'Cadastros (fornecedores, hotéis, usuários), Administração da empresa, Configurações, Mão de obra, Relatório do evento, versão celular.', 8.3, w=282)

CAPA = '''<div class="capa ab" style="left:45pt;top:372pt;font-size:11pt;line-height:1.45">
Documentação do sistema de controle de eventos · versão 0.5<br>banco, protótipo e sistema publicado</div>
<div class="capa ab" style="left:45pt;top:748pt;font-size:8pt;line-height:1.7">
26 de novembro de 2026 · atualizada em 9 de dezembro de 2026<br>Sistema: backstage.thiago-2dd.workers.dev · Protótipo: claude.ai/artifact/C4QrBgZ2pkFH6iL799svZx<br>
Banco: PostgreSQL / Supabase · schema v0.3 + 27 migrations</div>'''

# ---------------------------------------------------------------- o que apagar: (página, retângulos ou textos, desenhos?, fundo)
BR = (1, 1, 1)
APAGAR = [
    (6, [(40, 170, 560, 805)], True, BR),
    (7, [(40, 600, 560, 725)], True, BR),
    (8, [(30, 95, 812, 560)], True, BR),
    (9, [(40, 174, 560, 540)], True, BR),
    (10, [(440, 184, 520, 212)], True, BR),
    (10, [(226, 175, 334, 201.5)], False, None),
    (11, [(526, 245, 650, 282)], True, BR),
    (11, [(37, 70, 430, 83), (386, 243.5, 477, 250), (376, 317.5, 486, 324), (383, 280.5, 480, 287)], False, None),
    (16, [(266, 153, 470, 191), (78, 212, 190, 225), (190, 212, 265, 225), (266, 212, 470, 252), (472, 212, 562, 240),
          (78, 258, 190, 283), (190, 258, 265, 270), (266, 258, 470, 300), (472, 258, 562, 270),
          (78, 304, 190, 329), (266, 304, 470, 345)], False, None),
    (19, [(264, 310, 470, 321), (264, 328, 470, 340)], False, None),
    (22, [(36, 70, 620, 83), (607, 316, 760, 336)], False, None),
    (31, [(190, 177, 505, 188)], False, None),
    (32, [(269, 255, 321, 280)], False, BR),
    (32, ['Abrir no Asana'], False, None),
    (33, [(140, 580, 300, 718), (300, 620, 460, 718), (246, 723, 250, 728)], True, BR),
    (33, [(278, 429.6, 334, 437)], False, None),
    (56, [(176, 609, 300, 620)], False, None),
    (62, [(39, 111, 200, 122), (633, 112, 760, 122)], False, None),
    (69, [(308, 159, 556, 229), (308, 361, 556, 374), (622, 89, 684, 100), (572, 158, 790, 184), (560, 242, 790, 253)], False, None),
    (117, [(40, 59, 560, 760)], True, BR),
    (118, [(610, 237, 800, 260), (610, 296, 800, 308)], False, None),
    (118, [(46, 382, 120, 397)], False, (13 / 255, 11 / 255, 15 / 255)),
    (127, [(40, 99, 560, 420)], True, BR),
    (128, [(172, 547, 460, 572)], False, None),
]
SOBREPOR = {6: P6, 7: P7, 8: P8, 9: P9, 10: P10, 11: P11, 16: P16, 19: P19, 22: P22, 31: P31, 32: P32, 33: P33, 56: P56, 62: P62,
            69: P69, 117: P117, 118: P118, 127: P127, 128: P128}
RENOMEAR = {}
ALTERADAS = {6, 7, 8, 9, 10, 11, 16, 69, 117, 127, 128}

# ---------------------------------------------------------------- páginas novas
NOV = [
    ('Tarefas (no lugar do Asana)', 'Tarefas automáticas Negociar → Aprovar → Contratar → Pagamento ligadas à situação de cada item, mais tarefas manuais. '
     'Minhas tarefas, aba Tarefas do evento, painel lateral, Controle de tarefas e Desempenho. O Asana não será usado.'),
    ('Artístico publicado', 'Atrações, custos do artista (6 itens na planilha, editados só ali), hospedagem com hotel do cadastro, roomlist estilo Excel, '
     'transporte por trecho e Lineup (shows e passagens de som).'),
    ('Anexos', 'Contrato, orçamento, fotos e outros no Detalhe do item e na Documentação; “Contrato anexado” na planilha; arquivos privados por evento (até 25 MB).'),
    ('Novos usuários', 'Pedidos de acesso aceitos com papel, recusados ou revogados na própria tela; último acesso de cada pessoa. Só planejamento.'),
    ('Planilha', 'Colunas Alterado e Última atualização, filtro por nome, seleção de linhas com soma, ⧉ Duplicar e categorias que recolhem.'),
    ('Evento com horário', 'Início e término do evento, inclusive quando passa da meia-noite (22:00 às 08:00).'),
    ('Temas', 'Sete temas: Roxo (dark e light), Palmeiras, Flamengo, Corinthians, Timeline e Cruzeiro, com prévia no seletor.'),
    ('Botão +', 'Atalho flutuante em todas as telas internas (Criar tarefa).'),
]
NOVIDADES = ('<div class="k">Novidades da v0.5</div><h1>O que mudou desde a v0.4</h1>'
             '<p class="lead">Entre 30/11 e 09/12/2026 o Backstage ganhou o módulo de Tarefas, que substitui o Asana no processo interno da EXP, '
             'o Artístico publicado e os anexos. As páginas marcadas <i class="novo">v0.5</i> no sumário foram atualizadas; as demais seguem como na v0.4.</p>'
             '<div class="kpis">'
             + ''.join(f'<div class="kpi"><b>{n}</b><span>{t}</span></div>' for n, t in [
                 ('20', 'telas publicadas no site'), ('27', 'migrations aplicadas (eram 13)'), ('48', 'tabelas e 7 visões'), ('7', 'temas, escuros e claros'),
                 ('4', 'etapas automáticas de tarefa por item'), ('6', 'custos por atração no Artístico'), ('8', 'papéis (+ produtor de logística)'), ('25 MB', 'por anexo, arquivos privados por evento')])
             + '</div><h2>As principais mudanças</h2>'
             + tabela([('Mudança', '26%'), ('O que é', '74%')], [(f'<b>{a}</b>', b) for a, b in NOV])
             + '<h2>Asana</h2><p>O Asana saiu do sistema: não há mais conexão de conta, token nem função no servidor. '
               'Os casos de uso UC03 e UC04 passaram a ser “Criar e concluir tarefas” e “Consultar minhas tarefas”, do módulo próprio.</p>')

CHK = [
    ('Contrato só quando o evento exigir', 'Definir no evento se ele precisa de contratos; a planilha só cobra contrato (itens acima de R$ 2.000) de acordo com essa informação.'),
    ('Terminar os cadastros', 'Fornecedores, hotéis e usuários.'),
    ('Conferência em campo', 'Contratado × recebido em cada fase, com fotos.'),
    ('Estoque', '<ul><li>UC35 Consultar estoque</li><li>UC36 Registrar movimento de estoque</li><li>UC37 Cadastrar material do estoque</li></ul>'),
    ('Controle de mão de obra', 'Staff fora do cronograma de estruturas.'),
    ('Configuração do dimensionamento', 'Tela para definir as quantidades por público (baias, banheiros, seguranças, bar).'),
    ('Versão para celular', 'Visualização responsiva para smartphones.'),
    ('Exportar e importar planilhas de trabalho', 'No formato da planilha de trabalho molde v3.'),
    ('UC28 Adicionar atividade avulsa', 'No cronograma.'),
    ('Administração da empresa', 'Cadastros, usuários, parâmetros e histórico: só gestor e planejamento.'),
    ('Aba Relatório do evento', '<ul><li>Contratos anexados</li><li>Fotos tiradas na conferência em campo</li>'
     '<li>Tarefas concluídas por data, por produtor e por fornecedor</li><li>Resumo do cronograma</li><li>Resumo financeiro</li>'
     '<li>Resumo de mão de obra</li></ul>'),
]
CHECKLIST = ('<div class="k">9 · O que falta desenvolver</div><h1>O que falta desenvolver <i class="novo">v0.5</i></h1>'
             '<p class="lead">Checklist em 09/12/2026. A ordem de execução é combinada com o Della; itens que dependem de decisão começam por uma proposta.</p>'
             '<ul class="chk">' + ''.join(f'<li><b>{a}</b><span>{b}</span></li>' for a, b in CHK) + '</ul>'
             '<p class="nota">Já decidido: tarefas no módulo próprio do Backstage; Pagamentos continuam no sistema atual da EXP.</p>')

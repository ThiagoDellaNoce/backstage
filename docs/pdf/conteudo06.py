# Conteúdo da v0.6: capa, novidades, páginas novas (tela Bugs e Vigias no Claude) e o checklist atualizado.
from conteudo05 import tabela, CSS_EXTRA as CSS05

CSS_EXTRA = CSS05 + '''
.fluxo { width: 100%; height: auto; display: block; margin: 6pt 0 10pt; }
.chk > li.feito::before { background: #6b3e92; }
.chk > li.feito::after { content: "✓"; position: absolute; left: 3.6pt; top: 5.4pt; color: #fff; font-size: 7.5pt; font-weight: 700; }
.chk > li.feito b { color: #6f6878; text-decoration: line-through; }
.aviso { border: .7pt solid #ddd6e5; border-left: 3pt solid #f1613a; border-radius: 4pt; padding: 7pt 9pt; font-size: 8.6pt; line-height: 1.5; margin: 8pt 0; }
'''

CAPA = '''<div class="capa ab" style="left:45pt;top:372pt;font-size:11pt;line-height:1.45">
Documentação do sistema de controle de eventos · versão 0.6<br>banco, protótipo e sistema publicado</div>
<div class="capa ab" style="left:45pt;top:748pt;font-size:8pt;line-height:1.7">
26 de novembro de 2026 · atualizada em 19 de dezembro de 2026<br>Sistema: backstage.thiago-2dd.workers.dev · Wireframes: claude.ai/artifact/9oywfGA3ccdMiKqTzZbiaB<br>
Banco: PostgreSQL / Supabase · schema v0.3 + 33 migrations</div>'''

NOV = [
    ('Vigia de logins', 'Tarefa agendada no Claude, de hora em hora: avisa o Della por notificação no app do Claude quando alguém entra no Backstage. '
     'Gatilho em <code>auth.sessions</code> grava cada login em <code>login_eventos</code> (migration 32) e nunca impede o login.'),
    ('Vigia de bugs', 'Tarefa agendada no Claude, de hora em hora: lê os logs do Supabase (banco, funções e login), registra os erros do servidor '
     'e avisa os bugs novos no app do Claude, com o link da tela Bugs.'),
    ('Captura de erros no app', '<code>js/captura-bugs.js</code>, em todas as telas: erros de JavaScript, promessas rejeitadas, <code>console.error</code> '
     'e falhas do Supabase viram bugs agrupados (migration 33). Regras do banco avisadas na tela, sessão vencida e rede caída não contam.'),
    ('Tela Bugs', 'Controle geral → Bugs (só planejamento): indicadores, filtros, detalhes técnicos e Resolvido / Ignorar / Reabrir com nota. '
     'Bug resolvido que volta aparece como “Reapareceu”.'),
    ('Menu Controle geral', 'Histórico, Novos usuários e Bugs, só para o planejamento, com o número de pendências em cada item.'),
    ('Estoque, frete e celular', 'Entregues em 11/12/2026, depois do PDF anterior: estoque com depósitos e livro de movimentos, '
     'Lista de frete do evento com imagem para celular e folha A4, tarefa automática do frete e o sistema inteiro no celular.'),
    ('Wireframes sincronizados', 'O canvas de wireframes ganhou o menu e as abas atuais em todas as telas, o Painel refeito e 11 telas novas '
     '(tarefas, pontos de atenção, novo/editar evento, Lineup, sugestões, histórico, novos usuários e bugs).'),
]
NOVIDADES = ('<div class="k">Novidades da v0.6</div><h1>O que mudou desde a v0.5</h1>'
             '<p class="lead">De 10 a 19/12/2026 o Backstage ganhou o estoque, a lista de frete, a versão para celular e, agora, dois agentes '
             'que avisam o Della direto no app do Claude: um para cada login e outro para cada bug. As páginas marcadas '
             '<i class="novo">v0.6</i> no sumário são novas; as demais seguem como na v0.5.</p>'
             '<div class="kpis">'
             + ''.join(f'<div class="kpi"><b>{n}</b><span>{t}</span></div>' for n, t in [
                 ('33', 'migrations (eram 27)'), ('2', 'agentes no Claude: logins e bugs'), ('1 h', 'entre uma olhada e outra de cada agente'), ('4', 'origens de bug: app, banco, função, login'),
                 ('3', 'telas no Controle geral'), ('38', 'testes de JavaScript passando'), ('46', 'telas no canvas de wireframes'), ('390 px', 'toda tela conferida no celular')])
             + '</div><h2>As principais mudanças</h2>'
             + tabela([('Mudança', '26%'), ('O que é', '74%')], [(f'<b>{a}</b>', b) for a, b in NOV])
             + '<div class="aviso"><b>Ainda não publicado.</b> As migrations 32 e 33 já estão no Supabase e o código está na branch <code>main</code> '
               '(commit 5e5f79c). A tela Bugs e a captura de erros do app entram no ar quando a <code>main</code> for levada para a <code>deploy</code>; '
               'até lá, só os erros do servidor são registrados.</div>')

TELA_BUGS = '''<div class="k">7 · Telas · versão publicada</div>
<h1 class="p">7.39 Controle geral · Bugs <span class="novo">v0.6</span></h1>
<p class="sub">Menu lateral → Controle geral → Bugs (só o papel planejamento) · <code>app/bugs.html</code></p>
<div class="tela"><div class="cap"><img src="shots06/bugs.png"></div><div class="ficha">
<h3>Tela nova</h3><ul>
<li>Indicadores: abertos (quantos reapareceram), novos hoje, ocorrências em 7 dias, resolvidos em 30 dias.</li>
<li>Filtros: Abertos · Resolvidos · Ignorados · Todos, busca e origem (App, Banco, Função, Login).</li>
<li>Cartão: origem, situação, Novo, Reapareceu, nº de vezes, tela, último e primeiro, quem pegou o erro e detalhes técnicos.</li>
<li>Resolvido / Ignorar / Reabrir com nota opcional; o selo do menu mostra os abertos.</li></ul>
<h3>Regras</h3><ul>
<li>Mesmo erro na mesma tela = uma linha, somando as vezes.</li>
<li>Resolvido que volta abre linha nova “Reapareceu” e gera aviso; ignorado conta sem avisar.</li>
<li>No máximo 30 bugs novos por pessoa em 10 min.</li></ul>
<h3>Dados</h3><ul>
<li><code>bugs</code> (migration 33), gravada só por <code>fn_registrar_bug</code>; situação por <code>fn_bug_status</code>.</li></ul>
</div></div>'''

MONO = 'font-family:DejaVu Sans Mono,Consolas,monospace'
def caixa(x, y, w, h, titulo, linhas, cor='#6b3e92', fundo='#ffffff'):
    t = ''.join(f'<text x="{x + 10}" y="{y + 34 + i * 13}" font-size="9" fill="#4a4352">{l}</text>' for i, l in enumerate(linhas))
    return (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="7" fill="{fundo}" stroke="{cor}" stroke-width="1.3"/>'
            f'<text x="{x + 10}" y="{y + 18}" font-size="10.5" font-weight="700" fill="#2c1840">{titulo}</text>' + t)
def seta(x1, y1, x2, y2, rot=''):
    mx, my = (x1 + x2) / 2, (y1 + y2) / 2 - 5
    return (f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="#8d8698" stroke-width="1.2" marker-end="url(#ponta)"/>'
            + (f'<text x="{mx}" y="{my}" font-size="8.2" fill="#6f6878" text-anchor="middle">{rot}</text>' if rot else ''))

FLUXO = ('<svg class="fluxo" viewBox="0 0 930 290" xmlns="http://www.w3.org/2000/svg" font-family="Inter, sans-serif">'
         '<defs><marker id="ponta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#8d8698"/></marker></defs>'
         + caixa(10, 10, 200, 70, 'Navegador (todas as telas)', ['js/captura-bugs.js', 'erros de JS e falhas do Supabase'])
         + caixa(290, 10, 190, 70, 'bugs', ['agrupados por assinatura', 'avisado_em = já avisado'], fundo='#f6f2fa')
         + caixa(560, 10, 190, 80, 'Vigia de bugs', ['tarefa agendada no Claude', 'de hora em hora', 'registra e avisa'], cor='#f1613a')
         + caixa(290, 115, 190, 60, 'Logs do Supabase', ['banco, funções e login'])
         + caixa(10, 205, 200, 70, 'Login com o Google', ['nova sessão em auth.sessions', 'gatilho trg_login_registrado'])
         + caixa(290, 205, 190, 70, 'login_eventos', ['um por login', 'avisado_em = já avisado'], fundo='#f6f2fa')
         + caixa(560, 195, 190, 80, 'Vigia de logins', ['tarefa agendada no Claude', 'de hora em hora', 'avisa cada login'], cor='#f1613a')
         + caixa(800, 105, 120, 80, 'App do Claude', ['notificação no', 'celular do Della'], cor='#1d877a')
         + seta(210, 45, 288, 45, 'fn_registrar_bug') + seta(558, 50, 482, 50, 'registra e marca')
         + seta(480, 140, 558, 80, 'lê a hora anterior') + seta(210, 240, 288, 240, 'gatilho') + seta(480, 240, 558, 240, 'lê e marca')
         + seta(750, 55, 798, 120, '') + seta(750, 225, 798, 170, '')
         + '</svg>')

VIGIAS = ('<div class="k">Agentes</div><h1>7.40 Vigias no Claude <i class="novo">v0.6</i></h1>'
          '<p class="lead">Dois agentes que não ficam dentro do Backstage: são tarefas agendadas no Claude do Della, de hora em hora, '
          'que avisam por notificação no app do Claude. Eles só leem e marcam o que já avisaram; não mudam nada nos eventos e não corrigem bugs.</p>'
          + FLUXO
          + tabela([('Agente', '18%'), ('O que avisa', '44%'), ('De onde lê', '38%')], [
              ('<b>Vigia de logins</b>', '“🔐 Fulano entrou no Backstage — 19/12 14:32”, uma linha por login. Não avisa os logins do próprio Della; '
               'usuário sem cadastro ou fora de @exp.rec.br vem com ⚠️. Sem login novo, fica em silêncio.',
               '<code>login_eventos</code> (migration 32), preenchida pelo gatilho em <code>auth.sessions</code>.'),
              ('<b>Vigia de bugs</b>', '“🐞 App · mensagem — tela (7×)” e “♻️ Reapareceu: …”, no máximo 10 linhas, com o link da tela Bugs. '
               'Sem bug novo, fica em silêncio.',
               'Logs do Supabase da hora cheia anterior (registra os do servidor) e a tabela <code>bugs</code> (migration 33).'),
          ])
          + '<h2>Como mexer</h2><p>Horário, pausa e exclusão: no Claude, em Tarefas agendadas. A notificação só chega com as notificações do app do Claude '
            'ligadas no celular. Como desfazer no banco: <code>docs/agentes.md</code>, seção “Vigias no Claude”.</p>')

CHK = [
    ('Contrato só quando o evento exigir', 'Feito em 19/12/2026: “Exigir contratos?” no evento (padrão Não); a planilha só cobra contrato quando marcado.', True),
    ('Terminar os cadastros', 'Fornecedores e Hotéis feitos em 19/12/2026. Falta: Usuários.', False),
    ('Conferência em campo', 'Contratado × recebido em cada fase, com fotos.', False),
    ('Estoque', 'Feito em 11/12/2026: consultar, movimentar e cadastrar material (UC35–UC37) e a Lista de frete.', True),
    ('Controle de mão de obra', 'Staff fora do cronograma de estruturas.', False),
    ('Configuração do dimensionamento', 'Tela para definir as quantidades por público (baias, banheiros, seguranças, bar).', False),
    ('Versão para celular', 'Feito em 11/12/2026: o sistema inteiro no celular, com o mesmo código.', True),
    ('Importar planilhas de trabalho', 'Feito em 19/12/2026: Eventos → Importar planilha (.xlsx do molde v3) cria um evento novo com itens, memórias e cronograma.', True),
    ('Exportar a planilha de trabalho', 'No formato do molde v3.', False),
    ('UC28 Adicionar atividade avulsa', 'Feito em 19/12/2026: com responsável da equipe e tarefa de 2 dias.', True),
    ('Reorganizar o menu lateral', 'Feito em 19/12/2026: grupos Meu dia, Eventos, Empresa e Administração; itens com filhos recolhíveis.', True),
    ('Administração da empresa', 'Usuários, parâmetros e configurações: só gestor e planejamento (Histórico, Novos usuários e Bugs já estão no menu Administração).', False),
    ('Aba Relatório do evento', 'Beta feito em 19/12/2026 (valores, medidas físicas, cronograma, tarefas, artístico e a tela Relatórios com pacotes por período). '
     'Falta: contratos anexados, fotos da conferência e mão de obra.', False),
    ('Publicar a versão de 19/12', 'Levar a <code>main</code> para a <code>deploy</code>: entram os itens de 19/12 (Bugs, contratos, cadastros, importar, atividade, menu, relatórios).', False),
]
CHECKLIST = ('<div class="k">9 · O que falta desenvolver</div><h1>O que falta desenvolver <i class="novo">v0.6</i></h1>'
             '<p class="lead">Checklist atualizado em 19/12/2026 (a lista é a do Della, de 09/12). Itens riscados já foram entregues.</p>'
             '<ul class="chk">' + ''.join(f'<li{" class=feito" if f else ""}><b>{a}</b><span>{b}</span></li>' for a, b, f in CHK) + '</ul>'
             '<p class="nota">Já decidido: tarefas no módulo próprio do Backstage; Pagamentos continuam no sistema atual da EXP.</p>')

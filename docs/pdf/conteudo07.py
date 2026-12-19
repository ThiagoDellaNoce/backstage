# Conteúdo da v0.7 (19/12/2026): novidades, conferência sistema × documentação × wireframe, casos de uso, mapa de navegação,
# migrations, permissões, telas novas e a galeria das telas publicadas. As capturas (shots07/) usam dados de exemplo:
# nomes de evento, fornecedores, atrações e pessoas trocados e valores multiplicados por um fator fixo.
from conteudo05 import tabela
from conteudo06 import CSS_EXTRA as CSS06, caixa, seta

CSS_EXTRA = CSS06 + '''
.gal { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8pt 10pt; }
.gal figure { margin: 0; }
.gal img { width: 100%; display: block; border-radius: 3pt; border: .6pt solid #2b2633; }
.gal figcaption { font-size: 7.6pt; color: #4a4352; margin-top: 2.5pt; line-height: 1.3; }
.gal figcaption b { color: #2c1840; }
.cel { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10pt; }
.cel figure { margin: 0; } .cel img { width: 100%; display: block; border-radius: 8pt; border: .8pt solid #2b2633; }
.cel figcaption { font-size: 7.6pt; color: #4a4352; margin-top: 3pt; text-align: center; }
.duas { display: grid; grid-template-columns: 1fr 1fr; gap: 12pt; }
.cap2 { border-radius: 5pt; overflow: hidden; border: .6pt solid #2b2633; background: #121016; }
.cap2 img { width: 100%; display: block; }
.menu { display: grid; grid-template-columns: 210pt 1fr; gap: 18pt; }
.menu img { width: 100%; border-radius: 5pt; border: .6pt solid #2b2633; display: block; }
'''

CAPA = '''<div class="capa ab" style="left:45pt;top:372pt;font-size:11pt;line-height:1.45">
Documentação do sistema de controle de eventos · versão 0.7<br>banco, protótipo, wireframes e sistema publicado</div>
<div class="capa ab" style="left:45pt;top:748pt;font-size:8pt;line-height:1.7">
26 de novembro de 2026 · atualizada em 19 de dezembro de 2026 (conferência completa)<br>Sistema: backstage.thiago-2dd.workers.dev · Wireframes: claude.ai/artifact/9oywfGA3ccdMiKqTzZbiaB<br>
Banco: PostgreSQL / Supabase · schema v0.3 + 39 migrations</div>'''

V = '<i class="novo">v0.7</i>'

# ---------------------------------------------------------------- Novidades
NOV = [
    ('1 · Exigir contratos?', 'Caixa no Novo evento, Editar evento e Visão geral (padrão Não). Marcada, itens acima de R$ 2.000 pedem contrato na Planilha e no '
     'Detalhe do item. Só gestão e planejamento mudam (migration 34).'),
    ('2 · Fornecedores e Hotéis', 'Abas novas em Cadastros: várias categorias por fornecedor, PIX, dados bancários, desativar em vez de apagar, nome único. '
     'Nome igual ao digitado na planilha liga os itens sozinho. “+ Cadastrar fornecedor” no Detalhe do item (migration 35).'),
    ('6 · Importar planilha', 'Eventos → Importar planilha: lê o .xlsx da MOLDE v3 no navegador e cria um evento novo com itens, memórias, cronograma e setores, '
     'num assistente de 5 passos (migrations 36 e 37).'),
    ('7 · Atividade vira tarefa', 'No Cronograma, “+ Atividade” pede o responsável (só da equipe) e cria uma tarefa de 2 dias. Concluir marca a atividade; '
     'renomear muda a tarefa; apagar cancela (migration 38).'),
    ('8 · Menu em grupos', 'Meu dia · Eventos · Empresa · Administração, com o botão Atualizar ao lado da logo. Itens com filhos recolhem (abas do evento e Memórias de cálculo).'),
    ('9 · Relatório (beta)', 'Aba do evento e tela Relatórios: valores fechado ou estimado, custo por pessoa, medidas físicas das memórias, pacotes por item '
     'por período, eventos lado a lado. Só gestão e planejamento (migration 39).'),
    ('Conferência completa', 'As 34 telas abertas com os dados do banco e comparadas com a documentação e o wireframe; tudo o que estava para trás foi corrigido '
     '(página seguinte).'),
]
NOVIDADES = (f'<div class="k">Novidades da v0.7</div><h1>O que mudou desde a v0.6</h1>'
             '<p class="lead">No dia 19/12/2026 entraram seis itens da lista do Della e, no fim do dia, uma conferência de ponta a ponta: cada tela do '
             'sistema contra a documentação e o wireframe. As páginas marcadas ' + V + ' no sumário são novas; as demais seguem como na v0.6.</p>'
             '<div class="kpis">'
             + ''.join(f'<div class="kpi"><b>{n}</b><span>{t}</span></div>' for n, t in [
                 ('29', 'páginas no sistema (34 telas e abas fotografadas)'), ('39', 'migrations no Supabase (eram 33)'), ('47', 'casos de uso (eram 40)'),
                 ('59', 'tabelas, 12 visões e 20 listas fixas'), ('97', 'gatilhos e 67 funções no banco'), ('49', 'testes de JavaScript passando'),
                 ('50', 'telas no canvas de wireframes'), ('0', 'erros ao abrir as telas com os dados reais')])
             + '</div><h2>As principais mudanças</h2>'
             + tabela([('Mudança', '24%'), ('O que é', '76%')], [(f'<b>{a}</b>', b) for a, b in NOV])
             + '<div class="aviso"><b>Publicação.</b> Tudo está na branch <code>main</code>; as migrations 34 a 39 já estão no Supabase. '
               'O site (branch <code>deploy</code>) ainda está na versão de 11/12/2026 e recebe tudo isso quando o Della pedir para publicar.</div>')

# ---------------------------------------------------------------- Conferência
CONF = [
    ('Sistema', '34 telas e abas abertas no navegador (computador e 390 px) com os dados do banco, só lendo', '<span class="ok">Tudo abre, sem erro</span>', '—'),
    ('telas.md', 'Login com 2 temas; Painel do protótipo; Eventos sem “Importar planilha”; abas antigas na Visão geral', 'Desatualizado', 'Corrigido'),
    ('telas.md', '“Fornecedores em breve” no Detalhe do item, Mobília e Cadastros', 'Desatualizado', 'Corrigido'),
    ('telas.md', 'Pendência de setor em texto (Banheiros, Barricadas); parágrafos de memórias fora do lugar', 'Desatualizado', 'Corrigido'),
    ('telas.md', 'Sem seção: Novo evento, Sugestões, Tarefas do evento, Controle de tarefas, Desempenho', 'Faltava', 'Seções 3b e 33'),
    ('casos-de-uso.md', 'Sem Importar, Relatórios, Frete, Bugs, Novos usuários, Sugestões, Controle de tarefas', 'Faltava', 'UC41 a UC47'),
    ('casos-de-uso.md', 'UC07, UC14, UC16, UC17 e UC28 descreviam o protótipo', 'Desatualizado', 'Corrigido'),
    ('README', 'Lista de migrations parava na 28; testes antigos', 'Desatualizado', 'Corrigido (até a 39)'),
    ('pendencias.md', 'Pendências 8 e 14 com itens já feitos', 'Desatualizado', 'Corrigido'),
    ('PDF v0.6', 'Sem os itens de 19/12; mapa de navegação com o menu antigo; capturas de 30/11', 'Desatualizado', 'Esta v0.7'),
    ('Wireframe', 'Menu “Controle geral”; sem Importar, Relatório e Relatórios; sem Fornecedores/Hotéis reais, “Exigir contratos?” e responsável da atividade',
     'Desatualizado', 'Atualizado (50 telas)'),
    ('permissoes.md', 'Linhas de 19/12 já estavam lá', '<span class="ok">Em dia</span>', '—'),
]
CONFERENCIA = (f'<div class="k">Novidades da v0.7</div><h1>Conferência de 19/12/2026 {V}</h1>'
               '<p class="lead">Cada tela do sistema foi aberta num navegador com os dados do banco (só leitura, nada gravado) e comparada com a '
               'especificação (<code>docs/</code>), este PDF e o canvas de wireframes. O sistema estava certo; o que ficou para trás foi o papel.</p>'
               + tabela([('Onde', '15%'), ('O que estava', '49%'), ('Situação', '16%'), ('Agora', '20%')], CONF, 'menor')
               + '<h2>O que continua de propósito</h2><ul>'
               '<li>As páginas 7.2 a 7.27 mostram o <b>protótipo</b> de novembro (com restos de pagamento, Asana e o menu antigo). Ficam como registro; '
               'as telas como estão hoje estão na galeria 7.48 e nas páginas 7.41 a 7.47.</li>'
               '<li>“Conferência em campo”, “Exportar p/ Sheets” e “Pagamentos” aparecem desabilitados no sistema (em breve).</li>'
               '<li>O Mapa do banco é ferramenta do protótipo, não do sistema publicado.</li></ul>'
               '<div class="aviso"><b>Capturas com dados de exemplo.</b> As telas da v0.7 foram fotografadas com uma cópia dos dados do banco em que nomes '
               'de evento, fornecedores, atrações e pessoas foram trocados e os valores multiplicados por um fator fixo. As contas continuam coerentes.</div>')

# ---------------------------------------------------------------- Casos de uso
UCN = [
    ('UC41', 'Montar a lista de frete', 'Membro da equipe', 'Lista do que sai do estoque (e avulsos), em grupos; reserva o estoque; saída, retorno, imagem p/ celular e folha A4.'),
    ('UC42', 'Controlar as tarefas da equipe', 'Administrador', 'Todas as tarefas de todos os eventos e o desempenho por evento e por produtor.'),
    ('UC43', 'Decidir sugestões dos agentes', 'Membro da equipe, Vigia', 'O Vigia sugere; a pessoa aprova (vira ponto de atenção) ou recusa.'),
    ('UC44', 'Acompanhar bugs do sistema', 'Planejamento, Vigia de bugs', 'Erros do app e do servidor agrupados; resolvido, ignorar, reabrir; aviso no Claude.'),
    ('UC45', 'Importar planilha de planejamento', 'Administrador', 'Cria um evento novo a partir do .xlsx da MOLDE v3. «include» UC10.'),
    ('UC46', 'Ver relatório do evento', 'Administrador', 'Valores, custo por pessoa, categorias, medidas, fornecedores, cronograma, tarefas e artístico.'),
    ('UC47', 'Comparar eventos e montar pacotes', 'Administrador', 'Medidas e itens somados por período, preço médio/mín./máx., eventos lado a lado. «include» UC46.'),
]
UCA = [
    ('UC07', 'Listar e filtrar eventos', 'Filtros Próximos e recentes / Este mês / Passados; gestão e planejamento criam e importam daqui.'),
    ('UC14', 'Gerenciar fornecedores', 'Feito: categorias várias, PIX, dados bancários, desativar; liga os itens da planilha pelo nome.'),
    ('UC16', 'Gerenciar hotéis', 'Feito: cadastro completo, desativar; hotel novo também pelo Artístico (gestão/planejamento).'),
    ('UC17', 'Gerenciar usuários e papéis', 'Pela tela Novos usuários (planejamento): aceitar, recusar, revogar, trocar papel. A aba Cadastros · Usuários segue a desenhar.'),
    ('UC28', 'Adicionar atividade avulsa', 'Pede o responsável e cria uma tarefa de 2 dias, ligada à atividade.'),
]
CASOS = (f'<div class="k">2 · Diagrama de casos de uso</div><h1 class="p">2.10 Casos de uso novos e alterados {V}</h1>'
         '<p class="sub">Atores novos: os agentes (Vigia, Vigia de logins e Vigia de bugs). Lista completa em <code>docs/casos-de-uso.md</code>.</p>'
         '<h2>Novos</h2>' + tabela([('ID', '8%'), ('Caso de uso', '27%'), ('Atores', '20%'), ('Descrição', '45%')], [(f'<b>{a}</b>', b, c, d) for a, b, c, d in UCN], 'menor')
         + '<h2>Alterados</h2>' + tabela([('ID', '8%'), ('Caso de uso', '27%'), ('O que mudou', '65%')], [(f'<b>{a}</b>', b, c) for a, b, c in UCA], 'menor'))

# ---------------------------------------------------------------- Mapa de navegação (menu de 19/12)
def grupo(x, y, w, titulo, itens, cor='#6b3e92', fundo='#ffffff'):
    h = 30 + len(itens) * 14
    return caixa(x, y, w, h, titulo, itens, cor, fundo), h
partes = []
def g(x, y, w, t, it, **k):
    s, h = grupo(x, y, w, t, it, **k); partes.append(s); return h
g(10, 10, 205, 'Meu dia', ['Painel · Vigia · Minhas tarefas', 'Sugestões dos agentes', 'Botão + (Criar tarefa) em todas'])
g(10, 100, 205, 'Empresa', ['Estoque · item · depósitos', 'movimentos · necessidades', 'Cadastros · Catálogo de itens', 'Fornecedores · Hotéis', 'Usuários (em breve)'])
g(10, 218, 205, 'Administração (planejamento)', ['Novos usuários', 'Histórico', 'Bugs'], cor='#f1613a')
g(245, 10, 205, 'Eventos', ['Lista de eventos', '+ Novo evento (assistente)', 'Importar planilha (5 passos)', 'Editar evento'])
g(245, 100, 205, 'Gestão e planejamento', ['Controle de tarefas', 'Desempenho', 'Relatórios (beta)'], cor='#f1613a')
partes.append(seta(450, 40, 492, 40, ''))
g(495, 10, 425, 'Dentro do evento (abas; submenu lateral recolhível)', [
    'Visão geral · Pontos de atenção · Tarefas',
    'Planilha de trabalho → Adicionar itens · Detalhe do item · 10 Memórias de cálculo',
    'Cronograma (+ Estrutura, + Atividade → tarefa) · Artístico (Atrações | Lineup)',
    'Documentação · Lista de frete (imagem p/ celular, folha A4)',
    'Relatório (beta) — só gestão e planejamento',
    'Pagamentos — desabilitada (sistema atual da EXP)'], fundo='#f6f2fa')
g(495, 150, 425, 'Sempre à mão', ['Atualizar ao lado da logo · Tema (7) · Sair', 'Celular: topo com ☰, menu em gaveta e barra de baixo',
                                  'Painel · Eventos · Tarefas · Sugestões · Menu'])
MAPA_SVG = ('<svg class="fluxo" viewBox="0 0 930 300" xmlns="http://www.w3.org/2000/svg" font-family="Inter, sans-serif">'
            '<defs><marker id="ponta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#8d8698"/></marker></defs>'
            + ''.join(partes) + '</svg>')
MAPA = (f'<div class="k">4 · Fluxogramas</div><h1 class="p">4.10 Mapa de navegação (menu de 19/12/2026) {V}</h1>'
        '<p class="sub">Substitui o mapa 4.1. Laranja = só para alguns papéis. O que aparece depende do papel e, dentro do evento, do checklist de telas.</p>'
        + MAPA_SVG
        + '<h2>Quem vê o quê</h2>'
        + tabela([('Papel', '18%'), ('No menu', '42%'), ('Dentro do evento', '40%')], [
            ('<b>Planejamento</b>', 'Tudo, inclusive Administração (Novos usuários, Histórico, Bugs)', 'Todos os eventos e todas as abas ligadas, com Relatório (beta)'),
            ('<b>Gestor</b>', 'Tudo, menos Administração', 'Todos os eventos e todas as abas ligadas, com Relatório (beta)'),
            ('<b>Membros</b> (arquiteto, produtores, freelance)', 'Meu dia, Eventos, Estoque (consulta e registra movimentos) e Cadastros (só leitura); sem Controle de tarefas e Relatórios',
             'Só os eventos em que está na equipe; sem Relatório (beta)')], 'menor'))

# ---------------------------------------------------------------- Migrations 32–39
MIG = [
    ('32', '20261219000000_login_eventos', 'Logins em <code>login_eventos</code> (gatilho em <code>auth.sessions</code>; nunca impede o login).'),
    ('33', '20261219010000_bugs', 'Tabela <code>bugs</code>, <code>fn_registrar_bug</code>, <code>fn_bug_status</code>.'),
    ('34', '20261219020000_exige_contratos', '<code>eventos.exige_contratos</code> (padrão Não) e trava: só gestão e planejamento mudam.'),
    ('35', '20261219030000_cadastros_fornecedores_hoteis', 'Fornecedores com várias categorias (<code>fornecedor_categorias</code>), PIX, e-mail, cidade, '
     '<code>ativo</code>; hotéis com <code>ativo</code>; nomes únicos.'),
    ('36', '20261219040000_importar_planilha', '<code>fn_importar_planilha</code> (uma transação) e <code>backstage.sem_tarefas</code>.'),
    ('37', '20261219050000_importar_planilha_banheiro', 'Preço dos banheiros na importação.'),
    ('38', '20261219060000_atividade_tarefa', '<code>tarefas.cronograma_linha_id</code>, <code>fn_atividade_tarefa</code>, <code>fn_atividade_responsavel</code>, '
     'gatilho <code>trg_atividade_sync</code>.'),
    ('39', '20261219070000_relatorio_medidas', 'Visão <code>v_relatorio_medidas</code> (só gestão e planejamento).'),
]
MIGRATIONS = (f'<div class="k">5 · Relações do banco de dados</div><h1 class="p">5.17 Migrations 32 a 39 {V}</h1>'
              '<p class="sub">Todas aplicadas no Supabase pelo conector em 19/12/2026. Nenhuma migration antiga foi editada.</p>'
              + tabela([('Nº', '6%'), ('Arquivo', '38%'), ('O que faz', '56%')], [(f'<b>{a}</b>', f'<code>{b}.sql</code>', c) for a, b, c in MIG], 'menor')
              + '<h2>O banco hoje</h2><div class="kpis">'
              + ''.join(f'<div class="kpi"><b>{n}</b><span>{t}</span></div>' for n, t in [('59', 'tabelas'), ('12', 'visões'), ('20', 'listas fixas (enums)'), ('97', 'gatilhos')])
              + '</div>')

# ---------------------------------------------------------------- Permissões
PER = [
    ('Importar planilha', 'Total', 'Total', 'Não', '<code>fn_importar_planilha</code> confere'),
    ('Relatório do evento e Relatórios (beta)', 'Total', 'Total', 'Não', '<code>v_relatorio_medidas</code> e a tela'),
    ('Mudar “Exigir contratos?”', 'Total', 'Total', 'Não', 'gatilho em <code>eventos</code>'),
    ('Fornecedores e hotéis: cadastrar, editar, desativar', 'Total', 'Total', 'Ler', 'ninguém apaga'),
    ('Atividade avulsa → tarefa (criar, trocar responsável)', 'Total', 'Total', 'Equipe', 'responsável só da equipe'),
    ('Ver e decidir os bugs', 'Não', 'Total', 'Não', 'registrar é automático para todos'),
    ('Ver os logins', 'Não', 'Ler', 'Não', 'usado pelo Vigia de logins'),
]
PERMISSOES = (f'<div class="k">6 · Permissões por tipo de usuário</div><h1 class="p">6.4 Permissões que mudaram na v0.7 {V}</h1>'
              '<p class="sub">Membro = arquiteto, produtores e freelance (nos eventos em que está na equipe). Matriz completa em <code>docs/permissoes.md</code>.</p>'
              + tabela([('Ação', '40%'), ('Gestor', '10%'), ('Planejamento', '13%'), ('Membro', '10%'), ('Observação', '27%')], PER, 'menor')
              + '<div class="aviso"><b>Ainda em aberto (pendência 9).</b> Membros gerenciam a equipe e apagam itens; qualquer usuário registra movimentos '
                'de estoque; papéis não-admin têm as mesmas permissões. Nada disso mudou em 19/12.</div>')

# ---------------------------------------------------------------- Telas novas (paisagem)
def tela(num, titulo, sub, img, blocos):
    ficha = ''.join(f'<h3>{t}</h3><ul>' + ''.join(f'<li>{l}</li>' for l in ls) + '</ul>' for t, ls in blocos)
    return (f'<div class="k">7 · Telas · versão publicada</div><h1 class="p">{num} {titulo} {V}</h1><p class="sub">{sub}</p>'
            f'<div class="tela"><div class="cap"><img src="shots07/{img}.jpg"></div><div class="ficha">{ficha}</div></div>')

TELAS = [
    ('7.41', 'Menu lateral em grupos', None, None, None),
    tela('7.42', 'Eventos · Importar planilha', 'Eventos → Importar planilha (gestão e planejamento) · <code>app/importar.html</code> · migrations 36 e 37', 'importar-3', [
        ('Assistente em 5 passos', ['Arquivo (o .xlsx é lido no navegador) · Dados do evento · Itens · Telas e equipe · Resumo e Importar.',
                                    'Abas e colunas achadas pelo título, sem diferenciar acento e ordem.']),
        ('Passo 3 · Itens', ['Itens a criar, fora do catálogo (criar, ligar ou ignorar), linhas puladas, valor na planilha.',
                             'Memórias juntadas: as linhas que puxam o total da aba viram um item só.', 'Situação pela coluna Status; responsáveis sem usuário.']),
        ('Regras', ['Sempre cria um evento novo; tudo numa transação.', 'Tarefas automáticas só se marcado.', 'Cronograma: número ou célula pintada = dia marcado.'])]),
    tela('7.43', 'Evento · Relatório (beta)', 'Aba do evento, só gestão e planejamento · <code>app/relatorio.html?id=</code> · migration 39', 'relatorio', [
        ('Topo', ['Fechado | Estimado (fechado = aprovado, contratado, pagamento solicitado e concluído).',
                  'Valor estimado, orçado, fechado e custo por pessoa.']),
        ('Blocos', ['Valor por categoria e os 10 itens mais caros.', 'Medidas físicas das memórias (m² de piso, tendas, gradil, banheiros, LED…).',
                    'Fornecedores, cronograma, tarefas e artístico.']),
        ('Botões', ['Comparar com outros eventos (abre Relatórios) e Imprimir.'])]),
    tela('7.44', 'Relatórios (beta)', 'Menu Eventos → Relatórios (beta), só gestão e planejamento · <code>app/relatorios.html</code>', 'relatorios', [
        ('Filtros', ['Ano, período (mês, bimestre, trimestre, semestre, ano), Fechado | Estimado e quais eventos entram.']),
        ('Blocos', ['Medidas físicas por período.', 'Pacotes por item: quantidade, qtd × diárias, valor, preço médio, mínimo e máximo, eventos e fornecedores.',
                    'Eventos lado a lado.']),
        ('Para quê', ['Fechar pacotes de serviço do ano seguinte com o que foi contratado em cada período.', 'Copiar p/ Excel em cada tabela.'])]),
    tela('7.45', 'Cadastros · Fornecedores e Hotéis', 'Empresa → Cadastros · <code>app/cadastros.html?aba=fornecedores</code> / <code>?aba=hoteis</code> · migration 35', 'cad-fornecedores', [
        ('Fornecedores', ['Busca, Ativos / Desativados / Todos, chips das categorias.', 'Categorias (várias), contato, CNPJ/CPF, PIX e onde é usado.',
                          'Janela com dados bancários e observações.']),
        ('Hotéis', ['Nome, cidade, endereço, contato e observações; aparecem na hospedagem do Artístico.']),
        ('Regras', ['Ninguém apaga: desativa e reativa.', 'Nome igual ao da planilha liga os itens sozinho.', 'Só gestão e planejamento editam; todos veem.'])]),
    tela('7.46', 'Cronograma · atividade vira tarefa', 'Aba Cronograma → “+ Atividade” · migration 38', 'cronograma-atividade', [
        ('Nova atividade avulsa', ['Atividade, setor e responsável (só quem está na equipe).', 'Vira uma tarefa manual com prazo de 2 dias.']),
        ('Na grade', ['“☐ Fulano · até dd/mm” (vermelho se atrasada) ou “✓ feita · Fulano”.', 'Clicar no nome: renomear e trocar o responsável.',
                      'Atividades antigas e importadas mostram “+ Criar tarefa”.']),
        ('Ligação', ['Concluir a tarefa marca a atividade; renomear muda a tarefa; apagar cancela.'])]),
    tela('7.47', 'Novo evento · Exigir contratos?', 'Eventos → + Novo evento (e Editar evento, Visão geral) · migration 34', 'novo-evento', [
        ('A caixa', ['Padrão Não. Marcada, itens acima de R$ 2.000 mostram “Precisa de contrato · Subir assinado”.',
                     'Desmarcada, os dois avisos somem; tarefas e Vigia continuam lembrando.']),
        ('Quem muda', ['Só gestão e planejamento; para os demais a caixa aparece travada e o banco recusa.']),
        ('Eventos antigos', ['Os criados antes de 19/12 ficaram com Sim.'])]),
]
MENU = (f'<div class="k">7 · Telas · versão publicada</div><h1 class="p">7.41 Menu lateral em grupos {V}</h1>'
        '<p class="sub">Item 8 da lista do Della · <code>app/js/layout.js</code> · igual em todas as telas internas</p>'
        '<div class="menu"><img src="shots07/menu.jpg"><div class="ficha">'
        '<h3>Quatro grupos</h3><ul><li><b>Meu dia:</b> Painel, Minhas tarefas (com o número de abertas), Sugestões dos agentes.</li>'
        '<li><b>Eventos:</b> Eventos (dentro de um evento, as abas aparecem embaixo), Controle de tarefas e Relatórios (beta), esses dois só gestão e planejamento.</li>'
        '<li><b>Empresa:</b> Estoque e Cadastros.</li><li><b>Administração:</b> só o planejamento: Novos usuários, Histórico e Bugs (era “Controle geral”).</li></ul>'
        '<h3>Detalhes</h3><ul><li>Botão Atualizar redondo ao lado da logo.</li>'
        '<li>Itens com filhos recolhem (▾/▸): o submenu do evento (a escolha fica guardada no navegador) e “Memórias de cálculo (N)”, aberta na Planilha e nas memórias.</li>'
        '<li>Selos com o número de pendências (tarefas, sugestões, pedidos de acesso, bugs).</li><li>No fim: tema e Sair.</li>'
        '<li>No celular: o mesmo menu numa gaveta (☰) e a barra de baixo com Painel, Eventos, Tarefas, Sugestões e Menu.</li></ul></div></div>')
TELAS[0] = MENU

# ---------------------------------------------------------------- Galeria
GAL = [('login', 'Login'), ('painel', 'Painel'), ('sugestoes', 'Sugestões dos agentes'), ('eventos', 'Eventos'), ('novo-evento', 'Novo evento'),
       ('importar-1', 'Importar planilha'), ('evento', 'Evento · Visão geral'), ('editar-evento', 'Editar evento'), ('pontos', 'Pontos de atenção'),
       ('evento-tarefas', 'Evento · Tarefas'), ('planilha', 'Planilha de trabalho'), ('item', 'Detalhe do item'),
       ('adicionar-itens', 'Adicionar itens do catálogo'), ('mem-gradil', 'Memória · Gradil e tendas'), ('mem-banheiro', 'Memória · Banheiros'),
       ('mem-painel-led', 'Memória · Painel de LED'), ('cronograma', 'Cronograma'), ('artistico', 'Artístico'),
       ('lineup', 'Artístico · Lineup'), ('documentacao', 'Documentação'), ('frete', 'Lista de frete'),
       ('frete-folha', 'Folha de controle de estoque (A4)'), ('relatorio', 'Relatório (beta)'), ('relatorios', 'Relatórios (beta)'),
       ('controle-tarefas', 'Controle de tarefas'), ('desempenho', 'Desempenho'), ('estoque', 'Estoque'),
       ('estoque-item', 'Item do estoque'), ('cad-catalogo', 'Cadastros · Catálogo'), ('cad-fornecedores', 'Cadastros · Fornecedores'),
       ('cad-hoteis', 'Cadastros · Hotéis'), ('novos-usuarios', 'Novos usuários'), ('historico', 'Histórico'), ('bugs', 'Bugs')]
POR = 12
GALERIA = []
for k in range(0, len(GAL), POR):
    figs = ''.join(f'<figure><img src="shots07/g-{c}.jpg"><figcaption><b>{n}</b></figcaption></figure>' for c, n in GAL[k:k + POR])
    parte = k // POR + 1; total = (len(GAL) + POR - 1) // POR
    GALERIA.append(f'<div class="k">7 · Telas · versão publicada</div><h1 class="p">7.48 Galeria das telas ({parte} de {total}) {V}</h1>'
                   '<p class="sub">Como estão na branch <code>main</code> em 19/12/2026, tema Roxo (Dark mode), computador (1440 px), dados de exemplo.</p>'
                   f'<div class="gal">{figs}</div>')
CEL = [('painel', 'Painel'), ('eventos', 'Eventos'), ('evento', 'Visão geral'), ('planilha', 'Planilha'), ('evento-tarefas', 'Tarefas'),
       ('cronograma', 'Cronograma'), ('artistico', 'Artístico'), ('frete', 'Lista de frete'), ('relatorio', 'Relatório'), ('importar', 'Importar')]
CELULAR = (f'<div class="k">7 · Telas · versão publicada</div><h1 class="p">7.49 No celular {V}</h1>'
           '<p class="sub">Mesmo código; até 760 px vira celular (<code>docs/celular.md</code>). Toda tela nova é conferida em 390 px.</p>'
           '<div class="cel">' + ''.join(f'<figure><img src="shots07/c-{c}.jpg" style="height:200pt;object-fit:cover;object-position:top"><figcaption>{n}</figcaption></figure>' for c, n in CEL) + '</div>')

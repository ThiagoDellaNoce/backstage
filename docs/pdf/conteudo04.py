# Conteúdo das páginas novas da documentação v0.4 (HTML por página).
# Cada página: dict(id, orient 'r'|'p', kicker, html). Títulos do sumário em 'sum' (lista de (nivel, texto)).

def tabela(cab, linhas, larg=None, cls=''):
    cols = ''.join(f'<col style="width:{w}">' for w in larg) if larg else ''
    th = ''.join(f'<th>{c}</th>' for c in cab)
    tr = ''.join('<tr>' + ''.join(f'<td>{c}</td>' for c in l) + '</tr>' for l in linhas)
    return f'<table class="{cls}"><colgroup>{cols}</colgroup><thead><tr>{th}</tr></thead><tbody>{tr}</tbody></table>'

def kpis(itens):
    return '<div class="kpis">' + ''.join(f'<div class="kpi"><b>{n}</b><span>{t}</span></div>' for n, t in itens) + '</div>'

PAGINAS = {}

# ---------------------------------------------------------------- Novidades
PAGINAS['nov1'] = dict(orient='r', kicker='Novidades da v0.4', sum=[(0, 'Novidades da v0.4'), (1, 'O que mudou desde a v0.3')], html=f'''
<h1>O que mudou desde a v0.3</h1>
<p class="lead">A v0.3 (26/11/2026) descrevia o banco e o protótipo navegável. De lá para cá o Backstage virou <b>sistema de verdade</b>:
login Google, banco no Supabase e site publicado no Cloudflare. Esta versão do documento mantém tudo o que continua valendo da v0.3 e
acrescenta, em cada capítulo, as páginas marcadas <span class="novo">v0.4</span> com o que mudou.</p>
{kpis([('15', 'telas publicadas no site (de 26 desenhadas + 3 novas)'), ('13', 'migrations aplicadas no banco'), ('43', 'tabelas (+2: pontos de atenção e comentários)'), ('40', 'casos de uso (+2)'),
       ('10', 'memórias de cálculo funcionando'), ('4', 'temas: Roxo, Verde, Vermelho e P&amp;B'), ('7', 'regras automáticas novas no banco'), ('1', 'marca nova (fita gaffer)')])}
<h2>As principais mudanças</h2>
{tabela(['Mudança', 'O que é', 'Onde ler'], [
 ['<b>Sistema publicado</b>', 'Site em backstage.thiago-2dd.workers.dev, login só com Google (exp.rec.br), dados no Supabase com as regras de acesso no banco.', '1.1 · 7.28'],
 ['<b>Situação do valor</b>', 'Sem valor → Estimado → Orçado → Aprovado · Cancelado. Só gestor/planejamento aprovam e mexem em item aprovado (inclusive nas memórias).', '5.15 · 7.34'],
 ['<b>Pontos de atenção</b>', 'Aba fixa do evento, ☠ na planilha, prioridade 0–100, status, comentários, gráficos; cartão na Visão geral e topo do Painel.', '2.9 · 5.16 · 7.33'],
 ['<b>Histórico</b>', 'Tudo o que é criado, editado ou apagado fica registrado; tela própria, só para o planejamento.', '5.15 · 7.37'],
 ['<b>Catálogo em Cadastros</b>', 'Editar, tirar do catálogo, ordem manual, cadastrar item novo e “último valor orçado” de cada item (com média por unidade).', '7.36'],
 ['<b>Fornecedor em texto livre</b>', 'A planilha aceita qualquer nome; sem cadastro fica marcado ⚠ e listado na Visão geral; liga sozinho ao cadastrar.', '5.15'],
 ['<b>Memórias</b>', 'As 10 prontas. Lona com valor total digitável; Banheiros com valor normal e PNE; Gradil e tendas com valores por tipo.', '5.16 · 7.35'],
 ['<b>Planilha</b>', 'Edição como Excel, ordem manual (arrastar), cabeçalho congelado, filtros de situação combináveis, alerta de contrato acima de R$ 2.000.', '7.34'],
 ['<b>Telas novas</b>', 'Novo evento (assistente), Editar evento, Pontos de atenção e Histórico, que não existiam no protótipo.', '7.31 · 7.33 · 7.37'],
 ['<b>Temas e marca</b>', 'Temas Vermelho e P&amp;B, barras de rolagem nas cores do tema, logo em fita gaffer.', '7.1 · Anexo'],
], ['22%', '58%', '20%'])}
''')

PAGINAS['nov2'] = dict(orient='r', kicker='Novidades da v0.4', sum=[(1, 'Linha do tempo das entregas')], html=f'''
<h1>Linha do tempo das entregas</h1>
<p class="lead">Do primeiro commit (26/11/2026) até esta versão do documento (30/11/2026). Trabalho na branch <code>main</code>; o site só muda
quando a <code>main</code> é levada para a <code>deploy</code>.</p>
{tabela(['Data', 'Entrega'], [
 ['<b>26/11</b>', 'Login só com Google · Painel (frase do dia, indicadores, próximos eventos, pontos de atenção) · Eventos · Novo evento (assistente em 3 passos, migration 2) · Visão geral com dimensionamento · Excluir evento (migration 3) · Editar evento · <i>skeleton</i> ao carregar · Publicação no Cloudflare Workers'],
 ['<b>29/11</b>', 'Planilha de trabalho e Adicionar itens do catálogo · Fornecedor em texto livre (migration 4) · Situação do valor e cards estimado/orçado/fechado (migration 5) · Detalhe do item · Trava de memória aprovada (migration 6) · Memórias Piso e fechamentos e Gradil e tendas · as outras 8 memórias · gráfico Por responsável · Cronograma · Documentação'],
 ['<b>30/11</b>', 'Histórico completo e tela de Histórico (migration 7) · Cadastrar novo item no catálogo · Lona com valor digitável (migration 8) · Banheiros com valor normal e PNE (migration 9) · Cabeçalho congelado · Valores por tipo em Gradil e tendas · Ordem manual da planilha · Cadastros · Catálogo de itens e último valor orçado (migrations 10 e 12) · Ordem do catálogo (migration 11) · Filtro Sem valor e filtros combináveis · Pontos de atenção (migration 13) · Temas Vermelho e P&amp;B · Barras de rolagem do tema · Marca nova'],
], ['12%', '88%'])}
<h2>Como publicar</h2>
<ul>
<li>Desenvolvimento na <code>main</code>. Publicar = <code>git push origin main:deploy</code> + <code>wrangler deploy</code> da branch <code>deploy</code>, só quando o Della pede.</li>
<li>Mudanças no banco vêm em uma migration nova (nunca se edita uma já aplicada); o Della roda no Supabase e o sistema é testado em seguida.</li>
<li>A chave que vai no site é só a publicável; a segurança está nas regras RLS do banco. Chave secreta nunca vai para o GitHub.</li>
</ul>
<h2>Arquivos do sistema</h2>
{tabela(['Pasta', 'Conteúdo'], [
 ['<code>app/</code>', '15 páginas .html, <code>css/</code> (tokens dos 4 temas, base, layout) e <code>js/</code> (um carregador e uma “view” por tela, cliente Supabase, tema, layout).'],
 ['<code>supabase/</code>', '13 migrations, <code>seed.sql</code> (EXP Produções, 8 categorias, 60 itens, parâmetros, tipos de documento, frases) e testes.'],
 ['<code>docs/</code>', 'Telas, casos de uso, permissões, pendências, marca e este PDF.'],
], ['18%', '82%'])}
''')

# ---------------------------------------------------------------- 1. Visão geral (substitui a página "O Backstage")
PAGINAS['visao'] = dict(orient='r', kicker='1 · Visão geral', sum=None, html=f'''
<h1>O Backstage</h1>
<p class="lead">Sistema web da EXP Produções para planejar e controlar eventos do primeiro orçamento à desmontagem. Ele substitui a planilha
“MOLDE - PLANEJAMENTO - v3”: cada aba da planilha virou uma tela, as contas viraram regras no banco e cada pessoa passa a ver só os eventos
em que trabalha. <b>Desde 30/11/2026 a primeira versão está publicada</b> (backstage.thiago-2dd.workers.dev).</p>
{kpis([('15', 'telas publicadas (26 no protótipo + 3 novas)'), ('40', 'casos de uso em 9 pacotes'), ('43', 'tabelas, 6 visões e 18 listas fixas'), ('10', 'memórias de cálculo com as contas feitas pelo banco'),
       ('13', 'migrations aplicadas'), ('7', 'papéis de usuário em 2 níveis de acesso'), ('4', 'temas visuais: Roxo, Verde, Vermelho e P&amp;B'), ('19', 'regras automáticas (gatilhos) no banco')])}
<h2>Módulos</h2>
{tabela(['Módulo', 'O que faz', 'Situação'], [
 ['<b>Painel</b>', 'Resumo do dia: frase do dia, eventos ativos e da semana, pontos de atenção, próximos eventos. Asana em breve.', '<span class="ok">Publicado</span>'],
 ['<b>Eventos</b>', 'Lista e filtros; criar (assistente), editar e excluir evento.', '<span class="ok">Publicado</span>'],
 ['<b>Visão geral do evento</b>', 'Valores estimado/orçado/fechado, pontos de atenção, por responsável, dimensionamento, equipe.', '<span class="ok">Publicado</span>'],
 ['<b>Pontos de atenção</b>', 'O que precisa de cuidado no evento: prioridade, status, comentários e gráficos.', '<span class="ok">Publicado (novo)</span>'],
 ['<b>Planilha de trabalho</b>', 'Itens com fornecedor, quantidade, valor, situação e produção; catálogo; detalhe do item.', '<span class="ok">Publicado</span>'],
 ['<b>Memórias de cálculo</b>', '10 telas de detalhe; só o resultado sobe para a planilha.', '<span class="ok">Publicado</span>'],
 ['<b>Cronograma</b>', 'Montagem, operação e desmontagem por setor, dia relativo (D-x) e período.', '<span class="ok">Publicado</span>'],
 ['<b>Documentação</b>', 'CEMIG, AVCB, CODAU, Alvará: protocolo, status, prazo, dependências. Anexos em breve.', '<span class="ok">Publicado</span>'],
 ['<b>Cadastros</b>', 'Catálogo de itens (com último valor orçado). Fornecedores, hotéis e usuários em breve.', '<span class="wa">Parcial</span>'],
 ['<b>Histórico</b>', 'Quem criou, editou ou apagou o quê. Só planejamento.', '<span class="ok">Publicado (novo)</span>'],
 ['<b>Artístico</b>', 'Atrações, horários, custos, hospedagem, roomlist e transporte.', 'Desenhado'],
 ['<b>Conferência em campo</b>', 'Contratado × recebido em cada fase.', 'Desenhado'],
 ['<b>Estoque</b>', 'Material próprio e movimentos por evento.', 'Desenhado'],
 ['<b>Pagamentos</b>', 'Segue no sistema atual da EXP (Apps Script).', 'Pausado'],
 ['<b>Mão de obra</b>', 'Staff fora do cronograma de estruturas.', 'Futuro'],
], ['24%', '58%', '18%'])}
''')

# ---------------------------------------------------------------- 2. Casos de uso
PAGINAS['uc'] = dict(orient='r', kicker='2 · Casos de uso · v0.4', sum=[(1, 'Casos de uso novos e alterados na v0.4')], html=f'''
<h1>Casos de uso novos e alterados <span class="novo">v0.4</span></h1>
<p class="lead">Dois casos de uso novos (UC39 e UC40, pontos de atenção) e os que mudaram com a versão publicada. Os demais seguem como nas páginas anteriores.</p>
{tabela(['ID', 'Caso de uso', 'Atores', 'O que mudou', 'Telas'], [
 ['<b>UC39</b>', '<b>Levantar ponto de atenção</b> <span class="novo">novo</span>', 'Membro da equipe', 'Pelo ☠ na planilha (sobre um item) ou pela aba (geral): mensagem e prioridade 0–100. Quem levantou pode editar; o texto anterior fica visível.', 'Planilha, Pontos de atenção'],
 ['<b>UC40</b>', '<b>Acompanhar pontos de atenção</b> <span class="novo">novo</span>', 'Membro da equipe, Administrador', 'Lista, filtros e gráficos; qualquer um da equipe comenta; só gestor/planejamento mudam o status (Aberto, Em andamento, Resolvido, Descartado) e apagam.', 'Pontos de atenção, Visão geral, Painel'],
 ['UC01', 'Entrar no sistema', 'Usuário, Google', 'Só com a conta Google da EXP (exp.rec.br). E-mail e senha foram retirados.', 'Login'],
 ['UC02', 'Ver painel do dia', 'Usuário', 'Indicadores Eventos ativos · Eventos esta semana · Pontos de atenção; pontos levantados de prioridade 70+ no topo da lista. Asana em breve.', 'Painel'],
 ['UC05', 'Escolher tema', 'Usuário', 'Quatro temas: Roxo, Verde, Vermelho e P&amp;B.', 'Login, menu lateral'],
 ['UC08', 'Ver visão geral do evento', 'Membro da equipe', 'Valor estimado, orçado e fechado; pontos de atenção; por responsável; fornecedores sem cadastro.', 'Visão geral, Editar evento'],
 ['UC10 · UC11', 'Criar evento · ligar telas', 'Administrador', 'Assistente Novo evento (dados, telas, equipe, resumo) e tela Editar evento.', 'Novo evento, Editar evento'],
 ['UC13', 'Excluir evento', 'Administrador', 'Apaga tudo do evento (inclusive movimentos de estoque); pede o nome do evento; histórico mantido.', 'Eventos, Visão geral'],
 ['UC15', 'Gerenciar catálogo de itens', 'Administrador', 'Centralizado em Cadastros · Catálogo: editar, tirar do catálogo, ordem manual (arrastar), último valor orçado.', 'Cadastros, Adicionar itens'],
 ['UC18', 'Configurar parâmetros', 'Administrador', 'Frases do dia editáveis no próprio Painel (✎ Frases do dia).', 'Painel'],
 ['UC19', 'Consultar histórico', 'Planejamento', 'Tela Histórico: filtros por período, usuário, ação, área e evento; gráficos de uso. Só o papel planejamento.', 'Histórico'],
 ['UC20', 'Adicionar itens do catálogo', 'Membro da equipe', 'Mostra o último valor orçado de cada item; gestor/planejamento cadastram item novo ali mesmo.', 'Adicionar itens'],
 ['UC21', 'Editar item da planilha', 'Membro da equipe', 'Situação do valor (aprovar só administrador), fornecedor em texto livre, ordem manual, edição como Excel.', 'Planilha, Detalhe do item'],
 ['UC22', 'Preencher memória de cálculo', 'Membro da equipe', 'Lona com valor total digitável; Banheiros com valor normal e PNE; item aprovado trava a memória para quem não é administrador.', '10 telas de memória'],
], ['9%', '19%', '15%', '41%', '16%'], 'menor')}
''')

# ---------------------------------------------------------------- 5. Banco
PAGINAS['banco1'] = dict(orient='r', kicker='5 · Banco de dados · v0.4', sum=[(1, 'Migrations da v0.4')], html=f'''
<h1>Migrations da v0.4 <span class="novo">v0.4</span></h1>
<p class="lead">O schema v0.3 é a migration 1. As mudanças seguintes vieram, cada uma, numa migration nova, aplicadas em ordem no Supabase.
Nenhuma migration aplicada é editada depois. Todas foram testadas antes num PostgreSQL local.</p>
{tabela(['#', 'Arquivo', 'O que faz'], [
 ['1', '<code>20261126000000_schema_v0_3</code>', 'Schema v0.3 completo (41 tabelas, visões, gatilhos, RLS).'],
 ['2', '<code>…010000_criar_evento</code>', '<code>fn_criar_evento(evento, módulos, equipe)</code> numa transação; documentos padrão só nascem quando a Documentação é ligada (<code>fn_documentacao_ligada</code>).'],
 ['3', '<code>…020000_excluir_evento</code>', 'Excluir evento apaga tudo dele: memória perde só o setor se o setor some; movimentos de estoque do evento vão junto. Histórico mantido.'],
 ['4', '<code>20261129000000_fornecedor_texto</code>', '<code>planilha_itens.fornecedor_nome</code> em texto livre; liga ao cadastro quando o nome bate (sem diferenciar maiúsculas); <code>v_planilha.fornecedor_sem_cadastro</code>.'],
 ['5', '<code>…010000_situacao_valor</code>', 'Lista <code>situacao_valor</code> no lugar de <code>status_contrato</code>; <code>valor_estimado</code> guardado ao sair de Estimado; travas em <code>fn_planilha_situacao</code>.'],
 ['6', '<code>…020000_trava_memoria_aprovada</code>', 'Item aprovado: só gestor/planejamento alteram as linhas das 10 memórias (<code>fn_memoria_trava_aprovado</code>).'],
 ['7', '<code>20261130000000_historico_completo</code>', '<code>historico</code> ganha <code>empresa_id</code> e <code>evento_id</code>; registra quase todas as tabelas; só o planejamento lê (<code>fn_sou_planejamento</code>).'],
 ['8', '<code>…010000_lona_valor_manual</code>', 'Gradil e tendas: <code>valor_manual</code> (só fechamento em lona) e <code>valor_final</code> = digitado ou calculado, que é o que sobe.'],
 ['9', '<code>…020000_banheiro_valores</code>', 'Banheiros: valor unitário normal e PNE por linha; valor normal, valor PNE e valor total calculados; a memória passa a dar o R$.'],
 ['10', '<code>…030000_ultimo_valor_orcado</code>', '<code>fn_ultimo_valor_orcado()</code>: último item orçado/aprovado de cada item do catálogo, entre todos os eventos da empresa.'],
 ['11', '<code>…040000_catalogo_ordem</code>', '<code>catalogo_itens.ordem</code>: ordem manual dentro da categoria.'],
 ['12', '<code>…050000_ultimo_valor_unidade</code>', 'O último valor traz também a quantidade final (da memória), para mostrar o valor por unidade.'],
 ['13', '<code>…060000_pontos_atencao</code>', 'Tabelas <code>pontos_atencao</code> e <code>pontos_atencao_comentarios</code>, lista <code>status_ponto</code>, travas e regras de acesso.'],
], ['5%', '33%', '62%'], 'menor')}
<p class="nota">Ordem de instalação num banco novo: migrations 1 a 13, depois <code>seed.sql</code> (README do projeto).</p>
''')

PAGINAS['banco2'] = dict(orient='r', kicker='5 · Banco de dados · v0.4', sum=[(1, 'Tabelas, colunas e regras novas')], html=f'''
<h1>Tabelas, colunas e regras novas <span class="novo">v0.4</span></h1>
<h2>Tabelas novas</h2>
{tabela(['Tabela', 'Colunas', 'Ligações'], [
 ['<b>pontos_atencao</b>', 'id · evento_id · planilha_item_id (opcional) · mensagem · prioridade (0–100) · status · edicoes (textos anteriores) · criado_por/em · atualizado_em · resolvido_por/em', 'evento (apaga junto) · item da planilha · usuários'],
 ['<b>pontos_atencao_comentarios</b>', 'id · ponto_id · evento_id · usuario_id · texto · criado_em', 'ponto (apaga junto) · usuário'],
], ['26%', '50%', '24%'])}
<h2>Colunas novas e alteradas</h2>
{tabela(['Tabela', 'Coluna', 'Para quê'], [
 ['planilha_itens', 'fornecedor_nome', 'Fornecedor digitado (texto livre).'],
 ['planilha_itens', 'situacao, valor_estimado', 'Situação do valor e a estimativa guardada (sai <code>status_contrato</code>).'],
 ['planilha_itens', 'ordem', 'Ordem manual dos itens dentro da categoria.'],
 ['catalogo_itens', 'ordem', 'Ordem manual do catálogo.'],
 ['historico', 'empresa_id, evento_id', 'Filtro por empresa e por evento.'],
 ['mem_gradil_tenda', 'valor_manual, valor_final', 'Valor total digitável da lona; o que sobe.'],
 ['mem_banheiro', 'valor_unit_normal, valor_unit_pne, valor_normal, valor_pne, valor_total', 'Valores de banheiro normal e PNE.'],
], ['22%', '38%', '40%'])}
<h2>Regras automáticas novas</h2>
{tabela(['Gatilho', 'Tabela', 'O que faz'], [
 ['fn_documentacao_ligada', 'evento_modulos', 'Ligou a Documentação: cria os documentos padrão que faltam.'],
 ['fn_planilha_fornecedor · fn_fornecedor_cadastrado', 'planilha_itens · fornecedores', 'Liga o item ao cadastro quando o nome bate; ao cadastrar ou renomear, liga os itens sem cadastro.'],
 ['fn_planilha_situacao', 'planilha_itens', 'Sem valor que ganha valor vira Estimado; guarda a estimativa; só administrador aprova e mexe em item aprovado.'],
 ['fn_memoria_trava_aprovado', 'as 10 mem_*', 'Item aprovado: só gestor/planejamento alteram as linhas.'],
 ['fn_ponto_atencao', 'pontos_atencao', 'Evento vem do item; status só administrador; mensagem/prioridade só autor ou administrador; guarda o texto anterior; resolvido_por/em automáticos.'],
 ['fn_ponto_comentario', 'pontos_atencao_comentarios', 'Evento e autor vêm do ponto e da sessão.'],
 ['fn_historico (ampliado)', 'quase todas', 'Registra criação, edição e remoção com o antes e o depois.'],
], ['30%', '24%', '46%'], 'menor')}
<h2>Funções novas</h2>
<p><code>fn_criar_evento</code> · <code>fn_sou_planejamento</code> · <code>fn_ultimo_valor_orcado</code> · <code>fn_nome_chave</code> · <code>fn_valor_item</code>.
Listas fixas novas: <code>situacao_valor</code> (sem_valor, estimado, orcado, aprovado, cancelado) e <code>status_ponto</code> (aberto, em_andamento, resolvido, descartado).</p>
''')

# ---------------------------------------------------------------- 6. Permissões
PAGINAS['perm'] = dict(orient='r', kicker='6 · Permissões · v0.4', sum=[(1, 'Permissões que mudaram na v0.4')], html=f'''
<h1>Permissões que mudaram <span class="novo">v0.4</span></h1>
<p class="lead">As regras continuam no banco (RLS e gatilhos). Linhas novas ou alteradas da matriz:</p>
{tabela(['Ação', 'Gestor', 'Planej.', 'Demais papéis', 'Tabelas'], [
 ['Consultar o histórico de alterações (tela Histórico)', 'Não', '<b>Ler</b>', 'Não', 'historico'],
 ['Aprovar valor do item (situação Aprovado)', 'Total', 'Total', 'Não', 'planilha_itens'],
 ['Alterar valor/situação ou tirar item aprovado', 'Total', 'Total', 'Não', 'planilha_itens'],
 ['Alterar linhas da memória de item aprovado', 'Total', 'Total', 'Não', 'mem_*'],
 ['Levantar ponto de atenção, comentar, editar o próprio ponto', 'Total', 'Total', 'Equipe', 'pontos_atencao, …_comentarios'],
 ['Mudar status e apagar ponto de atenção', 'Total', 'Total', 'Não', 'pontos_atencao'],
 ['Cadastrar, editar, ordenar e tirar item do catálogo', 'Total', 'Total', 'Ler', 'catalogo_itens'],
 ['Editar frases do dia (pelo Painel)', 'Total', 'Total', 'Ler', 'frases_do_dia'],
 ['Excluir evento (apaga tudo, inclusive estoque; histórico mantido)', 'Total', 'Total', 'Não', 'eventos'],
], ['44%', '9%', '9%', '14%', '24%'])}
<h2>Pontos de atenção nas permissões</h2>
<ul>
<li><s>“Cadastrar novo item no catálogo” aparecia para todos</s>: <b>resolvido</b>, só aparece para gestor/planejamento.</li>
<li>“×” na planilha <b>arquiva</b> o item (não apaga mais).</li>
<li>Continuam em aberto (pendência 9): equipe gerenciada por qualquer membro, trava no apagar dos modelos, estoque aberto a todos,
editar o próprio perfil, perfis por função. Nas telas, “+ Adicionar” e “×” da equipe já aparecem só para gestor/planejamento.</li>
<li>“+ Cadastrar fornecedor” ainda aparece para quem o banco bloqueia (pendência 10).</li>
</ul>
''')

# ---------------------------------------------------------------- 7. Telas
TEMAS = '''<div class="temas">''' + ''.join(f'<figure><img src="shots/tema-{t}.png"><figcaption>Painel · {n}</figcaption></figure>'
    for t, n in [('roxo', 'Roxo'), ('verde', 'Verde'), ('vermelho', 'Vermelho'), ('pb', 'P&amp;B')]) + '</div>'
PAGINAS['temas'] = dict(orient='p', kicker='7 · Telas', sum=None, html=f'''
<h1 class="p">Temas Roxo, Verde, Vermelho e P&amp;B</h1>
<p class="sub">Seletor em grade 2×2 no fim do menu lateral e no login; a escolha fica salva no navegador. Roxo: principal #6b3e92, secundária #f1613a.
Verde: #1DB954 com texto escuro. Vermelho: preto com #d1192e. P&amp;B: cinzas, botão branco com texto preto (ok, atenção e perigo seguem coloridos).
Barras de rolagem finas nas cores do tema. As capturas da versão publicada (7.28 em diante) usam o Roxo e dados de exemplo.</p>
{TEMAS}
''')

TELAS = [
 ('painel', 'Painel', 'painel.html', 'Depois do login, ou menu lateral → Painel.', [
   ('O que mudou', ['Indicadores: Eventos ativos · Eventos esta semana (com os nomes) · Pontos de atenção (N ☠ de prioridade alta · atrasados ou indeferidos).',
     'Pontos de atenção levantados pela equipe com prioridade 70+ entram no topo da lista, com link para o ponto.',
     '“✎ Frases do dia” (gestor/planejamento): incluir, editar, ligar/desligar e apagar frases ali mesmo.',
     'Próximos eventos com “✎ Editar” e “Entrar no evento”.',
     'Sem pagamentos (fora do MVP). Asana e Estoque aparecem “em breve”.']),
   ('Menu lateral', ['Painel, Eventos · Empresa (Estoque, Cadastros, Histórico — só planejamento) · Asana · Tema · Sair.'])]),
 ('eventos', 'Eventos', 'eventos.html', 'Menu lateral → Eventos.', [
   ('O que mudou', ['Busca por nome, local, cidade ou contratante; filtro com os 6 status e período (Próximos, Este mês, Passados, Todos).',
     'Cartão com selos de documentos (pendente, atrasado, indeferido) só quando a Documentação está ligada.',
     '“✎ Editar” para quem vê o evento; “Excluir” só gestor/planejamento (pede o nome do evento).'])]),
 ('novo-evento', 'Novo evento', 'novo-evento.html', 'Painel ou Eventos → “+ Novo evento” (só gestor/planejamento).', [
   ('Tela nova', ['Assistente em 4 passos: Dados do evento → Telas do evento → Equipe → Resumo.',
     'Dados: nome, contratante, público, local, cidade, data do evento (dia 0) e término; o dimensionamento aparece ao lado conforme o público.',
     'Telas: checklist das telas e das 10 memórias, com modelos prontos (ex.: Show) e Marcar todas / Limpar.',
     'Equipe: quem trabalha no evento e a função de cada um.',
     'Salvar chama <code>fn_criar_evento</code>: evento, checklist e equipe numa só transação.']),
   ('Editar evento', ['Mesmos campos + Status e o checklist; mudar o dia 0 avisa que prazos e cronograma acompanham.'])]),
 ('evento', 'Evento · Visão geral', 'evento.html?id=', 'Eventos → cartão do evento, ou Painel → “Entrar no evento”.', [
   ('O que mudou', ['Cards Valor estimado (todos sem cancelados) · Valor orçado · Valor fechado (com “estimado era”) · Documentos aprovados.',
     'Cartão ☠ Pontos de atenção: os 5 abertos de maior prioridade; com mais de 5, faixa em destaque (vermelha e pulsando se houver prioridade alta).',
     'Por responsável: barras Fechado · Orçado · Estimado por pessoa, com “Ver em tabela”.',
     '⚠ Fornecedores sem cadastro, quando houver.',
     'Dados, dimensionamento, equipe, orçamento por categoria e próximos 3 dias (cronograma + marcos).'])]),
 ('pontos', 'Evento · Pontos de atenção', 'pontos.html?id=', 'Aba fixa logo depois de Visão geral; ☠ na planilha; cartão da Visão geral; Painel.', [
   ('Tela nova', ['Indicadores: abertos, prioridade alta, resolvidos, tempo médio até resolver.',
     'Gráficos: por status, por prioridade (alta 70–100, média 40–69, baixa 0–39), por categoria e levantados × resolvidos em 30 dias.',
     'Filtros: busca, status (vários; padrão Aberto + Em andamento), prioridade e item.',
     'Cada ponto abre: textos anteriores, status (só gestor/planejamento), editar, apagar (gestor/planejamento) e comentários de toda a equipe.']),
   ('Dados', ['<code>pontos_atencao</code>, <code>pontos_atencao_comentarios</code> (migration 13).'])]),
 ('planilha', 'Evento · Planilha de trabalho', 'planilha.html?id=', 'Evento → aba Planilha de trabalho.', [
   ('O que mudou', ['Coluna Situação (Sem valor, Estimado, Orçado, Aprovado, Cancelado) com selos Negociar / ✓ Aprovar e faixa colorida na linha.',
     'Filtros de situação combináveis (ex.: Sem valor + Para negociar).',
     'Edição como Excel; fornecedor em texto livre (⚠ sem cadastro); “Precisa de contrato” acima de R$ 2.000.',
     'Ordem manual pela alça ⋮⋮; cabeçalho congelado ao rolar; ☠ ao lado do × de cada item.',
     '× arquiva o item (não apaga). Conferência e Exportar p/ Sheets em breve.'])]),
 ('memoria', 'Memória · Gradil e tendas', 'memoria.html?id=&amp;tipo=gradil_tenda', 'Submenu da Planilha, ou selo ▸ do item. Uma tela serve as 10 memórias.', [
   ('O que mudou', ['Indicadores em R$ por tipo: Tendas, Fechamento em lona, Gradil e Balcão, além do valor que vai para a planilha.',
     'Fechamento em lona: valor total pode ser digitado; apagar volta ao cálculo (m² × unitário).',
     'Tabela como Excel: Enter cria a próxima linha, Tab avança, colar várias linhas do Excel; células que não valem para o item ficam hachuradas.',
     'Item aprovado trava as linhas para quem não é gestor/planejamento.',
     'Banheiros químicos: valor unitário normal e PNE; sobe o total normal + PNE.'])]),
 ('cadastros', 'Cadastros · Catálogo de itens', 'cadastros.html', 'Menu lateral → Cadastros.', [
   ('O que mudou', ['Catálogo centralizado aqui (Fornecedores, Hotéis e Usuários em breve).',
     'Busca, categorias e “No catálogo / Fora do catálogo / Todos”.',
     'Último valor: o item orçado/aprovado mais recente entre todos os eventos (valor, evento, data, fornecedor); nos itens com memória, a média por unidade.',
     '✎ Editar nome, categoria, unidade e memória; tirar do catálogo e voltar.',
     'Ordem manual arrastando (vale em Adicionar itens). Só gestor/planejamento editam.'])]),
 ('historico', 'Histórico', 'historico.html', 'Menu lateral → Histórico (só o papel planejamento).', [
   ('Tela nova', ['Filtros: período (padrão 30 dias), usuário, ação (criou, editou, apagou), área e evento; busca.',
     'Indicadores: ações, usuários ativos, eventos mexidos, remoções.',
     'Gráficos: uso por usuário e atividade por dia.',
     'Registros com o antes e o depois de cada campo; criar/excluir evento aparece agrupado.']),
   ('Dados', ['<code>historico</code> (migration 7), alimentado por gatilho em quase todas as tabelas.'])]),
]

PAGINAS['pub'] = dict(orient='r', kicker='7 · Telas · versão publicada', sum=[(1, 'Telas publicadas (versão real)')], html='''
<h1>Telas publicadas <span class="novo">v0.4</span></h1>
<p class="lead">Situação de cada tela em 30/11/2026. As fichas das páginas anteriores (protótipo) continuam valendo como especificação;
as próximas páginas mostram as telas reais que mais mudaram, com dados de exemplo.</p>
''' + tabela(['Tela', 'Arquivo', 'Situação'], [
 ['Login', 'index.html', '<span class="ok">Publicada</span> · só Google'],
 ['Painel', 'painel.html', '<span class="ok">Publicada</span> · Asana em breve'],
 ['Eventos', 'eventos.html', '<span class="ok">Publicada</span>'],
 ['Novo evento · Editar evento', 'novo-evento.html · editar-evento.html', '<span class="ok">Publicadas</span> · novas'],
 ['Evento · Visão geral', 'evento.html', '<span class="ok">Publicada</span>'],
 ['Evento · Pontos de atenção', 'pontos.html', '<span class="ok">Publicada</span> · nova'],
 ['Evento · Planilha de trabalho', 'planilha.html', '<span class="ok">Publicada</span> · Conferência e Sheets em breve'],
 ['Adicionar itens do catálogo · Novo item', 'adicionar-itens.html', '<span class="ok">Publicada</span>'],
 ['Detalhe do item', 'item.html', '<span class="ok">Publicada</span> · anexos em breve'],
 ['10 memórias de cálculo', 'memoria.html?tipo=', '<span class="ok">Publicadas</span>'],
 ['Evento · Cronograma', 'cronograma.html', '<span class="ok">Publicada</span>'],
 ['Evento · Documentação', 'documentacao.html', '<span class="ok">Publicada</span> · anexos em breve'],
 ['Cadastros · Catálogo de itens', 'cadastros.html', '<span class="wa">Parcial</span> · demais abas em breve'],
 ['Histórico', 'historico.html', '<span class="ok">Publicada</span> · nova, só planejamento'],
 ['Evento · Artístico', '—', 'Desenhada, não publicada'],
 ['Conferência em campo', '—', 'Desenhada, não publicada'],
 ['Estoque', '—', 'Desenhada (“em breve” no menu)'],
 ['Evento · Pagamentos', '—', 'Desabilitada (sistema atual da EXP)'],
 ['Mapa do banco', '—', 'Só no protótipo'],
], ['36%', '34%', '30%']))

for cod, nome, arq, chegar, blocos in TELAS:
    corpo = ''.join(f'<h3>{t}</h3><ul>' + ''.join(f'<li>{x}</li>' for x in itens) + '</ul>' for t, itens in blocos)
    PAGINAS['tela-' + cod] = dict(orient='p', kicker=f'7 · Telas · versão publicada', sum=[(1, nome)], html=f'''
<h1 class="p">{nome} <span class="novo">v0.4</span></h1>
<p class="sub">{chegar} · <code>app/{arq}</code></p>
<div class="tela"><div class="cap"><img src="shots/{cod}.png"></div><div class="ficha">{corpo}</div></div>
''')

PAGINAS['naodes'] = dict(orient='r', kicker='7 · Telas', sum=[(1, 'Telas ainda não desenhadas')], html=tabela(['Tela', 'O que terá'], [
 ['<b>Conectar Asana</b>', 'Autorizar a conta do Asana de cada pessoa; token no Vault, lido só pela Edge Function. Liga os cartões do Painel.'],
 ['<b>Cadastros · Fornecedores, Hotéis, Usuários</b>', 'Abas que faltam em Cadastros (o Catálogo já está pronto). Usuários: papel, ativo/inativo.'],
 ['<b>Configurações</b>', 'Parâmetros de dimensionamento, tipos de documento, modelos de evento (as frases do dia já se editam no Painel).'],
 ['<b>Mão de obra</b>', 'Staff fora do cronograma de estruturas.'],
 ['<b>Anexos</b>', 'Bucket <code>anexos</code> no Storage (privado, por evento): contrato assinado (itens acima de R$ 2.000), documentos, fotos da conferência.'],
 ['<b>Versão celular</b>', 'Uso principal será no celular; hoje o layout é desktop primeiro.'],
], ['30%', '70%']).join(['<h1>Telas ainda não desenhadas</h1><p class="lead">Atualizado em 30/11/2026.</p>', '']))

PEND = [
 ('1', 'Artístico', 'Confirmar os tipos de atração: artístico, staff, fornecedor, esportivo.', 'Em aberto'),
 ('2', 'Cenografia', 'Confirmar se o “Preço Duzão” da planilha v3 é o teto orçamentário.', 'Em aberto'),
 ('3', 'Gradil e tendas', 'Confirmar a regra do valor total (Tenda e Balcão = qtd × unitário; Lona = m² × unitário; Gradil = ML × unitário). Lona com valor digitável: decidido 30/11.', 'Em parte'),
 ('4', 'Quantidade que sobe', 'Piso: só a área; Gradil e tendas: só m² de tenda; Mesas e cadeiras: mesas + cadeiras somadas. Confirmar.', 'Em aberto'),
 ('5', 'Checklist de telas', 'Confirmar que só gestor e planejamento ligam e desligam telas do evento.', 'Em aberto'),
 ('6', 'Pagamentos nas telas', 'Restos de pagamento no protótipo. Na versão publicada não entram.', 'Feito no app'),
 ('7', 'Catálogo', 'Trocar os modelos antigos (piso, tenda, box, elétrica) pelos 10 tipos; Pisos + Fechamentos = 1 item.', 'Feito no seed'),
 ('8', 'Setor nas memórias', 'Setor é a lista dos setores do evento + “Novo setor”, nas 10 memórias.', 'Feito 29/11'),
 ('9', 'Permissões', 'Equipe gerenciada só por administradores; apagar só por administradores; trava no apagar dos modelos; estoque só para a equipe; editar o próprio perfil; perfis por função. (“×” na planilha já só arquiva.)', 'Em aberto'),
 ('10', 'Botões de cadastro', 'Esconder “+ Cadastrar fornecedor” de quem não é administrador, ou liberar no banco. “Cadastrar novo item” já resolvido.', 'Em parte'),
 ('11', 'Estoque', 'Definir se a saída baixa a reserva.', 'Em aberto'),
 ('12', 'Eventos', 'Filtro de status com os 6 status.', 'Feito 26/11'),
 ('13', 'Login', 'Só Google (conta exp.rec.br); e-mail e senha removidos.', 'Decidido 26/11'),
 ('14', 'Telas a desenhar', 'Conectar Asana, Cadastros (fornecedores, hotéis, usuários), Configurações, Mão de obra, versão celular.', 'Em aberto'),
]
PAGINAS['pend'] = dict(orient='r', kicker='8 · Pendências', sum=None, html='<h1>Pendências e decisões em aberto</h1><p class="lead">Situação em 30/11/2026. As de permissão (5, 9 e 10) devem ser decididas antes de mexer nas regras RLS.</p>' +
    tabela(['#', 'Tema', 'Decisão necessária', 'Situação'], [[f'<b>{a}</b>', f'<b>{b}</b>', c, (f'<span class="ok">{d}</span>' if d.startswith(('Feito', 'Decidido')) else f'<span class="wa">{d}</span>' if d == 'Em parte' else d)] for a, b, c, d in PEND],
           ['5%', '20%', '57%', '18%']))

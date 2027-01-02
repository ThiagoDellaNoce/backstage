# Telas — especificação

Referência visual: `prototipo/<arquivo>.html`. Textos entre colchetes ([Evento A], [R$]) são exemplos.

**Quem pode (desde 27/12/2026, migration 42):** o que cada tipo (gestor, planejamento, produtor, freelancer) vê e usa em cada tela está em
`docs/permissoes.md`, que vale mais que as linhas “Quem pode” daqui. O que a pessoa não pode usar some da tela.
Planejamento tem **Visualizar como** (produtor, gestor, freelancer, voltar ao normal) acima do seletor de tema.

**Carregando (todas as telas internas):** enquanto os dados chegam, a tela mostra um *skeleton screen* — blocos cinza
pulsando no formato da tela (menu, cabeçalho, indicadores, tabelas/cartões), em vez de “Carregando…”.

## 1. Login
Arquivo do protótipo: `prototipo/index.html`

**Objetivo:** Entrada no Backstage com a conta da EXP e escolha do tema visual.

**Como chegar:** Endereço do sistema (primeira tela).

**Blocos:**
- **Entrar com Google:** único caminho de login (decidido em 26/11/2026), com a conta Google da EXP pelo Supabase Auth.
- **Links:** nenhum na versão real (“Esqueci minha senha” saiu junto com o login por senha; o mapa do banco é só do protótipo).
- **Tema:** seletor com os 7 temas (Roxo Dark e Light mode, Palmeiras, Flamengo, Corinthians, Timeline e Cruzeiro), com prévia.
  A escolha vale para todas as telas e fica salva no navegador.

**Regras:**
- Só entra quem está cadastrado em usuarios e com ativo = verdadeiro.
- O papel padrão do usuário (gestor, planejamento, …) define o que ele vê a partir daqui.

**Dados:** `auth.users, usuarios`

**Quem pode:** Qualquer pessoa cadastrada.

**Pendências:**
- Nenhuma.

## 2. Painel
Arquivo do protótipo: `prototipo/Main.html`

**Objetivo:** Resumo do dia da pessoa: tarefas, eventos que se aproximam e o que pede atenção.

**Como chegar:** Depois do login, ou menu lateral → Painel.

**Blocos:**
- **Saudação e frase do dia:** “[Usuário] · [dia da semana, data]”, frase sorteada da lista de frases da empresa e botão “+ Novo evento”.
  Gestor e planejamento veem “✎ Frases do dia”, que abre uma janela para incluir, editar, ligar/desligar (sai do sorteio sem apagar) e apagar frases; grava na hora.
- **Indicadores:** Eventos ativos · Eventos esta semana (seg a dom, com os nomes) · Pontos de atenção (total, quantos atrasados/indeferidos; clica e desce até a lista).
- **Minhas tarefas:** Três cartões: Tarefas para hoje (com quantas já concluídas), Tarefas atrasadas (a mais antiga há N dias) e Na sua fila (em aberto atribuídas à pessoa), com link para Minhas tarefas (módulo Tarefas, `docs/tarefas.md`).
- **Próximos eventos:** Tabela Evento · Data · Faltam (D-x) · Status · “✎ Editar” · “Entrar no evento →”.
- **Pontos de atenção:** Selos coloridos: Atrasado, Vence em 5d, Sem NF, Hoje, cada um com o item e o evento.
- **Pagamentos da semana:** Tabela Vencimento · Evento · Item · Fornecedor · Parcela · Valor · Status.
- **Menu lateral** (reorganizado em 19/12/2026): logo com ↻ Atualizar ao lado · **Meu dia** (Painel, Minhas tarefas, Sugestões dos agentes) ·
  **Eventos** (Eventos, Controle de tarefas e Relatórios (beta), esses dois só gestão/planejamento) · **Empresa** (Estoque, Cadastros) · **Administração** (só planejamento: Novos usuários, Histórico, Bugs) ·
  seletor de tema e Sair. Itens com filhos são recolhíveis (▾/▸): as abas do evento (a escolha fica guardada) e as Memórias de cálculo
  (abertas na Planilha e nas memórias).

**Regras:**
- A lista mostra só os eventos que a pessoa pode ver (equipe) ou todos, para gestor/planejamento.
- As tarefas vêm do módulo Tarefas do próprio Backstage.
- “+ Novo evento” e “✎ Frases do dia” só aparecem para gestor e planejamento.
- Pontos de atenção de documentos só contam eventos com a tela Documentação ligada.

**Dados:** `eventos, frases_do_dia, usuario_integracoes, documentos, evento_modulos, v_cronograma`

**Quem pode:** Todos os usuários.

**Na versão real (19/12/2026, `telas/painel.html`):** sem nada de pagamentos (módulo pausado). Ordem dos blocos: saudação e frase do dia ·
indicadores · **Vigia** (cartão do agente: o que pede atenção nos eventos dos próximos 30 dias e "N sugestões para aprovar", `docs/agentes.md`) ·
**Minhas tarefas** (lista com filtros Abertas · Atrasadas · Para hoje · Que eu criei · Concluídas, agrupada por evento, e "+ Nova tarefa";
`docs/tarefas.md`) · Próximos eventos · Pontos de atenção. O menu "Minhas tarefas" leva a este bloco (`painel.html#tarefas`).

**Pendências:**
- Nenhuma (os blocos de pagamento do protótipo não entram).

## 3. Eventos
Arquivo do protótipo: `prototipo/Eventos.html`

**Objetivo:** Encontrar e abrir os eventos.

**Como chegar:** Menu lateral → Eventos.

**Blocos:**
- **Topo:** Título e os botões **Importar planilha** (19/12/2026, seção 30) e “+ Novo evento” (os dois só gestor/planejamento).
- **Ano (02/01/2027):** botões no topo (2025 até o ano atual, mais os anos futuros que tiverem evento). A tela abre no ano atual e mostra **só** os eventos desse ano, pela data do dia 0; vale antes dos outros filtros. Trocar o ano volta o período para “O ano todo”.
- **Filtros:** Busca por texto (nome, local, cidade, contratante), status (Todos os status ou um dos 6) e período (O ano todo, que é o padrão, Próximos e recentes, Este mês, Passados), sempre dentro do ano escolhido. **Próximos e recentes**: os que ainda vão acontecer e os concluídos há até 2 semanas (cartão apagado com "Concluído há N dias").
- **Cartões de evento:** Nome, selo de status, data · local, cidade · D-x e alertas de documentos (pendentes, atrasados, indeferidos, Docs em dia).
  Rodapé do cartão: “✎ Editar” (todos que veem o evento) e “🗑 Excluir” (só gestor e planejamento; mesma confirmação da Visão geral).

**Regras:**
- Cada pessoa vê só os eventos em que está na equipe; gestor e planejamento veem todos.
- D-x é calculado a partir da data do evento (dia 0); depois do evento vira D+x.

**Dados:** `eventos, documentos`

**Quem pode:** Todos (cada um vê os seus eventos).

**Pendências:**
- Nenhuma (filtro com os 6 status feito; pagamentos fora do MVP).

## 3b. Novo evento
Arquivo: `telas/novo-evento.html` (26/11/2026; não existia no protótipo). Eventos ou Painel → “+ Novo evento” (só gestor/planejamento).

**Assistente em 4 passos:** **1 · Dados do evento** (Nome*, Contratante, Público estimado, Local, Cidade, Data do evento*, Data de término,
Horário de início e de término, **Exigir contratos?** — padrão Não, 19/12/2026) com o **Dimensionamento** ao lado, recalculado pelo público ·
**2 · Telas do evento** (checklist; Marcar todas / Limpar; “Começar de um modelo…” quando há modelos) · **3 · Equipe** (pessoas e função no evento;
quem cria já entra) · **4 · Resumo** e **Criar evento** (`fn_criar_evento`, uma transação). Abre a Visão geral do evento novo.

**Regras:** nome e data obrigatórios; término ≥ início; ano plausível; público numérico. Ligar a Documentação cria os documentos padrão;
ligar a Lista de frete cria a tarefa do frete.

**Quem pode:** gestor e planejamento.

## 4. Evento · Visão geral

> **30/11/2026:** cartão “☠ Pontos de atenção” logo abaixo dos valores: os 5 abertos de maior prioridade (a mesma lista da aba).
> Se houver mais de 5, aparece uma faixa em destaque “⚠ Mais N pontos abertos fora desta lista · M de prioridade alta” (vermelha e
> pulsando quando há prioridade alta), que leva à aba. No Painel, os pontos abertos de prioridade 70+ entram no topo dos Pontos de atenção.
Arquivo do protótipo: `prototipo/EventoGeral.html`

**Objetivo:** Ficha do evento: números principais, dados, dimensionamento e equipe.

**Como chegar:** Eventos → cartão do evento, ou Painel → “Entrar no evento”.

**Blocos:**
- **Cabeçalho:** Caminho, nome, data · local, cidade · D-x, lista de Status (Planejamento, Montagem, Operação, Desmontagem, Encerrado, Cancelado) e “Editar evento”.
- **Abas do evento** (19/12/2026): Visão geral · Pontos de atenção · Tarefas · Planilha de trabalho · Cronograma · Artístico · Documentação ·
  Lista de frete · Relatório (beta) (só gestão/planejamento). As que dependem do checklist só aparecem ligadas.
  O submenu lateral repete as abas e recolhe (▾/▸).
- **Indicadores:** **Valor estimado** = soma de todos os itens (estimados + orçados + fechados), sem os cancelados ·
  **Valor orçado** = só os orçados · **Valor fechado** = só os aprovados (com “estimado era R$ X · −/+ diferença”) · **Contratação dos itens** (20/12/2026): rosca com o miolo “N de M”,
  Contratados (Contratado, Pagamento solicitado e Concluído) × A contratar (o resto), sem os cancelados; clica e vai para a Planilha ·
  Documentos aprovados (2 / 4) num cartão estreito, que abre a Documentação.
- **Status:** mudar para **Encerrado** conclui todas as tarefas em aberto do evento (migration 40) e o aviso diz quantas.
- **Dados do evento:** Local, Cidade, Data (início a fim), Público estimado, Produtor (cliente / contratante) e Contratos (exigidos ou não).
- **Dimensionamento pelo público:** Baias de entrada (1 a cada 250 pessoas), Banheiros (1/80), Seguranças (1/100) e Metragem de bar (1 m/100). Exemplo com 3.000 pessoas: 12 baias, 38 banheiros, 30 seguranças, 30 m de bar.
- **Equipe:** “+ Adicionar” e tabela Nome · Função no evento.
- **Orçamento por categoria:** Categoria · Itens · Estimado (total sem cancelados) · Orçado · Fechado.
- **Próximos 3 dias:** Linha do tempo curta com o que acontece em D-x (montagens, vistorias).

**Regras:**
- As abas aparecem conforme o checklist de telas do evento.
- Dimensionamento = público ÷ pessoas por unidade, sempre arredondado para cima; as regras são editáveis pela empresa.

**Dados:** `eventos, evento_modulos, parametros_dimensionamento (v_evento_dimensionamento), evento_equipe, v_planilha, documentos`

**Quem pode:** Equipe do evento vê; só gestor/planejamento mudam status, dados e equipe. Cartões de valor e orçamento por categoria só para gestor/planejamento;
  produtor vê “Fechado por você” e, no gráfico, só os itens dele; freelancer não vê valores.

**Na versão real (26/11/2026):**
- Sem Pago e Saldo (pagamentos fora do MVP). “Documentos aprovados” só aparece com a Documentação ligada.
- “Próximos 3 dias” = hoje até hoje+2: cronograma por fase + marcos (prazos de documento, passagem de som, show).
- “+ Adicionar” e “×” da equipe só para gestor/planejamento (na tela e no banco, migration 42).
- “✎ Editar evento” abre a tela Editar evento.
- **Por responsável:** gráfico de barras, uma por responsável do item (campo Resp. da planilha), comprimento = valor total sem cancelados,
  dividido em Fechado (verde) · Orçado (roxo) · Estimado (âmbar); ao lado o total e “N itens · X p/ negociar · Y p/ aprovar”;
  “Sem responsável” por último, em destaque. Dica ao passar o mouse e “Ver em tabela”. Cores validadas para daltonismo nos dois temas.
- **⚠ Fornecedores sem cadastro:** bloco que só aparece quando a planilha tem fornecedor digitado que não está cadastrado;
  lista cada nome (iguais sem diferenciar maiúsculas) com os itens. Ao cadastrar o fornecedor com o mesmo nome, os itens se ligam sozinhos.
- **Excluir** (só gestor e planejamento): janela que lista o que será apagado (itens da planilha, documentos, cronograma,
  setores, atrações, conferências, anexos, lista de frete, equipe; movimentos de estoque ficam) e pede para digitar o nome do evento.
  Apaga tudo do evento; o histórico de alterações é mantido. Não dá para desfazer.

**Pendências:**
- Nenhuma.

## 4b. Evento · Editar
Arquivo: `telas/editar-evento.html?id=` (não existia no protótipo).

**Objetivo:** Corrigir os dados do evento e ligar/desligar telas depois de criado.

**Como chegar:** Visão geral → “✎ Editar evento”; Eventos → “✎ Editar” no cartão; Painel → “✎ Editar” em Próximos eventos.

**Blocos:**
- **Dados do evento:** os mesmos campos do Novo evento + Status, com o dimensionamento ao lado.
  Se a data do evento (dia 0) mudar, aparece o aviso de que prazos e cronograma acompanham a nova data.
- **Telas do evento:** o mesmo checklist do Novo evento (com Marcar todas / Limpar).
- **Salvar alterações** (volta para a Visão geral com “Alterações salvas.”) e **Cancelar**. Sair com mudanças não salvas pede confirmação do navegador.

**Regras:**
- Dados e status: só gestor/planejamento (RLS `editar_evento`, migration 42).
- Checklist: só gestor e planejamento; para os demais aparece travado. Desligar só esconde; religar traz tudo de volta.
- **Exigir contratos?** (19/12/2026, migration 34): caixa nos Dados do evento, no Novo evento (padrão **Não**) e no Editar evento. Marcado, os itens
  acima de R$ 2.000 mostram "Precisa de contrato" na Planilha e no Detalhe do item; desmarcado, esses dois avisos somem (as tarefas Aprovar/Contratar
  e o Vigia continuam lembrando). Só gestor e planejamento mudam: para os demais a caixa aparece travada e o banco recusa (gatilho
  `trg_evento_exige_contratos`). Os eventos criados antes de 19/12 ficaram com Sim. A Visão geral mostra "Contratos: Exigidos / Não exigidos".
- Ligar a Documentação cria os documentos padrão que faltarem (gatilho `fn_documentacao_ligada`).
- Validações iguais às do Novo evento (nome, data, término ≥ início, ano plausível, público numérico).

**Dados:** `eventos, evento_modulos, modulos, parametros_dimensionamento`

**Quem pode:** Só gestor/planejamento.

## 4c. Evento · Pontos de atenção
Arquivo: `app/pontos.html?id=` (sem tela no protótipo; feita direto na versão real em 30/11/2026)

**Objetivo:** Centralizar os pontos de atenção levantados pela equipe (sobre um item da planilha ou gerais do evento), com conversa e status.

**Como chegar:** Aba “Pontos de atenção”, logo depois de Visão geral (aba fixa em todos os eventos); ☠ na planilha; cartão da Visão geral; Painel.

**Blocos:**
- **Indicadores:** Abertos (N em andamento) · Prioridade alta abertos · Resolvidos (de N levantados) · Tempo médio até resolver.
- **Gráficos:** Por status · Abertos por prioridade (alta 70–100, média 40–69, baixa 0–39) · Abertos por categoria · Levantados × resolvidos (30 dias).
- **Filtros:** busca (mensagem, item, comentários), status (vários ao mesmo tempo; padrão Aberto + Em andamento; “Todos”), faixa de prioridade,
  item (vem do ☠ da planilha, `&item=`).
- **Lista:** ordenada por status (abertos primeiro) e prioridade. Cada ponto: ☠ prioridade, mensagem (“(editada)” se mudou), item e categoria
  (ou “Geral do evento”), quem levantou e quando, status, nº de comentários.
- **Ao abrir o ponto:** textos anteriores (“Ver texto anterior”), Status (só gestor/planejamento), ✎ Editar mensagem/prioridade (quem levantou
  ou gestor/planejamento), Apagar (gestor/planejamento), comentários (qualquer um da equipe; apaga o próprio) e “Comentar”.
- **+ Ponto de atenção:** levanta um ponto geral do evento (sem item).

**Regras:**
- Status: Aberto → Em andamento → Resolvido, ou Descartado. Resolvido/Descartado guardam quem e quando.
- Prioridade 0–100 (controle deslizante de 5 em 5). Alta ≥ 70.
- Editar a mensagem guarda a versão anterior (`edicoes`), que fica visível no ponto.
- O banco aplica as travas (gatilho `fn_ponto_atencao`) e registra tudo no Histórico.

**Dados:** `pontos_atencao`, `pontos_atencao_comentarios` (migration 13).

**Quem pode:** Equipe do evento levanta, comenta e vê; status e apagar só gestor/planejamento.

## 5. Evento · Planilha de trabalho
Arquivo do protótipo: `prototipo/Planilha.html`

**Objetivo:** O coração do evento: tudo o que será contratado, com quantidades, valores e status.

**Como chegar:** Evento → aba Planilha de trabalho.

**Blocos:**
- **Ações:** “Conferência”, “Exportar p/ Sheets” e “+ Item do catálogo”.
- **Filtros:** Categorias (Todas, Estrutura geral, Estrutura eventual, Estrutura bar, Técnica, Cenografia, Maquinário/Serviços, Staff, Extras) e status de contrato.
- **Tabela:** Agrupada por categoria com subtotal: Item · Descritivo · Fornecedor · Qtd · Freq. · Und · V. unit. · V. total · Contrato · Produção · Pagamento · Resp. Itens com memória têm ▸ para abrir o detalhe. Termina com o TOTAL DO EVENTO.
- **Detalhe aberto:** Ao abrir um item com memória (ex.: Tendas), mostra as linhas da memória e o total, com “Editar memória”.
- **Submenu lateral:** “Memórias de cálculo (N)”, recolhível, com as memórias ligadas ao evento (aberto na Planilha e nas memórias).

**Regras:**
- Item com memória: quantidade e valor vêm da memória e não se editam na planilha.
- Item sem memória: V. total = quantidade × frequência × valor unitário.
- Itens da categoria **Artístico** (custos do artista, 02/12/2026): só leitura na planilha, editados na aba Artístico (link "♪ Artístico ↗"; abrir o item leva para lá).
  Cancelado aparece como "Não necessário"; Resp. = produtor de logística ou "Planejamento". Não aparecem em "Adicionar itens do catálogo".
- Status de contrato e de produção: pendente, em andamento, concluído, cancelado.

**Dados:** `planilha_itens, catalogo_itens, categorias, fornecedores, usuarios, v_planilha, v_memoria_resultado`

**Quem pode:** Equipe do evento e gestor/planejamento.

**Na versão real (29/11/2026, `telas/planilha.html?id=`):**
- **Última alteração** (07/12/2026, migration 26): coluna **Alterado** em cada linha ("hoje 14:20", "ontem 09:10" ou a data, com o primeiro nome
  de quem alterou; data, hora e nome completo ao passar o mouse) e, embaixo do nome do evento, **Última atualização** geral da planilha
  (quando, por quem e qual item). Conta editar o item e as linhas da memória de cálculo dele; mudar só a ordem não conta. Tirar um item
  da planilha também atualiza a geral. Tabela `planilha_alteracoes`, gravada só por gatilho; lê quem acessa o evento.
  O **Detalhe do item** mostra "Última alteração: … por …" embaixo do nome do item.
- **Filtros numa linha só** (07/12/2026): busca (nome do item, descritivo e fornecedor, sem diferenciar acento), lista **Categoria** (com a
  quantidade de itens), botão **Situação** que abre um menu com caixinhas (várias ao mesmo tempo, com cor e quantidade) e, com algum filtro
  ligado, "N de M itens · Limpar filtros". TOTAL fica "(filtrado)"; com busca ou situação ligada, a ordem não muda.
- **Selecionar e somar** (07/12/2026): caixinha antes do nome de cada item (e na linha da categoria, para marcar todos dela);
  Shift+clique marca um intervalo. A soma das linhas marcadas aparece no fim da barra de abas ("4 selecionados R$ …  Limpar");
  cancelados não somam. A seleção continua com filtro e não é gravada (some ao recarregar).
- **Recolher/expandir categoria** (07/12/2026): clique na linha da categoria (▾ NOME · N itens, subtotal) esconde ou mostra os itens dela;
  a caixinha da categoria continua só selecionando. Ao abrir a tela todas vêm expandidas (não é gravado).
- **⧉ Duplicar** (07/12/2026): cria outra linha do mesmo item do catálogo logo abaixo (ex.: Seguranças 1ª e 2ª parcela). A janela pede o
  descritivo desta linha e o da nova e se copia fornecedor, responsável, unidade, quantidade e valores (linhas de memória não são copiadas).
  Cada linha tem situação, tarefas e última alteração próprias; os cartões de tarefa mostram o descritivo para diferenciar.
  Em Adicionar itens, o item já na planilha continua travado, com a dica "⧉ duplica lá".
- **Ordem manual:** passe o mouse na linha e arraste pela alça ⋮⋮ (antes do nome do item), dentro da mesma categoria. Vale para toda a equipe
  e fica salva (`planilha_itens.ordem`). Itens ainda não ordenados (ex.: recém-adicionados) ficam no fim da categoria, por nome.
  Com filtro de situação ligado, a ordem não muda (avisa para tirar o filtro).
- **☠ Ponto de atenção** ao lado do × de cada item: abre a janela Mensagem + Prioridade (0–100) e mostra os já abertos do item.
  Com pontos abertos, o ☠ fica colorido pela maior prioridade (vermelho alta, amarelo média) e mostra quantos são.
- Cabeçalho da tabela congelado: a tabela rola dentro da caixa (altura da tela) e os títulos das colunas ficam fixos no topo (30/11/2026).
- **Situação do valor** (coluna “Situação”, substitui “Contrato”): Sem valor → **Estimado** (liberado para negociar) →
  **Orçado** (esperando aprovação) → **Aprovado** (fechado/contratado) · **Cancelado**. Destaque na linha: faixa amarela (estimado),
  lilás com fundo realçado (orçado), verde (aprovado); cancelado fica escurecido e riscado e **não soma em lugar nenhum**.
  Selos “Negociar” / “Aguardando aprovação”; gestor e planejamento veem “✓ Aprovar” no item orçado.
  Item sem valor que ganha valor vira Estimado sozinho.
- Atalhos de filtro: Sem valor (N) · Para negociar (N) · Esperando aprovação (N) · Aprovados (N) · Cancelados (N).
  Dá para ligar vários ao mesmo tempo (ex.: Sem valor + Para negociar); “Limpar filtro” desliga todos.
- **Item aprovado:** só gestor/planejamento mudam situação, quantidade, frequência, valor unitário ou tiram da planilha (regra no banco);
  descritivo, fornecedor, produção e responsável seguem livres. Ao sair de Estimado, o valor estimado fica guardado (ⓘ no V. total mostra).
- **Quantidade:** item novo sem memória entra com Qtd 1. Item com valor unitário e Qtd 0 mostra ⚠ “Falta a quantidade: o total fica zero”.
- **Contrato:** só se o evento tiver "Exigir contratos?" marcado (migration 34): item (não cancelado) acima de R$ 2.000,00 mostra “📄 Precisa de contrato · Subir assinado” (o link abre os Anexos do item);
  com um anexo do tipo Contrato a linha mostra “📄 Contrato anexado” (09/12/2026, migration 27).
- **Fornecedor em texto livre** com sugestões dos cadastrados. Nome sem cadastro grava normalmente e ganha o marcador **⚠**
  (não trava nada). A lista dos sem cadastro aparece na Visão geral.
- Edição direto na tabela, como Excel: Descritivo, Fornecedor, Qtd, Freq., V. unit., Contrato, Produção e Resp.; grava ao sair da célula;
  Enter desce para a mesma coluna da linha de baixo. Números no formato brasileiro (1.234,50).
- Item com memória: selo “▸ nome da memória”; quantidade travada (vem da memória); nas memórias com R$ (Piso, Gradil, Com. visual,
  Forração, Cenografia, Banheiros) frequência e valor unitário também travam. O selo abre a tela da memória.
- Subtotal por categoria na coluna V. total; “TOTAL DO EVENTO” (ou “TOTAL (filtrado)” com filtro).
- “×” tira o item da planilha **arquivando** (não apaga; se for adicionado de novo pelo catálogo, volta como estava).
- Sem coluna Pagamento. “Conferência” abre a Conferência em campo (tela 19). “Exportar p/ Sheets” aparece desabilitado (em breve).
- Submenu lateral da Planilha lista as memórias ligadas no checklist.

**Pendências:**
- Nenhuma (as 10 memórias estão prontas).

## 6. Adicionar itens do catálogo
Arquivo do protótipo: `prototipo/ItemCatalogo.html`

**Objetivo:** Escolher de uma vez os itens que o evento vai contratar.

**Como chegar:** Planilha → “+ Item do catálogo”.

**Blocos:**
- **Topo:** “← Planilha”, evento, busca e explicação: fornecedor e valores se preenchem depois.
- **Filtros e atalho:** Categorias e “+ Usar modelo de outro evento”.
- **Lista por categoria:** Cada categoria mostra quantos itens estão selecionados. Cada item: nome, unidade e memória (ex.: “M² · memória: piso”), com selo “Já na planilha” (travado) ou “Calcula”.
- **Rodapé fixo:** “N itens selecionados”, Cancelar e “Adicionar N”. Link “Não achou? Cadastrar novo item no catálogo”.

**Regras:**
- Itens que já estão na planilha aparecem marcados e travados.
- Ao adicionar, cada item copia do catálogo o tipo de memória e a unidade (gatilho no banco).

**Dados:** `catalogo_itens, categorias, planilha_itens`

**Quem pode:** Equipe do evento e gestor/planejamento.

**Na versão real (29/11/2026, `telas/adicionar-itens.html?id=`):**
- Busca sem acento, filtro por categoria, contador por categoria, rodapé fixo “N itens selecionados · Adicionar N”.
- Memória mostrada com os 10 nomes da v0.3 (ex.: “M² · memória: Gradil e tendas”) e selo “Calcula”.
- “+ Usar itens de outro evento”: escolhe um evento e marca os itens dele que ainda não estão nesta planilha.
- Item que foi tirado (arquivado) volta ao ser marcado de novo, em vez de duplicar.

**Pendências:**
- “+ Cadastrar novo item no catálogo”: só gestor/planejamento; abre a janela Novo item (seção 7). Os demais veem “Peça ao gestor ou ao planejamento”.

## 7. Novo item no catálogo
Arquivo do protótipo: `prototipo/NovoItem.html`

**Objetivo:** Criar um item que fica disponível para todos os eventos da EXP.

**Como chegar:** Adicionar itens do catálogo → “Cadastrar novo item”, ou Cadastros → Catálogo.

**Blocos:**
- **Campos:** Nome do item, Categoria (8 opções), Unidade padrão (UND, M², ML, PCT, Diária).
- **Como a quantidade é definida?:** “Digitada direto” (ex.: 1 gerador, 40 seguranças) ou “Calculada por memória de cálculo”.
- **Modelo de memória:** Lista que só se habilita quando a quantidade é calculada.
- **Ações:** Cancelar e Salvar item.

**Regras:**
- Nome não pode repetir dentro da mesma categoria.

**Na versão real (30/11/2026):** janela dentro de Adicionar itens (não é tela separada).
- Campos: Nome (já vem com o que estava na busca), Categoria (já vem com a categoria filtrada), Unidade (UND, M², ML, PCT, Diária, Verba ou outra),
  Memória de cálculo (“Nenhuma” = quantidade e valor digitados, ou uma das 10). Avisa se a tela da memória está desligada no evento.
- “Marcar para adicionar a este evento” (ligado por padrão): o item novo já vem marcado na lista.
- Nome repetido na mesma categoria (sem diferenciar maiúsculas): avisa; se o item estava desativado, ele volta com os dados novos.
- **Editar item:** centralizado em **Cadastros · Catálogo de itens** (seção 25). Em Adicionar itens fica só “+ Cadastrar novo item”
  e o link “editar itens em Cadastros”; cada item mostra o “Último orçado/fechado: R$ … · Evento”.

**Dados:** `catalogo_itens, categorias`

**Quem pode:** Só gestor e planejamento.

**Pendências:**
- A lista de modelos de memória deve mostrar os 10 tipos da v0.3.

## 8. Detalhe do item
Arquivo do protótipo: `prototipo/ItemDetalhe.html`

**Objetivo:** Tudo sobre um item contratado: contratação, valores, memória, cronograma e anexos.

**Como chegar:** Planilha → clicar no item.

**Blocos:**
- **Topo:** “← Planilha”, evento · categoria, nome do item e “Remover item”.
- **Status:** Contrato (Concluído, Pendente, Em andamento, Cancelado), Produção (Pendente, Em andamento, Concluído) e Pagamento (vem das parcelas).
- **Contratação:** Descritivo da contratação, Fornecedor (com “+ Cadastrar fornecedor”), Responsável e Observação.
- **Quantidade e valor:** Quantidade (travada: “calculada pela memória”), Unidade, Frequência (diárias), Valor unitário e a conta “450 × 1 × R$ = total”.
- **Memória de cálculo:** Resumo das linhas (ex.: Entrada principal · 3 × 10×10 = 300 m²) com “Editar”.
- **Parcelas:** “+ Parcela”, lista com condição, D-x e status, “Programado R$ de R$ · 100%”.
- **No cronograma:** Montagem D-9 a D-7, Desmontagem D+1, com “Ver”.
- **Anexos:** “+ Arquivo” e lista de arquivos com data.
- **Rodapé:** Cancelar e Salvar.

**Regras:**
- Com memória, a quantidade fica travada.
- Remover o item apaga também as linhas da memória (cascata).

**Dados:** `planilha_itens, fornecedores, usuarios, mem_*, cronograma_linhas, cronograma_marcacoes, anexos`

**Quem pode:** Equipe do evento e gestor/planejamento.

**Na versão real (29/11/2026, `telas/item.html?id=<evento>&item=<item>`):**
- Abre clicando no nome do item na planilha.
- **Status:** Situação (mesmas regras da planilha; “✓ Aprovar valor” para gestor/planejamento) e Produção. Sem Pagamento/Parcelas.
- **Contratação:** Descritivo, Fornecedor (texto livre, ⚠ sem cadastro; “+ Cadastrar fornecedor” só gestor/planejamento, 19/12/2026),
  Responsável e **Observação** (só existe aqui).
- **Quantidade e valor:** Qtd, Unidade, Frequência, Valor unitário com as travas (memória / item aprovado) e o motivo embaixo;
  conta “Qtd × Freq. × R$ = total”; estimativa guardada com a diferença; alertas de quantidade faltando e de contrato.
- **Memória de cálculo** (nº de linhas e resultado que sobe) e **No cronograma** (fases com D-x, e “Abrir cronograma →” se a tela estiver ligada no evento): só leitura.
- **Anexos** (09/12/2026, migration 27): “+ Arquivo” (ou soltar os arquivos na caixa), com o tipo Contrato, Orçamento, Foto ou Outro;
  até 25 MB por arquivo; lista com nome, tipo, tamanho, quando e quem enviou; clicar abre o arquivo (link de 5 min); × apaga.
  “Subir contrato assinado” no alerta de contrato abre a escolha já com o tipo Contrato; com contrato anexado o alerta vira “📄 Contrato anexado ✓”.
  `item.html?…#anexos` abre rolado nos anexos.
- **Salvar** grava só o que mudou (aviso ao sair sem salvar). Ao sair de Estimado grava a situação antes dos valores (a estimativa
  guardada é a de antes); ao aprovar, grava os valores antes.
- “Remover item” virou **“Tirar da planilha”** (arquiva; não aparece em item aprovado para quem não é gestor/planejamento).

**Pendências:**
- Nenhuma (cadastro de fornecedor feito em 19/12/2026).

## 9. Memória · Comunicação visual
Arquivo do protótipo: `prototipo/ComVisual.html`

**Objetivo:** Peças de comunicação visual com medidas e valor.

**Como chegar:** Planilha de trabalho → submenu lateral da memória, ou Detalhe do item → “Editar memória”.

**Blocos:**
- **Cabeçalho:** Caminho Eventos / [Evento] / Planilha de trabalho, nome da memória e botão “+ Novo item”, que abre a janela de inclusão.
- **Indicadores:** Item na planilha (Comunicação visual) e Linhas (3 itens · 23,24 m²).
- **Colunas:** Item · Código · Largura (m) · Altura (m) · M² (calculado) · Valor total
- **Cartão “Vai para a planilha de trabalho”:** Mostra em destaque o resultado que sobe para o item da planilha (valor em R$ ou quantidade).
- **Tabela estilo Excel:** Enter cria a próxima linha, Tab avança de célula; dá para colar várias linhas do Excel de uma vez. A última linha vazia é a de inclusão rápida. O “×” remove a linha.
- **Linha de total e legenda:** Totais das colunas numéricas e legenda das células: calculado (não editável) e bloqueado para o item escolhido.

**Regras:**
- M² = largura × altura (não editável).
- O valor total é digitado por linha.
- Sobe para a planilha: soma dos valores (e a soma dos m² como quantidade).

**Dados:** `mem_com_visual`

**Quem pode:** Equipe do evento e gestor/planejamento.

**Na versão real (29/11/2026):** mesma tela das outras memórias (`app/memoria.html?id=<evento>&tipo=com_visual`): grade estilo Excel, colar do Excel, setor do evento, “Vai para a planilha”, trava de item aprovado. Linha nova: digite o nome da peça na última linha.

## 10. Memória · Forração
Arquivo do protótipo: `prototipo/Forracao.html`

**Objetivo:** Forração por local, com estilo, cor e preço por m².

**Como chegar:** Planilha de trabalho → submenu lateral da memória, ou Detalhe do item → “Editar memória”.

**Blocos:**
- **Cabeçalho:** Caminho Eventos / [Evento] / Planilha de trabalho, nome da memória e botão “+ Novo item”, que abre a janela de inclusão.
- **Indicadores:** Item na planilha e Linhas (3 itens · 136 m²).
- **Colunas:** Item · Código · Estilo · Largura · Altura · M² · Preço und. · Qtd · Total · Local de aplicação · Cor
- **Cartão “Vai para a planilha de trabalho”:** Mostra em destaque o resultado que sobe para o item da planilha (valor em R$ ou quantidade).
- **Tabela estilo Excel:** Enter cria a próxima linha, Tab avança de célula; dá para colar várias linhas do Excel de uma vez. A última linha vazia é a de inclusão rápida. O “×” remove a linha.
- **Linha de total e legenda:** Totais das colunas numéricas e legenda das células: calculado (não editável) e bloqueado para o item escolhido.

**Regras:**
- M² = largura × altura.
- Total = M² × preço und. × quantidade.
- Sobe para a planilha: soma dos totais (e dos m²).

**Dados:** `mem_forracao`

**Quem pode:** Equipe do evento e gestor/planejamento.

**Na versão real (29/11/2026):** mesma tela das outras memórias (`app/memoria.html?id=<evento>&tipo=forracao`): grade estilo Excel, colar do Excel, setor do evento, “Vai para a planilha”, trava de item aprovado. Linha nova: digite o nome na última linha.

## 11. Memória · Cenografia geral
Arquivo do protótipo: `prototipo/Cenografia.html`

**Objetivo:** Peças de cenografia com controle de teto orçamentário.

**Como chegar:** Planilha de trabalho → submenu lateral da memória, ou Detalhe do item → “Editar memória”.

**Blocos:**
- **Cabeçalho:** Caminho Eventos / [Evento] / Planilha de trabalho, nome da memória e botão “+ Novo item”, que abre a janela de inclusão.
- **Indicadores:** Item na planilha, Teto orçamentário somado e “Acima do teto: N itens”.
- **Colunas:** Item · Descritivo · Preço und. · Qtd · Total · Teto orçamentário · Dentro/Acima · Local de aplicação · Cor
- **Cartão “Vai para a planilha de trabalho”:** Mostra em destaque o resultado que sobe para o item da planilha (valor em R$ ou quantidade).
- **Tabela estilo Excel:** Enter cria a próxima linha, Tab avança de célula; dá para colar várias linhas do Excel de uma vez. A última linha vazia é a de inclusão rápida. O “×” remove a linha.
- **Linha de total e legenda:** Totais das colunas numéricas e legenda das células: calculado (não editável) e bloqueado para o item escolhido.

**Regras:**
- Total = preço und. × quantidade.
- Selo “Acima” quando o total passa do teto orçamentário da linha.
- Sobe para a planilha: soma dos totais.

**Dados:** `mem_cenografia`

**Quem pode:** Equipe do evento e gestor/planejamento.

**Na versão real (29/11/2026):** mesma tela das outras memórias (`app/memoria.html?id=<evento>&tipo=cenografia`): grade estilo Excel, colar do Excel, setor do evento, “Vai para a planilha”, trava de item aprovado. Selo “Acima”/“Dentro” só quando a linha tem teto. Indicadores: teto somado (R$) e “Acima do teto: N itens”.

**Pendências:**
- Confirmar se o “Preço Duzão” da planilha v3 é o teto orçamentário.

## 12. Memória · Piso e fechamentos
Arquivo do protótipo: `prototipo/PisoFechamentos.html`

**Objetivo:** Pisos, escadas, arquibancadas, rampas e fechamentos com área ou metragem linear.

**Como chegar:** Planilha de trabalho → submenu lateral da memória, ou Detalhe do item → “Editar memória”.

**Blocos:**
- **Cabeçalho:** Caminho Eventos / [Evento] / Planilha de trabalho, nome da memória e botão “+ Novo item”, que abre a janela de inclusão.
- **Indicadores:** Itens na planilha (Pisos · Fechamentos), Área total (336 m²) e Metragem linear (40 m).
- **Colunas:** Item (Piso, Escada, Arquibancada, Fechamento, Rampa) · Posicionamento · Altura · Qtd · Largura · Comprimento · Área M² · Metragem linear · Valor unitário · Valor
- **Cartão “Vai para a planilha de trabalho”:** Mostra em destaque o resultado que sobe para o item da planilha (valor em R$ ou quantidade).
- **Tabela estilo Excel:** Enter cria a próxima linha, Tab avança de célula; dá para colar várias linhas do Excel de uma vez. A última linha vazia é a de inclusão rápida. O “×” remove a linha.
- **Linha de total e legenda:** Totais das colunas numéricas e legenda das células: calculado (não editável) e bloqueado para o item escolhido.

**Regras:**
- Área M² só abre para Piso, Escada, Arquibancada e Rampa: sugere qtd × largura × comprimento e aceita ajuste.
- Metragem linear só abre para Fechamento.
- Valor = valor unitário × área (ou × metragem linear no Fechamento).
- Linha sem item escolhido: erro.
- Sobe para a planilha: soma dos valores; quantidade = área total.

**Dados:** `mem_piso_fechamento`

**Quem pode:** Equipe do evento e gestor/planejamento.


**Na versão real (29/11/2026, `app/memoria.html?id=<evento>&tipo=<tipo>[&item=<item>]`, tela única configurada em `js/memoria-config.js`):**
- Abre pelo selo “▸ memória” na planilha, pelo “Abrir memória →” do Detalhe do item ou pelo submenu lateral da Planilha.
- Grade estilo Excel: grava ao sair da célula; Enter desce; Tab avança; **colar várias linhas do Excel** (começando pela coluna
  Item na linha vazia, ou por cima de linhas existentes); última linha = escolher o item para incluir; “×” apaga a linha.
  “+ Nova linha” leva até a linha de inclusão (no lugar da janela do protótipo).
- **Setor**: lista dos setores do evento + “+ Novo setor…” (pendência 8 resolvida nesta memória).
- Cartão “Vai para a planilha de trabalho” (valor e quantidade) + indicadores; linha de total; legenda calculado / em branco.
- Item “Sem valor” que ganha valor pela memória vira “Estimado”.
- Item **aprovado**: memória só leitura para quem não é gestor/planejamento (trava no banco, migration 6).
- Se o evento não tem o item desta memória na planilha, a tela oferece “+ Adicionar … à planilha”.
- Área sugerida (qtd × largura × comprimento) acompanha as medidas até ser ajustada à mão; trocar para Fechamento limpa a área.

**Pendências:**
- Pendência 4 (quantidade que sobe = só a área) segue a confirmar.

## 13. Memória · Gradil e tendas
Arquivo do protótipo: `prototipo/GradilTendas.html`

**Objetivo:** Tendas, balcões, gradil e fechamentos em lona, com medidas calculadas.

**Como chegar:** Planilha de trabalho → submenu lateral da memória, ou Detalhe do item → “Editar memória”.

**Blocos:**
- **Cabeçalho:** Caminho Eventos / [Evento] / Planilha de trabalho, nome da memória e botão “+ Novo item”, que abre a janela de inclusão.
- **Indicadores:** Tendas (450 m²), Fechamento em lona (108 m²), Gradil (160 ML) e Itens na planilha.
- **Colunas:** Item (Tenda, Balcão, Gradil, Fechamento em lona) · Posicionamento · Estilo (Tubular, Balcão, Gradil, Lona, Calhada, Arco, Avance) · Qtd · Largura (ML) · Compr. (ML) · Altura · Tendas (M²) · Lonas (M²) · Gradil (ML) · Valor unit. · Valor total
- **Cartão “Vai para a planilha de trabalho”:** Mostra em destaque o resultado que sobe para o item da planilha (valor em R$ ou quantidade).
- **Tabela estilo Excel:** Enter cria a próxima linha, Tab avança de célula; dá para colar várias linhas do Excel de uma vez. A última linha vazia é a de inclusão rápida. O “×” remove a linha.
- **Linha de total e legenda:** Totais das colunas numéricas e legenda das células: calculado (não editável) e bloqueado para o item escolhido.

**Regras:**
- Tendas (M²) só para Tenda: qtd × largura × comprimento.
- Lonas (M²) só para Fechamento em lona: qtd × largura × 2,70.
- Gradil (ML) só para Gradil: qtd × 2.
- As três colunas calculadas nunca são editáveis.
- Valor total: Tenda e Balcão = qtd × unitário; Lona = M² × unitário; Gradil = ML × unitário.
- Indicadores do topo: valor em R$ de cada tipo (todas as linhas do tipo somadas, de qualquer estilo) com a medida embaixo:
  Tendas (m²) · Fechamento em lona (m²) · Gradil (ML) · Balcão (un, só se houver).
- **Fechamento em lona: o valor total pode ser digitado** (30/11/2026). Digitado vale no lugar do cálculo (aparece em amarelo);
  vazio mostra o calculado em cinza e volta a valer o cálculo. Os outros itens só têm o valor calculado.

**Dados:** `mem_gradil_tenda`

**Quem pode:** Equipe do evento e gestor/planejamento.


**Na versão real (29/11/2026, `app/memoria.html?id=<evento>&tipo=<tipo>[&item=<item>]`, tela única configurada em `js/memoria-config.js`):**
- Abre pelo selo “▸ memória” na planilha, pelo “Abrir memória →” do Detalhe do item ou pelo submenu lateral da Planilha.
- Grade estilo Excel: grava ao sair da célula; Enter desce; Tab avança; **colar várias linhas do Excel** (começando pela coluna
  Item na linha vazia, ou por cima de linhas existentes); última linha = escolher o item para incluir; “×” apaga a linha.
  “+ Nova linha” leva até a linha de inclusão (no lugar da janela do protótipo).
- **Setor**: lista dos setores do evento + “+ Novo setor…” (pendência 8 resolvida nesta memória).
- Cartão “Vai para a planilha de trabalho” (valor e quantidade) + indicadores; linha de total; legenda calculado / em branco.
- Item “Sem valor” que ganha valor pela memória vira “Estimado”.
- Item **aprovado**: memória só leitura para quem não é gestor/planejamento (trava no banco, migration 6).
- Se o evento não tem o item desta memória na planilha, a tela oferece “+ Adicionar … à planilha”.
- Trocar o item limpa as medidas que não valem para ele e sugere o estilo (Gradil → Gradil, Balcão → Balcão, Lona → Lona, altura 2,70).

**Pendências:**
- Pendência 3: **Tenda = qtd × unitário** (preço por tenda, como está no banco). Se o preço da tenda for por m², a regra muda.

## 14. Memória · Banheiros químicos
Arquivo do protótipo: `prototipo/Banheiros.html`

**Objetivo:** Banheiros por local, comuns e PNE, comparados ao necessário pelo público.

**Como chegar:** Planilha de trabalho → submenu lateral da memória, ou Detalhe do item → “Editar memória”.

**Blocos:**
- **Cabeçalho:** Caminho Eventos / [Evento] / Planilha de trabalho, nome da memória e botão “+ Novo item”, que abre a janela de inclusão.
- **Indicadores:** 40 unidades, Comuns + PNE (35 + 5) e Necessário pelo público.
- **Colunas:** Referencial · Setor · Local · Qtd normal · Unit. normal · Qtd PNE · Unit. PNE · Total (un) · Valor normais · Valor PNE · Valor total
- **Cartão “Vai para a planilha de trabalho”:** Mostra em destaque o resultado que sobe para o item da planilha (valor em R$ ou quantidade).
- **Tabela estilo Excel:** Enter cria a próxima linha, Tab avança de célula; dá para colar várias linhas do Excel de uma vez. A última linha vazia é a de inclusão rápida. O “×” remove a linha.
- **Linha de total e legenda:** Totais das colunas numéricas e legenda das células: calculado (não editável) e bloqueado para o item escolhido.

**Regras:**
- Total = quantidade + PNE.
- Compara com o necessário pelo público (3.000 ÷ 80 = 38): “Atende · sobram 2”.
- Valor normais = qtd normal × unit. normal; Valor PNE = qtd PNE × unit. PNE; Valor total = normais + PNE (30/11/2026, migration 9).
- Sobe para a planilha: o **valor total** (normais + PNE) como valor do item e o total de unidades como quantidade.
  Na planilha, unitário e frequência do item deixam de valer (aparecem “—”), como nas outras memórias com R$.

**Dados:** `mem_banheiro, parametros_dimensionamento`

**Quem pode:** Equipe do evento e gestor/planejamento.

**Na versão real (29/11/2026):** mesma tela das outras memórias (`app/memoria.html?id=<evento>&tipo=banheiro`): grade estilo Excel, colar do Excel, setor do evento, “Vai para a planilha”, trava de item aprovado. Linha nova pelo Referencial. Quantidades inteiras. Compara com o necessário pelo público (parâmetro de dimensionamento): “Atende · sobram N” ou “Faltam N”. Setor virou a lista do evento.


## 15. Memória · Barricadas
Arquivo do protótipo: `prototipo/Barricadas.html`

**Objetivo:** Peças de barricada por tipo e setor.

**Como chegar:** Planilha de trabalho → submenu lateral da memória, ou Detalhe do item → “Editar memória”.

**Blocos:**
- **Cabeçalho:** Caminho Eventos / [Evento] / Planilha de trabalho, nome da memória e botão “+ Novo item”, que abre a janela de inclusão.
- **Indicadores:** 46 peças, com o total de cada tipo.
- **Colunas:** Tipo de peça (Barricada reta, Curva direita, Curva esquerda) · Setor · Quantidade
- **Cartão “Vai para a planilha de trabalho”:** Mostra em destaque o resultado que sobe para o item da planilha (valor em R$ ou quantidade).
- **Tabela estilo Excel:** Enter cria a próxima linha, Tab avança de célula; dá para colar várias linhas do Excel de uma vez. A última linha vazia é a de inclusão rápida. O “×” remove a linha.
- **Linha de total e legenda:** Totais das colunas numéricas e legenda das células: calculado (não editável) e bloqueado para o item escolhido.

**Regras:**
- Resumo por tipo vai para o fornecedor.
- Sobe para a planilha: total de peças.

**Dados:** `mem_barricada`

**Quem pode:** Equipe do evento e gestor/planejamento.

**Na versão real (29/11/2026):** mesma tela das outras memórias (`app/memoria.html?id=<evento>&tipo=barricada`): grade estilo Excel, colar do Excel, setor do evento, “Vai para a planilha”, trava de item aprovado. Linha nova escolhendo o tipo de peça. Indicadores com o total de cada tipo (resumo para o fornecedor).


## 16. Memória · Painel de LED
Arquivo do protótipo: `prototipo/PainelLed.html`

**Objetivo:** Painéis de LED por local com metragem.

**Como chegar:** Planilha de trabalho → submenu lateral da memória, ou Detalhe do item → “Editar memória”.

**Blocos:**
- **Cabeçalho:** Caminho Eventos / [Evento] / Planilha de trabalho, nome da memória e botão “+ Novo item”, que abre a janela de inclusão.
- **Indicadores:** 48 m², Item na planilha e Painéis (3).
- **Colunas:** Local · Descrição · Dimensão (L × A) · Metros totais (m²)
- **Cartão “Vai para a planilha de trabalho”:** Mostra em destaque o resultado que sobe para o item da planilha (valor em R$ ou quantidade).
- **Tabela estilo Excel:** Enter cria a próxima linha, Tab avança de célula; dá para colar várias linhas do Excel de uma vez. A última linha vazia é a de inclusão rápida. O “×” remove a linha.
- **Linha de total e legenda:** Totais das colunas numéricas e legenda das células: calculado (não editável) e bloqueado para o item escolhido.

**Regras:**
- Metros totais = largura × altura (calculado).
- Sobe para a planilha: total de m².

**Dados:** `mem_painel_led`

**Quem pode:** Equipe do evento e gestor/planejamento.

**Na versão real (29/11/2026):** mesma tela das outras memórias (`app/memoria.html?id=<evento>&tipo=painel_led`): grade estilo Excel, colar do Excel, setor do evento, “Vai para a planilha”, trava de item aprovado. Linha nova pelo Local. Largura e altura em colunas separadas.

## 17. Memória · Mesas e cadeiras
Arquivo do protótipo: `prototipo/MesasCadeiras.html`

**Objetivo:** Mesas e cadeiras por local e tipo.

**Como chegar:** Planilha de trabalho → submenu lateral da memória, ou Detalhe do item → “Editar memória”.

**Blocos:**
- **Cabeçalho:** Caminho Eventos / [Evento] / Planilha de trabalho, nome da memória e botão “+ Novo item”, que abre a janela de inclusão.
- **Indicadores:** 42 mesas · 168 cadeiras e o resumo por tipo.
- **Colunas:** Local · Descrição · Mesas · Cadeiras · Tipo (Madeira, Plástico)
- **Cartão “Vai para a planilha de trabalho”:** Mostra em destaque o resultado que sobe para o item da planilha (valor em R$ ou quantidade).
- **Tabela estilo Excel:** Enter cria a próxima linha, Tab avança de célula; dá para colar várias linhas do Excel de uma vez. A última linha vazia é a de inclusão rápida. O “×” remove a linha.
- **Linha de total e legenda:** Totais das colunas numéricas e legenda das células: calculado (não editável) e bloqueado para o item escolhido.

**Regras:**
- Resumo por tipo: Madeira (12 mesas · 48 cadeiras), Plástico (30 · 120).
- Sobe para a planilha: totais de mesas e cadeiras.

**Dados:** `mem_mesas_cadeiras`

**Quem pode:** Equipe do evento e gestor/planejamento.

**Na versão real (29/11/2026):** mesma tela das outras memórias (`app/memoria.html?id=<evento>&tipo=mesas_cadeiras`): grade estilo Excel, colar do Excel, setor do evento, “Vai para a planilha”, trava de item aprovado. Linha nova pelo Local. Resumo Madeira / Plástico no topo. Quantidade que sobe: mesas + cadeiras (pendência 4).

**Pendências:**
- Decidir se a quantidade do item é mesas + cadeiras somadas (como está no banco) ou se vira dois itens.

## 18. Memória · Mobília
Arquivo do protótipo: `prototipo/Mobilia.html`

**Objetivo:** Mobília por local, com fornecedor do cadastro.

**Como chegar:** Planilha de trabalho → submenu lateral da memória, ou Detalhe do item → “Editar memória”.

**Blocos:**
- **Cabeçalho:** Caminho Eventos / [Evento] / Planilha de trabalho, nome da memória e botão “+ Novo item”, que abre a janela de inclusão.
- **Indicadores:** 26 peças, Item na planilha e número de fornecedores.
- **Colunas:** Local · Item · Quantidade · Fornecedor (do cadastro, com “+ Cadastrar”)
- **Cartão “Vai para a planilha de trabalho”:** Mostra em destaque o resultado que sobe para o item da planilha (valor em R$ ou quantidade).
- **Tabela estilo Excel:** Enter cria a próxima linha, Tab avança de célula; dá para colar várias linhas do Excel de uma vez. A última linha vazia é a de inclusão rápida. O “×” remove a linha.
- **Linha de total e legenda:** Totais das colunas numéricas e legenda das células: calculado (não editável) e bloqueado para o item escolhido.

**Regras:**
- O fornecedor vem do cadastro da empresa.
- Sobe para a planilha: total de peças.

**Dados:** `mem_mobilia, fornecedores`

**Quem pode:** Equipe do evento e gestor/planejamento.

**Na versão real (29/11/2026):** mesma tela das outras memórias (`app/memoria.html?id=<evento>&tipo=mobilia`): grade estilo Excel, colar do Excel, setor do evento, “Vai para a planilha”, trava de item aprovado. Linha nova pelo nome do item. Fornecedor escolhido do cadastro (Cadastros → Fornecedores, feito em 19/12/2026).

## 19. Conferência em campo
Arquivos: `telas/conferencia.html` (`?id=<evento>`; `&fase=operacao` abre noutra fase) · desenho antigo: `prototipo/Conferencia.html`

**Objetivo:** Conferir o que chegou contra o que foi contratado, por fase. Feita para o celular, no local do evento.

**Como chegar:** Planilha → “Conferência”. A sugestão de conferência dos agentes também abre aqui.

**Blocos:**
- **Topo:** “← Planilha”, evento e D-x de hoje.
- **Fases:** Montagem, Operação e Desmontagem. Abre na de hoje: antes do evento é Montagem, nos dias dele é Operação, depois é Desmontagem.
- **Progresso:** “2 de 6 itens conferidos”, barra e contador de divergências.
- **Cartão por item:** nome, descritivo e fornecedor, selo (A conferir, Conforme, Divergente), Contratado, campo “Chegou”, botões ✓ Conforme, Divergente e 📷 (com a quantidade de fotos), quem conferiu e quando.
- **Mostrar também os não fechados:** no fim da lista; eles entram com o selo da situação.

**Regras:**
- Entram os itens de Aprovado em diante e os que já foram conferidos. Cancelados e custos de artista não entram.
- Ordem pelo dia do item no cronograma, naquela fase: hoje, dias que já passaram, próximos e, no fim, os que não estão no cronograma.
- Um registro por item e por fase.
- **✓ Conforme** preenche “Chegou” com a quantidade contratada. Número digitado igual também é Conforme; diferente vira **Divergente** e pergunta “O que aconteceu?”.
- Apagar o número de “Chegou” desfaz a conferência (volta para A conferir).
- O contratado é guardado no momento da conferência. Se a planilha mudar depois, aparece “Na planilha agora: …”.
- Divergência aparece nos alertas do Vigia.
- Nenhum valor em R$.

**Dados:** `conferencias, v_planilha, v_cronograma, anexos`

**Quem pode:** Toda a equipe do evento confere e manda fotos. Apagar foto: só gestor e planejamento.

## 20. Evento · Cronograma
Arquivo do protótipo: `prototipo/Cronograma.html`

**Objetivo:** Quando cada estrutura monta, opera e desmonta, por setor, dia e período.

**Como chegar:** Evento → aba Cronograma.

**Blocos:**
- **Ações:** Imprimir, “+ Setor” e “+ Atividade”.
- **Legenda e filtros:** M · Montagem, O · Operação, D · Desmontagem; “Cada dia em 3 períodos: manhã · tarde · noite”; Mostrar (todos os setores ou um) e “Expandir tudo”.
- **Grade:** Colunas D-8 … EVENTO … D+2 com o dia da semana, cada uma com manhã, tarde e noite.
- **Marcos do evento:** Primeira linha, vinda de Artístico e Documentação: ◆ prazos e vistorias, ♪ passagem de som, ★ show.
- **Setores:** Grupos (Portaria, Palco, Área VIP, Praça de alimentação) com contagem de estruturas, alça para arrastar e setas ↑ ↓ para ordenar.
- **Linhas:** Estrutura com resumo (ex.: “Entrada principal · 3 × 10×10 · [Fornecedor A]”); ▸ abre as linhas da memória (ex.: Escada do palco, Fechamento frente do palco). Atividades avulsas em itálico (Vistoria AVCB, Passagem de som).

**Regras:**
- Só estruturas: itens de Staff são recusados (vão para a aba Mão de obra, seção 34).
- As marcações guardam o dia relativo; mudou a data do evento, a grade acompanha.

**Na versão real (29/11/2026, `cronograma.html?id=`):**
- Grade de D-7 até o fim do evento + 2 (estende sozinha para caber marcações; “◀ mostrar dia antes / depois ▶”); dias do evento como
  EVENTO (EVENTO 1, 2… se durar mais de um dia); hoje com traço no topo; primeira coluna fixa ao rolar.
- Clique: vazio → M → O → D → vazio. Arrastar na linha pinta vários períodos com a mesma fase. Grava ao soltar o mouse.
- Cores M âmbar · O roxo · D azul, sempre com a letra na célula (validadas para daltonismo).
- Marcos: ◆ prazo de documento (só com a Documentação ligada), ♪ passagem de som, ★ show; período pela hora (sem hora = manhã); dica ao passar o mouse.
- Setores: “+ Setor”, ↑ ↓ para ordenar, ✎ renomear, “+” estrutura no setor, × apagar (linhas do setor saem do cronograma; nas memórias ficam sem setor).
  No lugar da alça de arrastar do protótipo, setas.
- “+ Estrutura”: escolhe item da planilha (só categorias de estrutura; Staff nem aparece e o banco recusa) e o setor.
- “+ Atividade”: linha avulsa (itálico) com título, setor e **responsável** (19/12/2026, migration 38). Vira uma **tarefa manual** com prazo
  de 2 dias para o responsável (só quem está na equipe do evento). Embaixo do nome: “☐ Fulano · até 21/12” (vermelho se atrasada) ou
  “✓ feita · Fulano”; clicar abre o painel da tarefa. Clicar no nome da atividade abre **Editar atividade** (renomear e trocar o responsável
  da tarefa aberta). Atividades sem tarefa (as antigas e as da importação) mostram “+ Criar tarefa”.
  Concluir a tarefa marca a atividade com ✓; renomear a atividade muda o título da tarefa aberta; apagar a atividade cancela a tarefa aberta.
- ▸ abre as linhas da memória de cálculo daquele item (as do setor ou sem setor); marcar uma delas cria a linha filha com os próprios dias.
- Filtro por setor, Expandir/Recolher tudo, Imprimir (versão sem menu e botões).
- × na linha tira do cronograma (o item continua na planilha).

**Dados:** `setores, cronograma_linhas, cronograma_marcacoes, v_cronograma, v_cronograma_marcos`

**Quem pode:** Equipe do evento e gestor/planejamento.

## 21. Evento · Artístico
Arquivo do protótipo: `prototipo/Atracoes.html`

**Objetivo:** Atrações, horários, custos, hospedagem e transporte.

**Como chegar:** Evento → aba Artístico.

**Blocos:**
- **Lista de atrações:** “+ Atração” e cartões com nome, show e passagem de som.
- **Atração selecionada:** Contato da produção, Passagem de som (data e hora), Show (data, hora e duração).
- **Cachê e alimentação:** Tipo · Qtd · Total · Status, com “Ver parcelas”.
- **Hospedagem:** “+ Hotel” e tabela Hotel · Quem · Check-in / out.
- **Roomlist:** Por hotel: “Importar lista”, “Exportar p/ hotel” e tabela Hóspede · Função · Tipo de quarto · Nº quarto.
- **Transporte:** “+ Trecho” e tabela Trecho · Veículo · Saída · Chegada · Origem → destino · Pax · Fornecedor / motorista (ou voo).

**Regras:**
- Passagem de som e show viram marcos no cronograma.
- Trechos: chegada na cidade, ida e volta da passagem de som, ida e volta do show, saída da cidade.

**Dados:** `atracoes, atracao_custos, hospedagens, roomlist, transportes, hoteis, fornecedores`

**Quem pode:** Equipe do evento e gestor/planejamento.

**Na versão real (02/12/2026, `artistico.html?id=&at=`):**
- Indicadores: Atrações · Custo do artístico (com total de cachês) · Hóspedes na roomlist · Trechos de transporte.
- Lista de atrações à esquerda (ordem pelo horário do show); “+ Atração” e “✎ Editar” (nome, tipo, passagem de som, show, duração, contato e telefone da produção; Apagar leva custos, hospedagens, roomlist e trechos).
- Passagem de som e show mostrados com data, hora e D-x; viram marcos no Cronograma (visão `v_cronograma_marcos`).
- **Custos do artista (02/12/2026, migration 23):** os 6 itens da atração na planilha (categoria Artístico): Item · Necessário? · Fornecedor · Qtd · Diárias · Unitário · Total · Situação.
  Botão **Necessário / Não necessário** (não necessário = Cancelado na planilha). Clique na linha edita fornecedor, quantidade, diárias, unitário e situação
  (membro não escolhe Aprovado em diante; item fechado só gestor/planejamento). Valor > 0 num item Sem valor vira Estimado. Item Orçado mostra **✓ Aprovar** para gestor/planejamento (igual à planilha; os demais veem "Aguardando aprovação"). Mostra quem recebe as tarefas
  (produtor de logística ou Planejamento). Tudo anda junto com a planilha e as tarefas.
- **Hospedagem:** “+ Hotel” escolhe um hotel do cadastro; gestor, planejamento e produtor cadastram um hotel novo ali mesmo (o freelancer pede a eles; 02/01/2027). Clique na linha mostra a roomlist dela.
- **Roomlist:** grade estilo Excel (Enter desce, última linha vazia inclui, colar várias linhas do Excel); “Importar lista” (colar Hóspede ⇥ Função ⇥ Tipo de quarto ⇥ Nº; aceita SGL/DBL/TPL); “Exportar p/ hotel” baixa um CSV que abre no Excel.
- **Transporte:** “+ Trecho” sugere o próximo trecho que falta, o veículo e Evento como destino/origem; ordenado pela saída.
- **Lineup (02/12/2026):** botões “Atrações | Lineup (grade de horários)”. Duas colunas como a planilha de lineup da EXP: **Shows** (do horário de início ao de término do evento; fora dele fica hachurado) e **Passagens de som** (10 h antes do início). Faixas de 5, 10, 15 ou 30 min.
  Arrastar numa faixa vazia cria o horário (escolhe a atração ou cria uma nova); arrastar o bloco muda o horário; puxar a borda de baixo muda a duração; clicar abre a edição.
  Intervalo entre dois shows aparece como **Troca de palco** (amarelo); linha **FIM** no término; horários encavalados ficam em vermelho com ⚠. “Copiar p/ Excel” copia as duas colunas faixa a faixa; “Imprimir”.
  Cada atração tem um show e uma passagem de som (duração da passagem nova: `passagem_som_min`).

**Pendências:**
- Confirmar os tipos de atração (artístico, staff, fornecedor, esportivo).
- Status e parcelas do cachê dependem de pagamentos.

## 22. Evento · Documentação
Arquivo do protótipo: `prototipo/Documentacao.html`

**Objetivo:** Acompanhar licenças e documentos até a aprovação.

**Como chegar:** Evento → aba Documentação.

**Blocos:**
- **Topo:** “+ Documento” e as etapas: Pendente → Protocolado → Em análise → Aprovado.
- **Cartão por documento:** Nome (CEMIG, AVCB, CODAU, Alvará), selo de status, Protocolo, Prazo (data · D-x ou “vence em N dias”), Emitido, Vistoria, Depende de (ex.: AVCB aprovado), Responsável.
- **Ações:** Ver arquivo, Anexar, Atualizar status, Protocolar.

**Regras:**
- Os documentos padrão nascem com o evento.
- Um documento pode depender de outro (Alvará depende do AVCB).
- O prazo em D-x vira marco no cronograma.

**Na versão real (29/11/2026, `documentacao.html?id=`):**
- Cartões ordenados pelo prazo; barra de etapas (verde = aprovado, lilás = andamento, vermelho = indeferido).
- Indicadores: Aprovados N / total · Atrasados · Vencendo em até 5 dias · Indeferidos.
- Prazo mostrado como data + D-x, “vence em N dias”, “vence hoje” ou “atrasado N dias”.
- **Protocolar** (pede o nº, grava a data de hoje como “Solicitado em”), **→ próxima etapa**, **✎ Editar** (status, protocolo, prazo por data
  — guardado como D-x —, solicitado, emitido, validade, vistoria com hora, responsável, depende de, descrição; Apagar).
- Aprovar preenche “Emitido” com hoje se estiver vazio.
- “Depende de”: aviso “⏳ Aguardando X aprovado” (não trava; ao protocolar pergunta). Não deixa criar dependência em círculo.
  Apagar um documento tira a dependência de quem dependia dele.
- **+ Documento**: tipos que ainda não estão no evento; gestor/planejamento podem criar um tipo novo (vale para todos os eventos, não é padrão).
- **Anexar** (09/12/2026): o botão do cartão abre os anexos do documento (protocolo, laudo, alvará…) e mostra “📎 N” quando há arquivos.
- Se a tela Documentação estiver desligada no evento, aparece um aviso (dados guardados, sem alertas).

**Dados:** `documentos, tipos_documento, anexos`

**Quem pode:** Equipe do evento e gestor/planejamento.

## 23. Evento · Pagamentos (fora do sistema)
Arquivo do protótipo: `prototipo/Pagamentos.html`

**Objetivo:** Fica como referência. Os pagamentos seguem no sistema atual da EXP.

**Como chegar:** Não se chega: a aba “em breve” saiu das telas em 28/12/2026. O que segue descreve só o protótipo.

**Blocos:**
- **Aviso:** “Desabilitado · Módulo de pagamentos pausado por enquanto.”
- **Indicadores:** Contratado, Programado em parcelas, Pago, Em atraso, Sem NF.
- **Fluxo no eixo do evento:** Barras por D-x (pago, a pagar, atrasado) no mesmo eixo do cronograma.
- **Parcelas:** Filtros Todas, Atrasadas, Aguardando NF, Próx. 7 dias; colunas Venc. · D-x · Item / atração · Fornecedor · Parcela · Condição · Valor · NF · Status e ações Dar baixa, Anexar NF, Comprovante.

**Regras:**
- Não há nada de pagamentos no banco além das situações e tarefas de Pagamento do item (`docs/tarefas.md`).

**Dados:** nenhum (o campo `pagamento_ref_externa` saiu do banco na migration 48).

**Quem pode:** —

## 24. Estoque (feito em 11/12/2026)
Design: `docs/superpowers/specs/2026-12-11-estoque-design.md` · wireframes "Estoque · …" no canvas.

**Objetivo:** Material próprio da EXP, onde está guardado e por onde anda (saídas e retornos por evento).

**Como chegar:** Menu lateral → Estoque (`estoque.html?aba=itens|movimentos|fretes|depositos|necessidades`).

**Blocos:**
- **Itens:** indicadores (itens/peças, fora agora, reservadas, manutenção, custo do estoque), chips por depósito, busca, tipo e situação;
  tabela ID · Item · Tipo · Grupo/subgrupo · Onde está · Total · Disponível · Reservado · Fora · Manutenção · Status; Necessidades e Fora agora.
- **Saídas e retornos:** indicadores, "Por evento" (fora/reservado, volta prevista, atrasado), filtros (tipo, depósito, evento, período) e
  tabela Data · Tipo · Item · Qtd · Depósito · Evento · Responsável · Lançado por · Obs. (reservas das listas aparecem como "Reserva"). Gestor/planejamento desfazem (×).
- **Listas de frete:** uma linha por evento com lista (etapa, itens, reservadas, saíram, última alteração).
- **Depósitos:** cartões e edição (nome, endereço, responsável, contato, como chegar/chave, ativo). Só desativa vazio.
- **Necessidades:** lista de compras (a comprar, comprado, cancelado).
- **Item** (`estoque-item.html?id=` / `?novo`): dados da planilha (tipo, tipo de produto, grupo, subgrupo, valor, custo und., lote, validade, status,
  observação, foto), onde está guardado (depósito, local, prateleira/gaveta, caixa), Transferir, reservas e saídas, histórico.
- **Registrar movimento** (janela): saída, retorno, manutenção, volta da manutenção, perda, entrada (compra), transferência, ajuste de contagem;
  responsável (texto livre) e "lançado por" (usuário). Passar do disponível avisa e pede confirmação; o banco barra saldo negativo.

**Regras:** livro de movimentos (cada um leva quantidade de um lugar para outro); total = no depósito + fora + manutenção; reservado = linhas
da lista de frete ainda não saídas (eventos não encerrados/cancelados); disponível = no depósito − reservado. **Saída baixa a reserva.**

**Dados:** `estoque_depositos, estoque_itens, estoque_posicoes, estoque_movimentos, estoque_necessidades, v_estoque_saldo, v_estoque_deposito,
v_estoque_lugares, v_estoque_reservas` (migration 29).

**Quem pode:** todos da empresa consultam e registram movimentos; itens, lugares, depósitos e foto só gestor/planejamento; desfazer movimento só gestor/planejamento.

## 24b. Lista de frete do evento (feito em 11/12/2026)
**Como chegar:** Evento → aba **Lista de frete** (`telas/frete.html`, `?id=`; módulo `frete` do checklist).

**Blocos:** etapas Montando → Separando → Saiu → Voltou (calculadas); indicadores; grupos (↑↓, renomear, apagar); linhas Qtd · Item · Origem
(Estoque/Avulso) · Sai de (depósito + disponível) · Separado · Saiu · Voltou · Obs.; adicionar pela busca (Enter sem achar = avulso); arrastar ⋮⋮
muda a ordem e o grupo; filtros; Copiar de outro evento.
- **Registrar saída:** responsável, data/hora, transporte, volta prevista; por linha ☑ e qtd (até o que há no depósito). Desmarcado continua reservado.
- **Registrar retorno:** por linha voltou ok / com avaria → manutenção / não voltou → perda e "volta para". Em branco = continua fora.
- **Imagem p/ celular:** papel de parede 1080×2340 (ou 1080×1920) em canvas, temas escuro/claro, baixar, copiar, compartilhar (opções salvas em `frete_listas.imagem`).
- **Imprimir folha A4** (`frete-folha.html?id=`, ou sem id em branco): réplica da FolhaEstoque, 30 linhas por folha.

**Tarefa:** ligar a tela cria a tarefa automática do frete (aba Tarefas, coluna Frete): "Crie a lista de frete" vira "Faça o frete ·
*n* de *m* itens saíram" e conclui quando tudo sai (ver `docs/tarefas.md`).

**Dados:** `frete_listas, frete_grupos, frete_itens, v_frete_itens`. **Quem pode:** quem acessa o evento.

## 25. Cadastros
Arquivo do protótipo: `prototipo/Cadastros.html`

**Objetivo:** Dados da empresa reutilizados em todos os eventos.

**Como chegar:** Menu lateral → Cadastros.

**Blocos:**
- **Abas:** Fornecedores, Catálogo de itens, Hotéis, Usuários.
- **Fornecedores:** Busca, “+ Fornecedor” e tabela Fornecedor · Categoria · Contato · Eventos · Em aberto.
- **Painel de edição:** Razão social / nome, CNPJ, Categoria, Contato, Telefone, Chave PIX / dados bancários, histórico (N eventos · última contratação) e Salvar / Cancelar.

**Regras:**
- CNPJ não repete dentro da empresa.

**Dados:** `fornecedores, catalogo_itens, categorias, hoteis, usuarios`

**Quem pode:** Todos leem; catálogo só gestor/planejamento editam; fornecedores e hotéis, produtores também cadastram e editam (sem CNPJ, PIX e banco).

**Catálogo de itens (30/11/2026, `telas/cadastros.html`):** a primeira aba. Fornecedores e Hotéis vieram em 19/12/2026 (abaixo); Usuários segue “em breve”.
- Menu lateral → Empresa → Cadastros (todos veem; quem edita: ver “Quem pode”).
- Busca, chips de categoria, “No catálogo / Fora do catálogo / Todos”, “+ Novo item”.
- Tabela por categoria: Item · Unidade · Memória de cálculo · **Último valor** · ✎ Editar (ou “Voltar ao catálogo” para itens fora).
- **Editar:** nome, categoria e unidade (vale para todos os eventos, inclusive planilhas que já têm o item). A memória não muda depois
  de cadastrado. “Tirar do catálogo” esconde o item de Adicionar itens (ativo = não) sem tirá-lo das planilhas que já o usam.
- **Ordem manual** (migration 11, `catalogo_itens.ordem`): gestor/planejamento arrastam pela alça ⋮⋮, dentro da categoria (com a busca
  vazia e “No catálogo”). É a ordem da lista de Adicionar itens. Itens não ordenados ficam no fim, por nome.
- **Último valor** (migration 10, `fn_ultimo_valor_orcado()`): o item de planilha mais recente (evento mais recente) que está Orçado ou
  Aprovado, em qualquer evento da empresa — todos veem, só como referência. Ex.: “Último orçado: R$ 1.200,00 / UND (total R$ 7.200,00:
  2 × 3 diárias) · Festival X (01/06/2026) · Fornecedor”. Itens sem memória mostram o unitário; com memória, a **média por unidade**
  (total ÷ quantidade da memória, migration 12), ex.: “média R$ 100,00 / UND (total R$ 7.700,00 ÷ 77 UND)”. Gradil e tendas e Piso e
  fechamentos mostram só o total (somam medidas diferentes).

**Fornecedores e Hotéis (19/12/2026, migration 35, `cadastros.html?aba=fornecedores` / `?aba=hoteis`, código `js/cadastros-parceiros.js` + `js/cadastros-dados.js`):**
- Abas Catálogo de itens · Fornecedores · Hotéis · Usuários (em breve). Todos veem tudo (inclusive dados bancários e PIX); só gestor e planejamento
  cadastram e editam (os demais abrem "Ver", só leitura).
- **Fornecedores:** busca (nome, cidade, contato, CNPJ, e-mail, telefone), Ativos / Desativados / Todos, chips das categorias do catálogo.
  Tabela: Fornecedor (+ cidade) · Categorias · Contato (pessoa, telefone e e-mail clicáveis) · CNPJ/CPF · PIX · Usado em (itens e eventos da planilha) · ✎ Editar.
  Janela: Nome*, CNPJ ou CPF, Cidade, Contato, Telefone, E-mail, PIX, **Categorias que atende (várias, do catálogo)**, Dados bancários, Observações.
- **Hotéis:** busca, Ativos / Desativados / Todos. Tabela: Hotel (+ cidade) · Endereço · Contato · Observações · Usado em (hospedagens e eventos).
  Janela: Nome*, Cidade, Endereço, Contato, Telefone, E-mail, Observações. Hotel desativado sai da escolha de hospedagem do Artístico.
- **Tirar da lista = Desativar** (decisão do Della): ninguém apaga; desativado some das sugestões (planilha, memórias, Artístico) e continua
  ligado ao que já usa; "Reativar" volta.
- Nome repetido não entra (sem diferenciar maiúsculas e espaços; hotel = nome + cidade).
- Nome igual ao digitado na planilha liga os itens ao cadastro sozinho (gatilho da migration 4); depois de cadastrar, a tela diz quantos itens foram ligados.
- **Detalhe do item:** "+ Cadastrar fornecedor" (só gestor/planejamento) abre a mesma janela com o nome digitado e a categoria do item;
  se o nome já está salvo no item, ele é ligado na hora.
- Os 33 fornecedores digitados na planilha do INTEGRABIXOS UDI 2026 viraram cadastro (com as categorias dos itens deles) e os 52 itens foram
  ligados (`supabase/dados/20261219_fornecedores_integrabixos.sql`). Nomes parecidos ficaram separados.

**Pendências:**
- Aba Usuários (por enquanto: Administração → Novos usuários).
- “Em aberto” do protótipo depende de pagamentos (não entra).

## 26. Mapa do banco
Arquivo do protótipo: `prototipo/Banco.html`

**Objetivo:** Explorar o banco de dados v0.3 de forma interativa.

**Como chegar:** Menu lateral → Projeto → Mapa do banco (ou link no login).

**Blocos:**
- **Topo:** “← Protótipo”, totais (41 tabelas · 6 visões · 16 listas fixas · 73 ligações), busca, Chaves / Todas as colunas, Visões, Ligações de apoio e Percursos.
- **Prancha:** Cartões por grupo, arrastáveis, com ligações; zoom e Reorganizar.
- **Painel da tabela:** Colunas, fórmulas, regras, gatilhos e quem pode ler ou editar.
- **Percursos:** Passeios guiados: do catálogo ao valor da planilha, criar um evento, montar o cronograma, quem vê o quê, artístico.

**Regras:**
- Gerado a partir do próprio banco testado.

**Dados:** `todas`

**Quem pode:** Ferramenta do projeto. **Só existe no protótipo** (e no artefato “Mapa interativo do banco”); não faz parte do app publicado.

## 27. Histórico (gestor e planejamento)
Arquivo: `app/historico.html` (sem tela no protótipo; feita direto na versão real em 30/11/2026)

**Objetivo:** Ver quem criou, editou ou apagou o quê no sistema, e quanto cada pessoa usa.

**Como chegar:** Menu lateral → Administração → Histórico (o item só aparece para o papel planejamento).

**Blocos:**
- **Filtros:** Período (Hoje, 7, 30 — padrão —, 90 dias, Tudo; fica no endereço `?dias=`), Usuário, Ação (Criou, Editou, Apagou),
  Área (Eventos, Planilha, Memórias, Cronograma, Documentação, Artístico, Conferência e anexos, Estoque, Cadastros), Evento e busca livre.
- **Indicadores:** Ações · Usuários ativos · Eventos mexidos · Remoções.
- **Uso por usuário:** barra empilhada por pessoa (criou verde, editou lilás, apagou vermelho), com totais; passar o mouse mostra o número.
- **Atividade por dia:** colunas empilhadas por dia no período.
- **Registros:** Quando, Quem, Ação, O quê (nome amigável da tabela), Registro (nome do item/evento/documento…), Evento e
  “▸ N campos”, que abre o antes → depois de cada campo alterado. 50 por vez, “Mostrar mais”.

**Regras:**
- Criar ou excluir um evento leva junto linhas automáticas (telas, equipe, itens…): elas ficam agrupadas na linha do evento
  (“▸ + N junto”, abre a contagem por tipo) e não contam nos gráficos.
- Todos os filtros e gráficos andam juntos. Alterações feitas direto no banco aparecem como “Sistema / SQL”.
- Busca até 5.000 registros mais recentes do período (avisa quando passa disso).
- Eventos excluídos continuam aparecendo no histórico com “(excluído)”.

**Dados:** `historico` (+ `usuarios`, `eventos`, `catalogo_itens`, `tipos_documento` para os nomes).

---
## 28. Novos usuários (só planejamento)
Arquivo: `app/novos-usuarios.html` (02/12/2026, migration 24). Menu **Administração** (só planejamento) → Novos usuários, com selo de pedidos pendentes.

**Como funciona:** quem entra com o Google da EXP e não está em `usuarios` vira um pedido (`acesso_pedidos`, pela função `fn_pedir_acesso`) e vê
"Pedido de acesso enviado". Novo login só atualiza o pedido (último login, nº de tentativas).

**Blocos:**
- **Esperando liberação:** Nome (editável, vem do Google) · E-mail · Pediu em · Último login · Papel · Aceitar / Recusar. Aceitar exige o papel.
- **Usuários com acesso:** trocar o papel na hora; "Revogar acesso" (pede confirmação). O próprio usuário não se revoga nem troca o próprio papel.
- **Último acesso** (migration 25, tabela `usuario_acessos`): o sistema registra ao abrir uma tela (no máximo a cada 30 min por navegador; fora do Histórico).
  Mostra "hoje 14:20", "ontem 09:10", "há 5 dias"; mais de 30 dias aparece a data em amarelo; passar o mouse mostra data, hora e nº de acessos.
- **Acesso revogado:** "Devolver acesso" com o papel escolhido.
- **Recusados:** quem recusou e quando; avisa se a pessoa tentou entrar de novo; pode aceitar depois.

**Regras:** revogar = `usuarios.ativo = false` (nada é apagado). Recusado/revogado que tenta entrar vê a mensagem correspondente no login.
Tudo passa pelas funções `fn_aceitar_acesso`, `fn_recusar_acesso`, `fn_revogar_acesso` (só planejamento) e fica no Histórico (tabela `usuarios`).

**Quem pode:** Só planejamento (o banco também só entrega o histórico a ele, e só da própria empresa).

## 29. Bugs (só planejamento)
Arquivo: `app/bugs.html` (19/12/2026, migration 33). Menu **Administração** (só planejamento) → Bugs, com selo de bugs abertos.

**Objetivo:** Ver os erros que aconteceram no sistema (no app e no servidor), sem precisar de alguém avisar, e marcar o que já foi resolvido.

**De onde vêm os bugs:**
- **App** (`js/captura-bugs.js`, ligado em `js/supabase.js`, roda em todas as telas): erro de JavaScript, promessa rejeitada sem tratamento,
  `console.error` das telas e resposta 4xx/5xx do Supabase. Não entram: regras do banco avisadas na tela (`P0001`, duplicado `23505`),
  sessão vencida (401), login/token, rede caída e erros de extensões do navegador. No máximo 15 por carregamento de página.
- **Servidor:** o agente **Vigia de bugs** (tarefa agendada no Claude, de hora em hora) lê os logs do Supabase da hora anterior e registra
  os erros do banco (`banco`), das Edge Functions (`funcao`) e do login (`login`).

**Blocos:**
- **Indicadores:** Abertos (quantos reapareceram) · Novos hoje · Ocorrências nos últimos 7 dias · Resolvidos nos últimos 30 dias.
- **Filtros:** Abertos · Resolvidos · Ignorados · Todos (com o número), busca na mensagem/tela/detalhes e Origem (App, Banco, Função, Login).
- **Cartão do bug:** origem, situação, "Novo" (menos de 24 h), "Reapareceu", número de vezes; mensagem; tela; último e primeiro;
  quem pegou o erro; "Detalhes técnicos" (resposta do Supabase ou pilha do erro, navegador, tamanho da tela, tema);
  botões **Resolvido** / **Ignorar** (aberto) ou **Reabrir**, com nota opcional; quem decidiu, quando e a nota.

**Regras:**
- O mesmo erro (mensagem sem números e ids) na mesma tela (sem `?parâmetros`) vira **uma linha só** e soma as ocorrências.
- Bug **resolvido** que acontece de novo abre uma linha nova com **Reapareceu** (e gera aviso). Bug **ignorado** continua contando, sem aviso.
- Trava contra enxurrada: no máximo 30 bugs diferentes por pessoa em 10 minutos.
- O agente avisa no app do Claude do Della cada bug novo (`avisado_em`), uma linha por bug, com o link desta tela.

**Dados:** `bugs` (gravada só por `fn_registrar_bug`; situação só por `fn_bug_status`) + `usuarios` para os nomes.

**Quem pode:** Só planejamento (ler e mudar a situação). Qualquer usuário com acesso registra bugs sem perceber.

---
## 30. Importar planilha (gestão e planejamento)
Arquivo: `telas/importar.html` (19/12/2026, migrations 36 e 37). Em **Eventos**, botão **Importar planilha** ao lado de "+ Novo evento".

**Objetivo:** Trazer para o Backstage os eventos que estão na planilha **MOLDE - PLANILHA DE PLANEJAMENTO** (v3) — os de 2026, para
comparar e para os relatórios. Sempre cria um **evento novo** (mesmo que já exista um com o mesmo nome e data).

**Como lê:** o arquivo é lido no navegador (`js/xlsx-ler.js`, sem biblioteca), nada vai para o servidor antes do último passo.
Cada aba é achada pelo nome e cada coluna pelo título (sem diferenciar acento, maiúscula e ordem), então aceita planilhas que mexeram
um pouco no molde. Do Google Planilhas: Arquivo → Fazer download → Microsoft Excel (.xlsx).

**Assistente (5 passos):**
1. **Arquivo:** escolher ou arrastar o .xlsx; mostra o que achou (aba da planilha e nº de linhas, memórias com linhas, cronograma com o intervalo de dias) e avisos.
2. **Dados do evento:** o mesmo formulário do Novo evento (com "Exigir contratos?"), já sugerindo nome (do arquivo), data (coluna EVENTO
   do cronograma) e público (aba Banheiros). Mais duas escolhas: **Criar as tarefas automáticas dos itens** (desmarcado = itens sem tarefas;
   elas nascem quando a situação de um item mudar) e **Pular as linhas do molde que ninguém preencheu** (marcado).
3. **Itens:** indicadores (itens a criar, fora do catálogo, linhas puladas, valor na planilha); **Fora do catálogo** — para cada nome:
   criar no catálogo (na categoria da planilha), ligar a um item que já existe ou ignorar as linhas; **Memórias de cálculo** (o que foi
   juntado); contagem por **situação**; responsáveis sem usuário; avisos; e a lista dos itens que serão criados.
4. **Telas e equipe:** checklist de telas já marcado com o que a planilha usa; equipe já com os responsáveis encontrados.
5. **Resumo** e **Importar** — grava tudo de uma vez (`fn_importar_planilha`); se algo falhar, nada fica. Abre a Visão geral do evento novo.

**Regras (combinadas com o Della, 19/12/2026):**
- **Situação:** CONTRATADO = Contratado (Pagamento SOLICITADO = Pagamento solicitado; CONCLUIDO = Concluído) · CONTRATAR = Aprovado ·
  ORÇADO e CONFIRMAR = Orçado · EM NEGOCIAÇÃO e PENDENTE = Estimado (Sem valor se não tem valor) · NÃO CONTRATADO = Cancelado.
  **Produção** → status de produção (SOLICITADO = Em andamento).
- **Observação** do item: a da planilha + "Contrato: …" (menos PENDENTE) + "Nota fiscal: SIM" + "Responsável na planilha: …" quando não há usuário.
- **Responsável:** ligado pelo nome a um usuário ("Fernando Olliver" → Olliver, "Junior" → Junior Pereira); sem par, fica em branco.
- **Valores:** quantidade, diárias (Frequência) e valor unitário; sem valor unitário, deduz pelo Valor total.
- **Memórias:** as linhas de cada aba (Piso e fechamentos, Gradil e tendas, Banheiros, Barricadas, Painel de LED, Comunicação visual,
  Forração, Cenografia, Mesas e cadeiras, Mobília) vão para o item do catálogo daquela memória. As linhas da planilha que puxam o total
  da aba (pela fórmula, ex.: Pisos e Fechamentos) viram **esse item só**, para não somar duas vezes; os dados vêm da 1ª linha com valor ou
  fornecedor, as outras ficam anotadas na observação ("Também na planilha: …") e a situação é a mais atrasada entre elas.
  Linha da memória sem preço usa o valor unitário da planilha (tenda: preço do m² × largura × comprimento = preço por tenda;
  banheiros: o mesmo preço no normal e no PNE). Linhas de total e blocos de resumo das abas são ignorados.
- **Cronograma:** célula com número ou **pintada** = dia marcado, vale manhã, tarde e noite. Antes do dia 0 = Montagem; do dia 0 ao término =
  Operação; depois = Desmontagem. Dia pelo título da coluna (-18 … -1, EVENTO, 1, 2…) ou pela data. Setores criados como estão
  ("1.00 ENTRADA"); sem setor = "Geral". A linha liga ao item da planilha de mesmo nome (menos Staff, que não entra no cronograma).
- **Telas:** ficam ligadas as memórias com item e o Cronograma (se tiver linhas); dá para mudar no passo 4.

**Quem pode:** gestor e planejamento (o banco confere em `fn_importar_planilha`).

---
## 31. Evento · Relatório (beta) (gestão e planejamento)
Arquivo: `app/relatorio.html?id=` (19/12/2026, item 9, migration 39). Aba **Relatório (beta)** do evento, depois de Lista de frete; só aparece para gestor e planejamento.

**Objetivo:** Os mesmos números para todo evento, para dar para comparar (inclusive os importados da planilha).

**Blocos** (botão **Fechado | Estimado** no topo: Fechado = aprovado, contratado, pagamento solicitado e concluído; Estimado = tudo menos cancelado):
- Indicadores: Valor estimado, Valor orçado, Valor fechado (% do estimado) e **Custo por pessoa** (valor do modo ÷ público).
- Valor por categoria (barras) e os 10 itens mais caros.
- **Medidas físicas** das memórias: m² de piso, metros de fechamento, área e quantidade de tendas, m² de lona, metros de gradil, balcões,
  banheiros (normal e PNE), peças de barricada, m² de LED, mesas, cadeiras, m² de comunicação visual e de forração, cenografia, mobília.
- Fornecedores (quantos e os maiores por valor) · Cronograma (dias de montagem, operação e desmontagem, começa/termina em D-x, setores e linhas).
- Tarefas (concluídas, abertas, atrasadas, % no prazo, tempo médio para concluir e a tabela por etapa) · Artístico (atrações, custo artístico,
  cachês, hospedagens/hóspedes, trechos de transporte).
- Botões **Comparar com outros eventos** (abre Relatórios com o ano do evento) e **Imprimir**.

**Dados:** `v_planilha`, `v_relatorio_medidas`, `cronograma_linhas` + `cronograma_marcacoes`, `tarefas`, `atracoes` (+ hospedagens, roomlist, transportes).
Contas em `telas/relatorio-regras.js` (testadas em `tests/js/relatorio.test.mjs`).

---
## 32. Relatórios (beta) (gestão e planejamento)
Arquivo: `app/relatorios.html` (19/12/2026, item 9). Menu **Eventos → Relatórios (beta)**.

**Objetivo:** Comparar eventos e somar o que foi contratado por período, para fechar **pacotes de serviço** do ano seguinte
(ex.: "1.240 m² de piso no 1º bimestre de 2026, em 3 eventos").

**Filtros:** ano, nos mesmos botões da tela Eventos (abre no atual; muda a tela inteira) · período (mês, bimestre, trimestre, semestre, ano) · **Fechado | Estimado** · quais eventos do ano entram (todos marcados).

**Blocos:**
- Indicadores: eventos, público somado, total (do modo) e custo médio por pessoa.
- **Medidas físicas por período** (linhas = medidas das memórias, colunas = períodos do ano com o nº de eventos, e o total).
- **Pacotes por item**: uma linha por item do catálogo (agrupada por categoria, com a unidade; itens com memória usam a unidade da memória),
  colunas por período (quantidade, quantidade × diárias quando diferente, e valor), totais, **preço médio** (valor ÷ quantidade × diárias),
  menor e maior preço por linha, nº de eventos, nº de fornecedores e o fornecedor principal (maior valor). Campo para filtrar.
- **Eventos lado a lado**: os indicadores da aba Relatório, um evento por coluna (o nome abre o Relatório do evento).
- **Copiar p/ Excel** em cada tabela e **Imprimir**.

**Quem pode:** gestor e planejamento (a tela, a aba e a visão `v_relatorio_medidas` conferem `fn_sou_admin()`).

---
## 33. Tarefas e agentes (telas descritas em `docs/tarefas.md` e `docs/agentes.md`)
- **Minhas tarefas** (bloco do Painel, `painel.html#tarefas`): tarefas da pessoa agrupadas por evento, filtros e “+ Nova tarefa”.
- **Evento · Tarefas** (`tarefas.html?id=`, aba fixa): quadro Negociar · Aprovar · Contratar · Pagamento · Frete · Geral, filtro por responsável,
  “Ver lista” e painel lateral da tarefa (responder a etapa, prazo, comentários, ☠ levantar ponto de atenção).
- **Controle de tarefas** (`controle-tarefas.html`, só gestão e planejamento): todas as tarefas de todos os eventos, em gavetas por evento,
  com filtros (produtor, etapa, evento, busca) e indicadores (abertas, atrasadas, concluídas e % no prazo em 30 dias).
- **Desempenho** (`desempenho.html`, aba ao lado do Controle): por evento, por produtor no evento e por produtor (geral): no prazo, com atraso,
  tempo médio para concluir.
- **Sugestões dos agentes** (`sugestoes.html`, menu Meu dia): sugestões do Vigia (negociar item atrasado, cadastrar fornecedor, item sem
  orçamento…) com Aprovar / Recusar; abas Pendentes · Aprovadas · Recusadas. Gestor e planejamento decidem; aprovar cria o ponto de atenção ou faz a mudança do agente (§35).
- **Botão flutuante +** (todas as telas internas): atalho “Criar tarefa”.

---
## 34. Evento · Mão de obra (`mao-de-obra.html?id=`, 28/12/2026, migrations 43 a 46)
**Objetivo:** dizer quantas pessoas de cada função vão em cada dia do evento, por fornecedor, e quanto isso custa.

**Quadros (5):** Carregadores · Seguranças · Brigadistas · Limpeza · Barman, **um por linha, na largura toda** (pedido do Della em 28/12/2026).
Cada quadro é uma grade: linha = **fornecedor**, coluna = **dia** (D-x, dia do evento, D+x, com a data), célula = **pessoas no dia**.
Vai de D-7 a **3 dias depois do evento** (D+3); “mostrar dia antes/depois” abre mais dias. Se não couberem, os 5 quadros rolam juntos.
**No celular** cada fornecedor vira um cartão: nome e valores em cima e todos os dias embaixo, em fileiras de 6, sem rolar para o lado.

**Regras:**
- Cada linha **é um item da Planilha de trabalho** (categoria Staff). “+ Fornecedor” cria o item; “×” tira (arquiva) dos dois lugares.
- **Valor unitário** = por pessoa, por dia. **Valor final** = soma das pessoas de todos os dias × unitário. O banco sobe os dois para a planilha
  (`v_memoria_resultado`); lá a quantidade e a frequência ficam travadas (“Vem da aba Mão de obra”) e o unitário continua editável.
- Item sem nenhum dia marcado continua valendo o que foi digitado na planilha (ⓘ na linha). Ao marcar o 1º dia, passa a valer a soma dos dias.
- Ganhou valor → item vira **Estimado** e segue as tarefas de sempre (Negociar → Aprovar → Contratar → Pagamento).
- Item aprovado: só gestor e planejamento mudam os dias e o valor. Cancelado fica apagado e não soma.
- Digite o número; vazio ou 0 apaga o dia. **Arrastar** com o mouse repete o número nos outros dias. Enter e setas andam pela grade.
- **Responsável** de cada quadro (pedido do Della, 28/12/2026): alguém da **equipe do evento**, qualquer papel. Recebe às 16h a tarefa do dia seguinte dos quadros dele;
  quadro sem responsável fica com o Planejamento. Saiu da equipe ou foi desativado → volta para o Planejamento.
- **Tarefa diária**: ver `docs/tarefas.md`.

**Quem pode:** a equipe do evento marca os dias (também o freelancer, que não vê R$ nem adiciona fornecedor). Tabela em `docs/permissoes.md`.

**Arquivos:** `telas/mao-de-obra.jsx` (tela, em React), `telas/mao-de-obra-regras.js` (contas; teste `tests/js/mao-de-obra.test.mjs`);
banco `supabase/tests/mao-de-obra.sql`.

---
## 35. Evento · Agentes (`agentes.html?id=`, 28/12/2026, migration 47; só gestor e planejamento)

Uma caixa por agente, na ordem da vida do evento: Briefing, Dimensionamento, Cronograma reverso, Rider, Documentação, Mudança de data, Check, Fechamento.
Cada caixa tem o que ele faz, o botão de rodar, a última vez, o que achou e as sugestões com **Aprovar** / **Recusar** (e **Aprovar todas** / **Recusar todas**).
Depois de aprovar aparece o link da tela que mudou. Regras de cada agente em `docs/agentes.md`.

- **Janela de leitura** (Briefing, Rider, Documentação e Check): escolhe a atração, o documento ou o item; 1. Copiar pedido, 2. colar no Claude com o arquivo
  (os já anexados aparecem para baixar), 3. colar a resposta e **Ver sugestões**. Usa a conta do Claude da pessoa, sem cobrança extra.
- **Corrigir** (migration 49; também em Sugestões dos agentes): janela com quantidade, lados da medida e descritivo (custos do artista: quantidade e observação).
  A sugestão continua pendente, com o selo "Corrigido: …"; vale também no Aprovar todas, e ler o arquivo de novo não apaga a correção.
- **Medidas**: "6 tendas 10x10" entra na planilha já com a linha na memória (600 m²), e a memória é ligada no evento. O cartão mostra a conta antes de aprovar.
- **Copiar perguntas**: copia as "Perguntas para responder" numeradas, prontas para mandar ao cliente.
- **Tarefas**: todo item aprovado cria a tarefa Negociar (`docs/tarefas.md`); ligar a Lista de frete cria a tarefa dela. O cartão avisa.
- **Editar evento**: mudou a data, a mensagem de salvo diz quantas datas esperam aprovação aqui.
- **Cadastros · Catálogo**: "Preço fechado: R$ … · evento · fornecedor" em verde, sob o último valor, quando o Fechamento foi aprovado.
- **Sugestões dos agentes** continua juntando as pendentes de todos os eventos, com link para a aba.

## Telas ainda não desenhadas

- ~~Novo evento~~ e ~~Editar evento~~: feitas (`telas/novo-evento.html`, `telas/editar-evento.html`).
- ~~Cadastros · Catálogo, Fornecedores e Hotéis~~: feitas (30/11 e 19/12/2026). **Cadastros · Usuários:** a desenhar (hoje: Administração → Novos usuários).
- **Configurações:** Parâmetros de dimensionamento, tipos de documento, modelos de evento, frases do dia.
- ~~Histórico~~: feita (`app/historico.html`, gestor e planejamento).
- ~~Mão de obra~~: feita em 28/12/2026 (seção 34).
- ~~Versão celular~~: feita em 11/12/2026 (`docs/celular.md`).
- ~~Relatório do evento~~: feito em versão beta (seções 31 e 32).
- **Administração da empresa** (dados da empresa, filiais): a desenhar.

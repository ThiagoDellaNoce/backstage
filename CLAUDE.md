# Backstage — contexto do projeto

Este arquivo passa para o Claude Code tudo o que foi decidido nas conversas de desenho do Backstage
(nov/2026). Leia inteiro antes de começar. Os detalhes estão em `docs/`.

## Com quem você está trabalhando

- **Della**, planejamento de produção de eventos na **EXP Produções**. Brasileiro: responda sempre em **português do Brasil**.
- Já constrói ferramentas internas (Google Apps Script, Sheets, HTML/CSS/JS próprio). Entende código, bacharel em sistemas de informacoes mas o foco dele é o produto.
- Jeito de trabalhar: começa simples e evolui por etapas; manda listas de alterações numeradas e exatas (ex.: "1.1 …, 2.3 …").
  Siga a numeração dele ao responder. Quando ele diz "vamos pensar juntos antes de alterar", **não mude nada**: proponha e espere.
- Prefere ver o resultado funcionando a ler explicações longas. Respostas curtas, diretas, sem jargão desnecessário. Sempre valide, não decifre nada.
- Comentários deixados no protótipo (botão "Comentar") são respondidos na conversa, não em threads.

## O que é o Backstage

Sistema web de controle e gestão de eventos que substitui a planilha **"MOLDE - PLANILHA DE PLANEJAMENTO"**
(`referencia/MOLDE_-_PLANEJAMENTO_-_v3.xlsx`). Cada aba da planilha virou uma tela; as contas viraram regras no banco;
cada pessoa vê só os eventos em que trabalha.

Módulos: Painel · Eventos · Visão geral do evento · Planilha de trabalho (+ catálogo, detalhe do item, conferência em campo)
· 10 Memórias de cálculo · Cronograma · Artístico · Documentação · Estoque · Cadastros · Mão de obra. Pagamentos fica fora (sistema próprio da EXP).

## Onde paramos (26/11/2026)

- Protótipo navegável com **26 telas** (pasta `prototipo/`, abrir `prototipo/index.html`), temas Roxo e Verde.
- Banco **v0.3** pronto e testado em PostgreSQL 16 (`supabase/migrations/…_schema_v0_3.sql` + `supabase/seed.sql`).
- **Conferência de 19/12/2026 (fim do dia)**: as 34 telas abertas com os dados do banco (só leitura) e comparadas com `docs/`, o PDF e o wireframe;
  tudo o que estava para trás foi corrigido (telas.md ganhou 3b Novo evento e 33 Tarefas e agentes; casos de uso UC41–UC47; README até a migration 39).
  **O repositório é público**: capturas e dados que vão para o git usam dados de exemplo (`docs/pdf/fotos/`: cliente falso do Supabase,
  `anon.py` troca nomes e multiplica valores; os .json com dados reais ficam fora do git).
- Documentação completa em PDF (`docs/Backstage_Documentacao_v0.7.pdf`, 151 páginas, 19/12/2026: a v0.7 parte da v0.6 com Novidades, Conferência,
  2.10 casos de uso, 4.10 mapa de navegação do menu novo, 5.17 migrations 32–39, 6.4 permissões, 7.41–7.47 telas novas, 7.48 galeria das 34 telas
  e 7.49 celular; script `docs/pdf/montar07.py`; a v0.6 fica no histórico do git. Antes: v0.6 (134 páginas) partiu da v0.5 com capa, sumário e rodapés novos,
  "Novidades da v0.6", 7.39 tela Bugs, 7.40 Vigias no Claude e o checklist do item 9 atualizado; script `docs/pdf/montar06.py`. a v0.5, de 09/12/2026, fica no histórico do git): casos de uso, classes, fluxogramas,
  relações do banco, permissões e todas as telas. A v0.5 parte da v0.4: tira o Asana de todo o documento (UC03/UC04 viraram “Criar e concluir tarefas”
  e “Consultar minhas tarefas”), atualiza módulos, tecnologia, arquitetura, atores e telas publicadas (Artístico publicado) e acrescenta
  “Novidades da v0.5” e “9. O que falta desenvolver”. Páginas alteradas levam o selo “v0.5” no sumário. Gerado por script (Chrome headless +
  PyMuPDF) que edita a v0.4; a v0.4 fica no histórico do git. Estude-o bem.
- **Checklist do que falta desenvolver** (lista do Della, 09/12/2026): `docs/superpowers/plans/2026-12-09-roteiro.md`.

- **Próximo passo combinado: subir a primeira versão real** (ver "Primeira versão" abaixo).

- **Agentes (11/12/2026)**: agentes que sugerem e uma pessoa aprova. Plano em 4 blocos e bloco 1 pronto
  (base + **Vigia**: cartão no Painel e tela "Sugestões dos agentes", migration 28 que só acrescenta, Edge Function `agente-vigia`,
  script em `supabase/desfazer/`). Tudo em `docs/agentes.md`. Na `main` desde 11/12 (pedido do Della) e **no ar desde 11/12**: migration 28 aplicada no Supabase
  (pelo conector, nome `agentes_base`), função `agente-vigia` publicada sem verify_jwt (confere o login por dentro) e `main` → `deploy`.
  Roda sem chave do Claude, por decisão do Della (sem cobrança extra).

- **Estoque e Lista de frete (11/12/2026)**: design `docs/superpowers/specs/2026-12-11-estoque-design.md`, plano `docs/superpowers/plans/2026-12-11-estoque.md`.
  Migration 29 (`20261211010000_estoque.sql`): depósitos, itens com os campos da planilha CONTROLE_DE_ESTOQUE, lugares por depósito, **livro de movimentos**
  (de um lugar para outro; o banco barra saldo negativo), lista de frete por evento (grupos, itens do estoque reservam, avulsos não), necessidades.
  Dados da planilha em `supabase/dados/20261211_estoque_planilha.sql` (rodar uma vez; itens sem depósito na planilha entram no 4º andar).
  Telas `estoque.html`, `estoque-item.html`, aba do evento `frete.html` (imagem p/ celular em canvas com fontes/logos em `app/fonts` e `app/img/frete`)
  e `frete-folha.html` (A4). Regras puras em `js/estoque-regras.js` e `js/frete-imagem-calc.js` (testadas). Teste do banco: `supabase/tests/estoque.sql`.
- **Tarefa automática do frete (11/12/2026)**: migrations 30 e 31 (`20261211020000_tipo_tarefa_frete.sql` = só o valor novo do enum,
  `20261211030000_tarefa_frete.sql` = o resto). Tipo `frete` em `tipo_tarefa`: uma tarefa por evento, "Crie a lista de frete" (D-15) que vira
  "Faça o frete · 3 de 9 itens saíram" (D-1) e conclui sozinha quando todos os itens do estoque da lista saem. Responsável: produtor geral da
  equipe; sem ele, Planejamento. Detalhes em `docs/tarefas.md`; design em `docs/superpowers/specs/2026-12-11-tarefa-frete-design.md`.
- **Vigias no Claude (19/12/2026)**: duas tarefas agendadas no Claude (de hora em hora, aviso por notificação no app do Claude do Della).
  **Vigia de logins**: migration 32 (`20261219000000_login_eventos.sql`, gatilho em `auth.sessions` → `login_eventos`; nunca impede o login).
  **Vigia de bugs**: migration 33 (`20261219010000_bugs.sql`, tabela `bugs` agrupada por assinatura, `fn_registrar_bug`, `fn_bug_status`);
  `js/captura-bugs.js` (ligado em `supabase.js`: erros de JS, promessas rejeitadas, `console.error` e respostas 4xx/5xx do Supabase, menos
  regras do banco P0001/23505, 401 e auth) e tela **Administração → Bugs** (`bugs.html`, só planejamento: abertos/resolvidos/ignorados,
  Resolvido/Ignorar/Reabrir com nota; resolvido que volta = "Reapareceu"). O agente lê os logs do Supabase da hora anterior (banco, funções, login),
  registra os do servidor e avisa os bugs novos (`avisado_em`). Ambas as migrations aplicadas pelo conector.
- **Importar planilha (19/12/2026, item 6)**: Eventos → **Importar planilha** (`importar.html`) cria um evento NOVO a partir do .xlsx
  do MOLDE v3: itens (situação pela coluna Status), memórias, cronograma (número ou célula pintada = dia; manhã/tarde/noite; fase pelo dia)
  e setores. Leitor de .xlsx próprio (`js/xlsx-ler.js`), leitura das abas `js/importar-ler.js`, regras `js/importar-plano.js` (testados em
  `tests/js/importar.test.mjs` com `tests/fixtures/importar-exemplo.xlsx`). Banco: migrations 36 (`fn_importar_planilha`, uma transação;
  `backstage.sem_tarefas` faz `fn_planilha_tarefas` pular as tarefas) e 37 (preço nos banheiros). Regras em `docs/telas.md` §30.
- **Atividade avulsa vira tarefa (19/12/2026, item 7)**: no Cronograma, “+ Atividade” pede o responsável (só equipe) e cria tarefa manual
  com prazo de 2 dias (migration 38: `tarefas.cronograma_linha_id`, `fn_atividade_tarefa`, `fn_atividade_responsavel`, gatilho
  `trg_atividade_sync`). ✓ na atividade quando a tarefa é concluída; renomear muda o título; apagar cancela; atividades antigas têm “+ Criar tarefa”.
- **Relatório (beta) (19/12/2026, item 9)**: só gestão e planejamento. Aba **Relatório (beta)** do evento (`relatorio.html?id=`: valores,
  custo por pessoa, categorias, itens mais caros, medidas físicas das memórias, fornecedores, cronograma, tarefas, artístico) e tela
  **Eventos → Relatórios (beta)** (`relatorios.html`: ano, período mês/bimestre/trimestre/semestre/ano, Fechado | Estimado, eventos;
  medidas por período, **pacotes por item** com qtd, qtd × diárias, valor, preço médio/mín/máx e fornecedores; eventos lado a lado; Copiar p/ Excel).
  Migration 39 (`v_relatorio_medidas`, só admin). Contas puras em `telas/relatorio-regras.js` (testes `tests/js/relatorio.test.mjs`); busca em `telas/relatorio-dados.js`.
- **Contagem de telas (20/12/2026)**: o sistema tem **82 telas** (78 + Mão de obra + Agentes, a janela de leitura e a de corrigir) = 47 vistas (31 páginas `app/*.html`, contando as 10 memórias, as 5 abas do Estoque,
  as 3 abas ativas de Cadastros e Atrações | Lineup) + **35 janelas** próprias (a 35ª é Corrigir sugestão, 31/12) (`abrirJanela`/`<dialog>`; `confirm`/`prompt` do navegador não contam).
  O wireframe tem **87 pranchas** (31/12/2026, pedido do Della: "cada pixel do sistema"): **todas são cópias do site no ar** (f1d189a), com dados de exemplo
  inventados; só Conferência em campo (futuro) continua desenho. Janelas = página 1440×900 com a janela aberta por cima. Entraram Cadastros · Novo fornecedor
  e Agentes · Corrigir sugestão. Como refazer: scripts em `/mnt/project-files/wireframe/v2` (worktree do commit no ar → dados de exemplo → `cap2.js` → `monta2.py` → `mede2.js` → `canvas2.py`).
  Login e as abas do evento (Visão geral, Pontos de atenção, Tarefas, Planilha, Cronograma, Artístico, Lineup, Documentação, Lista de frete, Relatório)
  são cópias do app rodando com dados de exemplo **inventados** (`docs/pdf/fotos/falso.js` + `dados-demo.json` gerado por script, nada do banco).
  **Regra do Della: mudou tela ou janela, atualize SEMPRE juntos o wireframe, o tutorial em texto, o guia rápido, as notas do Obsidian
  (`~/Obsidian/EXP/1 Projetos/Backstage/Telas`, inclusive `Telas/Janelas/`) e este CLAUDE.md.**
- **Correções de 20/12/2026**: erro `invalid input value for enum tipo_tarefa: "frete"` = migrations 30 e 31 nunca aplicadas no Supabase
  (a 29 sim). **Evento encerrado fecha as tarefas** (migration 40, `20261220000000_evento_encerrado_tarefas.sql`): virar Encerrado conclui
  todas as tarefas abertas do evento, sem exceção; teste `supabase/tests/evento-encerrado.sql`. Visão geral: rosca contratados × a contratar
  (`telas/evento-regras.js`, teste `tests/js/visao-geral.test.mjs`) e cartão de documentos estreito.
- **Permissões por tipo de usuário (26/12/2026, no ar desde 26/12: migrations 41 e 42 aplicadas, site e `deploy` publicados)**: 4 tipos — gestor, planejamento, produtor (arquiteto e todos os `produtor_*`) e freelancer — com o mapa que o Della
  marcou em `docs/permissoes.md` (fonte da verdade). Migrations 41 (papéis `produtor_mao_obra` e `produtor_estrutural`) e 42 (`20261227010000_permissoes_por_tipo.sql`: regras,
  visões `r_*` sem valores, `fn_tipo_usuario`, `fn_ve_valores`), `js/permissoes.js` (`data-pode="chave"`, `pode('chave')`), desfazer em `supabase/desfazer/`.
  Produtor: o mais enxuto possível, tudo o que não pode usar **some**. Freelancer: nenhum valor em R$. **Visualizar como** (só planejamento) acima do tema.
  **Toda tela nova**: marcar botões e valores com `data-pode`; coluna nova com R$ entra vazia na visão `r_*`. Banco e site se publicam **juntos**.
- **Mão de obra (28/12/2026, no ar desde 28/12: migrations 43, 44 e 45 aplicadas, site e `deploy` publicados)**: aba do evento `mao-de-obra.html` (módulo `mao_de_obra`): 5 quadros um embaixo do outro, na largura toda (Carregadores, Seguranças,
  Brigadistas, Limpeza, Barman), fornecedor × dia (D-7 a D+3), célula = pessoas; no celular, cartões com os dias em fileiras de 6. Cada linha **é um item da planilha** (Staff); os dias ficam em `mao_obra_dias` e o banco
  sobe quantidade e valor (soma dos dias × unitário) por `v_memoria_resultado`. `catalogo_itens.mao_obra` diz qual item vai em qual quadro.
  Tarefa diária às **16h** para o **responsável de cada quadro** (escolhido na aba, gente da equipe: `mao_obra_responsaveis`, migration 46); quadro sem responsável → Planejamento (`fn_mao_obra_tarefas`, pg_cron, `tarefas.mao_obra_data`). Detalhes: `docs/telas.md` §34 e `docs/tarefas.md`.
  **Ordem das colunas**: em produção a `v_tarefas` tem `cronograma_linha_id` antes de `frete_fase` (a 31 entrou depois da 38); num banco criado do zero essa coluna não existe na visão.
  A 43 foi aplicada com essa coluna a mais. Migration que recriar a `v_tarefas`: compare antes com `pg_get_viewdef` em produção.
- **Agentes, blocos 2 a 4 (28/12/2026, no ar desde 28/12: migration 47 aplicada, site e `deploy` publicados)**: aba do evento `agentes.html` (fixa, só gestão/planejamento) com 8 agentes.
  Regra fixa no banco: Dimensionamento, Cronograma reverso, Fechamento, validade dos documentos e Mudança de data (gatilho). Leem arquivo: Briefing, Rider, Documentação e Check, por
  **copiar e colar no Claude da assinatura** (`js/agentes-leitor.js`). **Sem cobrança extra (decisão do Della): não usar a API paga nem pedir `ANTHROPIC_API_KEY`.**
  Preço fechado no Catálogo (`catalogo_precos`). Tudo em `docs/agentes.md` e `docs/telas.md` §35.
- **Agentes mais práticos (31/12/2026, no ar desde 31/12: migration 49 aplicada, site e `deploy` publicados)**: item com tamanho escrito já entra com a linha na memória (`fn_agente_medidas`; peças em `PECAS`,
  `js/agentes-comum.js`), **Corrigir** antes de aprovar (`fn_sugestao_corrigir`, janela `js/agentes-correcao.js`, usada também em Sugestões) e **Copiar perguntas**.
  Item aprovado cria a tarefa Negociar para quem aprovou.
- **Refatoração (começou em 31/12/2026)**: plano em https://claude.ai/artifact/93GMNdRd7gsHAXP84TjqQU. Regras do Della: reaproveitar função que já existe em vez de copiar,
  **TDD em tudo** e teste para todas as funcionalidades (`docs/testes.md`: como rodar e o que falta). Ponto de restauração: branch `restauracao-2026-12-31` (não apagar nem alterar).
- **Todas as telas estão em React desde 31/12/2026** (`telas/`). Tela nova: 1) teste de uso em `tests/telas/<tela>.test.mjs` antes do código; 2) um `.html` e um `.jsx` em `telas/`,
  com `abrirTela()` (ou `abrirAba()` de `telas/comum/evento.jsx`, se for aba de evento); 3) contas em `telas/<tela>-regras.js`, com teste em `tests/js/`; 4) acrescentar em `tests/telas/lista.mjs`.
  Peças de `telas/comum/`, para usar antes de criar outra: `pecas.jsx`, `formulario.jsx` (campos), `form-evento.jsx` (evento), `campo.jsx` (célula de tabela que grava ao sair),
  `janela.jsx`, `arrastar.jsx` (linhas pela alça), `anexos.jsx`, `tarefas.jsx`.
  Ainda em JavaScript puro, em `app/js/`: o painel lateral da tarefa e algumas janelas (`tarefas-comum.js`, `*-janelas.js`, `estoque-movimento.js`, `agentes-correcao.js`…), o menu e o tema.
- As decisões em aberto estão em `docs/pendencias.md`.

## Decisões tomadas (não reabrir sem o Della pedir)

| Tema | Decisão |
|---|---|
| Front-end | **React** com CSS próprio (decisão do Della, 31/12/2026; antes era JavaScript puro). Menu, tema e algumas janelas seguem em JavaScript puro. Publicar continua sendo `npx wrangler deploy`. |
| Hospedagem | **Cloudflare** (Workers com arquivos estáticos; `npx wrangler deploy` monta a pasta `dist` sozinho, config em `wrangler.jsonc`). Endereço: https://backstage.thiago-2dd.workers.dev |
| Branches | Trabalho na **`main`**. O Cloudflare publica só a branch **`deploy`**. Publicar = levar a main para a deploy (`git push origin main:deploy`), **só quando o Della pedir**. |
| Banco e login | **Supabase**: PostgreSQL com RLS, gatilhos e visões; login **Google** (conta da EXP, domínio exp.rec.br); Storage para anexos; Edge Functions; Vault para tokens. |
| Apps Script | Só para integrações Google (ex.: exportar planilha para Sheets). |
| Pagamentos | **Fora do MVP.** A EXP já tem um sistema de pagamentos em Apps Script. A aba desabilitada ("em breve") saiu das telas em 28/12/2026. No banco, a migration 48 (`20261228110000_limpeza_pagamentos.sql`) tirou o módulo `pagamentos` e o campo `pagamento_ref_externa`, que estava vazio. As tarefas e situações de Pagamento **não** são resto: continuam e levam ao sistema atual. Tentativa de iframe foi descartada (exige `setXFrameOptionsMode(ALLOWALL)` e há problemas de login/cookie). |
| Tarefas (no lugar do Asana) | Módulo próprio (02/12/2026, `docs/tarefas.md`): tarefas automáticas Negociar → Aprovar → Contratar → Pagamento ligadas à situação do item da planilha (novas situações **Contratado**, **Pagamento solicitado** e **Concluído**), mais tarefas manuais. Prazo padrão 3 dias; aprovação para qualquer gestor/planejamento; item sem Resp. → quem criou o item; contrato > R$ 2.000 avisa sem travar. Painel "Minhas tarefas", aba Tarefas do evento, painel lateral. Migrations 14–16. **Custos do artista** (migrations 22–23): cada atração gera 6 itens na categoria Artístico (Hotel, Van, Ônibus, Aérea, Cachê, Diária de alimentação), editados só na aba Artístico (travados na planilha), com as mesmas tarefas; responsável = **produtor de logística** da equipe (papel `produtor_logistica`), sem ele o grupo Planejamento; "Não necessário" = Cancelado. |
| Layout | **Computador e celular** (11/12/2026, pedido do Della: acesso completo pelo celular, sem perder nada). Mesmo código; até 760 px vira celular: topo com ☰, menu em gaveta, barra de baixo, Planilha em cartões, grades roláveis com 1ª coluna fixa, toque no lugar de arrastar. Regras e como fazer telas novas: `docs/celular.md`. Toda tela nova é conferida em 390 px. |
| Visual | Dark mode por padrão; temas claros: Roxo (Light mode) e Timeline. Fonte Inter. Dois temas selecionáveis (ver Design). |
| Datas | Evento tem **dia 0** (`data_evento`). Cronograma e prazos guardam **dia relativo** (D-x / D+x). Mudou a data do evento, tudo acompanha. Evento tem também **horário de início e de término** (`hora_inicio`, `hora_fim`, migration 21): termina em `data_fim` (ou dia 0) às `hora_fim`; se não passar do início, é no dia seguinte (22:00 às 08:00). `periodoEvento()`/`horarioEvento()` em `util.js`. |
| Cronograma | Por **setor** (Portaria, Palco, VIP…, ordem livre) × dia × **período** (manhã, tarde, noite) × **fase** (M montagem, O operação, D desmontagem). **Só estruturas**; Staff vai para a aba Mão de obra. Linha pode abrir as linhas da memória. Linha de marcos no topo (documentos, passagem de som, show). |
| Checklist de telas | Ao criar evento escolhe-se quais telas ele terá (`evento_modulos`). Desligar só esconde, não apaga. Visão geral e Planilha são fixas. |
| Memórias | Cada uma tem tabela própria; o banco calcula; **só o resultado sobe** para o item da planilha. |
| Situação do valor | Item da planilha: Sem valor → Estimado (liberado p/ negociar) → Orçado (esperando aprovação) → Aprovado (fechado) · Cancelado (não soma). Só gestor/planejamento aprovam e mexem em item aprovado. Estimativa guardada ao sair de Estimado. Acima de R$ 2.000 → alerta “precisa de contrato” (só se o evento tiver **Exigir contratos?** marcado: `eventos.exige_contratos`, migration 34, padrão Não, só gestor/planejamento mudam; tarefas e Vigia avisam sempre) com “Subir assinado” (anexo do tipo Contrato → “Contrato anexado”). Cards da Visão geral: **Valor estimado** = todos os itens sem cancelados · **Valor orçado** = só orçados · **Valor fechado** = só aprovados · rosca **Contratação dos itens** (contratado/pagamento solicitado/concluído × o resto, sem cancelados) · Documentos aprovados em cartão estreito (20/12/2026). |
| Dimensionamento | Pelo público, sempre arredondando para cima: baias 1/250, banheiros 1/80, seguranças 1/100, bar 1 m/100. Parâmetros editáveis (`parametros_dimensionamento`). |
| Painel | Frase do dia aleatória e divertida, editável ali mesmo por gestor/planejamento ("✎ Frases do dia"); cards Eventos ativos · Eventos esta semana · Pontos de atenção; "Pontos de atenção" (não "Atenção"); Minhas tarefas; Próximos eventos com "Entrar no evento". |

## Design

Tokens (o protótipo usa um mapeamento automático `--xHEX`; no app real use tokens semânticos como abaixo):

| Token | Roxo (padrão) | Verde |
|---|---|---|
| `--bg` | `#121016` | `#212121` |
| `--surface` | `#1c1922` | `#2a2a2a` |
| `--surface-2` | `#26222e` | `#333333` |
| `--border` | `#352f40` | `#404040` |
| `--border-strong` | `#4a4256` | `#525252` |
| `--text` | `#f3f3f3` | `#f3f3f3` |
| `--muted` | `#8d8698` | `#8f8f8f` |
| `--muted-2` | `#b3adbd` | `#b5b5b5` |
| `--primary` | `#6b3e92` | `#1db954` |
| `--on-primary` | `#ffffff` | `#0d0d0d` (texto escuro sobre o verde) |
| `--secondary` | `#f1613a` | `#ffffff` |
| `--link` | `#d2b4f5` | `#baefcd` |
| `--active-bg` | `#2e2340` | `#2a4c36` |
| `--ok` / `--warn` / `--danger` | `#7fe0a6` / `#f5c26b` / `#ff9a85` | iguais |

- Terceiro tema **Vermelho** (preto e vermelho, 30/11/2026): `--bg #0b0b0c`, `--surface #161618`, `--surface-2 #1f1f22`, `--border #2c2c30`,
  `--border-strong #434349`, `--primary #d1192e`, `--on-primary #fff`, `--secondary #ff4d4d`, `--link #ff9ca3`, `--active-bg #3a1216`.
- Quarto tema **P&B** (preto e branco, 30/11/2026, `data-tema="pb"`): cinzas, `--primary #f2f2f2` com texto preto, links brancos sublinhados;
  ok/atenção/perigo continuam coloridos.
- **Nomes dos temas no seletor** (02/12/2026; os códigos `data-tema` não mudaram): roxo-claro = **Roxo (Light mode)** (novo, claro), roxo = **Roxo (Dark mode)** (padrão),
  verde = **Palmeiras**, vermelho = **Flamengo**, pb = **Corinthians**, rosa = **Timeline** (claro), azul = **Cruzeiro**.
  Temas claros ganham também `data-modo="claro"` (ajustes no fim de `tokens.css`). **Seletor**: botão com mini-tela do tema atual que abre um menu flutuante
  com a prévia, o nome e "claro/escuro" de cada tema (lista em `TEMAS`, `js/tema.js`; estilos em `base.css`).
- Quinto e sexto temas (02/12/2026): **Timeline** (`data-tema="rosa"`), o único **claro**: fundo `#fdf3f6`, cartões brancos, `--primary #ffc5d3` com texto `#3a1220`,
  links `#a8264f`, ok/atenção/perigo em tons escuros; ajustes de peças só-escuro no fim de `tokens.css`; logo com fita escura e CK rosa `#f28daa`
  e **Azul** (`data-tema="azul"`, `--primary #2f529e` com texto branco, links `#a9c2ff`, fundo `#0e1118`). Logos `logo-rosa.svg` e `logo-azul.svg`. Seletor de tema em grade 2×3.
- Barras de rolagem finas nas cores do tema (`--border-strong`, `--muted` ao passar o mouse), em `base.css`.
- **Marca** (30/11/2026, detalhes em `docs/marca.md`): logo "BACKSTAGE" montada com pedaços de fita gaffer, CK na fita da cor de destaque;
  mote "Do check ao evento."; ícone = check de fita. No app a logo vem de `--logo` (tokens.css, uma por tema, arquivos em `app/img/marca/`),
  usada em `.side .marca` e no `<h1>` do login. Toda página tem os 3 links de favicon no `<head>`. Nunca trocar a logo por texto com fonte.
- Tema salvo por usuário no navegador (`localStorage` chave `backstage-tema`, atributo `data-tema` no `<html>`); seletor no fim do menu lateral e no login.
- Menu lateral (item 8, 19/12/2026, `js/layout.js`): logo com **↻ Atualizar** redondo ao lado · **Meu dia** (Painel, Minhas tarefas, Sugestões dos agentes) · **Eventos** (Eventos — dentro de um evento, recolhível ▾/▸ com as abas; Controle de tarefas e Relatórios (beta) para gestão/planejamento) · **Empresa** (Estoque, Cadastros — abas Catálogo de itens com último valor orçado, **Fornecedores** e **Hotéis** (migration 35: várias categorias por fornecedor, PIX, desativar em vez de apagar, nome único), Usuários em breve) · **Administração** (planejamento; gestor vê só Histórico; era "Controle geral": **Novos usuários** — pedidos de acesso, aceitar com papel/recusar/revogar, migration 24, sem SQL manual; último acesso de cada usuário, migration 25 —, Histórico e **Bugs**, migration 33) · Tema · Sair. Itens com filhos são recolhíveis: o submenu do evento (a escolha fica no navegador, `backstage-menu-recolhido`) e "Memórias de cálculo (N)" dentro da Planilha (abertas na Planilha e nas memórias, recolhidas nas outras telas).
- Abas do evento: Visão geral, **Pontos de atenção** (fixa; ☠ na planilha, cartão na Visão geral, alta prioridade no Painel), Planilha de trabalho, Cronograma, **Mão de obra** (módulo `mao_de_obra`), Artístico, Documentação, **Lista de frete** (módulo `frete`), **Agentes** e **Relatório (beta)** (fixas, só gestão/planejamento).
- **Botão flutuante +** em todas as telas internas (`js/flutuante.js`, montado pelo `montarLayout`): menu de atalhos, hoje só "Criar tarefa".
- Carregando: *skeleton screen* em todas as telas internas pelo **kit de esqueleto** (`js/esqueleto.js`, 11/12/2026): script comum (não módulo)
  carregado antes do módulo da tela; cada tela só declara as peças em ordem no `<main data-esqueleto="cab:m2 abas kpis:4 lista:3">`
  (lista das peças no topo do arquivo) e o menu em `<nav data-esqueleto-menu="evento">` (com o submenu do evento). As peças usam as classes reais
  (.cabecalho, .abas, .kpis, .filtros, .chips, .cards, .linha2…), então nada pula ao carregar. **Mudou o layout de uma tela? Ajuste a receita dela.**
  O `<main>` fica `aria-busy` até a tela trocar o esqueleto pelo conteúdo. Teste: `tests/js/esqueleto.test.mjs` (receitas só com peças que existem).
- Excluir evento: só gestor/planejamento, na Visão geral e no cartão em Eventos; janela lista o que será apagado e pede o nome do evento.
- Documentação: `documentacao.html?id=` (cartões por prazo, protocolar, etapas, editar, depende de, + documento/novo tipo; Anexar abre os arquivos do documento, “📎 N” no cartão).
- Artístico: `artistico.html?id=&at=` (02/12/2026: atrações, custos do artista = itens da planilha com Necessário/Não necessário, hospedagem com hotel do cadastro — hotel novo só gestor/planejamento —, roomlist estilo Excel com importar/exportar CSV, transporte por trecho; sem status de pagamento). Botões **Atrações | Lineup**: a Lineup (`telas/lineup.jsx`) é a grade de horários do print do Della — Shows (início → término do evento) e Passagens de som (até 10 h antes), faixas de 5/10/15/30 min, clica e arrasta para criar, arrasta o bloco para mover, puxa a borda para mudar a duração, clique edita; intervalo entre shows = Troca de palco; linha FIM; horário encavalado fica vermelho; Copiar p/ Excel e Imprimir.
- Cronograma: `cronograma.html?id=` (clique/arraste M→O→D, marcos, setores ↑↓, + Estrutura/+ Atividade com responsável e tarefa de 2 dias, ▸ linhas da memória, imprimir).
- Planilha: coluna **Alterado** (última alteração do item, inclusive na memória) e **Última atualização** geral sob o nome do evento (migration 26, `planilha_alteracoes`); o Detalhe do item também mostra a última alteração. Campo de filtro por nome (nome, descritivo, fornecedor). Caixinhas para selecionar linhas, com a soma no fim da barra de abas. Linha da categoria recolhe/expande os itens (abre tudo expandido). **⧉ Duplicar** cria outra linha do mesmo item (parcelas); o banco não limita repetição.
- Memórias: tela única `memoria.html?id=&tipo=` (`telas/memoria.jsx`) configurada por `js/memoria-config.js` — **as 10 prontas**. Cada configuração diz as colunas
  (item/lista/texto/num/int/din/setor/fornecedor/calc…), a coluna que cria a linha (`chave`), regras automáticas e indicadores. Setor = lista do evento.
- Tabelas de memória funcionam como Excel: Enter cria a próxima linha, Tab avança, colar várias linhas do Excel; última linha vazia = inclusão rápida; "+ Novo item" abre janela.

## Banco v0.3 (resumo)

**Como o banco está hoje, para ler: `docs/banco/`** (`tabelas.md`, `visoes.sql`, `funcoes.sql`), gerado das migrations por `npm run banco:retrato`.
Migration nova? Gere de novo e inclua no commit; o GitHub acusa se estiver desatualizado. Conferido com a produção em 31/12/2026.

Primeiro schema: `supabase/migrations/20261126000000_schema_v0_3.sql` e `supabase/seed.sql` (EXP Produções, 8 categorias,
60 itens do catálogo, parâmetros de dimensionamento, tipos de documento CEMIG/AVCB/CODAU/Alvará, frases do dia).
41 tabelas, 6 visões, 16 listas fixas (enums), 12 gatilhos.

- `usuarios.id` = `auth.users.id` (uuid). Demais tabelas: `bigint identity`. Tudo com `empresa_id` (multiempresa/filiais).
- `catalogo_itens.tipo_memoria` define qual memória o item usa; gatilho copia para `planilha_itens`.
- Memórias `mem_*` ligadas ao item por FK composta `(planilha_item_id, evento_id, tipo_memoria)` → impossível lançar linha de piso num item de gradil. Setor por FK composta `(setor_id, evento_id)`.
- Fórmulas (colunas geradas):
  - Piso e fechamentos: área só para piso/escada/arquibancada/rampa; metragem linear só para fechamento (CHECKs); valor = unitário × área (ou × ML).
  - Gradil e tendas: tendas m² = qtd × larg × compr (só tenda); lonas m² = qtd × larg × 2,70 (só fechamento em lona); gradil ML = qtd × 2 (só gradil); valor = medida × unitário (tenda e balcão = qtd × unitário);
    na lona o valor total pode ser digitado (`valor_manual`, migration 8); `valor_final` = digitado ou calculado, é o que sobe.
  - Com. visual m² = L × A (valor digitado); Forração total = m² × preço × qtd; Cenografia total = preço × qtd, `acima_do_teto`; Banheiro total = qtd + PNE, valor = qtd × unit. normal + PNE × unit. PNE (migration 9, sobe o valor); LED m² = L × A.
- `v_memoria_resultado` → `v_planilha`: memória com R$ dá o valor; memória sem R$ dá a quantidade (valor = qtd × freq × unitário); sem memória, tudo digitado.
- Cronograma: `cronograma_linhas` + `cronograma_marcacoes (dia_relativo, periodo, fase)`; gatilho recusa categoria com `entra_no_cronograma = false`. Visões `v_cronograma` (data real) e `v_cronograma_marcos`.
- Gatilho `fn_evento_criado`: liga telas fixas e põe o criador na equipe. Documentos padrão só nascem quando a tela
  Documentação é ligada (gatilho `fn_documentacao_ligada`, migration 2).
- Excluir evento apaga tudo dele (migration 3): memórias perdem só o setor se um setor for apagado (`ON DELETE SET NULL (setor_id)`);
  a lista de frete vai junto; **movimentos de estoque ficam** (`evento_id` nulo, nome em `evento_nome`, migration 29). `historico` é mantido.
- Fornecedor do item em texto livre (migration 4): `planilha_itens.fornecedor_nome`; gatilho liga ao `fornecedor_id` quando o nome bate
  com um cadastro da empresa (sem diferenciar maiúsculas) e, ao cadastrar/renomear fornecedor, liga os itens sem cadastro.
  `v_planilha.fornecedor_sem_cadastro` = nome preenchido e sem cadastro.
- Situação do valor (migration 5): enum `situacao_valor` em `planilha_itens.situacao` (substituiu `status_contrato`), `valor_estimado`
  guardado ao sair de Estimado; gatilho `fn_planilha_situacao` aplica as travas; `v_planilha.valor_estimado_ref`.
- Memória de item aprovado: só gestor/planejamento alteram as linhas (gatilho `fn_memoria_trava_aprovado` em todas as `mem_*`, migration 6).
- `fn_criar_evento(p_evento, p_modulos, p_equipe)`: cria evento + checklist + equipe numa transação (tela Novo evento).
- Pontos de atenção (migration 13): `pontos_atencao` (mensagem, prioridade 0–100, status aberto/em_andamento/resolvido/descartado,
  `edicoes` com os textos anteriores) e `pontos_atencao_comentarios`. Equipe levanta e comenta; status e apagar só gestor/planejamento.
- `historico` registra criação/edição/remoção de quase todas as tabelas (migration 7), com `evento_id` e `empresa_id`;
  gestor e planejamento leem (migration 42). Tela `historico.html` com filtros e gráficos de uso por usuário.
- **RLS**: `fn_minha_empresa()`, `fn_sou_admin()` (papel gestor ou planejamento), `fn_acesso_evento(evento)` (admin ou na equipe).
  Desde a migration 42 isso é a base; o que cada tipo pode dentro do evento está em `docs/permissoes.md`.
  Admin vê/edita tudo; demais só eventos em que estão na equipe; checklist, criar/excluir evento e cadastros só admin.
- Testes: `supabase/tests/` (rodar num Postgres local com o stub de `auth`). Todos passaram na v0.3.
- **Anexos** (migration 27, 09/12/2026): bucket privado `anexos` (25 MB), arquivo em `{evento_id}/{entidade}/{entidade_id}/{código}-{nome-seguro}`;
  políticas do Storage por `fn_acesso_arquivo(nome)` (= acesso ao evento da 1ª pasta); `anexos.tipo` (contrato/orcamento/foto/outro), `tamanho_bytes`;
  gatilho confere que o anexo é de algo do mesmo evento. Front: `anexos-nome.js` (puro, testado com `node --test`), `anexos.js` (dados), `telas/comum/anexos.jsx` (bloco usado no Detalhe do item e na Documentação).

Regras: nunca edite uma migration já aplicada; crie outra. Nomes em português, snake_case, sem acento no banco.

## Primeira versão (proposta aceita para começar)

1. Configuração (com o Della, ver README): repositório GitHub, projeto Supabase (região São Paulo), login Google restrito a exp.rec.br, Cloudflare Pages ligado ao repo.
2. Aplicar schema + seed; cadastrar o Della como primeiro usuário (SQL no README).
3. Telas, nesta ordem: Login (Google) → Painel (sem Asana ainda) → Eventos → Criar evento (assistente + checklist, **tela ainda não desenhada: proponha antes**) → Visão geral com dimensionamento → Planilha de trabalho com Adicionar itens do catálogo e Detalhe do item → memórias **Piso e fechamentos** e **Gradil e tendas**.
4. Depois: demais memórias, Cronograma, Documentação, Artístico, Conferência, Estoque, Cadastros.

Use `prototipo/*.html` como referência visual exata e `docs/telas.md` como especificação de cada tela.
Não copie restos de pagamentos do protótipo (ver pendências).

## Estrutura sugerida

```
/app/             o que é comum a todas as telas (copiado como está para dist/)
  css/            tokens.css (temas), base.css, login.css, folha.css (folha A4)
  js/             supabase.js (cliente), auth.js, tema.js, layout.js (menu), leitura e gravação no banco, janelas
/telas/           as telas, em React (uma .html e uma .jsx por tela; index = login)
  comum/          tela.jsx (login, menu, busca dos dados), evento.jsx (abas de um evento) e pecas.jsx (Cabecalho, Abas, Kpi, Aviso, Vazio, Chips, Escolha, LinhaBarra…); contas da tela em <tela>-regras.js, testadas em tests/js/
  estilos/        um .css por assunto, na ordem de telas.css (a ordem importa); o de celular fica no fim de cada arquivo e o comum em celular.css
/dist/            site montado pelo `npm run build` (não vai para o git)
/supabase/        migrations/, seed.sql, tests/, functions/ (Edge Functions)
/docs/            especificações (telas, casos de uso, permissões, pendências) e o PDF
/prototipo/       protótipo de referência (não publicar; o botão "Comentar" só funciona na versão online)
/referencia/      planilha original da EXP
```

Chaves: a `anon key` e a URL do Supabase podem ir no front (a segurança está no RLS). **Nunca** commitar `service_role`, tokens do Asana ou `.env`.

## Pendências principais (detalhes em docs/pendencias.md)

1. Tipos de atração (artístico, staff, fornecedor, esportivo) — a confirmar.
2. "Preço Duzão" da Cenografia = teto orçamentário? 3. Regra do valor total em Gradil e tendas.
4. Quantidade que sobe: Piso (só área), Gradil (só m² de tenda), Mesas e cadeiras (soma) — confirmar.
5. Só gestor/planejamento ligam telas do evento — confirmar.
6. ~~Restos de pagamento nas telas~~ feito em 28/12/2026 (o protótipo ainda mostra, só como referência antiga).
7. Catálogo: trocar modelos antigos (piso, tenda, box, elétrica) pelos 10 tipos; Pisos + Fechamentos = 1 item.
8. ~~Setor nas memórias~~ feito: lista dos setores do evento em todas.
9. ~~**Permissões**~~ decidido em 26/12/2026 (4 tipos, `docs/permissoes.md`); falta só o usuário editar o próprio perfil.
10. ~~Botão "+ Cadastrar fornecedor"~~ resolvido (19/12/2026).
11. ~~Estoque: saída baixa a reserva?~~ decidido: sim (11/12/2026). 12. ~~Filtro de status em Eventos~~ feito.
13. ~~Login por e-mail e senha~~ decidido: só Google. 14. Telas a desenhar: Cadastros · Usuários, Administração da empresa, Configurações (feitos: Mão de obra, Fornecedores e Hotéis, Relatório beta, celular).

## Histórico das versões do banco

- v0.1: modelo inicial a partir do desenho de indexação do Della (eventos, planilha, item_detalhes genérico com JSONB, cronograma).
- v0.2: controle de pagamentos (tabela de parcelas no eixo do evento, visões de fluxo) — **pausado** depois.
- v0.3 (atual): login Supabase + RLS, checklist de telas, setores, 10 memórias tipadas, cronograma por período, dimensionamento,
  conferência, anexos, histórico, pagamentos como referência externa, Asana via Vault.

## Ferramentas do Claude Code

Instalação é **por computador** (não vem com o repositório). Antes de usar, confira com os comandos da coluna "Conferir"; se faltar, avise o Della.
Instaladas e testadas **no Mac do Della em 28/12/2026** (Intel, 8 GB, Ventura; sem Homebrew e sem senha de administrador: tudo em `~/.local`).

| Ferramenta | Quando usar | Instalar | Conferir |
|---|---|---|---|
| **Superpowers** | Toda tarefa de código, principalmente tela nova e bug: ideia → plano → teste → revisão → entrega | `/plugin install superpowers@claude-plugins-official` | `claude plugin list` |
| **Chrome DevTools MCP** | Abrir a tela alterada no Chrome: clicar, preencher, console, rede e captura, em 1440 px e em **390 px** | `claude mcp add chrome-devtools --scope user -- npx -y chrome-devtools-mcp@latest --isolated --no-usage-statistics --no-performance-crux` | `claude mcp list` |
| **MarkItDown** | Ler planilha, PDF, Word ou PowerPoint como texto antes de abrir o arquivo inteiro | `uv tool install --python 3.12 --no-build 'markitdown[all]'` (não use o Python 3.9 do Mac; sem o `--no-build` a instalação falha no Mac Intel) | `markitdown --version` |
| **FFmpeg + FFprobe** | Converter e conferir vídeo; o HyperFrames precisa dos dois | Mac Intel: zips de https://evermeet.cx/ffmpeg/ em `~/.local/bin` | `ffmpeg -version` e `ffprobe -version` |
| **HyperFrames** | Vídeo feito em HTML que vira MP4 (tutorial, apresentação) | `claude plugin marketplace add heygen-com/hyperframes` e `claude plugin install hyperframes@hyperframes` | `npx -y hyperframes doctor` |

- **Chrome DevTools MCP**: as duas opções `--no-…` desligam o envio de estatísticas e de endereços ao Google; não tire. No celular, use `emulate` com
  `390x844x2,mobile,touch` e confira se `window.innerWidth` continua **390** (se crescer, algo está vazando da tela).
- **MarkItDown**: `markitdown arquivo.xlsx -o saida.md`. Em planilha, `NaN` = célula vazia e `Unnamed: N` = coluna sem título; cores e células pintadas
  **não** saem (para o cronograma do MOLDE use `js/importar-ler.js`). Em PDF, junte `2>/dev/null` e confira tabelas de várias colunas, que podem embaralhar.
  Não use com arquivo de cliente as opções que mandam conteúdo para fora (Azure, descrição de imagem por IA, transcrição de áudio).
- **Graphify: testado e não adotado.** Em 5 perguntas sobre este código devolveu 12.246 caracteres, contra 9.196 da busca com `git grep`. Reavaliar se o projeto crescer
  muito. Se voltar: instalar `graphifyy[sql]` (sem o `[sql]` ele ignora todo o banco) e pôr `graphify-out/` no `.gitignore`.
- **OmniRoute: não instalar** sem aprovação do Della (manda o código para outros provedores).

### HyperFrames (vídeos)

- Comece pela skill `/hyperframes:hyperframes`. O programa roda por `npx -y hyperframes …` (Node 22.19 ou mais novo).
- **Vídeo não entra em `app/`**: essa pasta é publicada no site. Crie o projeto fora do repositório; o `init` escreve um `CLAUDE.md` próprio na pasta do vídeo.
- Ordem: `init nome` → editar o `index.html` → `lint` → `check` → `preview` (o Della vê) → `render --quality draft --workers 1` → versão final sem o `draft`.
  O Mac tem 8 GB: um render por vez, com `--workers 1`.
- Visual: cores da seção Design, fonte Inter e logos de `app/img/marca/` (nunca trocar a logo por texto).
- **Só dados de exemplo** nos vídeos, como nas capturas; nada de evento, cliente ou valor real.
- Ficam no computador: `preview`, `lint`, `check`, `render`. **Mandam conteúdo para fora, só com aprovação do Della**: `publish`, `share`, `cloud render`,
  `audio --quality best`, `snapshot --describe` e a skill `media-use` (busca de música, voz e imagem).
- Estatísticas de uso desligadas neste Mac (`npx -y hyperframes telemetry disable`); em outro computador, desligue antes de usar.

### Testes

Como funcionam e o que falta cobrir: `docs/testes.md`.

```
npm run teste:regras                       # contas e regras puras
npm run teste:telas                        # todas as telas num navegador, com dados inventados
npm run teste:banco                        # migrations e permissões num PostgreSQL 16 temporário
npm run banco:retrato                      # reescreve docs/banco/ depois de uma migration nova
npm run dev                                # app local em http://localhost:5500
```

**Trava e testes automáticos** (28/12/2026, `.claude/settings.json` + `.claude/hooks/`): valem para o Claude Code em qualquer computador; precisa de Node.
- Migration que já está no git não pode ser editada, apagada nem movida: crie outra. A nova, ainda sem commit, é livre.
- `.env` não é lido nem editado. Publicar (`deploy`, `wrangler deploy`) e `supabase db push` sempre perguntam antes.
- Mexeu em `app/js/*.js`, `telas/` ou `tests/js/`: os testes rodam sozinhos e só avisam se algo quebrar.
- Não cobre o conector do Supabase nem o que um script abrir por dentro. Teste: `tests/js/trava.test.mjs`.

Banco: `supabase/tests/` num Postgres local. Telas internas sem login real: cliente falso em `docs/pdf/fotos/` (só dados inventados vão para o git).

## Links (claude.ai)

- Marca (canvas de design, página "v3 · fita gaffer"): https://claude.ai/artifact/QwLsAQitnPyLEkC7sT3oXr
- Protótipo navegável (com "Comentar" e mapa do banco): https://claude.ai/artifact/C4QrBgZ2pkFH6iL799svZx
- Mapa interativo do banco (avulso): https://claude.ai/artifact/4iquUTwFKxiP4N7CAUfmdk
- Wireframes (canvas de design): https://claude.ai/artifact/9oywfGA3ccdMiKqTzZbiaB (87 pranchas, todas cópias do site no ar em 31/12/2026, versão f1d189a; é **público**: só dados de exemplo)
- Tutorial em texto (Claude Doc): https://claude.ai/artifact/C9wwhbGd7UNku8SSgzK1QJ · Guia rápido (prints com balões): https://claude.ai/artifact/GdGiVJLRixYBbYDME4ULgV
- Apresentação v1 para a diretoria: https://claude.ai/artifact/53YPWkzZ7tQ5iwaoysiT7p
- Apresentação v2 (19/12/2026: o que está em uso, telas com os dados reais do INTEGRABIXOS; privada): https://claude.ai/artifact/D379ZWnV6VyFUn2JGCEKEv
- Modelo de dados v0.2 (desatualizado): https://claude.ai/artifact/8Ltf2F6jZxNrKhUprbDR9u
- Sistema de pagamentos atual da EXP (Apps Script): https://script.google.com/a/macros/exp.rec.br/s/AKfycbyA5R6H9rPgSjq2WiKiHLlW2pMHid-fFM11Eq_SaurpP196nnfWoj7r2O4ZLe-i_O92/exec

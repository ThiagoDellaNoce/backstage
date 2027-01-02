# Histórico do projeto

O que foi feito e quando, na ordem em que entrou. Saiu do `CLAUDE.md` em 31/12/2026, sem cortes. Para as regras de hoje, veja o `CLAUDE.md`.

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
- **Nenhuma função com mais de 80 linhas desde 01/01/2027**: as 15 que faltavam foram divididas. O que os botões de cada tela fazem está em `telas/<tela>-acoes.js`
  (recebe o que usa da tela e devolve as ações). O painel da tarefa e "Registrar movimento" separam o HTML (`tarefa-painel-html.js`, `estoque-movimento-campos.js`) dos botões.
- **Três acertos (02/01/2027)**: no celular, "Valor unitário" da tarefa Negociar cabe na tela; o produtor cadastra hotel novo na própria hospedagem (já podia em Cadastros);
  "No cronograma" do Detalhe do item leva à aba Cronograma no lugar de "em breve".
- As decisões em aberto estão em `docs/pendencias.md`.
- **Conferência em campo (02/01/2027)**: tela nova (`telas/conferencia.*`), aberta pelo botão “Conferência” da Planilha, para toda a equipe do evento. Contratado × o que
  chegou, por fase, na ordem do cronograma; um toque marca Conforme, número diferente vira Divergente e pergunta o que aconteceu; fotos por item. Usa a tabela
  `conferencias`, que já existia: sem migration. Desenho aprovado pelo Della no mesmo dia.
- **Filtro por ano (02/01/2027)**: botões de ano no topo de Eventos e de Relatórios (`EscolhaAno`); as duas abrem no ano atual e só mostram os eventos dele. O Relatório passou a
  buscar em páginas (`lerTudo`), porque o banco devolve no máximo 1.000 linhas por vez, e um evento de 2025 pode ser editado em qualquer ano. Sem migration.

## Histórico das versões do banco

- v0.1: modelo inicial a partir do desenho de indexação do Della (eventos, planilha, item_detalhes genérico com JSONB, cronograma).
- v0.2: controle de pagamentos (tabela de parcelas no eixo do evento, visões de fluxo) — **pausado** depois.
- v0.3 (atual): login Supabase + RLS, checklist de telas, setores, 10 memórias tipadas, cronograma por período, dimensionamento,
  conferência, anexos, histórico, pagamentos como referência externa, Asana via Vault.

## Primeira versão (proposta aceita para começar)

1. Configuração (com o Della, ver README): repositório GitHub, projeto Supabase (região São Paulo), login Google restrito a exp.rec.br, Cloudflare Pages ligado ao repo.
2. Aplicar schema + seed; cadastrar o Della como primeiro usuário (SQL no README).
3. Telas, nesta ordem: Login (Google) → Painel (sem Asana ainda) → Eventos → Criar evento (assistente + checklist, **tela ainda não desenhada: proponha antes**) → Visão geral com dimensionamento → Planilha de trabalho com Adicionar itens do catálogo e Detalhe do item → memórias **Piso e fechamentos** e **Gradil e tendas**.
4. Depois: demais memórias, Cronograma, Documentação, Artístico, Conferência, Estoque, Cadastros.

Use `prototipo/*.html` como referência visual exata e `docs/telas.md` como especificação de cada tela.
Não copie restos de pagamentos do protótipo (ver pendências).

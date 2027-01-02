# Design e comportamento das telas

Cores, temas, marca, menu e como cada tela funciona. Especificação tela a tela: `telas.md`.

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

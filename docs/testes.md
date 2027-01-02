# Testes automáticos

Todo código novo começa pelo teste (TDD): escreva o teste, veja falhar, faça passar, arrume o código. Bug corrigido ganha um teste que o reproduz.
Os testes rodam sozinhos no GitHub em cada PR e em cada push na `main` (`.github/workflows/testes.yml`).

| O quê | Onde | Rodar | Tempo |
|---|---|---|---|
| **Regras**: contas e leitura de arquivos, sem tela nem banco | `tests/js/` | `npm run teste:regras` | 2 s |
| **Telas**: o app num navegador, com dados inventados no lugar do Supabase | `tests/telas/` | `npm run teste:telas` | 1 min |
| **Banco**: migrations, permissões e gatilhos num PostgreSQL 16 temporário | `supabase/tests/` | `npm run teste:banco` | 5 s |

Na primeira vez no computador: `npm ci` e `npx playwright install chromium`. O teste do banco precisa do PostgreSQL 16; sem ele, deixe para o GitHub.

Depois de criar uma migration, rode `npm run banco:retrato`: ele reescreve `docs/banco/` (o banco como está hoje). O GitHub acusa se faltar.

## Organização do código

`tests/js/organizacao.test.mjs` (roda com as regras) reprova função copiada, arquivo com mais de 300 linhas, função com mais de 80, nome usado sem
declarar ou importar, e importação sem uso. As funções que ainda passam do limite estão listadas nele com o tamanho de hoje: a lista só pode diminuir.

## Telas

- `abrir.test.mjs` abre **todas** as telas de `lista.mjs` como planejamento, gestor, produtor e freelancer, em 1440 e 390 px. Reprova se houver erro de
  JavaScript, arquivo que falta, conteúdo vazando da tela, valor em R$ para freelancer ou acesso diferente de `docs/permissoes.md`.
- Depois compara o que a pessoa lê com `tests/telas/referencia/`. Mudou a tela de propósito? `npm run teste:telas:atualizar` e confira o diff no PR.
  A comparação é de **texto e campos**: cor, tamanho e posição não entram.
- Os testes usam o site montado (`dist/`). `npm run teste:telas` monta antes; rodando um arquivo só, rode `npm run build` antes.
- `planilha.test.mjs` e `bugs.test.mjs` são os modelos dos testes de **uso**: clicar, digitar e conferir o que seria gravado.
- Dados: `tests/dados/exemplo.json`. **Só dados inventados** (o repositório é público). O cliente falso (`docs/pdf/fotos/falso.js`) não tem as regras do banco;
  elas são testadas em `supabase/tests/`.
- Tela nova: acrescente em `lista.mjs` (o teste acusa página esquecida).

## Funcionalidades: o que já tem teste

Todas as telas existentes já são abertas por `abrir.test.mjs`. A tabela mostra o que há além disso. **Regra: tela nova ou mudança de tela começa pelo
teste de uso.**

| Caso | Funcionalidade | Regras | Banco | Uso na tela | Obs. |
|---|---|---|---|---|---|
| UC01 | Entrar no sistema | login | acesso | login |  |
| UC02 | Ver painel do dia | painel, vigia | — | painel |  |
| UC03 | Criar e concluir tarefas | — | tarefas | tarefas |  |
| UC04 | Consultar minhas tarefas | — | tarefas | painel, tarefas |  |
| UC05 | Escolher tema | — | — | tema |  |
| UC06 | Consultar mapa do banco | — | — | — | não é tela do app |
| UC07 | Listar e filtrar eventos | evento-regras | permissoes | eventos |  |
| UC08 | Ver visão geral do evento | visao-geral | permissoes | evento |  |
| UC09 | Alterar status e dados do evento | evento-regras | evento-encerrado | editar-evento, evento |  |
| UC10 | Criar evento | evento-regras | test | novo-evento |  |
| UC11 | Ligar ou desligar telas do evento | — | test | editar-evento, novo-evento |  |
| UC12 | Gerenciar equipe do evento | — | permissoes | evento |  |
| UC13 | Excluir evento | — | — | eventos, evento |  |
| UC14 | Gerenciar fornecedores | listas | permissoes | cadastros |  |
| UC15 | Gerenciar catálogo de itens | listas | permissoes | cadastros |  |
| UC16 | Gerenciar hotéis | listas | permissoes | cadastros |  |
| UC17 | Gerenciar usuários e papéis | — | acesso | novos-usuarios |  |
| UC18 | Configurar parâmetros | — | — | **falta** | só frases do dia; o resto falta desenhar |
| UC19 | Consultar histórico de alterações | historico | — | historico |  |
| UC20 | Adicionar itens do catálogo | — | duplicar | adicionar-itens |  |
| UC21 | Editar item da planilha | item, planilha | duplicar, alteracoes, permissoes | planilha, item |  |
| UC22 | Preencher memória de cálculo | memoria | test, fail | memoria |  |
| UC23 | Exportar planilha para Google Sheets | — | — | — | ainda não existe |
| UC24 | Anexar arquivos | anexos-nome | anexos | item, documentacao |  |
| UC25 | Conferir itens em campo | conferencia | permissoes | conferencia |  |
| UC26 | Organizar setores | — | — | cronograma |  |
| UC27 | Marcar montagem, operação e desmontagem | cronograma | fail | cronograma |  |
| UC28 | Adicionar atividade avulsa | — | atividade-tarefa | cronograma |  |
| UC29 | Imprimir cronograma | — | — | cronograma |  |
| UC30 | Controlar documentos do evento | documentacao | — | documentacao |  |
| UC31 | Cadastrar atrações e horários | artistico | — | artistico | com a Lineup |
| UC32 | Controlar cachê e custos da atração | artistico | artistico | artistico |  |
| UC33 | Organizar hospedagem e roomlist | artistico | — | artistico |  |
| UC34 | Organizar transporte | artistico | — | artistico |  |
| UC35 | Consultar estoque | estoque-telas | estoque | estoque |  |
| UC36 | Registrar movimento de estoque | estoque-regras, estoque-movimento | estoque | estoque, estoque-item |  |
| UC37 | Cadastrar material do estoque | — | estoque | estoque-item |  |
| UC39 | Levantar ponto de atenção | — | — | pontos |  |
| UC40 | Acompanhar pontos de atenção | — | — | pontos |  |
| UC41 | Montar a lista de frete | estoque-regras, frete-telas, frete-imagem | estoque, frete-tarefas | frete, frete-folha |  |
| UC42 | Controlar as tarefas da equipe | tarefas-regras | tarefas | tarefas, desempenho |  |
| UC43 | Decidir sugestões dos agentes | vigia | agentes, agentes-correcao | sugestoes |  |
| UC44 | Acompanhar bugs do sistema | captura-bugs | — | bugs |  |
| UC45 | Importar planilha de planejamento | importar | importar | importar |  |
| UC46 | Ver relatório do evento | relatorio | importar | relatorios |  |
| UC47 | Comparar eventos e montar pacotes | relatorio | importar | relatorios |  |
| UC48 | Planejar a mão de obra por dia | mao-de-obra | mao-de-obra | mao-de-obra |  |
| UC49 | Rodar os agentes do evento | agentes, agentes-regras, leitor | agentes-blocos, agentes-correcao | agentes |  |
| UC38 | Consultar pagamentos | — | — | — | pausado |

Os testes do banco `artistico`, `duplicar` e `test` hoje só reprovam se der erro; o resultado das contas é impresso para conferência. Falta transformar em
comparação automática.

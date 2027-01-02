# Permissões por tipo de usuário

Definido pelo Della em 26/12/2026 (mapa marcado tela por tela) e feito na migration 42 + `app/js/permissoes.js`.
**Esta página vale mais que as linhas "Quem pode" de `docs/telas.md`.**

## Os 4 tipos

| Tipo | Papéis no banco (`usuarios.papel`) | Em uma linha |
|---|---|---|
| **Gestor** | `gestor` | Tudo dos eventos e cadastros, e lê o Histórico. Não mexe em usuários nem em Bugs. |
| **Planejamento** | `planejamento` | Tudo, mais usuários, Bugs e o "Visualizar como". |
| **Produtor** | `arquiteto`, `produtor_geral`, `produtor_bar`, `produtor_palco`, `produtor_logistica`, `produtor_mao_obra`, `produtor_estrutural` | Trabalha nos eventos da sua equipe. Não edita o evento nem a equipe, quase não apaga nada e só vê o total fechado por ele. |
| **Freelancer** | `freelance` | Como o produtor, mas não vê nem altera nenhum valor em R$, não adiciona item e não cria tarefa. |

Regra de desenho (Della): **o mais enxuto possível para o produtor**. O que a pessoa não pode usar **some** da tela, não fica desligado.
Produtor e freelancer só enxergam os eventos em que estão na equipe.

## Como funciona

- **Banco (quem garante):** migration 42. As tabelas com R$ não respondem para o freelancer, e `fornecedores` (CNPJ, PIX, banco) só responde
  para gestor e planejamento. No lugar delas há visões `r_*` com as mesmas linhas e as colunas proibidas vazias; gravar por elas passa pelo gatilho
  `fn_r_gravar`, que ignora coluna escondida. Regras por coluna ficam nos gatilhos `fn_permissao_*`.
- **Tela (quem esconde):** `app/js/permissoes.js`. `data-pode="chave"` no HTML ou `pode('chave')` no código; a troca da tabela pela visão `r_*` é automática no login.
- **Mudou uma permissão?** Mexa nos três: banco (migration nova), `permissoes.js` e a tabela abaixo. Coluna nova com R$ precisa entrar vazia na visão `r_*`.
- **Testes:** `supabase/tests/permissoes.sql` (cada tipo tentando ler e gravar) e `tests/js/permissoes.test.mjs`.
- **Desfazer:** `supabase/desfazer/20261227010000_permissoes_por_tipo.sql` + voltar o site para a versão anterior.
- **Publicar:** migrations 41 e 42 e o site **juntos**. Com o banco novo e o site antigo, produtores veem a lista de fornecedores vazia e freelancers não veem a planilha.

## Visualizar como (só planejamento)

Acima do seletor de tema: **Visualizar como produtor · gestor · freelancer · Voltar ao normal**. Uma faixa avisa enquanto está ligado.
Vale para a aba do navegador e some ao fechá-la. Muda só a **tela**: o banco continua vendo o planejamento, então aparecem todos os eventos
(não só os de uma equipe) e **o que for salvo vale de verdade**.

## Limites conhecidos

- Custos do artista: a trava "editar só na aba Artístico" é da tela; o banco não diferencia.
- Valor escrito em texto livre (descritivo, observação, comentário, título de tarefa manual) aparece para o freelancer: o sistema só esconde os campos de valor.
- Ninguém além do planejamento edita o próprio nome ou telefone.
- "Pedir acesso" aparece para qualquer conta da EXP sem cadastro, porque nessa hora a pessoa ainda não tem tipo.
- O menu segue a tela: no mapa, as linhas do menu de Histórico (gestor) e Sugestões dos agentes (produtor e freelancer) não batiam com as próprias telas;
  valeu o que foi marcado na tela.

## Tabela completa

"—" = não vê nem usa. **R$** = a funcionalidade mostra valor.

### Geral

**Login**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Entrar no sistema | ver | ver | ver | ver |
| Pedir acesso | criar | criar | — | — |

**Menu, tema e botão +**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Menu: Painel | ver | ver | ver | ver |
| Menu: Minhas tarefas | ver | ver | ver | ver |
| Menu: Sugestões dos agentes | ver | ver | — | — |
| Menu: Eventos | ver | ver | ver | ver |
| Menu: Controle de tarefas | ver | ver | — | — |
| Menu: Relatórios (beta) | ver | ver | — | — |
| Menu: Estoque | ver | ver | ver | ver |
| Menu: Cadastros | ver | ver | ver | ver |
| Menu: Novos usuários | — | ver | — | — |
| Menu: Histórico | ver | ver | — | — |
| Menu: Bugs | — | ver | — | — |
| Atalho “Criar tarefa” | criar | criar | criar | — |
| Escolher o tema | ver · editar | ver · editar | ver · editar | ver · editar |

### Meu dia

**Painel**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Indicadores do topo | ver | ver | ver | — |
| Próximos eventos | ver | ver | ver | ver |
| Atalho “+ Novo evento” | criar | criar | — | — |
| Atalho “✎ Editar” do evento | editar | editar | — | — |
| Pontos de atenção de prioridade alta | ver | ver | — | — |
| Cartão do Vigia | ver · criar | ver · criar | — | — |
| Frases do dia | ver · criar · editar · apagar | ver · criar · editar · apagar | ver | ver |

**Minhas tarefas**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver as próprias tarefas | ver | ver | ver | ver |
| Criar tarefa | criar | criar | criar | — |
| Concluir tarefa pela lista | editar | editar | editar | editar |

**Painel da tarefa (janela)**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver a tarefa | ver | ver | ver | ver |
| Editar tarefa manual | editar | editar | editar | — |
| Mudar o prazo | editar | editar | editar | — |
| Apagar tarefa manual | apagar | apagar | — | — |
| Responder “Negociar” **R$** | editar | editar | editar | — |
| Responder “Aprovar” **R$** | editar | editar | — | — |
| Responder “Contratar” **R$** | editar | editar | editar | — |
| Responder “Pagamento” **R$** | editar | editar | editar | — |
| Concluir tarefa manual | editar | editar | editar | editar |
| Comentários da tarefa | ver · criar | ver · criar | ver · criar | ver · criar |
| Levantar ponto de atenção pela tarefa | criar | criar | — | — |

**Sugestões dos agentes**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver sugestões | ver | ver | — | — |
| Aprovar ou recusar sugestão | editar | editar | — | — |
| Aba Agentes do evento (rodar, ler, aprovar) | editar | editar | — | — |

### Eventos

**Eventos**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver a lista de eventos | ver | ver | ver | ver |
| Atalho “✎ Editar” | editar | editar | — | — |
| Excluir evento | apagar | apagar | — | — |
| Atalhos “+ Novo evento” e “Importar planilha” | criar | criar | — | — |

**Novo evento**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Criar o evento | criar | criar | — | — |
| Escolher as telas do evento | criar | criar | — | — |
| Montar a equipe inicial | criar · apagar | criar · apagar | — | — |
| Marcar “Exigir contratos?” | criar | criar | — | — |

**Editar evento**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Dados do evento | ver · editar | ver · editar | — | — |
| Datas e horários do evento | ver · editar | ver · editar | — | — |
| Status do evento (na edição) | ver · editar | ver · editar | — | — |
| Ligar e desligar telas do evento | ver · editar | ver · editar | — | — |
| “Exigir contratos?” | ver · editar | ver · editar | — | — |

**Importar planilha**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ler o arquivo e conferir **R$** | ver | ver | — | — |
| Criar evento com itens, memórias e cronograma | criar | criar | — | — |
| Cadastrar no catálogo o que faltar | criar | criar | — | — |

**Controle de tarefas**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver as tarefas de todos os eventos | ver | ver | — | — |
| Criar tarefa para qualquer pessoa | criar | criar | — | — |

**Desempenho das tarefas**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver o desempenho dos produtores | ver | ver | — | — |

**Relatórios (beta)**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Comparar eventos e períodos **R$** | ver | ver | — | — |
| Preços e fornecedores por item **R$** | ver | ver | — | — |
| Copiar p/ Excel e imprimir **R$** | ver | ver | — | — |

### Dentro do evento

**Visão geral do evento**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Dados do evento e dimensionamento | ver | ver | ver | ver |
| Cartões de valor **R$** | ver | ver | — | — |
| Orçamento por categoria **R$** | ver | ver | — | — |
| Gráfico por responsável **R$** | ver | ver | — | — |
| Contratação dos itens | ver | ver | ver | ver |
| Documentos aprovados | ver | ver | ver | ver |
| Pontos de atenção (cartão) | ver | ver | — | — |
| Próximos 3 dias | ver | ver | ver | ver |
| Fornecedores sem cadastro | ver | ver | ver | ver |
| Mudar o status do evento | editar | editar | — | — |
| Atalho “✎ Editar evento” | editar | editar | — | — |
| Equipe do evento | ver · criar · apagar | ver · criar · apagar | ver | ver |
| Excluir evento | apagar | apagar | — | — |

**Pontos de atenção**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver pontos e gráficos | ver | ver | ver | ver |
| Levantar ponto | criar | criar | criar | criar |
| Editar mensagem e prioridade | editar | editar | editar | editar |
| Mudar o status do ponto | editar | editar | — | — |
| Apagar ponto | apagar | apagar | — | — |
| Comentários | ver · criar · apagar | ver · criar · apagar | ver · criar · apagar | ver · criar · apagar |

**Tarefas do evento**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver as tarefas do evento | ver | ver | ver | ver |
| Criar tarefa no evento | criar | criar | criar | — |
| Abrir e responder | editar | editar | editar | editar |

**Planilha de trabalho**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver itens, quantidades e descritivo | ver | ver | ver | ver |
| Ver valores dos itens **R$** | ver | ver | ver | — |
| Adicionar item | criar | criar | criar | — |
| Descritivo, fornecedor e responsável | editar | editar | editar | editar |
| Quantidade, diárias e valor unitário **R$** | editar | editar | editar | — |
| Situação até Orçado | editar | editar | editar | editar |
| Aprovar item **R$** | editar | editar | — | — |
| Situação depois de aprovado | editar | editar | — | — |
| Mexer em item já aprovado **R$** | editar · apagar | editar · apagar | — | — |
| Status de produção | editar | editar | editar | editar |
| Duplicar item | criar | criar | criar | — |
| Mudar a ordem dos itens | editar | editar | editar | — |
| Tirar item da planilha | apagar | apagar | apagar | — |
| Levantar ponto no item | criar | criar | — | — |
| Ver quem alterou | ver | ver | — | — |
| Conferência em campo: conferir e mandar fotos | ver · editar | ver · editar | ver · editar | ver · editar |
| Apagar foto da conferência | apagar | apagar | — | — |
| Exportar p/ Sheets (em breve) **R$** | — | ver | — | — |

**Adicionar itens do catálogo**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver o catálogo e o último valor orçado **R$** | ver | ver | ver | — |
| Adicionar os itens marcados | criar | criar | criar | — |
| Usar itens de outro evento | ver · criar | ver · criar | ver · criar | — |
| Cadastrar novo item no catálogo | criar | criar | — | — |

**Detalhe do item**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver o item | ver | ver | ver | ver |
| Ver valores do item **R$** | ver | ver | ver | — |
| Contratação | editar | editar | editar | — |
| Quantidade, unidade, diárias e valor **R$** | editar | editar | editar | — |
| Situação e status de produção | editar | editar | editar | — |
| Aprovar valor **R$** | editar | editar | — | — |
| Cadastrar fornecedor a partir do item | criar | criar | — | — |
| Fotos do item | ver · criar · apagar | ver · criar · apagar | ver · criar · apagar | ver · criar · apagar |
| Contratos e orçamentos do item **R$** | ver · criar · apagar | ver · criar · apagar | ver · criar | — |
| Tirar da planilha | apagar | apagar | — | — |

### Memórias de cálculo

**Piso e fechamentos**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver as medidas | ver | ver | ver | ver |
| Adicionar linha | criar | criar | criar | criar |
| Alterar medidas e quantidades | editar | editar | editar | editar |
| Apagar linha | apagar | apagar | — | — |
| Ver valores **R$** | ver | ver | ver | — |
| Alterar valores **R$** | editar | editar | editar | — |
| Mexer na memória de item aprovado **R$** | criar · editar · apagar | criar · editar · apagar | — | — |

**Gradil e tendas**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver as medidas | ver | ver | ver | ver |
| Adicionar linha | criar | criar | criar | criar |
| Alterar medidas e quantidades | editar | editar | editar | editar |
| Apagar linha | apagar | apagar | — | — |
| Ver valores **R$** | ver | ver | ver | — |
| Alterar valores **R$** | editar | editar | editar | — |
| Mexer na memória de item aprovado **R$** | criar · editar · apagar | criar · editar · apagar | — | — |

**Banheiros químicos**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver as medidas | ver | ver | ver | ver |
| Adicionar linha | criar | criar | criar | criar |
| Alterar medidas e quantidades | editar | editar | editar | editar |
| Apagar linha | apagar | apagar | — | — |
| Ver valores **R$** | ver | ver | ver | — |
| Alterar valores **R$** | editar | editar | editar | — |
| Mexer na memória de item aprovado **R$** | criar · editar · apagar | criar · editar · apagar | — | — |

**Barricadas**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver as medidas | ver | ver | ver | ver |
| Adicionar linha | criar | criar | criar | criar |
| Alterar medidas e quantidades | editar | editar | editar | editar |
| Apagar linha | apagar | apagar | — | — |
| Mexer na memória de item aprovado | criar · editar · apagar | criar · editar · apagar | — | — |

**Painel de LED**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver as medidas | ver | ver | ver | ver |
| Adicionar linha | criar | criar | criar | criar |
| Alterar medidas e quantidades | editar | editar | editar | editar |
| Apagar linha | apagar | apagar | — | — |
| Mexer na memória de item aprovado | criar · editar · apagar | criar · editar · apagar | — | — |

**Comunicação visual**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver as medidas | ver | ver | ver | ver |
| Adicionar linha | criar | criar | criar | criar |
| Alterar medidas e quantidades | editar | editar | editar | editar |
| Apagar linha | apagar | apagar | — | — |
| Ver valores **R$** | ver | ver | ver | — |
| Alterar valores **R$** | editar | editar | editar | — |
| Mexer na memória de item aprovado **R$** | criar · editar · apagar | criar · editar · apagar | — | — |

**Forração**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver as medidas | ver | ver | ver | ver |
| Adicionar linha | criar | criar | criar | criar |
| Alterar medidas e quantidades | editar | editar | editar | editar |
| Apagar linha | apagar | apagar | — | — |
| Ver valores **R$** | ver | ver | ver | — |
| Alterar valores **R$** | editar | editar | editar | — |
| Mexer na memória de item aprovado **R$** | criar · editar · apagar | criar · editar · apagar | — | — |

**Cenografia geral**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver as medidas | ver | ver | ver | ver |
| Adicionar linha | criar | criar | criar | criar |
| Alterar medidas e quantidades | editar | editar | editar | editar |
| Apagar linha | apagar | apagar | — | — |
| Ver valores **R$** | ver | ver | ver | — |
| Alterar valores **R$** | editar | editar | editar | — |
| Mexer na memória de item aprovado **R$** | criar · editar · apagar | criar · editar · apagar | — | — |

**Mesas e cadeiras**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver as medidas | ver | ver | ver | ver |
| Adicionar linha | criar | criar | criar | criar |
| Alterar medidas e quantidades | editar | editar | editar | editar |
| Apagar linha | apagar | apagar | — | — |
| Mexer na memória de item aprovado | criar · editar · apagar | criar · editar · apagar | — | — |

**Mobília**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver as medidas | ver | ver | ver | ver |
| Adicionar linha | criar | criar | criar | criar |
| Alterar medidas e quantidades | editar | editar | editar | editar |
| Apagar linha | apagar | apagar | — | — |
| Mexer na memória de item aprovado | criar · editar · apagar | criar · editar · apagar | — | — |

### Dentro do evento

**Cronograma**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver o cronograma | ver | ver | ver | ver |
| Imprimir | ver | ver | ver | ver |
| Marcar fases na grade | editar | editar | editar | editar |
| Setores | criar · editar · apagar | criar · editar · apagar | criar · editar | criar · editar |
| Estruturas | criar · apagar | criar · apagar | criar | criar |
| Atividades avulsas | criar · editar · apagar | criar · editar · apagar | criar · editar | criar · editar |
| Trocar o responsável da atividade | editar | editar | editar | editar |

**Mão de obra** (28/12/2026; proposta seguindo as regras da Planilha e das memórias)

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver pessoas por dia e imprimir | ver | ver | ver | ver |
| Marcar pessoas no dia | editar | editar | editar | editar |
| Trocar o fornecedor da linha | editar | editar | editar | editar |
| Adicionar fornecedor | criar | criar | criar | — |
| Tirar fornecedor | apagar | apagar | apagar | — |
| Valor unitário e valor final **R$** | ver · editar | ver · editar | ver · editar | — |
| Mudar dias de item aprovado **R$** | editar | editar | — | — |
| Escolher o responsável do quadro (tarefa das 16h) | editar | editar | editar | ver |

**Artístico · Atrações**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver atrações e horários | ver | ver | ver | ver |
| Contato da produção do artista | ver | ver | ver | ver |
| Atrações | criar · editar · apagar | criar · editar · apagar | criar · editar | criar · editar |
| Ver cachê e custos do artista **R$** | ver | ver | ver | — |
| Editar custos do artista **R$** | editar | editar | editar | — |
| Necessário ou Não necessário | editar | editar | editar | editar |
| Aprovar custo do artista **R$** | editar | editar | — | — |
| Hospedagem | ver · criar · editar · apagar | ver · criar · editar · apagar | ver · criar · editar | ver · criar · editar |
| Cadastrar hotel a partir da hospedagem | criar | criar | criar | — |
| Roomlist | ver · criar · editar · apagar | ver · criar · editar · apagar | ver · criar · editar | ver · criar · editar |
| Importar e exportar roomlist | ver · criar | ver · criar | ver · criar | ver · criar |
| Transporte | ver · criar · editar · apagar | ver · criar · editar · apagar | ver · criar · editar | ver · criar · editar |

**Artístico · Lineup**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver a grade | ver | ver | ver | ver |
| Colocar atração na grade | criar · editar | criar · editar | criar · editar | criar · editar |
| Mudar horário e duração | editar | editar | editar | editar |
| Copiar p/ Excel e imprimir | ver | ver | ver | ver |

**Documentação**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver documentos e prazos | ver | ver | ver | ver |
| Adicionar documento | criar | criar | criar | criar |
| Criar novo tipo de documento | criar | criar | — | — |
| Protocolar e avançar etapa | editar | editar | editar | editar |
| Editar documento | editar | editar | editar | editar |
| Apagar documento | apagar | apagar | — | — |
| Arquivos do documento | ver · criar · apagar | ver · criar · apagar | ver · criar | ver · criar |

**Lista de frete**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver a lista de frete | ver | ver | ver | ver |
| Imagem p/ celular e folha A4 | ver | ver | ver | ver |
| Incluir itens | criar | criar | criar | criar |
| Editar itens | editar | editar | editar | editar |
| Marcar “Separado” | editar | editar | editar | editar |
| Tirar item da lista | apagar | apagar | — | — |
| Grupos | criar · editar · apagar | criar · editar · apagar | criar · editar | criar · editar |
| Registrar saída | criar | criar | criar | criar |
| Registrar retorno | criar | criar | criar | criar |

**Relatório do evento (beta)**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver valores e custo por pessoa **R$** | ver | ver | — | — |
| Ver medidas, cronograma e tarefas | ver | ver | — | — |
| Ver fornecedores e cachês **R$** | ver | ver | — | — |
| Imprimir **R$** | ver | ver | — | — |

### Empresa

**Estoque · Itens**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver itens e saldos | ver | ver | ver | ver |
| Cadastrar item | criar | criar | — | — |
| Registrar movimento | criar | criar | criar | criar |
| Registrar entrada, perda e ajuste | criar | criar | criar | criar |
| Imprimir folha | ver | ver | ver | ver |

**Estoque · Saídas e retornos**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver movimentos | ver | ver | ver | ver |
| Registrar retorno | criar | criar | criar | criar |
| Desfazer movimento | apagar | apagar | — | — |

**Estoque · Listas de frete**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver as listas dos eventos | ver | ver | ver | ver |

**Estoque · Depósitos**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver depósitos | ver | ver | ver | ver |
| Ver como chegar e chave | ver | ver | ver | ver |
| Depósitos | criar · editar | criar · editar | — | — |

**Estoque · Necessidades**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver a lista de compras | ver | ver | ver | ver |
| Pedir algo | criar | criar | criar | criar |
| Mudar a situação do pedido | editar | editar | editar | editar |
| Apagar pedido | apagar | apagar | — | — |

**Item do estoque**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver a ficha | ver | ver | ver | ver |
| Ver valor e custo **R$** | ver | ver | ver | — |
| Editar dados do item | editar | editar | — | — |
| Foto do item | criar · editar | criar · editar | — | — |
| Lugares nos depósitos | criar · editar · apagar | criar · editar · apagar | — | — |
| Movimentar pela ficha | criar | criar | criar | criar |
| Excluir item | apagar | apagar | — | — |

**Folha de frete (A4)**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Abrir e imprimir a folha | ver | ver | ver | ver |

**Cadastros · Catálogo de itens**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver o catálogo | ver | ver | ver | ver |
| Ver o último valor orçado **R$** | ver | ver | ver | — |
| Cadastrar item | criar | criar | — | — |
| Editar item e ordem | editar | editar | — | — |
| Tirar do catálogo e voltar | editar · apagar | editar · apagar | — | — |

**Cadastros · Fornecedores**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver fornecedor e contato | ver | ver | ver | ver |
| Ver CNPJ/CPF, PIX e dados bancários **R$** | ver | ver | — | — |
| Cadastrar fornecedor | criar | criar | criar | — |
| Editar fornecedor | editar | editar | editar | — |
| Desativar e reativar | editar · apagar | editar · apagar | — | — |

**Cadastros · Hotéis**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver hotéis | ver | ver | ver | ver |
| Cadastrar hotel | criar | criar | criar | — |
| Editar hotel | editar | editar | editar | — |
| Desativar e reativar | editar · apagar | editar · apagar | — | — |

### Administração

**Novos usuários**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver pedidos e usuários | — | ver | — | — |
| Aceitar pedido de acesso | — | criar | — | — |
| Recusar pedido | — | editar | — | — |
| Trocar o papel de um usuário | — | editar | — | — |
| Revogar e devolver acesso | — | editar · apagar | — | — |

**Histórico**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver o histórico de alterações **R$** | ver | ver | — | — |
| Ver uso por usuário | ver | ver | — | — |

**Bugs**

| Funcionalidade | Gestor | Planejamento | Produtor | Freelancer |
|---|---|---|---|---|
| Ver os bugs | — | ver | — | — |
| Resolver, ignorar e reabrir | — | editar | — | — |

## Outras regras

- **Arquivos dos anexos** (Storage, migration 27): bucket privado `anexos`; o arquivo fica na pasta do evento (`{evento}/{entidade}/{id}/…`)
  e só quem acessa o evento lê, envia e apaga. O anexo precisa ser de um item/documento do mesmo evento. Links de arquivo valem 5 min.
  Excluir o evento apaga os arquivos dele antes.

## Custos do artista (02/12/2026, migration 23)

- Itens da categoria Artístico seguem as mesmas regras dos outros itens da planilha (trava de aprovado, aprovação só gestor/planejamento).
  A trava "editar só na aba Artístico" é da tela; o banco não diferencia.
- Papel novo **Produtor de logística** (`produtor_logistica`): membro comum; recebe as tarefas dos custos do artista no evento em que está na equipe.
- Tarefas sem responsável de custo do artista: qualquer pessoa com papel planejamento vê e responde.

## Pedidos de acesso (02/12/2026, migration 24)

- Ver pedidos, aceitar (com papel), recusar, revogar e devolver acesso, trocar papel pela tela: **só planejamento** (gestor não).
- O próprio planejamento não revoga o próprio acesso.
- Fora do domínio exp.rec.br não gera pedido.

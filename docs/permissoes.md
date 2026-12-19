# Permissões (regras RLS do schema v0.3)

Dois níveis: **administrador** (gestor, planejamento) e **membro** (demais papéis). A função no evento (`evento_equipe.papel`) é informativa.

Legenda: **Total** = em todos os eventos e cadastros da empresa · **Equipe** = ler e editar, só nos eventos em que está na equipe · **Ver na equipe** = só ler, nos eventos em que está na equipe · **Ler** = só leitura · **Próprio** = só os próprios dados · **Não** = sem acesso

| Ação | Gestor | Planejamento | Arquiteto | Produtor de bar | Produtor de palco | Produtor geral | Freelance | Tabelas |
|---|---|---|---|---|---|---|---|---|
| **Acesso e painel** | | | | | | | | |
| Entrar, ver o painel, escolher tema | Total | Total | Total | Total | Total | Total | Total | `todas` |
| Ver e concluir as próprias tarefas | Próprio | Próprio | Próprio | Próprio | Próprio | Próprio | Próprio | `tarefas` |
| Ver colegas da empresa (nome, papel) | Total | Total | Ler | Ler | Ler | Ler | Ler | `usuarios` |
| Cadastrar, editar e desativar usuários ⚠ | Total | Total | Não | Não | Não | Não | Não | `usuarios` |
| Consultar histórico de alterações (tela Histórico) | Não | Ler | Não | Não | Não | Não | Não | `historico` |
| Ver os bugs e marcar resolvido / ignorado / reabrir (tela Bugs) | Não | Total | Não | Não | Não | Não | Não | `bugs` (`fn_bug_status`) |
| Registrar bug (automático, sem perceber, ao dar erro na tela) | Total | Total | Total | Total | Total | Total | Total | `bugs` (só por `fn_registrar_bug`) |
| Ver os logins (usado só pelo agente Vigia de logins) | Não | Ler | Não | Não | Não | Não | Não | `login_eventos` |
| **Eventos** | | | | | | | | |
| Ver a lista de eventos | Total | Total | Equipe | Equipe | Equipe | Equipe | Equipe | `eventos` |
| Criar evento | Total | Total | Não | Não | Não | Não | Não | `eventos` |
| Importar planilha (cria evento novo, itens, memórias e cronograma) | Total | Total | Não | Não | Não | Não | Não | `fn_importar_planilha` |
| Relatório do evento e tela Relatórios (beta) | Total | Total | Não | Não | Não | Não | Não | `v_relatorio_medidas` (+ leituras normais) |
| Editar dados e status do evento ⚠ | Total | Total | Equipe | Equipe | Equipe | Equipe | Equipe | `eventos` |
| Mudar o "Exigir contratos?" do evento | Total | Total | Não | Não | Não | Não | Não | `eventos.exige_contratos` (gatilho) |
| Excluir evento (apaga tudo do evento, inclusive a lista de frete; movimentos de estoque e histórico ficam) | Total | Total | Não | Não | Não | Não | Não | `eventos` |
| Ligar e desligar telas do evento (checklist) | Total | Total | Ver na equipe | Ver na equipe | Ver na equipe | Ver na equipe | Ver na equipe | `evento_modulos` |
| Adicionar e remover pessoas da equipe ⚠ | Total | Total | Equipe | Equipe | Equipe | Equipe | Equipe | `evento_equipe` |
| Criar e ordenar setores | Total | Total | Equipe | Equipe | Equipe | Equipe | Equipe | `setores` |
| Levantar ponto de atenção, comentar, editar o próprio ponto | Total | Total | Equipe | Equipe | Equipe | Equipe | Equipe | `pontos_atencao`, `pontos_atencao_comentarios` |
| Mudar status e apagar ponto de atenção | Total | Total | Não | Não | Não | Não | Não | `pontos_atencao` |
| **Planilha de trabalho** | | | | | | | | |
| Ver e editar itens da planilha | Total | Total | Equipe | Equipe | Equipe | Equipe | Equipe | `planilha_itens` |
| Aprovar valor do item (situação Aprovado) | Total | Total | Não | Não | Não | Não | Não | `planilha_itens` |
| Alterar valor/situação ou tirar item aprovado | Total | Total | Não | Não | Não | Não | Não | `planilha_itens` |
| Ver a última alteração dos itens | Total | Total | Equipe | Equipe | Equipe | Equipe | Equipe | `planilha_alteracoes` (só leitura; grava por gatilho) |
| Apagar itens da planilha ⚠ | Total | Total | Equipe | Equipe | Equipe | Equipe | Equipe | `planilha_itens` |
| Preencher as 10 memórias de cálculo | Total | Total | Equipe | Equipe | Equipe | Equipe | Equipe | `mem_*` |
| Conferência em campo | Total | Total | Equipe | Equipe | Equipe | Equipe | Equipe | `conferencias` |
| Anexar arquivos e fotos | Total | Total | Equipe | Equipe | Equipe | Equipe | Equipe | `anexos` |
| **Cronograma, documentação e artístico** | | | | | | | | |
| Montar o cronograma (linhas e marcações) | Total | Total | Equipe | Equipe | Equipe | Equipe | Equipe | `cronograma_linhas · cronograma_marcacoes` |
| Atividade avulsa → tarefa: criar, trocar o responsável (só gente da equipe) | Total | Total | Equipe | Equipe | Equipe | Equipe | Equipe | `fn_atividade_tarefa · fn_atividade_responsavel` |
| Controlar documentos do evento | Total | Total | Equipe | Equipe | Equipe | Equipe | Equipe | `documentos` |
| Atrações, custos, hospedagem, roomlist e transporte | Total | Total | Equipe | Equipe | Equipe | Equipe | Equipe | `atracoes · atracao_custos · hospedagens · roomlist · transportes` |
| **Cadastros da empresa** | | | | | | | | |
| Fornecedores (cadastrar, editar, desativar; ninguém apaga) | Total | Total | Ler | Ler | Ler | Ler | Ler | `fornecedores · fornecedor_categorias` |
| Catálogo de itens e categorias ⚠ | Total | Total | Ler | Ler | Ler | Ler | Ler | `catalogo_itens · categorias` |
| Hotéis (cadastrar, editar, desativar; ninguém apaga) | Total | Total | Ler | Ler | Ler | Ler | Ler | `hoteis` |
| Tipos de documento, modelos de evento ⚠ | Total | Total | Ler | Ler | Ler | Ler | Ler | `tipos_documento · modelos_evento · modelo_modulos` |
| Parâmetros de dimensionamento e frases do dia (frases: pelo Painel) | Total | Total | Ler | Ler | Ler | Ler | Ler | `parametros_dimensionamento · frases_do_dia` |
| **Estoque** | | | | | | | | |
| Consultar estoque, depósitos, movimentos e reservas | Total | Total | Ler | Ler | Ler | Ler | Ler | `estoque_* · v_estoque_*` |
| Cadastrar e editar itens, lugares, depósitos e foto | Total | Total | Não | Não | Não | Não | Não | `estoque_itens · estoque_posicoes · estoque_depositos` |
| Registrar movimentos ⚠ | Total | Total | Total | Total | Total | Total | Total | `estoque_movimentos` |
| Desfazer (apagar) movimento | Total | Total | Não | Não | Não | Não | Não | `estoque_movimentos` |
| Necessidades (lista de compras) | Total | Total | Total | Total | Total | Total | Total | `estoque_necessidades` |
| Lista de frete do evento | Total | Total | Equipe | Equipe | Equipe | Equipe | Equipe | `frete_listas · frete_grupos · frete_itens` |

## Pontos de atenção

- **Cadastrar, editar e desativar usuários:** Ninguém além de gestor/planejamento edita o próprio nome ou telefone
- **Editar dados e status do evento:** Qualquer membro da equipe muda o status (inclusive para Encerrado ou Cancelado)
- **Adicionar e remover pessoas da equipe:** Hoje um membro, até freelance, pode pôr ou tirar pessoas da equipe
- **Apagar itens da planilha:** Apagar um item apaga também as linhas da memória; considerar só arquivar
- ~~**Fornecedores:**~~ resolvido (19/12/2026): “+ Cadastrar fornecedor” só aparece para gestor/planejamento, igual ao banco
- ~~**Catálogo de itens e categorias:**~~ resolvido: “Cadastrar novo item no catálogo” só aparece para gestor/planejamento
- **Tipos de documento, modelos de evento:** Telas de modelos: o banco deixa qualquer usuário apagar as telas de um modelo (falta trava no apagar)
- **Registrar movimentos:** Qualquer usuário da empresa registra, edita ou apaga movimentos, mesmo fora da equipe do evento
- **Permissões por função:** arquiteto, produtores e freelance têm as mesmas permissões.
- **Apagar dentro do evento:** membros apagam documentos, atrações, linhas do cronograma e anexos.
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

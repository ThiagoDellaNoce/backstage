# Backstage

Sistema de controle e gestão de eventos da EXP Produções.
Contexto completo para o Claude Code: **CLAUDE.md**. Especificações: **docs/**.

## Como continuar no Claude Code

1. Abra esta pasta no Claude Code (app desktop → Code → escolher a pasta, ou no terminal: `cd` até aqui e rode `claude`).
2. Primeira mensagem sugerida:

   > Leia o CLAUDE.md e os arquivos de docs/. Depois me guie na configuração das contas (GitHub, Supabase, Google, Cloudflare)
   > e comece a primeira versão pela tela de login.

## Configuração das contas (uma vez só)

### 1. GitHub
- Crie um repositório **privado** chamado `backstage` (ou peça ao Claude Code: ele faz `git init` e o primeiro push).

### 2. Supabase
- Em supabase.com, crie um projeto (região **South America (São Paulo)**). Guarde a senha do banco.
- Em **SQL Editor**, rode nesta ordem:
  1. `supabase/migrations/20261126000000_schema_v0_3.sql`
  2. `supabase/migrations/20261126010000_criar_evento.sql`
  3. `supabase/migrations/20261126020000_excluir_evento.sql`
  4. `supabase/migrations/20261129000000_fornecedor_texto.sql`
  5. `supabase/migrations/20261129010000_situacao_valor.sql`
  6. `supabase/migrations/20261129020000_trava_memoria_aprovada.sql`
  7. `supabase/migrations/20261130000000_historico_completo.sql`
  8. `supabase/migrations/20261130010000_lona_valor_manual.sql`
  9. `supabase/migrations/20261130020000_banheiro_valores.sql`
  10. `supabase/migrations/20261130030000_ultimo_valor_orcado.sql`
  11. `supabase/migrations/20261130040000_catalogo_ordem.sql`
  12. `supabase/migrations/20261130050000_ultimo_valor_unidade.sql`
  13. `supabase/migrations/20261130060000_pontos_atencao.sql`
  14. `supabase/migrations/20261202000000_situacao_contratado.sql` (rode sozinha e só depois a 15)
  15. `supabase/migrations/20261202010000_tarefas.sql`
  16. `supabase/migrations/20261202020000_tarefas_permissoes.sql`
  17. `supabase/migrations/20261202030000_situacao_pagamento_solicitado.sql` (rode sozinha e só depois a 18)
  18. `supabase/migrations/20261202040000_pagamento_solicitado.sql`
  19. `supabase/migrations/20261202050000_situacao_concluido.sql` (rode sozinha e só depois a 20)
  20. `supabase/migrations/20261202060000_concluido.sql`
  21. `supabase/migrations/20261202070000_horarios_evento_lineup.sql` (horário de início/término do evento, duração da passagem de som)
  22. `supabase/migrations/20261202080000_papel_produtor_logistica.sql` (rode sozinha e só depois a 23)
  23. `supabase/migrations/20261202090000_artistico_na_planilha.sql` (custos do artista viram itens da planilha, categoria Artístico)
  24. `supabase/migrations/20261202100000_pedidos_acesso.sql` (pedidos de acesso: Administração → Novos usuários)
  25. `supabase/migrations/20261202110000_ultimo_acesso.sql` (último acesso dos usuários)
  26. `supabase/migrations/20261207000000_planilha_alteracoes.sql` (última alteração de cada item da planilha)
  27. `supabase/migrations/20261209000000_anexos_storage.sql` (anexos: cria o bucket privado `anexos` no Storage, até 25 MB por arquivo, e as regras de acesso pelo evento)
  28. `supabase/migrations/20261211000000_agentes_base.sql` (agentes: base + Vigia; só acrescenta. Publicar a função e desfazer: `docs/agentes.md`)
  29. `supabase/migrations/20261211010000_estoque.sql` (estoque, depósitos, movimentos e lista de frete)
  30. `supabase/migrations/20261211020000_tipo_tarefa_frete.sql` (rode sozinha e só depois a 31)
  31. `supabase/migrations/20261211030000_tarefa_frete.sql` (tarefa automática do frete)
  32. `supabase/migrations/20261219000000_login_eventos.sql` (registro de logins, usado pelo Vigia de logins)
  33. `supabase/migrations/20261219010000_bugs.sql` (bugs: Administração → Bugs)
  34. `supabase/migrations/20261219020000_exige_contratos.sql` ("Exigir contratos?" no evento)
  35. `supabase/migrations/20261219030000_cadastros_fornecedores_hoteis.sql` (Cadastros → Fornecedores e Hotéis)
  36. `supabase/migrations/20261219040000_importar_planilha.sql` (Eventos → Importar planilha)
  37. `supabase/migrations/20261219050000_importar_planilha_banheiro.sql`
  38. `supabase/migrations/20261219060000_atividade_tarefa.sql` (atividade avulsa do cronograma vira tarefa)
  39. `supabase/migrations/20261219070000_relatorio_medidas.sql` (Relatório (beta))
  40. `supabase/migrations/20261220000000_evento_encerrado_tarefas.sql` (encerrar o evento conclui as tarefas abertas)
  41. `supabase/migrations/20261227000000_papeis_produtores.sql` (papéis produtor de mão de obra e produtor estrutural)
  42. `supabase/migrations/20261227010000_permissoes_por_tipo.sql` (o que cada tipo de usuário vê e altera; publicar junto com o site)
  43. `supabase/migrations/20261228000000_mao_de_obra.sql` (aba Mão de obra e a tarefa diária, que usa o pg_cron; publicar junto com o site)
  44. `supabase/migrations/20261228010000_mao_de_obra_d3.sql` (tarefa diária até D+3)
  45. `supabase/migrations/20261228020000_mao_de_obra_16h.sql` (tarefa diária às 16h)
  46. `supabase/migrations/20261228030000_mao_de_obra_responsaveis.sql` (responsável por quadro; publicar junto com o site)
  47. `supabase/migrations/20261228100000_agentes_blocos.sql` (agentes, blocos 2 a 4; publicar junto com o site. Pode rodar depois da 48)
  48. `supabase/migrations/20261228110000_limpeza_pagamentos.sql` (tira o módulo e o campo do antigo Pagamentos)
  49. `supabase/migrations/20261231000000_agentes_correcao.sql` (agentes: medidas na memória e corrigir antes de aprovar; publicar junto com o site)
  50. `supabase/seed.sql`
  51. (opcional) `supabase/exemplos.sql`: eventos de exemplo
  52. (opcional, uma vez) `supabase/dados/*.sql`: cargas de dados reais. Fornecedores do INTEGRABIXOS: já rodado no Supabase da EXP;
      estoque da planilha (`20261211_estoque_planilha.sql`): ainda não rodado
- Em **Project Settings → API**, copie a **Project URL** e a **anon public key** para `app/js/config.js`.
  A `service_role` key **nunca** vai para o código nem para o GitHub.
- Alternativa pelo terminal: instalar a Supabase CLI, `supabase link` e `supabase db push`.

### 3. Login Google (conta da EXP)
- No Google Cloud Console (com a conta da EXP): crie um projeto → **Google Auth Platform / Tela de consentimento OAuth**
  como **Interno** (só contas exp.rec.br) → **Credenciais → ID do cliente OAuth → Aplicativo da Web**.
- URI de redirecionamento autorizado: `https://<seu-projeto>.supabase.co/auth/v1/callback`
- No Supabase: **Authentication → Sign In / Providers → Google**: cole o Client ID e o Client Secret e ative.
- Em **Authentication → URL Configuration**: Site URL = endereço do Cloudflare Pages; em **Redirect URLs** adicione
  `https://<seu-site>.pages.dev/**` e `http://localhost:5500/**` (servidor local de testes).

### Testar no computador
Na primeira vez, `npm ci`. Depois `npm run dev` e abrir `http://localhost:5500` (atualiza sozinho ao salvar uma tela em React).

### 4. Primeiro usuário
Depois de entrar uma vez com o Google (o login cria a conta em `auth.users`), rode no SQL Editor trocando o e-mail:

```sql
INSERT INTO usuarios (id, empresa_id, nome, email, papel)
SELECT u.id, e.id, 'Della', u.email, 'gestor'
FROM auth.users u, empresas e
WHERE u.email = 'seu-email@exp.rec.br' AND e.nome = 'EXP Produções';
```

Só o primeiro precisa disso. Os próximos (migration 24): a pessoa entra com o Google da EXP, vira um pedido de acesso e o planejamento
aceita (escolhendo o papel), recusa ou revoga em **Administração → Novos usuários**. Sem SQL.

### 5. Cloudflare (Workers)
- O projeto é um Worker com arquivos estáticos; a configuração está em `wrangler.jsonc` (o próprio `npx wrangler deploy` monta e publica a pasta `dist`: `app/` + as telas em React de `telas/`; precisa de Node 22.12 ou mais novo).
- **Workers & Pages → backstage → Settings → Build**: repositório ligado, **Production branch = `deploy`**,
  deploy command `npx wrangler deploy`. Desligue os builds de outras branches (non-production).

### Fluxo de publicação
- O trabalho do dia a dia vai para a branch **`main`** (o site não muda).
- Para publicar, leve a main para a branch **`deploy`**:

  ```
  git push origin main:deploy
  ```

- O Cloudflare vê o push na `deploy` e publica em ~1 minuto.
- Se o build automático não rodar, publique na mão com o Wrangler a partir da branch `deploy` (nunca da pasta de trabalho):

  ```
  git worktree add --detach ../deploy-tmp origin/deploy
  cd ../deploy-tmp && npx wrangler deploy
  cd - && git worktree remove --force ../deploy-tmp
  ```

## Testes do banco
Para rodar tudo de uma vez: `npm run teste:banco`. Todos os testes do projeto: [`docs/testes.md`](docs/testes.md).

`supabase/tests/`: `stub.sql` simula o `auth` do Supabase num PostgreSQL local; `test.sql` cria um evento de exemplo e confere
cálculos e permissões; `fail.sql` confere que as regras barram o que devem barrar; `permissoes.sql` confere o que cada tipo de usuário lê e grava; `anexos.sql` confere o Storage (o `stub.sql` também simula o schema `storage`).
Teste do front: `node --test "tests/js/*.test.mjs"` (49 testes: anexos, Vigia, esqueleto, estoque, frete, importar, relatório…).
Outros testes do banco: `acesso.sql`, `agentes.sql`, `agentes-blocos.sql`, `alteracoes.sql`, `artistico.sql`, `atividade-tarefa.sql`, `duplicar.sql`, `estoque.sql`,
`frete-tarefas.sql`, `importar.sql` (importação e relatório) e `tarefas.sql`.
Ordem: stub → migrations (em ordem) → seed → test → fail → demais (rode cada um sozinho).

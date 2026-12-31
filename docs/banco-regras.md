# Regras do banco

O porquê das tabelas, gatilhos e permissões. O estado atual, gerado das migrations, está em `docs/banco/`.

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

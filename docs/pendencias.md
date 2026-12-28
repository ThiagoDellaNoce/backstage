# Pendências e decisões em aberto

| # | Tema | Decisão necessária | Onde |
|---|---|---|---|
| 1 | Artístico | Confirmar os tipos de atração: artístico, staff, fornecedor, esportivo. | Artístico · banco (tipo_atracao) |
| 2 | Cenografia | Confirmar se o “Preço Duzão” da planilha v3 é o teto orçamentário. | Memória Cenografia |
| 3 | Gradil e tendas | Confirmar a regra do valor total (Tenda e Balcão = qtd × unitário; Lona = M² × unitário; Gradil = ML × unitário). Lona: valor total pode ser digitado (decidido 30/11/2026). | Memória Gradil e tendas |
| 4 | Quantidade que sobe | Piso: só a área; Gradil e tendas: só m² de tenda; Mesas e cadeiras: mesas + cadeiras somadas. Confirmar. | Planilha · v_memoria_resultado |
| 5 | Checklist de telas | Confirmar que só gestor e planejamento ligam e desligam telas do evento. | Novo evento · Editar evento |
| 6 | Pagamentos nas telas | ✅ Feito (28/12/2026): conferido no app inteiro; o último resto era a aba “Pagamentos (em breve)” do evento, retirada. As tarefas e situações de Pagamento continuam. No banco, a migration 48 tirou o módulo `pagamentos` e o campo `pagamento_ref_externa` (estava vazio). | — |
| 7 | Catálogo | Trocar os modelos de memória antigos (piso, tenda, box, elétrica) pelos 10 tipos da v0.3; Pisos e Fechamentos viraram um item. | Adicionar itens · Novo item · Piso |
| 8 | Setor nas memórias | ✅ Feito (29/11/2026): nas 10 memórias o setor é a lista dos setores do evento + “Novo setor”. Banheiros e Barricadas também (conferido em 19/12/2026). | Memórias |
| 9 | Permissões | **Decidido em 26/12/2026** (4 tipos, mapa em `docs/permissoes.md`, migration 42). Falta decidir só: usuário editar o próprio nome e telefone. | Banco (RLS) |
| 10 | ~~Botões de cadastro~~ | Resolvido (19/12/2026): “+ Cadastrar fornecedor” funciona e só aparece para gestor/planejamento; “Cadastrar novo item” idem. | Detalhe do item · Mobília · Catálogo |
| 11 | Estoque | ✅ Decidido (11/12/2026): **saída baixa a reserva**. A reserva vem da lista de frete (qtd − o que já saiu por ela). | Estoque · Lista de frete |
| 12 | Eventos | ✅ Feito (26/11/2026): filtro de status com todos os 6 status. | Eventos |
| 13 | Login | ✅ Decidido (26/11/2026): só Google (conta exp.rec.br). E-mail e senha removidos. | Login |
| 14 | Telas a desenhar | Cadastros · Usuários, Administração da empresa, Configurações. ✅ Feitos: Mão de obra (28/12), Catálogo (30/11), Fornecedores e Hotéis (19/12), Relatório do evento (beta, 19/12), versão celular (11/12/2026, docs/celular.md). Lista completa em `docs/superpowers/plans/2026-12-09-roteiro.md` (checklist). | Protótipo |

# Backstage — contexto do projeto

Regras do projeto e onde está cada coisa. Leia inteiro antes de começar; os detalhes ficam em `docs/`.
O que foi feito e quando está em `docs/historico.md`: **novidade entra lá**, aqui só entra regra que vale daqui para a frente.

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

## Onde está cada coisa

| Quero saber | Arquivo |
|---|---|
| Como cada tela funciona | `docs/telas.md` · comportamento, cores, temas e menu: `docs/design.md` · marca: `docs/marca.md` · celular: `docs/celular.md` |
| Quem pode o quê | `docs/permissoes.md` (fonte da verdade) |
| Como o banco está hoje | `docs/banco/` (gerado: `tabelas.md`, `visoes.sql`, `funcoes.sql`) · o porquê das regras: `docs/banco-regras.md` |
| Tarefas automáticas e agentes | `docs/tarefas.md` · `docs/agentes.md` |
| Testes: como rodar e o que falta | `docs/testes.md` |
| Casos de uso, pendências, o que falta fazer | `docs/casos-de-uso.md` · `docs/pendencias.md` · `docs/superpowers/plans/2026-12-09-roteiro.md` |
| Ferramentas do Claude Code e vídeos | `docs/ferramentas.md` |
| Histórico | `docs/historico.md` |

```
/telas/           as telas, em React: uma .html e uma .jsx por tela (index = login)
  <tela>-regras.js   contas da tela, sem tela nem banco (testadas em tests/js/)
  <tela>-dados.js    leitura e gravação no banco · <tela>-acoes.js: o que os botões fazem · <tela>-*.jsx: pedaços da tela
  comum/          peças para reaproveitar
  estilos/        um .css por assunto, na ordem de telas.css (a ordem importa)
/app/             comum a todas as telas, em JavaScript puro: menu, tema, login, janelas, banco (js/) e temas e base (css/)
/supabase/        migrations/, seed.sql, tests/, functions/ (Edge Functions), desfazer/
/tests/           js/ (regras), telas/ (uso, num navegador), dados/ (inventados)
/docs/  /prototipo/ (referência antiga, não publicar)  /referencia/ (planilha original)  /dist/ (montado, fora do git)
```

## Regras de trabalho

**Código**
- **TDD**: o teste vem antes, para tudo. Bug corrigido ganha um teste que o reproduz.
- **Reaproveite antes de criar.** Peças em `telas/comum/`: `pecas.jsx`, `formulario.jsx` (campos), `form-evento.jsx`, `campo.jsx` (célula que grava ao sair),
  `janela.jsx`, `arrastar.jsx`, `anexos.jsx`, `tarefas.jsx`, `texto.js`. Datas, números e nomes de situação: `app/js/util.js`.
- `tests/js/organizacao.test.mjs` barra função copiada, arquivo com mais de 300 linhas, função com mais de 80, nome sem dono e importação sem uso.
  Única exceção de tamanho: a tabela `memoria-config.js`.

**Tela nova**
1. Proponha antes, se ainda não foi desenhada.
2. Teste de uso em `tests/telas/<tela>.test.mjs` e a tela em `tests/telas/lista.mjs`.
3. `.html` e `.jsx` em `telas/`, com `abrirTela()` (`comum/tela.jsx`) ou `abrirAba()` (`comum/evento.jsx`); contas em `<tela>-regras.js`.
4. Botões e valores com `data-pode` ou `pode('chave')`; o produtor vê o mínimo e o freelancer **nenhum** valor em R$.
5. Esqueleto de carregamento (`data-esqueleto` no `<main>`) e conferência em 390 px.

**Mudou tela ou janela?** Atualize **juntos** (regra do Della): wireframe, tutorial em texto, guia rápido, guia dos produtores, notas do Obsidian
(`~/Obsidian/EXP/1 Projetos/Backstage/Telas`) e a documentação daqui.

**Banco**
- Nunca edite uma migration que já existe; crie outra (a próxima é a **50**) e o script em `supabase/desfazer/`. Rode `npm run banco:retrato` e inclua no commit.
- Português, snake_case, sem acento. Tudo com `empresa_id` e RLS. Coluna nova com R$ entra vazia na visão `r_*`.
- Em produção a `v_tarefas` tem `cronograma_linha_id` antes de `frete_fase`; num banco criado do zero, não. Compare com `pg_get_viewdef` antes de recriá-la.
- Tabelas `tilibra_*` no mesmo Supabase são de outro projeto: não mexer.

**Segurança e custo**
- **O repositório é público**: só dados inventados no git, em capturas e em vídeos. A `anon key` e a URL do Supabase podem ir no front; **nunca**
  `service_role`, tokens ou `.env`.
- **Sem cobrança extra**: não usar a API paga do Claude nem outro serviço pago por uso.

**Publicar: só quando o Della pedir**
- `npx wrangler deploy` na **raiz** do projeto, pelo Mac dele (nunca dentro de `app/`), e `git push origin main:deploy`. O push sozinho não atualiza o site.
- Migration e site vão juntos, para o banco não ficar à frente do site.
- Volta ao estado anterior à refatoração: branch `restauracao-2026-12-31` (não apagar nem alterar).

```
npm run dev              # app local em http://localhost:5500
npm run teste:regras     # contas, regras e organização do código
npm run teste:telas      # todas as telas num navegador, com dados inventados
npm run teste:banco      # migrations e permissões num PostgreSQL 16 temporário
npm run banco:retrato    # reescreve docs/banco/ depois de uma migration nova
```

**Trava e testes automáticos** (28/12/2026, `.claude/settings.json` + `.claude/hooks/`): valem para o Claude Code em qualquer computador; precisa de Node.
- Migration que já está no git não pode ser editada, apagada nem movida: crie outra. A nova, ainda sem commit, é livre.
- `.env` não é lido nem editado. Publicar (`deploy`, `wrangler deploy`) e `supabase db push` sempre perguntam antes.
- Mexeu em `app/js/*.js`, `telas/` ou `tests/js/`: os testes rodam sozinhos e só avisam se algo quebrar.
- Não cobre o conector do Supabase nem o que um script abrir por dentro. Teste: `tests/js/trava.test.mjs`.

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
| Visual | Dark mode por padrão; temas claros: Roxo (Light mode) e Timeline. Fonte Inter. Sete temas selecionáveis (`docs/design.md`). |
| Datas | Evento tem **dia 0** (`data_evento`). Cronograma e prazos guardam **dia relativo** (D-x / D+x). Mudou a data do evento, tudo acompanha. Evento tem também **horário de início e de término** (`hora_inicio`, `hora_fim`, migration 21): termina em `data_fim` (ou dia 0) às `hora_fim`; se não passar do início, é no dia seguinte (22:00 às 08:00). `periodoEvento()`/`horarioEvento()` em `util.js`. |
| Cronograma | Por **setor** (Portaria, Palco, VIP…, ordem livre) × dia × **período** (manhã, tarde, noite) × **fase** (M montagem, O operação, D desmontagem). **Só estruturas**; Staff vai para a aba Mão de obra. Linha pode abrir as linhas da memória. Linha de marcos no topo (documentos, passagem de som, show). |
| Checklist de telas | Ao criar evento escolhe-se quais telas ele terá (`evento_modulos`). Desligar só esconde, não apaga. Visão geral e Planilha são fixas. |
| Memórias | Cada uma tem tabela própria; o banco calcula; **só o resultado sobe** para o item da planilha. |
| Situação do valor | Item da planilha: Sem valor → Estimado (liberado p/ negociar) → Orçado (esperando aprovação) → Aprovado (fechado) · Cancelado (não soma). Só gestor/planejamento aprovam e mexem em item aprovado. Estimativa guardada ao sair de Estimado. Acima de R$ 2.000 → alerta “precisa de contrato” (só se o evento tiver **Exigir contratos?** marcado: `eventos.exige_contratos`, migration 34, padrão Não, só gestor/planejamento mudam; tarefas e Vigia avisam sempre) com “Subir assinado” (anexo do tipo Contrato → “Contrato anexado”). Cards da Visão geral: **Valor estimado** = todos os itens sem cancelados · **Valor orçado** = só orçados · **Valor fechado** = só aprovados · rosca **Contratação dos itens** (contratado/pagamento solicitado/concluído × o resto, sem cancelados) · Documentos aprovados em cartão estreito (20/12/2026). |
| Dimensionamento | Pelo público, sempre arredondando para cima: baias 1/250, banheiros 1/80, seguranças 1/100, bar 1 m/100. Parâmetros editáveis (`parametros_dimensionamento`). |
| Painel | Frase do dia aleatória e divertida, editável ali mesmo por gestor/planejamento ("✎ Frases do dia"); cards Eventos ativos · Eventos esta semana · Pontos de atenção; "Pontos de atenção" (não "Atenção"); Minhas tarefas; Próximos eventos com "Entrar no evento". |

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

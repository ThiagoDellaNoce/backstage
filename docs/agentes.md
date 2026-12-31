# Agentes do Backstage

Agentes que olham os eventos e **sugerem**; uma pessoa da equipe **aprova**. Inspirado no ShowOps.AI
(produtor de eventos que trocou a planilha por um sistema com agentes). Feito na branch `agentes` e levado
para a `main` em 11/12/2026 a pedido do Della. **Ligado em 11/12/2026**: migration 28 aplicada, função `agente-vigia`
publicada (versão 1) e site publicado. Roda sem a chave do Claude, com o resumo automático (decisão do Della: sem cobrança extra).

## Regras de todos os agentes

1. **O agente sugere, uma pessoa aprova.** Nada muda no evento sem um clique em "Aprovar".
2. **Conta é regra fixa no banco, nunca IA.** Quantidade, prazo e valor continuam nas regras de sempre.
   A IA só escreve: resume, explica, lê documentos.
3. **Cada execução fica registrada** (`agente_execucoes`): quem pediu, quando, modelo, tokens, erro, o que entrou e o que saiu.
4. **O agente vê só o que a pessoa vê.** A Edge Function usa o login de quem chamou (nunca a `service_role`), então vale o RLS.
5. **Funciona sem IA.** Sem a chave da API, com erro ou passado o limite do dia, vale o resumo automático (só regras).
6. **Sugestão recusada não volta.** Cada sugestão tem uma chave (ex.: `documento_atrasado:12`).

## Plano (blocos)

| Bloco | Agentes | Situação |
|---|---|---|
| 1 | **Base** (sugestões, aprovar/recusar, registro) + **Vigia** | ✅ feito (migration 28) |
| 2 | **Documentação** · **Mudança de data** | ✅ feito (migration 47) |
| 3 | **Briefing** · **Dimensionamento** · **Cronograma reverso** | ✅ feito (migration 47) |
| 4 | **Rider** · **Check** · **Fechamento** | ✅ feito (migration 47) |

Os blocos 2 a 4 saíram juntos, a pedido do Della (28/12/2026). Ficam na aba **Agentes** do evento, uma caixa por agente.

**Sem cobrança extra (decisão do Della, 28/12/2026):** nada usa a API paga do Claude. Não criar `ANTHROPIC_API_KEY` sem ele pedir.

## Bloco 1: Vigia

Toda manhã (na primeira vez que a pessoa abre o Painel no dia) o Vigia olha os eventos dela e mostra um resumo no Painel.

**O que ele olha** (`fn_vigia_fatos()`, só regras), nos eventos ativos que a pessoa vê, que ainda não terminaram e começam nos próximos 30 dias:

| Fato | Gravidade | Sugere ponto de atenção? |
|---|---|---|
| Tarefa atrasada (até 10 por evento) | alta se ≥ 3 dias de atraso ou evento em ≤ 7 dias | sim, quando alta (☠ 80) |
| Documento indeferido · atrasado (Documentação ligada) | alta | sim (☠ 90 · ☠ 85) |
| Documento vencendo em até 5 dias | média | não (o Painel já mostra) |
| Itens sem fornecedor (evento em ≤ 15 dias; custos do artista ficam de fora) | alta se evento em ≤ 7 dias | sim, quando alta (☠ 75) |
| Itens sem valor ou só estimados (evento em ≤ 15 dias) | alta se evento em ≤ 7 dias | sim, quando alta (☠ 70) |
| Itens fechados acima de R$ 2.000 sem contrato anexado | alta se evento em ≤ 10 dias | sim, quando alta (☠ 80) |
| Conferência divergente | alta | sim (☠ 85) |
| Itens a conferir (evento em montagem/operação) | média | não |
| Planilha mexida por outras pessoas nas últimas 24 h | informação | não |

Os pontos de atenção já abertos vão junto, para o resumo não repetir o que a equipe já levantou.

**Fluxo**

```
Painel ──(1ª visita do dia ou "↻ Olhar de novo")──► Edge Function agente-vigia
   fn_vigia_fatos()  (login da pessoa, RLS)
   Claude resume os fatos (se houver ANTHROPIC_API_KEY; até 8 vezes por pessoa por dia)
   fn_vigia_registrar()  grava a execução e as sugestões novas
Painel mostra o resumo · menu "Sugestões dos agentes" mostra as pendentes
Aprovar ──► fn_sugestao_decidir() cria o ponto de atenção em nome de quem aprovou,
            com o comentário "Sugerido pelo agente Vigia em dd/mm e aprovado aqui."
```

**Telas**

- Painel: cartão **Vigia** (saudação, resumo, até 6 prioridades com link para o evento, "N sugestões para aprovar", "↻ Olhar de novo").
  Sem a migration 28, o cartão não aparece. Sem a função publicada, mostra os fatos direto do banco (sem resumo e sem sugestões).
- **Sugestões dos agentes** (`sugestoes.html`, no menu com o número de pendentes): Pendentes · Aprovadas · Recusadas, agrupadas por evento.

**Banco** (migration 28, `supabase/migrations/20261211000000_agentes_base.sql`): só acrescenta.
`agente_execucoes`, `agente_sugestoes`, `fn_vigia_fato`, `fn_vigia_lista`, `fn_vigia_fatos`, `fn_vigia_registrar`, `fn_sugestao_decidir`.
Ninguém grava direto nas tabelas novas (só leitura + RLS); tudo passa pelas funções. Decisões entram no `historico`.

**Edge Function**: `supabase/functions/agente-vigia/` (`index.ts` + `vigia.js`, a parte pura, testada com `node --test`).
Modelo padrão `claude-haiku-5-5` (rápido e barato para resumo); troque com o segredo `AGENTE_MODELO`.

## Blocos 2 a 4: aba Agentes do evento

`agentes.html?id=`, só gestor e planejamento. Desenho: `docs/superpowers/specs/2026-12-28-agentes-blocos-2-a-4-design.md`.

| Agente | Como roda | Olha | Sugere |
|---|---|---|---|
| Briefing | copiar e colar | briefing do cliente | ligar telas do evento; itens do catálogo na planilha, sem valor |
| Dimensionamento | botão | público × `parametros_dimensionamento` | banheiros (memória) e seguranças (item); se o lançado é menos, ponto de atenção. Baias e bar só informam |
| Cronograma reverso | botão | estruturas fora do cronograma | setor e dias de montagem, operação e desmontagem |
| Rider | copiar e colar | rider da atração | itens técnicos; hotel, van, ônibus, aéreo e alimentação nos custos do artista (cachê nunca) |
| Documentação | copiar e colar; "Conferir validades" é botão | arquivo do documento | validade, emissão e protocolo; ponto de atenção se vence antes do fim do evento |
| Mudança de data | sozinho (gatilho em `eventos`) | a data do evento mudou | mover hotel, transporte, show e passagem de som pelo mesmo número de dias |
| Check | copiar e colar | fotos × item da planilha | conferência conforme ou divergente |
| Fechamento | botão, depois do evento | estimado × fechado | preço fechado no catálogo (`catalogo_precos`); aviso do que ficou aberto |

**Copiar e colar** (`js/agentes-leitor.js`): a janela monta o pedido (regras + contexto do evento, sem valores em R$), a pessoa cola no Claude da
própria conta junto com o arquivo e traz a resposta. O pedido leva um código (`rider:12:3`): resposta de outro evento, atração ou documento é recusada.
Quantidade que não está escrita no trecho citado é descartada. Em item de M² ou ML só vale o número que vem com a medida: "6 tendas" sem tamanho entra sem quantidade, com o 6 no descritivo e o aviso.
**Medidas** (migration 49): com o tamanho escrito ("6 tendas 10x10", "2 painéis de 4x3m", "450 metros de fechamento"), o Claude devolve peça, quantas e lados, sem multiplicar;
os dois lados têm de estar juntos no trecho. Ao aprovar, `fn_agente_medidas` cria a linha em Gradil e tendas, Piso e fechamentos ou Painel de LED (um painel por linha) e o banco faz a conta.
**Corrigir**: `fn_sugestao_corrigir` muda quantidade, medida ou texto antes de aprovar (só gestor e planejamento).
**Tarefas**: o item é criado em nome de quem aprovou, então o gatilho da planilha abre a Negociar. O Claude nunca informa valor.

**Dias padrão do Cronograma reverso** (quando a empresa ainda não tem o item em outro evento; com histórico vale a mediana):

| Categoria | Montagem | Desmontagem |
|---|---|---|
| Estrutura geral | D-3 a D-1 | 2 dias |
| Estrutura eventual, Técnica, Cenografia | D-2 a D-1 | 1 dia |
| Demais (menos Staff) | D-1 | 1 dia |

Operação no dia 0, tarde e noite (manhã também se começa antes do meio-dia). Evento que termina de madrugada desmonta a partir da tarde.
Setor: o da memória do item; sem memória, "Geral" (criado na hora).

**Banco** (migration 47, `20261228100000_agentes_blocos.sql`): `catalogo_precos`, `fn_agente_rodar` (regra fixa), `fn_agente_registrar` (leituras),
`fn_sugestoes_decidir` (várias de uma vez), `trg_evento_mudou_data`; `fn_sugestao_decidir` aplica cada ação. Se alguém mudou o dado depois da
sugestão, a aprovação é recusada. Desfazer: `supabase/desfazer/20261228100000_agentes_blocos.sql`. Testes: `supabase/tests/agentes-blocos.sql`,
`tests/js/leitor.test.mjs` e `tests/js/agentes.test.mjs`.

Migration 49 (`20261231000000_agentes_correcao.sql`): só funções. Desfazer com o mesmo nome em `supabase/desfazer/`. Teste: `supabase/tests/agentes-correcao.sql`.

**Ligar**: rodar a migration 47 (e a 49) e publicar o site juntos. Não há função nova nem chave.

## Vigias no Claude (19/12/2026)

Dois agentes que **não ficam no Backstage**: são tarefas agendadas no Claude do Della (conta dele, de hora em hora) e avisam por
**notificação no app do Claude** (precisa das notificações do app ligadas no celular). Só leem e marcam o que já avisaram; não mudam nada no evento.
Para mudar o horário, pausar ou apagar: no Claude, em Tarefas agendadas.

| Agente | Quando roda | O que faz | Banco |
|---|---|---|---|
| **Vigia de logins** | de hora em hora (minuto 56) | Avisa "🔐 Fulano entrou no Backstage — 19/12 14:32", uma linha por login. Não avisa os logins do Della; usuário fora de @exp.rec.br ou sem cadastro vem com ⚠️. Sem login novo, fica em silêncio. | migration 32 (`20261219000000_login_eventos.sql`): gatilho em `auth.sessions` grava cada sessão nova em `login_eventos`; `avisado_em` marca o que já foi avisado. O gatilho nunca impede o login. |
| **Vigia de bugs** | de hora em hora (minuto 28) | 1) lê os logs do Supabase da hora cheia anterior (banco, Edge Functions, login; ignora os erros que o app já registra e as regras do banco) e registra com `fn_registrar_bug`; 2) avisa os bugs novos: "🐞 App · mensagem — tela (7×)", "♻️ Reapareceu: …", com o link da tela Bugs. Sem bug novo, fica em silêncio. | migration 33 (`20261219010000_bugs.sql`): `bugs`, `fn_registrar_bug`, `fn_bug_status`. O app registra sozinho os erros do navegador (`js/captura-bugs.js`). Tela **Administração → Bugs** (`docs/telas.md`, item 29). |

**Desfazer:** apagar as tarefas agendadas no Claude; no banco, `drop trigger trg_login_registrado on auth.sessions; drop function fn_login_registrado(); drop table login_eventos;`
e `drop function fn_registrar_bug(text,text,text,text,jsonb), fn_bug_status(bigint,text,text); drop table bugs;` (o app continua funcionando sem a tabela: o registro só falha em silêncio).

## Como ligar (quando o Della liberar)

1. **Banco**: Supabase → SQL Editor → rodar `supabase/migrations/20261211000000_agentes_base.sql`.
2. **Chave do Claude** (paga por uso; o Della decidiu **não usar**, 28/12/2026): em console.anthropic.com, criar uma API key. No Supabase → Edge Functions → Secrets, criar
   `ANTHROPIC_API_KEY` com ela (opcional: `AGENTE_MODELO`). A chave nunca vai para o código nem para o GitHub.
   Sem a chave o Vigia funciona com o resumo automático.
3. **Função**: `supabase functions deploy agente-vigia --no-verify-jwt --project-ref yhholpjhwvkvmmgewxjz`
   (ou pedir ao Claude para publicar pelo conector do Supabase). O `--no-verify-jwt` é de propósito: a função confere
   o login por dentro (`auth.getUser`), o que funciona com as chaves novas (`sb_publishable_…`); sem login, responde 401.
4. **Telas**: para testar antes de publicar, rodar a branch no computador (`npx http-server app -p 5500 -c-1`; o README
   manda liberar `http://localhost:5500/**` nas Redirect URLs do login). Para pôr no ar: juntar a `agentes` na `main` e levar para a `deploy`.

O passo 1 é seguro mesmo com o site antigo no ar: só cria coisas novas, e as telas antigas não as usam.

## Como desfazer

1. SQL Editor: rodar `supabase/desfazer/20261211000000_agentes_base.sql` (apaga só o que a migration 28 criou;
   testado: o esquema volta exatamente ao de antes). Pontos de atenção que alguém aprovou ficam (são pontos normais).
2. Terminal: `supabase functions delete agente-vigia` e `supabase secrets unset ANTHROPIC_API_KEY AGENTE_MODELO`.
3. Git: reverter o commit dos agentes na `main` (`git revert <commit>`) e apagar a branch (`git push origin --delete agentes`).

## Testes

- Banco: `supabase/tests/agentes.sql` (depois de stub → migrations → seed): fatos por pessoa, permissões, sugestões sem repetição,
  aprovar/recusar, histórico. Todos os testes antigos continuam passando com a migration 28.
- Desfazer: aplicar a 28, rodar o desfazer e comparar o esquema (`pg_dump -s`) com o de antes: igual.
- Função: `node --test "tests/js/*.test.mjs"` (pedido ao Claude, leitura da resposta, resumo automático).

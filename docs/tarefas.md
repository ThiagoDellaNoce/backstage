# Módulo de Tarefas (substitui o Asana)

Branch `tarefas` (só junta na main com aprovação do Della).
Wireframe: https://claude.ai/artifact/95Y6BWBMPPJgzkP5VN4ZKQ

## Ideia

- Painel ganha o card **Minhas tarefas**, agrupado por evento (estilo Asana). Menu lateral: "Minhas tarefas" com contador; o Asana sai.
- Evento ganha a aba **Tarefas** (colunas Negociar · Aprovar · Contratar · Pagamento · Geral).
- **Tarefas manuais**: gestor, planejamento e produtores criam (título, responsável, prazo, evento, item opcional). Sem efeito na planilha.
- **Tarefas automáticas**: nascem da Planilha de trabalho e andam junto com a situação do item.

## Ciclo automático do item

| Etapa | Nasce quando | Para quem | Concluir faz |
|---|---|---|---|
| 1 Negociar — "Negocie o item [X] no evento [Y]" | item criado ou ganha Resp., situação Sem valor/Estimado | Resp. do item; **sem Resp. → quem criou o item** | fornecedor + valor → item vira **Orçado** |
| 2 Aprovar — "Aprove o item [X] no evento [Y]" | item vira Orçado | **todos com papel gestor ou planejamento** (qualquer um aprova) | Aprovar → **Aprovado**; Devolver (com motivo) → Estimado e reabre Negociar; Cancelar o item |
| 3 Contratar — "Contrate o item [X] no evento [Y]" | item vira Aprovado | Resp. do item | item vira **Contratado** |
| 4 Pagamento — "Gere a solicitação de pagamento do item [X] no evento [Y]" | Contratar concluída | Resp. do item | só marca como feita. Fim do ciclo |

Regras:

- Mão dupla: responder a tarefa muda a planilha; mudar a situação na planilha conclui a tarefa e abre a próxima.
- Mudou o item (descritivo, qtd, valor, fornecedor): título e descrição da tarefa aberta se atualizam. Trocou o Resp.: a tarefa passa para a nova pessoa.
- Voltou a situação: fecha a tarefa atual e reabre a da etapa certa. Cancelado ou item removido: tarefas abertas canceladas.
- Nunca duas tarefas automáticas abertas para o mesmo item. Tudo vai para a atividade da tarefa.

## Decisões (02/12/2026)

1. Aprovação aberta a qualquer um com papel **gestor ou planejamento** (não só o criador do evento).
2. **Prazo padrão: 3 dias** após a criação; pode ser editado depois.
3. Nova situação **Contratado**: Sem valor → Estimado → Orçado → Aprovado → Contratado · Cancelado.
4. Acima de R$ 2.000: aviso em destaque de que o contrato é importante, mas **não trava** a conclusão de Contratar.
5. Pagamento **sem nº de solicitação**: a tarefa só é marcada como feita.
6. Item sem Resp.: a tarefa vai para **quem criou o item** (resposta "Sim"; confirmar).

## Próximos passos

- Della revisa o wireframe.
- Migration 14: tabelas de tarefas e comentários, `contratado` em `situacao_valor`, gatilhos ligando `planilha_itens` às tarefas, RLS.
- Telas: card no Painel, painel lateral da tarefa, aba Tarefas do evento, selo da tarefa na Planilha.

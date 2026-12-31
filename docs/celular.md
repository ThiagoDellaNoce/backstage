# Backstage no celular (11/12/2026)

O sistema inteiro funciona no celular com o **mesmo código** do computador: até **760 px** de largura a tela muda de jeito.
Nada foi tirado: toda tela, botão e ação do computador existe no celular.

## Navegação

- **Topo**: ☰ (abre o menu), logo (volta ao Painel), nome da tela ou do evento, ↻ (recarrega).
- **Menu** (gaveta): o mesmo menu lateral do computador, com o submenu do evento. Fecha tocando fora, num link ou com Esc.
- **Barra de baixo**: Painel · Eventos (dentro de um evento: **Evento**, que leva à Visão geral) · Tarefas · Sugestões · Menu,
  com as bolinhas de contagem (tarefas abertas, sugestões pendentes).
- **Abas do evento** e **filtros** rolam de lado; a aba atual já aparece centralizada.
- **Botão +** fica acima da barra de baixo. **Janelas** abrem em tela cheia, com os botões embaixo.

Código: `app/js/movel.js` (topo, gaveta, barra de baixo, contadores, rótulos das tabelas) e `telas/estilos/celular.css` (o que vale para todas as telas; o de cada tela fica no fim do arquivo dela).
O kit de esqueleto (`js/esqueleto.js`) também desenha o topo e a barra de baixo enquanto a tela carrega.

## Como cada tipo de tela fica

| No computador | No celular |
|---|---|
| Cabeçalho com botões à direita | Título em cima, botões embaixo ocupando a largura |
| Indicadores (`.kpis`) | 2 por linha; o último sozinho ocupa a linha inteira |
| Duas colunas (`.linha2`, `.dados-lado`) | Uma embaixo da outra |
| Formulário de 2 colunas (`.form-grid`) | 1 coluna, campos com 44 px e letra de 16 px (o iPhone não dá zoom) |
| **Planilha de trabalho** | **Cartões**: nome e total no topo; descritivo, fornecedor, qtd/diárias/und/unitário, situação/produção, responsável, alterado e ações. A cor da situação fica na borda do cartão. Edição igual à do computador. |
| Tabelas de lista (Próximos eventos, Novos usuários) | Cartões (`table.cartoes-movel`): cada célula ganha o título da coluna |
| Lista de tarefas | Título em cima; tipo, responsável e prazo embaixo |
| Quadro de tarefas do evento | Colunas lado a lado, uma por vez, rolando de lado |
| **Memórias, Cronograma, Catálogo, Histórico** | **Grade rolável** com a 1ª coluna fixa |
| Cronograma: clicar/arrastar M→O→D | Tocar na célula (cada toque passa vazio → M → O → D → vazio); arrastar o dedo rola a grade |
| Lineup: clicar e arrastar | Tocar no horário vazio cria; arrastar o **bloco** move; puxar a borda de baixo muda a duração; arrastar no vazio rola a tela |
| Ordem manual (⋮⋮) na Planilha e no Catálogo | Arrastar a alça ⋮⋮ com o dedo (`telas/comum/arrastar.jsx`) |

## Para telas novas

1. Use as classes que já existem (`.cabecalho`, `.abas`, `.kpis`, `.filtros`, `.chips`, `.cards`, `.linha2`, `.form-grid`, `.box`):
   elas já se ajeitam no celular.
2. Tabela de **lista** (poucas colunas, uma linha por coisa): `class="cartoes-movel"`. Tabela de **grade** (muitas colunas): dentro de `.tw`.
3. Arrastar: use eventos `pointer*` e `touch-action: none` só no que se arrasta (no resto o dedo precisa rolar a tela).
4. Confira em 390 px de largura (iPhone 12/13/14) antes de publicar.

# Estoque e Lista de frete · design (11/12/2026)

Aprovado pelo Della a partir dos wireframes (canvas "Backstage — Wireframes", quadros **Estoque · …** e **Lista de frete · …**,
11/12/2026: "beleza, bora desenvolver"). Fonte: planilha `CONTROLE_DE_ESTOQUE.xlsx` (abas Dashboard, Necessidades, Saída),
folha `FolhaEstoque.pdf` e o artefato "Lista frete · papel de parede" (PNG para o celular).

## Por quê

Hoje o material próprio da EXP é controlado numa planilha (lista de itens, aba de saída) e numa folha A4 que o pessoal do
depósito preenche à mão. Não dá para saber, por evento, o que saiu, o que voltou e o que está reservado; nem onde cada peça
está. A lista de frete de cada evento é montada à parte (o PNG do papel de parede).

O módulo junta isso: **cadastro do material com o lugar onde fica**, **saídas e retornos por evento**, e a **lista de frete
do evento**, que reserva o material, gera a folha A4 e a imagem para o celular.

## Objetivos

1. Cadastro de itens com os campos da planilha (Tipo, Tipo de produto, Grupo, Subgrupo, Valor, Custo und., Lote, Validade,
   Status, Observação, Foto) e **onde está guardado** (depósito, local, prateleira/gaveta, caixa), podendo estar em mais de um depósito.
2. **Depósitos** como cadastro separado do item (4º andar, Jardim Espanha, CDL, Salinha Yasmini; editáveis, outros podem entrar).
3. **Movimentos**: saída, retorno, manutenção, volta da manutenção, perda, entrada (compra), transferência e ajuste de contagem,
   sempre com **responsável** (quem levou/devolveu, texto livre: o pessoal do depósito não tem login) e **lançado por** (usuário).
4. **Lista de frete do evento** (aba nova do evento): grupos, itens do estoque e itens avulsos, check de separado, registrar
   saída e retorno em lote, copiar de outro evento.
5. **Folha A4** no formato da FolhaEstoque (pré-preenchida com a lista ou em branco) e **imagem PNG** para o celular
   (o mesmo desenho do artefato, gerada no navegador).
6. **Necessidades** (lista de compras da aba Necessidades).
7. Tudo funcionando no celular (390 px).

## Fora do escopo (não fazer agora)

- Código de barras / QR, inventário por contagem guiada, custo por evento, aluguel do material para terceiros.
- Permissões novas além das abaixo (a pendência 9 continua aberta; o estoque segue `docs/permissoes.md`).
- Importar as 2 saídas antigas da aba Saída (jul/2025, "Intercurso"): o evento não existe no sistema e a "caixa térmica" nem
  está cadastrada. Ficam de fora.

## Anti-objetivos

- O saldo nunca pode ficar errado em silêncio: nenhum lugar (depósito, evento, manutenção) com quantidade negativa.
- Item avulso (bebida, copo, compra) **não** mexe no estoque.
- Excluir um evento **não** pode fazer peça perdida ou em manutenção "voltar" ao depósito.

## Abordagens consideradas

1. **Saldo guardado no item** (coluna quantidade por depósito, atualizada a cada movimento). Simples de ler, mas qualquer
   erro de tela desalinha o número e não há como refazer a conta. Descartada.
2. **Livro de movimentos** (escolhida): cada movimento leva uma quantidade **de um lugar para outro** (depósito → evento,
   evento → depósito, evento → manutenção…). O saldo de cada lugar é a soma dos movimentos (visão no banco). Um gatilho
   confere, a cada movimento, que nenhum lugar fica negativo. A reserva vem da lista de frete (não é movimento).
3. **Reserva como movimento** (como na v0.3, `tipo = 'reserva'`). Obriga a sincronizar a reserva com a lista a cada edição
   e a "baixar" a reserva na saída. Descartada: a reserva calculada da lista resolve a pendência 11 sem sincronização.

## Decisões (como ficam)

### Lugares e saldo

Um item pode estar: **no depósito X**, **fora no evento E**, **em manutenção** ou **perdido** (baixa).

| Movimento | De | Para |
|---|---|---|
| Entrada (compra) | — | depósito |
| Ajuste de contagem (+/−) | — | depósito |
| Saída | depósito | evento (ou "sem evento") |
| Retorno | evento | depósito |
| Manutenção | depósito **ou** evento (avaria no retorno) | manutenção |
| Volta da manutenção | manutenção | depósito |
| Perda | depósito, evento ou manutenção | perdido |
| Transferência | depósito | outro depósito |

- **Total** = no depósito + fora + em manutenção (perdido não conta).
- **Reservado** = itens do estoque em listas de frete que **ainda não saíram** (`qtd da linha − o que já saiu por ela`),
  só de eventos que não estão Encerrados nem Cancelados. **Saída baixa a reserva** (pendência 11 resolvida).
- **Disponível** = no depósito − reservado (por depósito e no total).
- O banco **barra** movimento que deixaria um lugar negativo ("o depósito CDL ficaria com −1"). Passar do **disponível**
  (pegar algo reservado para outro evento) só **avisa** na tela e pede confirmação.
- Movimento guarda o **nome do evento** (cópia), para o histórico continuar legível se o evento for excluído.
  Excluir evento: os movimentos **ficam** (o evento vira "sem evento"); a lista de frete do evento é apagada.

### Banco (migration 29, `20261211010000_estoque.sql`, só acrescenta/ajusta o que está vazio)

- `estoque_depositos` (novo): nome (único na empresa), endereço, responsável, contato, como chegar/chave, ativo, ordem.
  Só desativa se estiver vazio. Renomear vale para todos os itens (ligação por id).
- `estoque_itens` (ajustado; está vazio no Supabase): `categoria` → `tipo`; novos `tipo_produto`, `grupo`, `subgrupo`, `valor`,
  `custo_unitario`, `lote`, `validade`, `situacao` (`ativo`/`baixado`), `observacao`, `foto_caminho`, `criado_em`.
  Saem `qtd_total` e `localizacao` (viram soma dos movimentos e `estoque_posicoes`).
- `estoque_posicoes` (novo): item × depósito com local, prateleira/gaveta e caixa.
- `estoque_movimentos` (ajustado; vazio): tipos acima, `origem`, `de_deposito_id`, `para_deposito_id`, `evento_id`
  (`ON DELETE SET NULL`), `evento_nome`, `frete_item_id`, `responsavel`, `usuario_id` (lançado por, preenchido pelo banco),
  `volta_prevista`, `transporte`, `data` (data e hora), `observacao`.
- `estoque_necessidades` (novo): o que falta, para quê, situação (a comprar, comprado, cancelado), pedido por.
- `frete_listas` (novo, uma por evento): opções da imagem (texto da fita, seção, rótulos, rodapé, tema, tamanho).
- `frete_grupos` e `frete_itens` (novos): grupos com ordem; linha com quantidade, item do estoque **ou** nome avulso,
  depósito de onde sai, separado (quem/quando), observação, ordem.
- Visões: `v_estoque_lugares` (saldo por lugar), `v_frete_itens` (saiu, voltou, manutenção, perda e reserva por linha),
  `v_estoque_deposito` (item × depósito: quantidade, reservado, disponível, posição), `v_estoque_saldo` (refeita: total,
  no depósito, reservado, disponível, fora, manutenção, perdido por item).
- Módulo do checklist `frete` ("Vai ter lista de frete (material do depósito)?"), ligado nos eventos que já existem.
- Histórico (`fn_historico`) nas tabelas novas.
- Foto do item no bucket `anexos`, pasta `estoque/{item}/…` (lê quem é da empresa; envia/apaga gestor e planejamento).

### Permissões (seguem `docs/permissoes.md`)

| | Gestor / Planejamento | Demais |
|---|---|---|
| Ver estoque, depósitos, movimentos | sim | sim |
| Cadastrar/editar itens, posições, depósitos, foto | sim | não |
| Registrar movimento (saída, retorno…) | sim | sim |
| Desfazer (apagar) movimento | sim | não |
| Necessidades | sim | sim |
| Lista de frete do evento | quem acessa o evento | quem acessa o evento |

### Telas

- **Menu → Estoque** (`estoque.html`), abas **Itens · Saídas e retornos · Listas de frete · Depósitos · Necessidades**.
  - Itens: indicadores (itens/peças, fora agora, reservadas, em manutenção, custo do estoque), chips por depósito, filtros
    por tipo e situação, busca; tabela ID · Item · Tipo · Grupo/subgrupo · Onde está · Total · Disponível · Reservado · Fora ·
    Manutenção · Status; blocos "Necessidades" e "Fora agora". Botões Imprimir folha, Registrar movimento, + Item.
  - Saídas e retornos: indicadores, "Por evento" (fora/reservado, volta prevista, atrasado), filtros (tipo, depósito, evento,
    período), tabela Data · Tipo · Item · Qtd · Depósito · Evento · Responsável · Lançado por · Obs. (reservas aparecem
    como linhas "Reserva" vindas das listas de frete).
  - Listas de frete: uma linha por evento com lista (itens, peças, etapa), link para a aba do evento.
  - Depósitos: cartões (nome, endereço, responsável, itens, peças) e janela de edição.
  - Necessidades: lista de compras com situação.
- **Item** (`estoque-item.html?id=` ou `?novo`): indicadores, dados do item, foto, "Onde está guardado" (por depósito, com
  Transferir e "+ Guardar em outro depósito"), reservas e saídas, histórico. Botões Mandar p/ manutenção, Registrar movimento, Salvar.
- **Registrar movimento** (janela): tipo, item, disponível por depósito, de onde sai / para onde vai, quantidade, evento
  (opcional), volta prevista, responsável, data e hora, observação; aviso quando passa do disponível.
- **Evento → Lista de frete** (`frete.html?id=`): etapas Montando → Separando → Saiu → Voltou (calculadas), indicadores,
  grupos (↑↓, ⋮⋮ para ordenar), colunas Qtd · Item · Origem · Sai de · Separado · Saiu · Voltou · Obs., adicionar do estoque
  (busca) ou avulso (Enter sem achar = avulso), + Grupo, Copiar de outro evento, filtros. Botões Imagem p/ celular,
  Imprimir folha A4, Registrar retorno, Registrar saída.
  - Registrar saída: responsável, data/hora, transporte; por linha do estoque ☑, qtd que saiu (até o que há no depósito).
    Desmarcado continua reservado.
  - Registrar retorno: responsável, data/hora; por linha voltou ok / com avaria → manutenção / não voltou → perda,
    volta para (depósito, padrão o de saída), obs. Em branco = continua fora (retorno parcial).
- **Imagem p/ celular**: opções (texto da fita, seção, rótulo/valor ao lado, rodapé, mostrar grupos/quantidades/avulsos,
  só o que não saiu, tema, tamanho 1080×2340 ou 1080×1920); Baixar PNG, Copiar, Compartilhar. Desenhada em canvas
  (funciona no iPhone), mesmas fontes, logos e ajuste automático do tamanho da letra do artefato.
- **Folha A4** (`frete-folha.html?id=` ou em branco): réplica da FolhaEstoque (logos EXP, colunas N. · PRODUTO / MATERIAL ·
  EVENTOS / PROJETO · QUANTIDADE · RESPONSÁVEL · DATA · SAÍDA OU ENTRADA, 30 linhas), linhas pré-preenchidas com a lista,
  rodapé "backstage · Do check ao evento."

### Dados iniciais (Supabase, empresa EXP)

- 4 depósitos: 4º andar, Jardim Espanha, CDL, Salinha Yasmini.
- 5 itens da aba Dashboard com a quantidade da planilha. A planilha **não diz o depósito**: entram no **4º andar** com
  observação "Importado da planilha: confira o depósito" (corrigir com Transferir). Letras "Vem pra cia" entra com 1 em
  manutenção ("M quebrado").
- 2 necessidades: Caixa para copos, Estante para lonas.
- Arquivo à parte (`supabase/dados/20261211_estoque_planilha.sql`), rodado uma vez; o `seed.sql` local ganha o mesmo.

## Calls do construtor (decididos por mim, dá para mudar)

- Status do item: **Ativo / Baixado** guardado; "Em manutenção" aparece sozinho quando há peças em manutenção
  (o botão "Mandar p/ manutenção" registra o movimento). O wireframe tinha os 3 no mesmo seletor.
- Uma linha da lista de frete sai de **um** depósito; para tirar de dois, a linha entra duas vezes.
- Ajuste de contagem como tipo próprio (corrigir o número sem inventar compra ou perda).
- Movimento só é apagado por gestor/planejamento ("Desfazer"); editar movimento não existe (apaga e lança de novo).

## O que fica para o construtor

Detalhes de layout seguindo as classes existentes (`docs/celular.md`), receitas do esqueleto, textos de erro, testes.

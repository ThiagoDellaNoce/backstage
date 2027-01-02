# Tabelas do banco

Gerado por `npm run banco:retrato` a partir das migrations. **Não edite**: para mudar o banco, crie uma migration e gere de novo.
Visões em [visoes.sql](visoes.sql) e funções em [funcoes.sql](funcoes.sql). Quem pode o quê, em palavras: [permissoes.md](../permissoes.md).

## Listas fixas (enums)

| Lista | Valores, na ordem |
|---|---|
| `estilo_gradil_tenda` | tubular · balcao · gradil · lona · calhada · arco · avance |
| `fase_cronograma` | montagem · operacao · desmontagem |
| `item_gradil_tenda` | tenda · balcao · gradil · fechamento_lona |
| `item_piso` | piso · escada · arquibancada · fechamento · rampa |
| `material_mesa` | madeira · plastico |
| `papel_usuario` | gestor · planejamento · arquiteto · produtor_bar · produtor_palco · produtor_geral · produtor_mao_obra · produtor_estrutural · produtor_logistica · freelance |
| `peca_barricada` | reta · curva_direita · curva_esquerda |
| `periodo_dia` | manha · tarde · noite |
| `situacao_valor` | sem_valor · estimado · orcado · aprovado · contratado · pagamento_solicitado · concluido · cancelado |
| `status_conferencia` | a_conferir · conforme · divergente |
| `status_documento` | pendente · protocolado · em_analise · aprovado · indeferido |
| `status_etapa` | pendente · em_andamento · concluido · cancelado |
| `status_evento` | planejamento · montagem · operacao · desmontagem · encerrado · cancelado |
| `status_ponto` | aberto · em_andamento · resolvido · descartado |
| `status_tarefa` | aberta · concluida · cancelada |
| `tipo_atracao` | artistico · staff · fornecedor · esportivo |
| `tipo_memoria` | nenhuma · com_visual · forracao · cenografia · piso_fechamento · gradil_tenda · banheiro · barricada · painel_led · mesas_cadeiras · mobilia |
| `tipo_tarefa` | manual · negociar · aprovar · contratar · pagamento · frete |
| `tipo_veiculo` | carro · van · onibus · aviao |
| `trecho_transporte` | chegada_cidade · ida_passagem_som · volta_passagem_som · ida_show · volta_show · saida_cidade |

## acesso_pedidos

Logins do Google da EXP sem cadastro. Só o planejamento lê; muda só pelas funções fn_*_acesso.

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | uuid | sim |  |
| `email` | text | sim |  |
| `nome` | text |  |  |
| `status` | text | sim | padrão `'pendente'::text` |
| `pedido_em` | timestamp with time zone | sim | padrão `now()` |
| `ultimo_login` | timestamp with time zone | sim | padrão `now()` |
| `tentativas` | integer | sim | padrão `1` |
| `decidido_por` | uuid |  |  |
| `decidido_em` | timestamp with time zone |  |  |

Regras:
- `acesso_pedidos_pkey`: `PRIMARY KEY (id)`
- `acesso_pedidos_decidido_por_fkey`: `FOREIGN KEY (decidido_por) REFERENCES usuarios(id) ON DELETE SET NULL`
- `acesso_pedidos_id_fkey`: `FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE`
- `acesso_pedidos_status_check`: `CHECK ((status = ANY (ARRAY['pendente'::text, 'aceito'::text, 'recusado'::text])))`

Permissões (RLS):
- **ler** `ler` · linha: `fn_sou_planejamento()`

## agente_execucoes

Agentes (branch agentes): cada execução de um agente. Grava só por fn_vigia_registrar().

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `empresa_id` | bigint | sim |  |
| `usuario_id` | uuid | sim |  |
| `agente` | text | sim |  |
| `evento_id` | bigint |  |  |
| `dia` | date | sim | padrão `fn_hoje()` |
| `criado_em` | timestamp with time zone | sim | padrão `now()` |
| `ok` | boolean | sim | padrão `true` |
| `erro` | text |  |  |
| `modelo` | text |  |  |
| `tokens_entrada` | integer |  |  |
| `tokens_saida` | integer |  |  |
| `entrada` | jsonb | sim | padrão `'{}'::jsonb` |
| `saida` | jsonb | sim | padrão `'{}'::jsonb` |

Regras:
- `agente_execucoes_pkey`: `PRIMARY KEY (id)`
- `agente_execucoes_empresa_id_fkey`: `FOREIGN KEY (empresa_id) REFERENCES empresas(id)`
- `agente_execucoes_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE`
- `agente_execucoes_usuario_id_fkey`: `FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE`
- `agente_execucoes_agente_check`: `CHECK ((agente ~ '^[a-z_]+$'::text))`
- `agente_execucoes_tokens_entrada_check`: `CHECK ((tokens_entrada >= 0))`
- `agente_execucoes_tokens_saida_check`: `CHECK ((tokens_saida >= 0))`

Índices:
- `CREATE INDEX agente_execucoes_usuario USING btree (usuario_id, agente, dia DESC, criado_em DESC)`

Gatilhos:
- `trg_permissao_agentes BEFORE INSERT ON public.agente_execucoes FOR EACH ROW EXECUTE FUNCTION fn_permissao_agentes()`

Permissões (RLS):
- **ler** `ler` · linha: `((usuario_id = auth.uid()) OR ((empresa_id = fn_minha_empresa()) AND fn_sou_planejamento()))`

## agente_sugestoes

Agentes (branch agentes): sugestões esperando aprovação. Muda só pelas funções fn_vigia_registrar e fn_sugestao_decidir.

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `empresa_id` | bigint | sim |  |
| `evento_id` | bigint | sim |  |
| `agente` | text | sim |  |
| `chave` | text | sim |  |
| `acao` | text | sim |  |
| `titulo` | text | sim |  |
| `motivo` | text |  |  |
| `dados` | jsonb | sim | padrão `'{}'::jsonb` |
| `status` | text | sim | padrão `'pendente'::text` |
| `execucao_id` | bigint |  |  |
| `criado_em` | timestamp with time zone | sim | padrão `now()` |
| `decidido_por` | uuid |  |  |
| `decidido_em` | timestamp with time zone |  |  |
| `resultado_id` | bigint |  |  |

Regras:
- `agente_sugestoes_pkey`: `PRIMARY KEY (id)`
- `agente_sugestoes_evento_id_agente_chave_key`: `UNIQUE (evento_id, agente, chave)`
- `agente_sugestoes_decidido_por_fkey`: `FOREIGN KEY (decidido_por) REFERENCES usuarios(id)`
- `agente_sugestoes_empresa_id_fkey`: `FOREIGN KEY (empresa_id) REFERENCES empresas(id)`
- `agente_sugestoes_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE`
- `agente_sugestoes_execucao_id_fkey`: `FOREIGN KEY (execucao_id) REFERENCES agente_execucoes(id) ON DELETE SET NULL`
- `agente_sugestoes_acao_check`: `CHECK ((acao = ANY (ARRAY['ponto_atencao'::text, 'mover_datas'::text, 'documento_dados'::text, 'ligar_modulo'::text, 'item_criar'::text, 'item_atualizar'::text, 'banheiro_linha'::text, 'cronograma_linha'::text, 'conferencia'::text, 'preco_catalogo'::text])))`
- `agente_sugestoes_agente_check`: `CHECK ((agente ~ '^[a-z_]+$'::text))`
- `agente_sugestoes_status_check`: `CHECK ((status = ANY (ARRAY['pendente'::text, 'aprovada'::text, 'recusada'::text])))`
- `agente_sugestoes_titulo_check`: `CHECK ((length(btrim(titulo)) > 0))`

Índices:
- `CREATE INDEX agente_sugestoes_status USING btree (empresa_id, status, criado_em DESC)`

Gatilhos:
- `trg_hist_agente_sugestoes AFTER DELETE OR UPDATE ON public.agente_sugestoes FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_permissao_agentes BEFORE UPDATE ON public.agente_sugestoes FOR EACH ROW EXECUTE FUNCTION fn_permissao_agentes()`

Permissões (RLS):
- **ler** `ler` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_sou_admin() AS fn_sou_admin))`

## anexos

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `entidade` | text | sim |  |
| `entidade_id` | bigint | sim |  |
| `storage_path` | text | sim |  |
| `nome_arquivo` | text | sim |  |
| `mime_type` | text |  |  |
| `enviado_por` | uuid |  | padrão `auth.uid()` |
| `enviado_em` | timestamp with time zone | sim | padrão `now()` |
| `tipo` | text | sim | padrão `'outro'::text` · contrato, orcamento, foto ou outro |
| `tamanho_bytes` | bigint |  |  |

Regras:
- `anexos_pkey`: `PRIMARY KEY (id)`
- `anexos_enviado_por_fkey`: `FOREIGN KEY (enviado_por) REFERENCES usuarios(id)`
- `anexos_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE`
- `anexos_caminho_do_evento`: `CHECK ((split_part(storage_path, '/'::text, 1) = (evento_id)::text))`
- `anexos_entidade_check`: `CHECK ((entidade = ANY (ARRAY['planilha_item'::text, 'documento'::text, 'conferencia'::text, 'atracao'::text, 'evento'::text])))`
- `anexos_tipo_check`: `CHECK ((tipo = ANY (ARRAY['contrato'::text, 'orcamento'::text, 'foto'::text, 'outro'::text])))`

Índices:
- `CREATE INDEX anexos_entidade_entidade_id_idx USING btree (entidade, entidade_id)`

Gatilhos:
- `trg_anexo_entidade BEFORE INSERT OR UPDATE ON public.anexos FOR EACH ROW EXECUTE FUNCTION fn_anexo_entidade()`
- `trg_hist_anexos AFTER INSERT OR DELETE OR UPDATE ON public.anexos FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `fn_ve_anexo(evento_id, entidade, tipo)`
- **apagar** `apagar` · linha: `(fn_acesso_evento(evento_id) AND (( SELECT fn_sou_admin() AS fn_sou_admin) OR ((entidade = 'planilha_item'::text) AND (tipo = 'foto'::text))))`
- **ler** `ler` · linha: `fn_ve_anexo(evento_id, entidade, tipo)`
- **alterar** `alterar` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_sou_admin() AS fn_sou_admin))` · ao gravar: `(fn_acesso_evento(evento_id) AND ( SELECT fn_sou_admin() AS fn_sou_admin))`

## atracao_custos

Sem uso desde a migration 23: os custos do artista são itens da planilha (planilha_itens.atracao_id).

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `atracao_id` | bigint | sim |  |
| `tipo` | text | sim |  |
| `descricao` | text |  |  |
| `quantidade` | numeric | sim | padrão `1` |
| `valor_unit` | numeric(12,2) | sim | padrão `0` |
| `valor_total` | numeric(14,2) |  | calculada: `(quantidade * valor_unit)` |

Regras:
- `atracao_custos_pkey`: `PRIMARY KEY (id)`
- `atracao_custos_atracao_id_fkey`: `FOREIGN KEY (atracao_id) REFERENCES atracoes(id) ON DELETE CASCADE`
- `atracao_custos_tipo_check`: `CHECK ((tipo = ANY (ARRAY['cache'::text, 'alimentacao'::text, 'outro'::text])))`

Gatilhos:
- `trg_hist_atracao_custos AFTER INSERT OR DELETE OR UPDATE ON public.atracao_custos FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **tudo** `acesso` · linha: `(( SELECT fn_ve_valores() AS fn_ve_valores) AND (EXISTS ( SELECT 1 FROM atracoes a WHERE ((a.id = atracao_custos.atracao_id) AND fn_acesso_evento(a.evento_id)))))` · ao gravar: `(( SELECT fn_ve_valores() AS fn_ve_valores) AND (EXISTS ( SELECT 1 FROM atracoes a WHERE ((a.id = atracao_custos.atracao_id) AND fn_acesso_evento(a.evento_id)))))`

## atracoes

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `tipo` | tipo_atracao | sim | padrão `'artistico'::tipo_atracao` |
| `nome` | text | sim |  |
| `contato_producao` | text |  |  |
| `telefone_producao` | text |  |  |
| `passagem_som_em` | timestamp with time zone |  |  |
| `show_em` | timestamp with time zone |  |  |
| `duracao_min` | integer |  |  |
| `ordem` | integer | sim | padrão `0` |
| `passagem_som_min` | integer |  |  |

Regras:
- `atracoes_pkey`: `PRIMARY KEY (id)`
- `atracoes_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE`
- `atracoes_duracao_min_check`: `CHECK ((duracao_min > 0))`
- `atracoes_passagem_som_min_check`: `CHECK ((passagem_som_min > 0))`

Índices:
- `CREATE INDEX atracoes_evento_id_idx USING btree (evento_id)`

Gatilhos:
- `trg_atracao_itens AFTER INSERT OR UPDATE OF nome ON public.atracoes FOR EACH ROW EXECUTE FUNCTION fn_atracao_itens()`
- `trg_hist_atracoes AFTER INSERT OR DELETE OR UPDATE ON public.atracoes FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `fn_acesso_evento(evento_id)`
- **apagar** `apagar` · linha: `(( SELECT fn_sou_admin() AS fn_sou_admin) AND fn_acesso_evento(evento_id))`
- **ler** `ler` · linha: `fn_acesso_evento(evento_id)`
- **alterar** `alterar` · linha: `fn_acesso_evento(evento_id)` · ao gravar: `fn_acesso_evento(evento_id)`

## bugs

Erros do sistema agrupados por assinatura. Grava só por fn_registrar_bug(); só o planejamento lê.

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `empresa_id` | bigint |  |  |
| `assinatura` | text | sim |  |
| `origem` | text | sim |  |
| `mensagem` | text | sim |  |
| `detalhe` | text |  |  |
| `pagina` | text |  |  |
| `contexto` | jsonb | sim | padrão `'{}'::jsonb` |
| `ocorrencias` | integer | sim | padrão `1` |
| `pessoas` | uuid[] | sim | padrão `'{}'::uuid[]` |
| `primeiro_em` | timestamp with time zone | sim | padrão `now()` |
| `ultimo_em` | timestamp with time zone | sim | padrão `now()` |
| `status` | text | sim | padrão `'aberto'::text` |
| `reapareceu` | boolean | sim | padrão `false` |
| `nota` | text |  |  |
| `decidido_por` | uuid |  |  |
| `decidido_em` | timestamp with time zone |  |  |
| `avisado_em` | timestamp with time zone |  | Quando o agente Vigia de bugs avisou no Claude. Nulo = ainda não avisado. |

Regras:
- `bugs_pkey`: `PRIMARY KEY (id)`
- `bugs_decidido_por_fkey`: `FOREIGN KEY (decidido_por) REFERENCES usuarios(id) ON DELETE SET NULL`
- `bugs_empresa_id_fkey`: `FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE`
- `bugs_origem_check`: `CHECK ((origem = ANY (ARRAY['app'::text, 'banco'::text, 'funcao'::text, 'login'::text])))`
- `bugs_status_check`: `CHECK ((status = ANY (ARRAY['aberto'::text, 'resolvido'::text, 'ignorado'::text])))`

Índices:
- `CREATE UNIQUE INDEX bugs_assinatura_ativo USING btree (assinatura) WHERE (status = ANY (ARRAY['aberto'::text, 'ignorado'::text]))`
- `CREATE INDEX bugs_aviso_idx USING btree (primeiro_em) WHERE ((avisado_em IS NULL) AND (status = 'aberto'::text))`
- `CREATE INDEX bugs_ultimo_idx USING btree (empresa_id, ultimo_em DESC)`

Permissões (RLS):
- **ler** `ler` · linha: `(fn_sou_planejamento() AND (empresa_id = fn_minha_empresa()))`

## catalogo_itens

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `empresa_id` | bigint | sim |  |
| `categoria_id` | bigint | sim |  |
| `nome` | text | sim |  |
| `unidade` | text | sim | padrão `'UND'::text` |
| `tipo_memoria` | tipo_memoria | sim | padrão `'nenhuma'::tipo_memoria` |
| `ativo` | boolean | sim | padrão `true` |
| `ordem` | integer | sim | padrão `0` |
| `artistico` | text |  |  |
| `mao_obra` | text |  | Quadro da aba Mão de obra que este item alimenta (um item por quadro) |

Regras:
- `catalogo_itens_pkey`: `PRIMARY KEY (id)`
- `catalogo_itens_categoria_id_nome_key`: `UNIQUE (categoria_id, nome)`
- `catalogo_itens_categoria_id_fkey`: `FOREIGN KEY (categoria_id) REFERENCES categorias(id)`
- `catalogo_itens_empresa_id_fkey`: `FOREIGN KEY (empresa_id) REFERENCES empresas(id)`
- `catalogo_itens_artistico_check`: `CHECK ((artistico = ANY (ARRAY['hotel'::text, 'van'::text, 'onibus'::text, 'aerea'::text, 'cache'::text, 'alimentacao'::text])))`
- `catalogo_itens_mao_obra_check`: `CHECK ((mao_obra = ANY (ARRAY['carregador'::text, 'seguranca'::text, 'brigadista'::text, 'limpeza'::text, 'barman'::text])))`

Índices:
- `CREATE UNIQUE INDEX catalogo_itens_artistico_un USING btree (empresa_id, artistico) WHERE (artistico IS NOT NULL)`
- `CREATE UNIQUE INDEX catalogo_itens_mao_obra_un USING btree (empresa_id, mao_obra) WHERE (mao_obra IS NOT NULL)`

Gatilhos:
- `trg_hist_catalogo_itens AFTER INSERT OR DELETE OR UPDATE ON public.catalogo_itens FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **tudo** `editar` · linha: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())` · ao gravar: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())`
- **ler** `ler` · linha: `(empresa_id = fn_minha_empresa())`

## catalogo_precos

Preço unitário fechado do item em cada evento, confirmado por uma pessoa (agente Fechamento). Grava só por fn_sugestao_decidir.

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `empresa_id` | bigint | sim |  |
| `catalogo_item_id` | bigint | sim |  |
| `evento_id` | bigint |  |  |
| `evento_nome` | text | sim |  |
| `data_evento` | date | sim |  |
| `valor_unitario` | numeric(12,2) | sim |  |
| `quantidade` | numeric | sim |  |
| `fornecedor_nome` | text |  |  |
| `confirmado_por` | uuid |  | padrão `auth.uid()` |
| `confirmado_em` | timestamp with time zone | sim | padrão `now()` |

Regras:
- `catalogo_precos_pkey`: `PRIMARY KEY (id)`
- `catalogo_precos_catalogo_item_id_evento_id_key`: `UNIQUE (catalogo_item_id, evento_id)`
- `catalogo_precos_catalogo_item_id_fkey`: `FOREIGN KEY (catalogo_item_id) REFERENCES catalogo_itens(id) ON DELETE CASCADE`
- `catalogo_precos_confirmado_por_fkey`: `FOREIGN KEY (confirmado_por) REFERENCES usuarios(id)`
- `catalogo_precos_empresa_id_fkey`: `FOREIGN KEY (empresa_id) REFERENCES empresas(id)`
- `catalogo_precos_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE SET NULL`
- `catalogo_precos_quantidade_check`: `CHECK ((quantidade > (0)::numeric))`
- `catalogo_precos_valor_unitario_check`: `CHECK ((valor_unitario > (0)::numeric))`

Índices:
- `CREATE INDEX catalogo_precos_item USING btree (catalogo_item_id, data_evento DESC)`

Gatilhos:
- `trg_hist_catalogo_precos AFTER INSERT OR DELETE OR UPDATE ON public.catalogo_precos FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **ler** `ler` · linha: `((empresa_id = fn_minha_empresa()) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`

## categorias

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `empresa_id` | bigint | sim |  |
| `nome` | text | sim |  |
| `ordem` | integer | sim | padrão `0` |
| `entra_no_cronograma` | boolean | sim | padrão `true` |

Regras:
- `categorias_pkey`: `PRIMARY KEY (id)`
- `categorias_empresa_id_nome_key`: `UNIQUE (empresa_id, nome)`
- `categorias_empresa_id_fkey`: `FOREIGN KEY (empresa_id) REFERENCES empresas(id)`

Gatilhos:
- `trg_hist_categorias AFTER INSERT OR DELETE OR UPDATE ON public.categorias FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **tudo** `editar` · linha: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())` · ao gravar: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())`
- **ler** `ler` · linha: `(empresa_id = fn_minha_empresa())`

## conferencias

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `planilha_item_id` | bigint | sim |  |
| `fase` | fase_cronograma | sim |  |
| `qtd_contratada` | numeric |  |  |
| `qtd_recebida` | numeric |  |  |
| `status` | status_conferencia | sim | padrão `'a_conferir'::status_conferencia` |
| `observacao` | text |  |  |
| `conferido_por` | uuid |  |  |
| `conferido_em` | timestamp with time zone |  |  |

Regras:
- `conferencias_pkey`: `PRIMARY KEY (id)`
- `conferencias_planilha_item_id_fase_key`: `UNIQUE (planilha_item_id, fase)`
- `conferencias_conferido_por_fkey`: `FOREIGN KEY (conferido_por) REFERENCES usuarios(id)`
- `conferencias_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE`
- `conferencias_planilha_item_id_fkey`: `FOREIGN KEY (planilha_item_id) REFERENCES planilha_itens(id) ON DELETE CASCADE`

Gatilhos:
- `trg_hist_conferencias AFTER INSERT OR DELETE OR UPDATE ON public.conferencias FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **tudo** `acesso_evento` · linha: `fn_acesso_evento(evento_id)` · ao gravar: `fn_acesso_evento(evento_id)`

## cronograma_linhas

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `setor_id` | bigint | sim |  |
| `planilha_item_id` | bigint |  |  |
| `memoria_tipo` | tipo_memoria |  |  |
| `memoria_id` | bigint |  |  |
| `linha_pai_id` | bigint |  |  |
| `titulo` | text |  |  |
| `ordem` | integer | sim | padrão `0` |

Regras:
- `cronograma_linhas_pkey`: `PRIMARY KEY (id)`
- `cronograma_linhas_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE`
- `cronograma_linhas_linha_pai_id_fkey`: `FOREIGN KEY (linha_pai_id) REFERENCES cronograma_linhas(id) ON DELETE CASCADE`
- `cronograma_linhas_planilha_item_id_fkey`: `FOREIGN KEY (planilha_item_id) REFERENCES planilha_itens(id) ON DELETE CASCADE`
- `cronograma_linhas_setor_id_evento_id_fkey`: `FOREIGN KEY (setor_id, evento_id) REFERENCES setores(id, evento_id) ON DELETE CASCADE`
- `cronograma_linhas_check`: `CHECK (((planilha_item_id IS NOT NULL) OR (titulo IS NOT NULL)))`
- `cronograma_linhas_check1`: `CHECK (((memoria_tipo IS NULL) = (memoria_id IS NULL)))`

Índices:
- `CREATE INDEX cronograma_linhas_evento_id_setor_id_ordem_idx USING btree (evento_id, setor_id, ordem)`

Gatilhos:
- `trg_atividade_sync BEFORE DELETE OR UPDATE OF titulo ON public.cronograma_linhas FOR EACH ROW EXECUTE FUNCTION fn_atividade_sync()`
- `trg_cronograma_so_estruturas BEFORE INSERT OR UPDATE OF planilha_item_id ON public.cronograma_linhas FOR EACH ROW EXECUTE FUNCTION fn_cronograma_so_estruturas()`
- `trg_hist_cronograma_linhas AFTER INSERT OR DELETE OR UPDATE ON public.cronograma_linhas FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `fn_acesso_evento(evento_id)`
- **apagar** `apagar` · linha: `(( SELECT fn_sou_admin() AS fn_sou_admin) AND fn_acesso_evento(evento_id))`
- **ler** `ler` · linha: `fn_acesso_evento(evento_id)`
- **alterar** `alterar` · linha: `fn_acesso_evento(evento_id)` · ao gravar: `fn_acesso_evento(evento_id)`

## cronograma_marcacoes

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `linha_id` | bigint | sim |  |
| `dia_relativo` | integer | sim |  |
| `periodo` | periodo_dia | sim |  |
| `fase` | fase_cronograma | sim |  |

Regras:
- `cronograma_marcacoes_pkey`: `PRIMARY KEY (linha_id, dia_relativo, periodo)`
- `cronograma_marcacoes_linha_id_fkey`: `FOREIGN KEY (linha_id) REFERENCES cronograma_linhas(id) ON DELETE CASCADE`
- `cronograma_marcacoes_dia_relativo_check`: `CHECK (((dia_relativo >= '-120'::integer) AND (dia_relativo <= 60)))`

Gatilhos:
- `trg_hist_cronograma_marcacoes AFTER INSERT OR DELETE OR UPDATE ON public.cronograma_marcacoes FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **tudo** `acesso` · linha: `(EXISTS ( SELECT 1 FROM cronograma_linhas l WHERE ((l.id = cronograma_marcacoes.linha_id) AND fn_acesso_evento(l.evento_id))))` · ao gravar: `(EXISTS ( SELECT 1 FROM cronograma_linhas l WHERE ((l.id = cronograma_marcacoes.linha_id) AND fn_acesso_evento(l.evento_id))))`

## documentos

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `tipo_id` | bigint | sim |  |
| `descricao` | text |  |  |
| `protocolo` | text |  |  |
| `status` | status_documento | sim | padrão `'pendente'::status_documento` |
| `data_solicitacao` | date |  |  |
| `prazo_dia_relativo` | integer |  |  |
| `data_emissao` | date |  |  |
| `validade` | date |  |  |
| `vistoria_em` | timestamp with time zone |  |  |
| `depende_de_id` | bigint |  |  |
| `responsavel_id` | uuid |  |  |
| `atualizado_em` | timestamp with time zone | sim | padrão `now()` |

Regras:
- `documentos_pkey`: `PRIMARY KEY (id)`
- `documentos_evento_id_tipo_id_key`: `UNIQUE (evento_id, tipo_id)`
- `documentos_depende_de_id_fkey`: `FOREIGN KEY (depende_de_id) REFERENCES documentos(id)`
- `documentos_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE`
- `documentos_responsavel_id_fkey`: `FOREIGN KEY (responsavel_id) REFERENCES usuarios(id)`
- `documentos_tipo_id_fkey`: `FOREIGN KEY (tipo_id) REFERENCES tipos_documento(id)`

Índices:
- `CREATE INDEX documentos_evento_id_idx USING btree (evento_id)`

Gatilhos:
- `trg_hist_documentos AFTER INSERT OR DELETE OR UPDATE ON public.documentos FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_upd_documentos BEFORE UPDATE ON public.documentos FOR EACH ROW EXECUTE FUNCTION fn_set_atualizado_em()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `fn_acesso_evento(evento_id)`
- **apagar** `apagar` · linha: `(( SELECT fn_sou_admin() AS fn_sou_admin) AND fn_acesso_evento(evento_id))`
- **ler** `ler` · linha: `fn_acesso_evento(evento_id)`
- **alterar** `alterar` · linha: `fn_acesso_evento(evento_id)` · ao gravar: `fn_acesso_evento(evento_id)`

## empresas

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `nome` | text | sim |  |
| `cnpj` | text |  |  |
| `matriz_id` | bigint |  |  |
| `criado_em` | timestamp with time zone | sim | padrão `now()` |

Regras:
- `empresas_pkey`: `PRIMARY KEY (id)`
- `empresas_cnpj_key`: `UNIQUE (cnpj)`
- `empresas_matriz_id_fkey`: `FOREIGN KEY (matriz_id) REFERENCES empresas(id)`

Permissões (RLS):
- **ler** `ler` · linha: `(id = fn_minha_empresa())`

## estoque_depositos

Lugares físicos onde o material da empresa fica (4º andar, CDL…)

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `empresa_id` | bigint | sim |  |
| `nome` | text | sim |  |
| `endereco` | text |  |  |
| `responsavel` | text |  |  |
| `contato` | text |  |  |
| `como_chegar` | text |  |  |
| `ativo` | boolean | sim | padrão `true` |
| `ordem` | integer | sim | padrão `0` |
| `criado_em` | timestamp with time zone | sim | padrão `now()` |

Regras:
- `estoque_depositos_pkey`: `PRIMARY KEY (id)`
- `estoque_depositos_empresa_id_nome_key`: `UNIQUE (empresa_id, nome)`
- `estoque_depositos_empresa_id_fkey`: `FOREIGN KEY (empresa_id) REFERENCES empresas(id)`
- `estoque_depositos_nome_check`: `CHECK ((btrim(nome) <> ''::text))`

Gatilhos:
- `trg_estoque_deposito_ativo BEFORE UPDATE OF ativo ON public.estoque_depositos FOR EACH ROW EXECUTE FUNCTION fn_estoque_deposito_ativo()`
- `trg_hist_estoque_depositos AFTER INSERT OR DELETE OR UPDATE ON public.estoque_depositos FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **tudo** `editar` · linha: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())` · ao gravar: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())`
- **ler** `ler` · linha: `(empresa_id = fn_minha_empresa())`

## estoque_itens

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `empresa_id` | bigint | sim |  |
| `nome` | text | sim |  |
| `tipo` | text |  | Bebidas, Ferragem, Segurança, Tecidos, Volumosos, Elétrica, Esportivo, Ativação, Hidráulica, Lonas, Sinalização, Estrutura |
| `unidade` | text | sim | padrão `'UND'::text` |
| `tipo_produto` | text |  |  |
| `grupo` | text |  |  |
| `subgrupo` | text |  |  |
| `valor` | numeric(12,2) |  |  |
| `custo_unitario` | numeric(12,2) |  |  |
| `lote` | text |  |  |
| `validade` | date |  |  |
| `situacao` | text | sim | padrão `'ativo'::text` · ativo ou baixado (não usa mais). Em manutenção é calculado pelos movimentos. |
| `observacao` | text |  |  |
| `foto_caminho` | text |  |  |
| `criado_em` | timestamp with time zone | sim | padrão `now()` |

Regras:
- `estoque_itens_pkey`: `PRIMARY KEY (id)`
- `estoque_itens_empresa_id_fkey`: `FOREIGN KEY (empresa_id) REFERENCES empresas(id)`
- `estoque_itens_nome_check`: `CHECK ((btrim(nome) <> ''::text))`
- `estoque_itens_situacao_check`: `CHECK ((situacao = ANY (ARRAY['ativo'::text, 'baixado'::text])))`

Gatilhos:
- `trg_hist_estoque_itens AFTER INSERT OR DELETE OR UPDATE ON public.estoque_itens FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **tudo** `editar` · linha: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())` · ao gravar: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())`
- **ler** `ler` · linha: `((empresa_id = fn_minha_empresa()) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`

## estoque_movimentos

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `estoque_item_id` | bigint | sim |  |
| `evento_id` | bigint |  |  |
| `tipo` | text | sim |  |
| `quantidade` | numeric | sim |  |
| `data` | timestamp with time zone | sim | padrão `now()` |
| `usuario_id` | uuid |  | padrão `auth.uid()` · Lançado por (preenchido pelo banco) |
| `observacao` | text |  |  |
| `origem` | text | sim |  |
| `de_deposito_id` | bigint |  |  |
| `para_deposito_id` | bigint |  |  |
| `evento_nome` | text |  | Cópia do nome do evento, para o histórico continuar legível se o evento for excluído |
| `frete_item_id` | bigint |  |  |
| `responsavel` | text |  | Quem levou ou devolveu (texto livre: o pessoal do depósito pode não ter login) |
| `volta_prevista` | date |  |  |
| `transporte` | text |  |  |
| `criado_em` | timestamp with time zone | sim | padrão `now()` |

Regras:
- `estoque_movimentos_pkey`: `PRIMARY KEY (id)`
- `estoque_movimentos_de_deposito_id_fkey`: `FOREIGN KEY (de_deposito_id) REFERENCES estoque_depositos(id)`
- `estoque_movimentos_estoque_item_id_fkey`: `FOREIGN KEY (estoque_item_id) REFERENCES estoque_itens(id)`
- `estoque_movimentos_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE SET NULL`
- `estoque_movimentos_frete_item_id_fkey`: `FOREIGN KEY (frete_item_id) REFERENCES frete_itens(id) ON DELETE SET NULL`
- `estoque_movimentos_para_deposito_id_fkey`: `FOREIGN KEY (para_deposito_id) REFERENCES estoque_depositos(id)`
- `estoque_movimentos_usuario_id_fkey`: `FOREIGN KEY (usuario_id) REFERENCES usuarios(id)`
- `estoque_movimentos_lugares`: `CHECK (
CASE tipo
    WHEN 'entrada'::text THEN ((origem = 'externo'::text) AND (de_deposito_id IS NULL) AND (para_deposito_id IS NOT NULL))
    WHEN 'ajuste'::text THEN ((origem = 'externo'::text) AND (de_deposito_id IS NULL) AND (para_deposito_id IS NOT NULL))
    WHEN 'saida'::text THEN ((origem = 'deposito'::text) AND (de_deposito_id IS NOT NULL) AND (para_deposito_id IS NULL))
    WHEN 'retorno'::text THEN ((origem = 'evento'::text) AND (de_deposito_id IS NULL) AND (para_deposito_id IS NOT NULL))
    WHEN 'manutencao'::text THEN ((origem = ANY (ARRAY['deposito'::text, 'evento'::text])) AND (para_deposito_id IS NULL) AND ((de_deposito_id IS NOT NULL) = (origem = 'deposito'::text)))
    WHEN 'retorno_manutencao'::text THEN ((origem = 'manutencao'::text) AND (de_deposito_id IS NULL) AND (para_deposito_id IS NOT NULL))
    WHEN 'perda'::text THEN ((origem = ANY (ARRAY['deposito'::text, 'evento'::text, 'manutencao'::text])) AND (para_deposito_id IS NULL) AND ((de_deposito_id IS NOT NULL) = (origem = 'deposito'::text)))
    WHEN 'transferencia'::text THEN ((origem = 'deposito'::text) AND (de_deposito_id IS NOT NULL) AND (para_deposito_id IS NOT NULL) AND (de_deposito_id <> para_deposito_id))
    ELSE NULL::boolean
END)`
- `estoque_movimentos_origem_check`: `CHECK ((origem = ANY (ARRAY['externo'::text, 'deposito'::text, 'evento'::text, 'manutencao'::text])))`
- `estoque_movimentos_quantidade_check`: `CHECK (((quantidade <> (0)::numeric) AND ((tipo = 'ajuste'::text) OR (quantidade > (0)::numeric))))`
- `estoque_movimentos_tipo_check`: `CHECK ((tipo = ANY (ARRAY['entrada'::text, 'ajuste'::text, 'saida'::text, 'retorno'::text, 'manutencao'::text, 'retorno_manutencao'::text, 'perda'::text, 'transferencia'::text])))`

Índices:
- `CREATE INDEX estoque_movimentos_estoque_item_id_idx USING btree (estoque_item_id)`
- `CREATE INDEX estoque_movimentos_evento_id_idx USING btree (evento_id)`
- `CREATE INDEX estoque_movimentos_frete_item_id_idx USING btree (frete_item_id)`

Gatilhos:
- `trg_estoque_conferir AFTER INSERT OR DELETE OR UPDATE ON public.estoque_movimentos FOR EACH ROW EXECUTE FUNCTION fn_estoque_conferir()`
- `trg_estoque_movimento_antes BEFORE INSERT OR UPDATE ON public.estoque_movimentos FOR EACH ROW EXECUTE FUNCTION fn_estoque_movimento_antes()`
- `trg_frete_tarefa AFTER INSERT OR DELETE OR UPDATE ON public.estoque_movimentos FOR EACH ROW EXECUTE FUNCTION fn_frete_sync_gatilho()`
- `trg_hist_estoque_movimentos AFTER INSERT OR DELETE OR UPDATE ON public.estoque_movimentos FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **criar** `registrar` · ao gravar: `fn_estoque_item_da_empresa(estoque_item_id)`
- **apagar** `desfazer` · linha: `(fn_sou_admin() AND (EXISTS ( SELECT 1 FROM estoque_itens i WHERE ((i.id = estoque_movimentos.estoque_item_id) AND (i.empresa_id = fn_minha_empresa())))))`
- **ler** `ler` · linha: `fn_estoque_item_da_empresa(estoque_item_id)`
- **alterar** `corrigir` · linha: `(fn_sou_admin() AND (EXISTS ( SELECT 1 FROM estoque_itens i WHERE ((i.id = estoque_movimentos.estoque_item_id) AND (i.empresa_id = fn_minha_empresa())))))` · ao gravar: `(fn_sou_admin() AND (EXISTS ( SELECT 1 FROM estoque_itens i WHERE ((i.id = estoque_movimentos.estoque_item_id) AND (i.empresa_id = fn_minha_empresa())))))`

## estoque_necessidades

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `empresa_id` | bigint | sim |  |
| `nome` | text | sim |  |
| `para_que` | text |  |  |
| `situacao` | text | sim | padrão `'a_comprar'::text` |
| `criado_por` | uuid |  | padrão `auth.uid()` |
| `criado_em` | timestamp with time zone | sim | padrão `now()` |

Regras:
- `estoque_necessidades_pkey`: `PRIMARY KEY (id)`
- `estoque_necessidades_criado_por_fkey`: `FOREIGN KEY (criado_por) REFERENCES usuarios(id)`
- `estoque_necessidades_empresa_id_fkey`: `FOREIGN KEY (empresa_id) REFERENCES empresas(id)`
- `estoque_necessidades_nome_check`: `CHECK ((btrim(nome) <> ''::text))`
- `estoque_necessidades_situacao_check`: `CHECK ((situacao = ANY (ARRAY['a_comprar'::text, 'comprado'::text, 'cancelado'::text])))`

Gatilhos:
- `trg_criado_por BEFORE INSERT ON public.estoque_necessidades FOR EACH ROW EXECUTE FUNCTION fn_criado_por()`
- `trg_hist_estoque_necessidades AFTER INSERT OR DELETE OR UPDATE ON public.estoque_necessidades FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `(empresa_id = fn_minha_empresa())`
- **apagar** `apagar` · linha: `((empresa_id = fn_minha_empresa()) AND ( SELECT fn_sou_admin() AS fn_sou_admin))`
- **ler** `ler` · linha: `(empresa_id = fn_minha_empresa())`
- **alterar** `alterar` · linha: `(empresa_id = fn_minha_empresa())` · ao gravar: `(empresa_id = fn_minha_empresa())`

## estoque_posicoes

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `estoque_item_id` | bigint | sim |  |
| `deposito_id` | bigint | sim |  |
| `local` | text |  |  |
| `prateleira` | text |  |  |
| `caixa` | text |  |  |

Regras:
- `estoque_posicoes_pkey`: `PRIMARY KEY (id)`
- `estoque_posicoes_estoque_item_id_deposito_id_key`: `UNIQUE (estoque_item_id, deposito_id)`
- `estoque_posicoes_deposito_id_fkey`: `FOREIGN KEY (deposito_id) REFERENCES estoque_depositos(id)`
- `estoque_posicoes_estoque_item_id_fkey`: `FOREIGN KEY (estoque_item_id) REFERENCES estoque_itens(id) ON DELETE CASCADE`

Gatilhos:
- `trg_hist_estoque_posicoes AFTER INSERT OR DELETE OR UPDATE ON public.estoque_posicoes FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **tudo** `editar` · linha: `(fn_sou_admin() AND (EXISTS ( SELECT 1 FROM estoque_itens i WHERE ((i.id = estoque_posicoes.estoque_item_id) AND (i.empresa_id = fn_minha_empresa())))))` · ao gravar: `(fn_sou_admin() AND (EXISTS ( SELECT 1 FROM estoque_itens i WHERE ((i.id = estoque_posicoes.estoque_item_id) AND (i.empresa_id = fn_minha_empresa())))) AND (EXISTS ( SELECT 1 FROM estoque_depositos d WHERE ((d.id = estoque_posicoes.deposito_id) AND (d.empresa_id = fn_minha_empresa())))))`
- **ler** `ler` · linha: `fn_estoque_item_da_empresa(estoque_item_id)`

## evento_equipe

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `evento_id` | bigint | sim |  |
| `usuario_id` | uuid | sim |  |
| `papel` | papel_usuario | sim |  |

Regras:
- `evento_equipe_pkey`: `PRIMARY KEY (evento_id, usuario_id)`
- `evento_equipe_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE`
- `evento_equipe_usuario_id_fkey`: `FOREIGN KEY (usuario_id) REFERENCES usuarios(id)`

Índices:
- `CREATE INDEX evento_equipe_usuario_id_idx USING btree (usuario_id)`

Gatilhos:
- `trg_equipe_logistica AFTER INSERT OR DELETE OR UPDATE ON public.evento_equipe FOR EACH ROW EXECUTE FUNCTION fn_equipe_logistica()`
- `trg_frete_tarefa AFTER INSERT OR DELETE OR UPDATE ON public.evento_equipe FOR EACH ROW EXECUTE FUNCTION fn_frete_sync_gatilho()`
- `trg_hist_evento_equipe AFTER INSERT OR DELETE OR UPDATE ON public.evento_equipe FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **tudo** `mudar` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_sou_admin() AS fn_sou_admin))` · ao gravar: `(fn_acesso_evento(evento_id) AND ( SELECT fn_sou_admin() AS fn_sou_admin))`
- **ler** `ler` · linha: `fn_acesso_evento(evento_id)`

## evento_modulos

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `evento_id` | bigint | sim |  |
| `modulo` | text | sim |  |
| `ativo` | boolean | sim | padrão `true` |
| `alterado_por` | uuid |  |  |
| `alterado_em` | timestamp with time zone | sim | padrão `now()` |

Regras:
- `evento_modulos_pkey`: `PRIMARY KEY (evento_id, modulo)`
- `evento_modulos_alterado_por_fkey`: `FOREIGN KEY (alterado_por) REFERENCES usuarios(id)`
- `evento_modulos_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE`
- `evento_modulos_modulo_fkey`: `FOREIGN KEY (modulo) REFERENCES modulos(codigo)`

Gatilhos:
- `trg_documentacao_ligada AFTER INSERT OR UPDATE OF ativo ON public.evento_modulos FOR EACH ROW WHEN (((new.modulo = 'documentacao'::text) AND new.ativo)) EXECUTE FUNCTION fn_documentacao_ligada()`
- `trg_frete_tarefa AFTER INSERT OR UPDATE OF ativo ON public.evento_modulos FOR EACH ROW WHEN ((new.modulo = 'frete'::text)) EXECUTE FUNCTION fn_frete_sync_gatilho()`
- `trg_hist_evento_modulos AFTER INSERT OR DELETE OR UPDATE ON public.evento_modulos FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **tudo** `mudar_modulos` · linha: `(fn_acesso_evento(evento_id) AND fn_sou_admin())` · ao gravar: `(fn_acesso_evento(evento_id) AND fn_sou_admin())`
- **ler** `ler_modulos` · linha: `fn_acesso_evento(evento_id)`

## eventos

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `empresa_id` | bigint | sim |  |
| `nome` | text | sim |  |
| `contratante` | text |  |  |
| `local` | text |  |  |
| `cidade` | text |  |  |
| `data_evento` | date | sim |  |
| `data_fim` | date |  |  |
| `publico_estimado` | integer |  |  |
| `status` | status_evento | sim | padrão `'planejamento'::status_evento` |
| `modelo_id` | bigint |  |  |
| `criado_por` | uuid |  |  |
| `criado_em` | timestamp with time zone | sim | padrão `now()` |
| `atualizado_em` | timestamp with time zone | sim | padrão `now()` |
| `hora_inicio` | time without time zone |  |  |
| `hora_fim` | time without time zone |  |  |
| `exige_contratos` | boolean | sim | padrão `false` · Itens acima de R$ 2.000 cobram contrato na Planilha e no Detalhe do item. Só gestor/planejamento mudam. |

Regras:
- `eventos_pkey`: `PRIMARY KEY (id)`
- `eventos_criado_por_fkey`: `FOREIGN KEY (criado_por) REFERENCES usuarios(id)`
- `eventos_empresa_id_fkey`: `FOREIGN KEY (empresa_id) REFERENCES empresas(id)`
- `eventos_modelo_id_fkey`: `FOREIGN KEY (modelo_id) REFERENCES modelos_evento(id)`
- `eventos_check`: `CHECK (((data_fim IS NULL) OR (data_fim >= data_evento)))`
- `eventos_publico_estimado_check`: `CHECK ((publico_estimado >= 0))`

Índices:
- `CREATE INDEX eventos_empresa_id_data_evento_idx USING btree (empresa_id, data_evento)`

Gatilhos:
- `trg_evento_criado AFTER INSERT ON public.eventos FOR EACH ROW EXECUTE FUNCTION fn_evento_criado()`
- `trg_evento_encerrado AFTER UPDATE OF status ON public.eventos FOR EACH ROW EXECUTE FUNCTION fn_evento_encerrado_tarefas()`
- `trg_evento_exige_contratos BEFORE UPDATE OF exige_contratos ON public.eventos FOR EACH ROW WHEN ((old.exige_contratos IS DISTINCT FROM new.exige_contratos)) EXECUTE FUNCTION fn_evento_exige_contratos()`
- `trg_evento_mudou_data AFTER UPDATE OF data_evento ON public.eventos FOR EACH ROW WHEN ((old.data_evento IS DISTINCT FROM new.data_evento)) EXECUTE FUNCTION fn_evento_mudou_data()`
- `trg_frete_tarefa AFTER UPDATE OF status, data_evento ON public.eventos FOR EACH ROW EXECUTE FUNCTION fn_frete_sync_gatilho()`
- `trg_hist_eventos AFTER INSERT OR DELETE OR UPDATE ON public.eventos FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_upd_eventos BEFORE UPDATE ON public.eventos FOR EACH ROW EXECUTE FUNCTION fn_set_atualizado_em()`

Permissões (RLS):
- **criar** `criar_evento` · ao gravar: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())`
- **apagar** `apagar_evento` · linha: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())`
- **ler** `ler_evento` · linha: `fn_acesso_evento(id)`
- **alterar** `editar_evento` · linha: `(fn_acesso_evento(id) AND ( SELECT fn_sou_admin() AS fn_sou_admin))`

## fornecedor_categorias

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `fornecedor_id` | bigint | sim |  |
| `categoria_id` | bigint | sim |  |

Regras:
- `fornecedor_categorias_pkey`: `PRIMARY KEY (fornecedor_id, categoria_id)`
- `fornecedor_categorias_categoria_id_fkey`: `FOREIGN KEY (categoria_id) REFERENCES categorias(id) ON DELETE CASCADE`
- `fornecedor_categorias_fornecedor_id_fkey`: `FOREIGN KEY (fornecedor_id) REFERENCES fornecedores(id) ON DELETE CASCADE`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `(( SELECT fn_ve_valores() AS fn_ve_valores) AND fn_fornecedor_da_empresa(fornecedor_id))`
- **apagar** `tirar` · linha: `(( SELECT fn_ve_valores() AS fn_ve_valores) AND fn_fornecedor_da_empresa(fornecedor_id))`
- **ler** `ler` · linha: `fn_fornecedor_da_empresa(fornecedor_id)`

## fornecedores

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `empresa_id` | bigint | sim |  |
| `nome` | text | sim |  |
| `cnpj` | text |  |  |
| `categoria` | text |  | Sem uso desde a migration 35 (categorias em fornecedor_categorias). |
| `contato` | text |  |  |
| `telefone` | text |  |  |
| `email` | text |  |  |
| `dados_bancarios` | text |  |  |
| `ativo` | boolean | sim | padrão `true` |
| `criado_em` | timestamp with time zone | sim | padrão `now()` |
| `atualizado_em` | timestamp with time zone | sim | padrão `now()` |
| `pix` | text |  |  |
| `cidade` | text |  |  |
| `observacao` | text |  |  |

Regras:
- `fornecedores_pkey`: `PRIMARY KEY (id)`
- `fornecedores_empresa_id_cnpj_key`: `UNIQUE (empresa_id, cnpj)`
- `fornecedores_empresa_id_fkey`: `FOREIGN KEY (empresa_id) REFERENCES empresas(id)`

Índices:
- `CREATE UNIQUE INDEX fornecedores_nome_unico USING btree (empresa_id, fn_nome_chave(nome))`

Gatilhos:
- `trg_fornecedor_cadastrado AFTER INSERT OR UPDATE OF nome, ativo ON public.fornecedores FOR EACH ROW EXECUTE FUNCTION fn_fornecedor_cadastrado()`
- `trg_hist_fornecedores AFTER INSERT OR DELETE OR UPDATE ON public.fornecedores FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_permissao_ativo BEFORE UPDATE ON public.fornecedores FOR EACH ROW WHEN ((old.ativo IS DISTINCT FROM new.ativo)) EXECUTE FUNCTION fn_permissao_ativo()`
- `trg_upd_fornecedores BEFORE UPDATE ON public.fornecedores FOR EACH ROW EXECUTE FUNCTION fn_set_atualizado_em()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())`
- **ler** `ler` · linha: `((empresa_id = fn_minha_empresa()) AND ( SELECT fn_sou_admin() AS fn_sou_admin))`
- **alterar** `alterar` · linha: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())` · ao gravar: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())`

## frases_do_dia

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `empresa_id` | bigint | sim |  |
| `texto` | text | sim |  |
| `ativa` | boolean | sim | padrão `true` |

Regras:
- `frases_do_dia_pkey`: `PRIMARY KEY (id)`
- `frases_do_dia_empresa_id_fkey`: `FOREIGN KEY (empresa_id) REFERENCES empresas(id)`

Gatilhos:
- `trg_hist_frases_do_dia AFTER INSERT OR DELETE OR UPDATE ON public.frases_do_dia FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **tudo** `editar` · linha: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())` · ao gravar: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())`
- **ler** `ler` · linha: `(empresa_id = fn_minha_empresa())`

## frete_grupos

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `nome` | text | sim |  |
| `ordem` | integer | sim | padrão `0` |

Regras:
- `frete_grupos_pkey`: `PRIMARY KEY (id)`
- `frete_grupos_id_evento_id_key`: `UNIQUE (id, evento_id)`
- `frete_grupos_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE`
- `frete_grupos_nome_check`: `CHECK ((btrim(nome) <> ''::text))`

Gatilhos:
- `trg_hist_frete_grupos AFTER INSERT OR DELETE OR UPDATE ON public.frete_grupos FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `fn_acesso_evento(evento_id)`
- **apagar** `apagar` · linha: `(( SELECT fn_sou_admin() AS fn_sou_admin) AND fn_acesso_evento(evento_id))`
- **ler** `ler` · linha: `fn_acesso_evento(evento_id)`
- **alterar** `alterar` · linha: `fn_acesso_evento(evento_id)` · ao gravar: `fn_acesso_evento(evento_id)`

## frete_itens

Linhas da lista de frete: item do estoque (reserva) ou avulso (compra, não mexe no estoque)

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `grupo_id` | bigint |  |  |
| `ordem` | integer | sim | padrão `0` |
| `estoque_item_id` | bigint |  |  |
| `nome` | text |  |  |
| `quantidade` | numeric | sim |  |
| `deposito_id` | bigint |  |  |
| `separado` | boolean | sim | padrão `false` |
| `separado_por` | uuid |  |  |
| `separado_em` | timestamp with time zone |  |  |
| `observacao` | text |  |  |
| `criado_em` | timestamp with time zone | sim | padrão `now()` |
| `criado_por` | uuid |  | padrão `auth.uid()` |
| `alterado_em` | timestamp with time zone | sim | padrão `now()` |
| `alterado_por` | uuid |  | padrão `auth.uid()` |

Regras:
- `frete_itens_pkey`: `PRIMARY KEY (id)`
- `frete_itens_alterado_por_fkey`: `FOREIGN KEY (alterado_por) REFERENCES usuarios(id)`
- `frete_itens_criado_por_fkey`: `FOREIGN KEY (criado_por) REFERENCES usuarios(id)`
- `frete_itens_deposito_id_fkey`: `FOREIGN KEY (deposito_id) REFERENCES estoque_depositos(id)`
- `frete_itens_estoque_item_id_fkey`: `FOREIGN KEY (estoque_item_id) REFERENCES estoque_itens(id)`
- `frete_itens_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE`
- `frete_itens_grupo_id_evento_id_fkey`: `FOREIGN KEY (grupo_id, evento_id) REFERENCES frete_grupos(id, evento_id) ON DELETE SET NULL (grupo_id)`
- `frete_itens_separado_por_fkey`: `FOREIGN KEY (separado_por) REFERENCES usuarios(id)`
- `frete_itens_origem`: `CHECK ((((estoque_item_id IS NOT NULL) AND (deposito_id IS NOT NULL)) OR ((estoque_item_id IS NULL) AND (deposito_id IS NULL) AND (btrim(COALESCE(nome, ''::text)) <> ''::text))))`
- `frete_itens_quantidade_check`: `CHECK ((quantidade > (0)::numeric))`

Índices:
- `CREATE INDEX frete_itens_estoque_item_id_idx USING btree (estoque_item_id)`
- `CREATE INDEX frete_itens_evento_id_idx USING btree (evento_id)`

Gatilhos:
- `trg_frete_item BEFORE INSERT OR UPDATE ON public.frete_itens FOR EACH ROW EXECUTE FUNCTION fn_frete_item()`
- `trg_frete_tarefa AFTER INSERT OR DELETE OR UPDATE ON public.frete_itens FOR EACH ROW EXECUTE FUNCTION fn_frete_sync_gatilho()`
- `trg_hist_frete_itens AFTER INSERT OR DELETE OR UPDATE ON public.frete_itens FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `fn_acesso_evento(evento_id)`
- **apagar** `apagar` · linha: `(( SELECT fn_sou_admin() AS fn_sou_admin) AND fn_acesso_evento(evento_id))`
- **ler** `ler` · linha: `fn_acesso_evento(evento_id)`
- **alterar** `alterar` · linha: `fn_acesso_evento(evento_id)` · ao gravar: `fn_acesso_evento(evento_id)`

## frete_listas

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `evento_id` | bigint | sim |  |
| `imagem` | jsonb | sim | padrão `'{}'::jsonb` · Opções da imagem para o celular (texto da fita, seção, rodapé, tema, tamanho…) |
| `alterado_em` | timestamp with time zone | sim | padrão `now()` |
| `alterado_por` | uuid |  | padrão `auth.uid()` |

Regras:
- `frete_listas_pkey`: `PRIMARY KEY (evento_id)`
- `frete_listas_alterado_por_fkey`: `FOREIGN KEY (alterado_por) REFERENCES usuarios(id)`
- `frete_listas_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE`

Gatilhos:
- `trg_hist_frete_listas AFTER INSERT OR DELETE OR UPDATE ON public.frete_listas FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **tudo** `acesso` · linha: `fn_acesso_evento(evento_id)` · ao gravar: `fn_acesso_evento(evento_id)`

## historico

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `tabela` | text | sim |  |
| `registro_id` | text | sim |  |
| `acao` | text | sim |  |
| `antes` | jsonb |  |  |
| `depois` | jsonb |  |  |
| `usuario_id` | uuid |  |  |
| `em` | timestamp with time zone | sim | padrão `now()` |
| `empresa_id` | bigint |  |  |
| `evento_id` | bigint |  |  |

Regras:
- `historico_pkey`: `PRIMARY KEY (id)`
- `historico_acao_check`: `CHECK ((acao = ANY (ARRAY['INSERT'::text, 'UPDATE'::text, 'DELETE'::text])))`

Índices:
- `CREATE INDEX historico_empresa_em USING btree (empresa_id, em DESC)`
- `CREATE INDEX historico_evento USING btree (evento_id)`
- `CREATE INDEX historico_tabela_registro_id_idx USING btree (tabela, registro_id)`

Permissões (RLS):
- **ler** `ler` · linha: `(( SELECT fn_sou_admin() AS fn_sou_admin) AND (empresa_id = fn_minha_empresa()))`

## hospedagens

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `atracao_id` | bigint | sim |  |
| `hotel_id` | bigint | sim |  |
| `quem` | text |  |  |
| `checkin` | date |  |  |
| `checkout` | date |  |  |
| `observacao` | text |  |  |

Regras:
- `hospedagens_pkey`: `PRIMARY KEY (id)`
- `hospedagens_atracao_id_fkey`: `FOREIGN KEY (atracao_id) REFERENCES atracoes(id) ON DELETE CASCADE`
- `hospedagens_hotel_id_fkey`: `FOREIGN KEY (hotel_id) REFERENCES hoteis(id)`
- `hospedagens_check`: `CHECK (((checkout IS NULL) OR (checkin IS NULL) OR (checkout >= checkin)))`

Gatilhos:
- `trg_hist_hospedagens AFTER INSERT OR DELETE OR UPDATE ON public.hospedagens FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `(EXISTS ( SELECT 1 FROM atracoes a WHERE ((a.id = hospedagens.atracao_id) AND fn_acesso_evento(a.evento_id))))`
- **apagar** `apagar` · linha: `(( SELECT fn_sou_admin() AS fn_sou_admin) AND (EXISTS ( SELECT 1 FROM atracoes a WHERE ((a.id = hospedagens.atracao_id) AND fn_acesso_evento(a.evento_id)))))`
- **ler** `ler` · linha: `(EXISTS ( SELECT 1 FROM atracoes a WHERE ((a.id = hospedagens.atracao_id) AND fn_acesso_evento(a.evento_id))))`
- **alterar** `alterar` · linha: `(EXISTS ( SELECT 1 FROM atracoes a WHERE ((a.id = hospedagens.atracao_id) AND fn_acesso_evento(a.evento_id))))` · ao gravar: `(EXISTS ( SELECT 1 FROM atracoes a WHERE ((a.id = hospedagens.atracao_id) AND fn_acesso_evento(a.evento_id))))`

## hoteis

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `empresa_id` | bigint | sim |  |
| `nome` | text | sim |  |
| `cidade` | text |  |  |
| `endereco` | text |  |  |
| `contato` | text |  |  |
| `telefone` | text |  |  |
| `email` | text |  |  |
| `observacao` | text |  |  |
| `ativo` | boolean | sim | padrão `true` |

Regras:
- `hoteis_pkey`: `PRIMARY KEY (id)`
- `hoteis_empresa_id_fkey`: `FOREIGN KEY (empresa_id) REFERENCES empresas(id)`

Índices:
- `CREATE UNIQUE INDEX hoteis_nome_cidade_unico USING btree (empresa_id, fn_nome_chave(nome), COALESCE(fn_nome_chave(cidade), ''::text))`

Gatilhos:
- `trg_hist_hoteis AFTER INSERT OR DELETE OR UPDATE ON public.hoteis FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_permissao_ativo BEFORE UPDATE ON public.hoteis FOR EACH ROW WHEN ((old.ativo IS DISTINCT FROM new.ativo)) EXECUTE FUNCTION fn_permissao_ativo()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `((empresa_id = fn_minha_empresa()) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`
- **ler** `ler` · linha: `(empresa_id = fn_minha_empresa())`
- **alterar** `alterar` · linha: `((empresa_id = fn_minha_empresa()) AND ( SELECT fn_ve_valores() AS fn_ve_valores))` · ao gravar: `((empresa_id = fn_minha_empresa()) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`

## login_eventos

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `usuario_id` | uuid | sim |  |
| `sessao_id` | uuid |  |  |
| `em` | timestamp with time zone | sim | padrão `now()` |
| `avisado_em` | timestamp with time zone |  |  |

Regras:
- `login_eventos_pkey`: `PRIMARY KEY (id)`
- `login_eventos_sessao_id_key`: `UNIQUE (sessao_id)`

Índices:
- `CREATE INDEX login_eventos_pendentes_idx USING btree (em) WHERE (avisado_em IS NULL)`

Permissões (RLS):
- **ler** `login_eventos_planejamento_le` · linha: `fn_sou_planejamento()`

## mao_obra_dias

Mão de obra: pessoas de um fornecedor (item da planilha) em cada dia do evento

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `planilha_item_id` | bigint | sim |  |
| `dia_relativo` | integer | sim |  |
| `quantidade` | integer | sim |  |

Regras:
- `mao_obra_dias_pkey`: `PRIMARY KEY (id)`
- `mao_obra_dias_planilha_item_id_dia_relativo_key`: `UNIQUE (planilha_item_id, dia_relativo)`
- `mao_obra_dias_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE`
- `mao_obra_dias_planilha_item_id_fkey`: `FOREIGN KEY (planilha_item_id) REFERENCES planilha_itens(id) ON DELETE CASCADE`
- `mao_obra_dias_quantidade_check`: `CHECK ((quantidade > 0))`

Índices:
- `CREATE INDEX mao_obra_dias_evento USING btree (evento_id, dia_relativo)`

Gatilhos:
- `trg_alteracao_mao_obra_dias AFTER INSERT OR DELETE OR UPDATE ON public.mao_obra_dias FOR EACH ROW EXECUTE FUNCTION fn_memoria_alteracao()`
- `trg_hist_mao_obra_dias AFTER INSERT OR DELETE OR UPDATE ON public.mao_obra_dias FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_mao_obra_dia BEFORE INSERT OR UPDATE ON public.mao_obra_dias FOR EACH ROW EXECUTE FUNCTION fn_mao_obra_dia()`
- `trg_mao_obra_frequencia AFTER INSERT ON public.mao_obra_dias FOR EACH ROW EXECUTE FUNCTION fn_mao_obra_frequencia()`
- `trg_trava_aprovado BEFORE INSERT OR DELETE OR UPDATE ON public.mao_obra_dias FOR EACH ROW EXECUTE FUNCTION fn_memoria_trava_aprovado()`

Permissões (RLS):
- **tudo** `acesso_evento` · linha: `fn_acesso_evento(evento_id)` · ao gravar: `fn_acesso_evento(evento_id)`

## mao_obra_responsaveis

Mão de obra: quem define as pessoas de cada quadro no evento (sem linha = Planejamento)

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `evento_id` | bigint | sim |  |
| `quadro` | text | sim |  |
| `usuario_id` | uuid | sim |  |

Regras:
- `mao_obra_responsaveis_pkey`: `PRIMARY KEY (evento_id, quadro)`
- `mao_obra_responsaveis_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE`
- `mao_obra_responsaveis_evento_id_usuario_id_fkey`: `FOREIGN KEY (evento_id, usuario_id) REFERENCES evento_equipe(evento_id, usuario_id) ON DELETE CASCADE`
- `mao_obra_responsaveis_quadro_check`: `CHECK ((quadro = ANY (ARRAY['carregador'::text, 'seguranca'::text, 'brigadista'::text, 'limpeza'::text, 'barman'::text])))`

Índices:
- `CREATE INDEX mao_obra_responsaveis_equipe USING btree (evento_id, usuario_id)`

Gatilhos:
- `trg_hist_mao_obra_responsaveis AFTER INSERT OR DELETE OR UPDATE ON public.mao_obra_responsaveis FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **criar** `criar` · ao gravar: `(fn_acesso_evento(evento_id) AND (fn_tipo_usuario() <> 'freelancer'::text))`
- **apagar** `tirar` · linha: `(fn_acesso_evento(evento_id) AND (fn_tipo_usuario() <> 'freelancer'::text))`
- **ler** `ver` · linha: `fn_acesso_evento(evento_id)`
- **alterar** `mudar` · linha: `(fn_acesso_evento(evento_id) AND (fn_tipo_usuario() <> 'freelancer'::text))` · ao gravar: `(fn_acesso_evento(evento_id) AND (fn_tipo_usuario() <> 'freelancer'::text))`

## mem_banheiro

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `planilha_item_id` | bigint | sim |  |
| `tipo_memoria` | tipo_memoria | sim | padrão `'banheiro'::tipo_memoria` |
| `setor_id` | bigint |  |  |
| `referencial` | text |  |  |
| `local` | text |  |  |
| `quantidade` | integer | sim | padrão `0` |
| `quantidade_pne` | integer | sim | padrão `0` |
| `total` | integer |  | calculada: `(quantidade + quantidade_pne)` |
| `ordem` | integer | sim | padrão `0` |
| `valor_unit_normal` | numeric(12,2) | sim | padrão `0` |
| `valor_unit_pne` | numeric(12,2) | sim | padrão `0` |
| `valor_normal` | numeric(14,2) |  | calculada: `((quantidade)::numeric * valor_unit_normal)` |
| `valor_pne` | numeric(14,2) |  | calculada: `((quantidade_pne)::numeric * valor_unit_pne)` |
| `valor_total` | numeric(14,2) |  | calculada: `(((quantidade)::numeric * valor_unit_normal) + ((quantidade_pne)::numeric * valor_unit_pne))` |

Regras:
- `mem_banheiro_pkey`: `PRIMARY KEY (id)`
- `mem_banheiro_planilha_item_id_evento_id_tipo_memoria_fkey`: `FOREIGN KEY (planilha_item_id, evento_id, tipo_memoria) REFERENCES planilha_itens(id, evento_id, tipo_memoria) ON DELETE CASCADE`
- `mem_banheiro_setor_id_evento_id_fkey`: `FOREIGN KEY (setor_id, evento_id) REFERENCES setores(id, evento_id) ON DELETE SET NULL (setor_id)`
- `mem_banheiro_quantidade_check`: `CHECK ((quantidade >= 0))`
- `mem_banheiro_quantidade_pne_check`: `CHECK ((quantidade_pne >= 0))`
- `mem_banheiro_tipo_memoria_check`: `CHECK ((tipo_memoria = 'banheiro'::tipo_memoria))`
- `mem_banheiro_valor_unit_normal_check`: `CHECK ((valor_unit_normal >= (0)::numeric))`
- `mem_banheiro_valor_unit_pne_check`: `CHECK ((valor_unit_pne >= (0)::numeric))`

Índices:
- `CREATE INDEX mem_banheiro_planilha_item_id_idx USING btree (planilha_item_id)`

Gatilhos:
- `trg_alteracao_mem_banheiro AFTER INSERT OR DELETE OR UPDATE ON public.mem_banheiro FOR EACH ROW EXECUTE FUNCTION fn_memoria_alteracao()`
- `trg_hist_mem_banheiro AFTER INSERT OR DELETE OR UPDATE ON public.mem_banheiro FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_trava_aprovado BEFORE INSERT OR DELETE OR UPDATE ON public.mem_banheiro FOR EACH ROW EXECUTE FUNCTION fn_memoria_trava_aprovado()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`
- **apagar** `apagar` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_sou_admin() AS fn_sou_admin))`
- **ler** `ler` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`
- **alterar** `alterar` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))` · ao gravar: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`

## mem_barricada

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `planilha_item_id` | bigint | sim |  |
| `tipo_memoria` | tipo_memoria | sim | padrão `'barricada'::tipo_memoria` |
| `setor_id` | bigint |  |  |
| `tipo_peca` | peca_barricada | sim |  |
| `quantidade` | integer | sim | padrão `0` |
| `ordem` | integer | sim | padrão `0` |

Regras:
- `mem_barricada_pkey`: `PRIMARY KEY (id)`
- `mem_barricada_planilha_item_id_evento_id_tipo_memoria_fkey`: `FOREIGN KEY (planilha_item_id, evento_id, tipo_memoria) REFERENCES planilha_itens(id, evento_id, tipo_memoria) ON DELETE CASCADE`
- `mem_barricada_setor_id_evento_id_fkey`: `FOREIGN KEY (setor_id, evento_id) REFERENCES setores(id, evento_id) ON DELETE SET NULL (setor_id)`
- `mem_barricada_quantidade_check`: `CHECK ((quantidade >= 0))`
- `mem_barricada_tipo_memoria_check`: `CHECK ((tipo_memoria = 'barricada'::tipo_memoria))`

Índices:
- `CREATE INDEX mem_barricada_planilha_item_id_idx USING btree (planilha_item_id)`

Gatilhos:
- `trg_alteracao_mem_barricada AFTER INSERT OR DELETE OR UPDATE ON public.mem_barricada FOR EACH ROW EXECUTE FUNCTION fn_memoria_alteracao()`
- `trg_hist_mem_barricada AFTER INSERT OR DELETE OR UPDATE ON public.mem_barricada FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_trava_aprovado BEFORE INSERT OR DELETE OR UPDATE ON public.mem_barricada FOR EACH ROW EXECUTE FUNCTION fn_memoria_trava_aprovado()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `fn_acesso_evento(evento_id)`
- **apagar** `apagar` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_sou_admin() AS fn_sou_admin))`
- **ler** `ler` · linha: `fn_acesso_evento(evento_id)`
- **alterar** `alterar` · linha: `fn_acesso_evento(evento_id)` · ao gravar: `fn_acesso_evento(evento_id)`

## mem_cenografia

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `planilha_item_id` | bigint | sim |  |
| `tipo_memoria` | tipo_memoria | sim | padrão `'cenografia'::tipo_memoria` |
| `setor_id` | bigint |  |  |
| `item` | text | sim |  |
| `descritivo` | text |  |  |
| `preco_unitario` | numeric(12,2) | sim | padrão `0` |
| `quantidade` | numeric | sim | padrão `1` |
| `total` | numeric(14,2) |  | calculada: `(preco_unitario * quantidade)` |
| `teto_orcamentario` | numeric(14,2) |  |  |
| `acima_do_teto` | boolean |  | calculada: `((teto_orcamentario IS NOT NULL) AND ((preco_unitario * quantidade) > teto_orcamentario))` |
| `local_aplicacao` | text |  |  |
| `cor` | text |  |  |
| `ordem` | integer | sim | padrão `0` |

Regras:
- `mem_cenografia_pkey`: `PRIMARY KEY (id)`
- `mem_cenografia_planilha_item_id_evento_id_tipo_memoria_fkey`: `FOREIGN KEY (planilha_item_id, evento_id, tipo_memoria) REFERENCES planilha_itens(id, evento_id, tipo_memoria) ON DELETE CASCADE`
- `mem_cenografia_setor_id_evento_id_fkey`: `FOREIGN KEY (setor_id, evento_id) REFERENCES setores(id, evento_id) ON DELETE SET NULL (setor_id)`
- `mem_cenografia_quantidade_check`: `CHECK ((quantidade >= (0)::numeric))`
- `mem_cenografia_tipo_memoria_check`: `CHECK ((tipo_memoria = 'cenografia'::tipo_memoria))`

Índices:
- `CREATE INDEX mem_cenografia_planilha_item_id_idx USING btree (planilha_item_id)`

Gatilhos:
- `trg_alteracao_mem_cenografia AFTER INSERT OR DELETE OR UPDATE ON public.mem_cenografia FOR EACH ROW EXECUTE FUNCTION fn_memoria_alteracao()`
- `trg_hist_mem_cenografia AFTER INSERT OR DELETE OR UPDATE ON public.mem_cenografia FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_trava_aprovado BEFORE INSERT OR DELETE OR UPDATE ON public.mem_cenografia FOR EACH ROW EXECUTE FUNCTION fn_memoria_trava_aprovado()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`
- **apagar** `apagar` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_sou_admin() AS fn_sou_admin))`
- **ler** `ler` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`
- **alterar** `alterar` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))` · ao gravar: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`

## mem_com_visual

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `planilha_item_id` | bigint | sim |  |
| `tipo_memoria` | tipo_memoria | sim | padrão `'com_visual'::tipo_memoria` |
| `setor_id` | bigint |  |  |
| `item` | text | sim |  |
| `codigo` | text |  |  |
| `largura` | numeric(10,2) |  |  |
| `altura` | numeric(10,2) |  |  |
| `m2` | numeric(12,2) |  | calculada: `(COALESCE(largura, (0)::numeric) * COALESCE(altura, (0)::numeric))` |
| `valor_total` | numeric(12,2) | sim | padrão `0` |
| `ordem` | integer | sim | padrão `0` |

Regras:
- `mem_com_visual_pkey`: `PRIMARY KEY (id)`
- `mem_com_visual_planilha_item_id_evento_id_tipo_memoria_fkey`: `FOREIGN KEY (planilha_item_id, evento_id, tipo_memoria) REFERENCES planilha_itens(id, evento_id, tipo_memoria) ON DELETE CASCADE`
- `mem_com_visual_setor_id_evento_id_fkey`: `FOREIGN KEY (setor_id, evento_id) REFERENCES setores(id, evento_id) ON DELETE SET NULL (setor_id)`
- `mem_com_visual_altura_check`: `CHECK ((altura >= (0)::numeric))`
- `mem_com_visual_largura_check`: `CHECK ((largura >= (0)::numeric))`
- `mem_com_visual_tipo_memoria_check`: `CHECK ((tipo_memoria = 'com_visual'::tipo_memoria))`

Índices:
- `CREATE INDEX mem_com_visual_planilha_item_id_idx USING btree (planilha_item_id)`

Gatilhos:
- `trg_alteracao_mem_com_visual AFTER INSERT OR DELETE OR UPDATE ON public.mem_com_visual FOR EACH ROW EXECUTE FUNCTION fn_memoria_alteracao()`
- `trg_hist_mem_com_visual AFTER INSERT OR DELETE OR UPDATE ON public.mem_com_visual FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_trava_aprovado BEFORE INSERT OR DELETE OR UPDATE ON public.mem_com_visual FOR EACH ROW EXECUTE FUNCTION fn_memoria_trava_aprovado()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`
- **apagar** `apagar` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_sou_admin() AS fn_sou_admin))`
- **ler** `ler` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`
- **alterar** `alterar` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))` · ao gravar: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`

## mem_forracao

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `planilha_item_id` | bigint | sim |  |
| `tipo_memoria` | tipo_memoria | sim | padrão `'forracao'::tipo_memoria` |
| `setor_id` | bigint |  |  |
| `item` | text | sim |  |
| `codigo` | text |  |  |
| `estilo` | text |  |  |
| `largura` | numeric(10,2) |  |  |
| `altura` | numeric(10,2) |  |  |
| `m2` | numeric(12,2) |  | calculada: `(COALESCE(largura, (0)::numeric) * COALESCE(altura, (0)::numeric))` |
| `preco_unitario` | numeric(12,2) | sim | padrão `0` |
| `quantidade` | numeric | sim | padrão `1` |
| `total` | numeric(14,2) |  | calculada: `(((COALESCE(largura, (0)::numeric) * COALESCE(altura, (0)::numeric)) * preco_unitario) * quantidade)` |
| `local_aplicacao` | text |  |  |
| `cor` | text |  |  |
| `ordem` | integer | sim | padrão `0` |

Regras:
- `mem_forracao_pkey`: `PRIMARY KEY (id)`
- `mem_forracao_planilha_item_id_evento_id_tipo_memoria_fkey`: `FOREIGN KEY (planilha_item_id, evento_id, tipo_memoria) REFERENCES planilha_itens(id, evento_id, tipo_memoria) ON DELETE CASCADE`
- `mem_forracao_setor_id_evento_id_fkey`: `FOREIGN KEY (setor_id, evento_id) REFERENCES setores(id, evento_id) ON DELETE SET NULL (setor_id)`
- `mem_forracao_altura_check`: `CHECK ((altura >= (0)::numeric))`
- `mem_forracao_largura_check`: `CHECK ((largura >= (0)::numeric))`
- `mem_forracao_quantidade_check`: `CHECK ((quantidade >= (0)::numeric))`
- `mem_forracao_tipo_memoria_check`: `CHECK ((tipo_memoria = 'forracao'::tipo_memoria))`

Índices:
- `CREATE INDEX mem_forracao_planilha_item_id_idx USING btree (planilha_item_id)`

Gatilhos:
- `trg_alteracao_mem_forracao AFTER INSERT OR DELETE OR UPDATE ON public.mem_forracao FOR EACH ROW EXECUTE FUNCTION fn_memoria_alteracao()`
- `trg_hist_mem_forracao AFTER INSERT OR DELETE OR UPDATE ON public.mem_forracao FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_trava_aprovado BEFORE INSERT OR DELETE OR UPDATE ON public.mem_forracao FOR EACH ROW EXECUTE FUNCTION fn_memoria_trava_aprovado()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`
- **apagar** `apagar` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_sou_admin() AS fn_sou_admin))`
- **ler** `ler` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`
- **alterar** `alterar` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))` · ao gravar: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`

## mem_gradil_tenda

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `planilha_item_id` | bigint | sim |  |
| `tipo_memoria` | tipo_memoria | sim | padrão `'gradil_tenda'::tipo_memoria` |
| `setor_id` | bigint |  |  |
| `item` | item_gradil_tenda | sim |  |
| `posicionamento` | text |  |  |
| `estilo` | estilo_gradil_tenda |  |  |
| `quantidade` | numeric | sim | padrão `1` |
| `largura` | numeric(10,2) |  |  |
| `comprimento` | numeric(10,2) |  |  |
| `altura` | numeric(10,2) |  |  |
| `tendas_m2` | numeric(12,2) |  | calculada: ` CASE WHEN (item = 'tenda'::item_gradil_tenda) THEN ((quantidade * COALESCE(largura, (0)::numeric)) * COALESCE(comprimento, (0)::numeric)) ELSE NULL::numeric END` |
| `lonas_m2` | numeric(12,2) |  | calculada: ` CASE WHEN (item = 'fechamento_lona'::item_gradil_tenda) THEN ((quantidade * COALESCE(largura, (0)::numeric)) * 2.70) ELSE NULL::numeric END` |
| `gradil_ml` | numeric(12,2) |  | calculada: ` CASE WHEN (item = 'gradil'::item_gradil_tenda) THEN (quantidade * (2)::numeric) ELSE NULL::numeric END` |
| `valor_unitario` | numeric(12,2) | sim | padrão `0` |
| `valor_total` | numeric(14,2) |  | calculada: ` CASE item WHEN 'fechamento_lona'::item_gradil_tenda THEN (((quantidade * COALESCE(largura, (0)::numeric)) * 2.70) * valor_unitario) WHEN 'gradil'::item_gradil_tenda THEN ((quantidade * (2)::numeric) * valor_unitario) ELSE (quantidade * valor_unitario) END` |
| `ordem` | integer | sim | padrão `0` |
| `valor_manual` | numeric(14,2) |  |  |
| `valor_final` | numeric(14,2) |  | calculada: `COALESCE(valor_manual, CASE item WHEN 'fechamento_lona'::item_gradil_tenda THEN (((quantidade * COALESCE(largura, (0)::numeric)) * 2.70) * valor_unitario) WHEN 'gradil'::item_gradil_tenda THEN ((quantidade * (2)::numeric) * valor_unitario) ELSE (quantidade * valor_unitario) END)` |

Regras:
- `mem_gradil_tenda_pkey`: `PRIMARY KEY (id)`
- `mem_gradil_tenda_planilha_item_id_evento_id_tipo_memoria_fkey`: `FOREIGN KEY (planilha_item_id, evento_id, tipo_memoria) REFERENCES planilha_itens(id, evento_id, tipo_memoria) ON DELETE CASCADE`
- `mem_gradil_tenda_setor_id_evento_id_fkey`: `FOREIGN KEY (setor_id, evento_id) REFERENCES setores(id, evento_id) ON DELETE SET NULL (setor_id)`
- `mem_gradil_tenda_altura_check`: `CHECK ((altura >= (0)::numeric))`
- `mem_gradil_tenda_check`: `CHECK (((valor_manual IS NULL) OR ((valor_manual >= (0)::numeric) AND (item = 'fechamento_lona'::item_gradil_tenda))))`
- `mem_gradil_tenda_comprimento_check`: `CHECK ((comprimento >= (0)::numeric))`
- `mem_gradil_tenda_largura_check`: `CHECK ((largura >= (0)::numeric))`
- `mem_gradil_tenda_quantidade_check`: `CHECK ((quantidade >= (0)::numeric))`
- `mem_gradil_tenda_tipo_memoria_check`: `CHECK ((tipo_memoria = 'gradil_tenda'::tipo_memoria))`

Índices:
- `CREATE INDEX mem_gradil_tenda_planilha_item_id_idx USING btree (planilha_item_id)`

Gatilhos:
- `trg_alteracao_mem_gradil_tenda AFTER INSERT OR DELETE OR UPDATE ON public.mem_gradil_tenda FOR EACH ROW EXECUTE FUNCTION fn_memoria_alteracao()`
- `trg_hist_mem_gradil_tenda AFTER INSERT OR DELETE OR UPDATE ON public.mem_gradil_tenda FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_trava_aprovado BEFORE INSERT OR DELETE OR UPDATE ON public.mem_gradil_tenda FOR EACH ROW EXECUTE FUNCTION fn_memoria_trava_aprovado()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`
- **apagar** `apagar` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_sou_admin() AS fn_sou_admin))`
- **ler** `ler` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`
- **alterar** `alterar` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))` · ao gravar: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`

## mem_mesas_cadeiras

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `planilha_item_id` | bigint | sim |  |
| `tipo_memoria` | tipo_memoria | sim | padrão `'mesas_cadeiras'::tipo_memoria` |
| `setor_id` | bigint |  |  |
| `local` | text |  |  |
| `descricao` | text |  |  |
| `mesas` | integer | sim | padrão `0` |
| `cadeiras` | integer | sim | padrão `0` |
| `tipo` | material_mesa |  |  |
| `ordem` | integer | sim | padrão `0` |

Regras:
- `mem_mesas_cadeiras_pkey`: `PRIMARY KEY (id)`
- `mem_mesas_cadeiras_planilha_item_id_evento_id_tipo_memoria_fkey`: `FOREIGN KEY (planilha_item_id, evento_id, tipo_memoria) REFERENCES planilha_itens(id, evento_id, tipo_memoria) ON DELETE CASCADE`
- `mem_mesas_cadeiras_setor_id_evento_id_fkey`: `FOREIGN KEY (setor_id, evento_id) REFERENCES setores(id, evento_id) ON DELETE SET NULL (setor_id)`
- `mem_mesas_cadeiras_cadeiras_check`: `CHECK ((cadeiras >= 0))`
- `mem_mesas_cadeiras_mesas_check`: `CHECK ((mesas >= 0))`
- `mem_mesas_cadeiras_tipo_memoria_check`: `CHECK ((tipo_memoria = 'mesas_cadeiras'::tipo_memoria))`

Índices:
- `CREATE INDEX mem_mesas_cadeiras_planilha_item_id_idx USING btree (planilha_item_id)`

Gatilhos:
- `trg_alteracao_mem_mesas_cadeiras AFTER INSERT OR DELETE OR UPDATE ON public.mem_mesas_cadeiras FOR EACH ROW EXECUTE FUNCTION fn_memoria_alteracao()`
- `trg_hist_mem_mesas_cadeiras AFTER INSERT OR DELETE OR UPDATE ON public.mem_mesas_cadeiras FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_trava_aprovado BEFORE INSERT OR DELETE OR UPDATE ON public.mem_mesas_cadeiras FOR EACH ROW EXECUTE FUNCTION fn_memoria_trava_aprovado()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `fn_acesso_evento(evento_id)`
- **apagar** `apagar` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_sou_admin() AS fn_sou_admin))`
- **ler** `ler` · linha: `fn_acesso_evento(evento_id)`
- **alterar** `alterar` · linha: `fn_acesso_evento(evento_id)` · ao gravar: `fn_acesso_evento(evento_id)`

## mem_mobilia

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `planilha_item_id` | bigint | sim |  |
| `tipo_memoria` | tipo_memoria | sim | padrão `'mobilia'::tipo_memoria` |
| `setor_id` | bigint |  |  |
| `local` | text |  |  |
| `item` | text | sim |  |
| `quantidade` | integer | sim | padrão `0` |
| `fornecedor_id` | bigint |  |  |
| `ordem` | integer | sim | padrão `0` |

Regras:
- `mem_mobilia_pkey`: `PRIMARY KEY (id)`
- `mem_mobilia_fornecedor_id_fkey`: `FOREIGN KEY (fornecedor_id) REFERENCES fornecedores(id)`
- `mem_mobilia_planilha_item_id_evento_id_tipo_memoria_fkey`: `FOREIGN KEY (planilha_item_id, evento_id, tipo_memoria) REFERENCES planilha_itens(id, evento_id, tipo_memoria) ON DELETE CASCADE`
- `mem_mobilia_setor_id_evento_id_fkey`: `FOREIGN KEY (setor_id, evento_id) REFERENCES setores(id, evento_id) ON DELETE SET NULL (setor_id)`
- `mem_mobilia_quantidade_check`: `CHECK ((quantidade >= 0))`
- `mem_mobilia_tipo_memoria_check`: `CHECK ((tipo_memoria = 'mobilia'::tipo_memoria))`

Índices:
- `CREATE INDEX mem_mobilia_planilha_item_id_idx USING btree (planilha_item_id)`

Gatilhos:
- `trg_alteracao_mem_mobilia AFTER INSERT OR DELETE OR UPDATE ON public.mem_mobilia FOR EACH ROW EXECUTE FUNCTION fn_memoria_alteracao()`
- `trg_hist_mem_mobilia AFTER INSERT OR DELETE OR UPDATE ON public.mem_mobilia FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_trava_aprovado BEFORE INSERT OR DELETE OR UPDATE ON public.mem_mobilia FOR EACH ROW EXECUTE FUNCTION fn_memoria_trava_aprovado()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `fn_acesso_evento(evento_id)`
- **apagar** `apagar` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_sou_admin() AS fn_sou_admin))`
- **ler** `ler` · linha: `fn_acesso_evento(evento_id)`
- **alterar** `alterar` · linha: `fn_acesso_evento(evento_id)` · ao gravar: `fn_acesso_evento(evento_id)`

## mem_painel_led

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `planilha_item_id` | bigint | sim |  |
| `tipo_memoria` | tipo_memoria | sim | padrão `'painel_led'::tipo_memoria` |
| `setor_id` | bigint |  |  |
| `local` | text |  |  |
| `descricao` | text |  |  |
| `largura` | numeric(10,2) |  |  |
| `altura` | numeric(10,2) |  |  |
| `metros_totais` | numeric(12,2) |  | calculada: `(COALESCE(largura, (0)::numeric) * COALESCE(altura, (0)::numeric))` |
| `ordem` | integer | sim | padrão `0` |

Regras:
- `mem_painel_led_pkey`: `PRIMARY KEY (id)`
- `mem_painel_led_planilha_item_id_evento_id_tipo_memoria_fkey`: `FOREIGN KEY (planilha_item_id, evento_id, tipo_memoria) REFERENCES planilha_itens(id, evento_id, tipo_memoria) ON DELETE CASCADE`
- `mem_painel_led_setor_id_evento_id_fkey`: `FOREIGN KEY (setor_id, evento_id) REFERENCES setores(id, evento_id) ON DELETE SET NULL (setor_id)`
- `mem_painel_led_altura_check`: `CHECK ((altura >= (0)::numeric))`
- `mem_painel_led_largura_check`: `CHECK ((largura >= (0)::numeric))`
- `mem_painel_led_tipo_memoria_check`: `CHECK ((tipo_memoria = 'painel_led'::tipo_memoria))`

Índices:
- `CREATE INDEX mem_painel_led_planilha_item_id_idx USING btree (planilha_item_id)`

Gatilhos:
- `trg_alteracao_mem_painel_led AFTER INSERT OR DELETE OR UPDATE ON public.mem_painel_led FOR EACH ROW EXECUTE FUNCTION fn_memoria_alteracao()`
- `trg_hist_mem_painel_led AFTER INSERT OR DELETE OR UPDATE ON public.mem_painel_led FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_trava_aprovado BEFORE INSERT OR DELETE OR UPDATE ON public.mem_painel_led FOR EACH ROW EXECUTE FUNCTION fn_memoria_trava_aprovado()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `fn_acesso_evento(evento_id)`
- **apagar** `apagar` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_sou_admin() AS fn_sou_admin))`
- **ler** `ler` · linha: `fn_acesso_evento(evento_id)`
- **alterar** `alterar` · linha: `fn_acesso_evento(evento_id)` · ao gravar: `fn_acesso_evento(evento_id)`

## mem_piso_fechamento

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `planilha_item_id` | bigint | sim |  |
| `tipo_memoria` | tipo_memoria | sim | padrão `'piso_fechamento'::tipo_memoria` |
| `setor_id` | bigint |  |  |
| `item` | item_piso | sim |  |
| `posicionamento` | text |  |  |
| `altura` | numeric(10,2) |  |  |
| `quantidade` | numeric | sim | padrão `1` |
| `largura` | numeric(10,2) |  |  |
| `comprimento` | numeric(10,2) |  |  |
| `area_m2` | numeric(12,2) |  |  |
| `metragem_linear` | numeric(12,2) |  |  |
| `valor_unitario` | numeric(12,2) | sim | padrão `0` |
| `valor` | numeric(14,2) |  | calculada: ` CASE WHEN (item = 'fechamento'::item_piso) THEN (valor_unitario * COALESCE(metragem_linear, (0)::numeric)) ELSE (valor_unitario * COALESCE(area_m2, (0)::numeric)) END` |
| `ordem` | integer | sim | padrão `0` |

Regras:
- `mem_piso_fechamento_pkey`: `PRIMARY KEY (id)`
- `mem_piso_fechamento_planilha_item_id_evento_id_tipo_memori_fkey`: `FOREIGN KEY (planilha_item_id, evento_id, tipo_memoria) REFERENCES planilha_itens(id, evento_id, tipo_memoria) ON DELETE CASCADE`
- `mem_piso_fechamento_setor_id_evento_id_fkey`: `FOREIGN KEY (setor_id, evento_id) REFERENCES setores(id, evento_id) ON DELETE SET NULL (setor_id)`
- `mem_piso_fechamento_altura_check`: `CHECK ((altura >= (0)::numeric))`
- `mem_piso_fechamento_area_m2_check`: `CHECK ((area_m2 >= (0)::numeric))`
- `mem_piso_fechamento_check`: `CHECK (((item <> 'fechamento'::item_piso) OR (area_m2 IS NULL)))`
- `mem_piso_fechamento_check1`: `CHECK (((item = 'fechamento'::item_piso) OR (metragem_linear IS NULL)))`
- `mem_piso_fechamento_comprimento_check`: `CHECK ((comprimento >= (0)::numeric))`
- `mem_piso_fechamento_largura_check`: `CHECK ((largura >= (0)::numeric))`
- `mem_piso_fechamento_metragem_linear_check`: `CHECK ((metragem_linear >= (0)::numeric))`
- `mem_piso_fechamento_quantidade_check`: `CHECK ((quantidade >= (0)::numeric))`
- `mem_piso_fechamento_tipo_memoria_check`: `CHECK ((tipo_memoria = 'piso_fechamento'::tipo_memoria))`

Índices:
- `CREATE INDEX mem_piso_fechamento_planilha_item_id_idx USING btree (planilha_item_id)`

Gatilhos:
- `trg_alteracao_mem_piso_fechamento AFTER INSERT OR DELETE OR UPDATE ON public.mem_piso_fechamento FOR EACH ROW EXECUTE FUNCTION fn_memoria_alteracao()`
- `trg_hist_mem_piso_fechamento AFTER INSERT OR DELETE OR UPDATE ON public.mem_piso_fechamento FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_trava_aprovado BEFORE INSERT OR DELETE OR UPDATE ON public.mem_piso_fechamento FOR EACH ROW EXECUTE FUNCTION fn_memoria_trava_aprovado()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`
- **apagar** `apagar` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_sou_admin() AS fn_sou_admin))`
- **ler** `ler` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`
- **alterar** `alterar` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))` · ao gravar: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`

## modelo_modulos

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `modelo_id` | bigint | sim |  |
| `modulo` | text | sim |  |

Regras:
- `modelo_modulos_pkey`: `PRIMARY KEY (modelo_id, modulo)`
- `modelo_modulos_modelo_id_fkey`: `FOREIGN KEY (modelo_id) REFERENCES modelos_evento(id) ON DELETE CASCADE`
- `modelo_modulos_modulo_fkey`: `FOREIGN KEY (modulo) REFERENCES modulos(codigo)`

Gatilhos:
- `trg_hist_modelo_modulos AFTER INSERT OR DELETE OR UPDATE ON public.modelo_modulos FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **tudo** `mudar` · linha: `(( SELECT fn_sou_admin() AS fn_sou_admin) AND (EXISTS ( SELECT 1 FROM modelos_evento m WHERE ((m.id = modelo_modulos.modelo_id) AND (m.empresa_id = fn_minha_empresa())))))` · ao gravar: `(( SELECT fn_sou_admin() AS fn_sou_admin) AND (EXISTS ( SELECT 1 FROM modelos_evento m WHERE ((m.id = modelo_modulos.modelo_id) AND (m.empresa_id = fn_minha_empresa())))))`
- **ler** `ler` · linha: `(EXISTS ( SELECT 1 FROM modelos_evento m WHERE ((m.id = modelo_modulos.modelo_id) AND (m.empresa_id = fn_minha_empresa()))))`

## modelos_evento

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `empresa_id` | bigint | sim |  |
| `nome` | text | sim |  |

Regras:
- `modelos_evento_pkey`: `PRIMARY KEY (id)`
- `modelos_evento_empresa_id_nome_key`: `UNIQUE (empresa_id, nome)`
- `modelos_evento_empresa_id_fkey`: `FOREIGN KEY (empresa_id) REFERENCES empresas(id)`

Gatilhos:
- `trg_hist_modelos_evento AFTER INSERT OR DELETE OR UPDATE ON public.modelos_evento FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **tudo** `editar` · linha: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())` · ao gravar: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())`
- **ler** `ler` · linha: `(empresa_id = fn_minha_empresa())`

## modulos

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `codigo` | text | sim |  |
| `nome` | text | sim |  |
| `grupo` | text | sim |  |
| `pergunta` | text |  |  |
| `tipo_memoria` | tipo_memoria |  |  |
| `sempre_ativo` | boolean | sim | padrão `false` |
| `disponivel` | boolean | sim | padrão `true` |
| `ordem` | integer | sim | padrão `0` |

Regras:
- `modulos_pkey`: `PRIMARY KEY (codigo)`

Permissões (RLS):
- **ler** `ler` · linha: `(auth.uid() IS NOT NULL)`

## parametros_dimensionamento

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `empresa_id` | bigint | sim |  |
| `codigo` | text | sim |  |
| `nome` | text | sim |  |
| `pessoas_por_unidade` | numeric | sim |  |
| `unidade` | text | sim | padrão `'un'::text` |
| `ordem` | integer | sim | padrão `0` |

Regras:
- `parametros_dimensionamento_pkey`: `PRIMARY KEY (empresa_id, codigo)`
- `parametros_dimensionamento_empresa_id_fkey`: `FOREIGN KEY (empresa_id) REFERENCES empresas(id)`
- `parametros_dimensionamento_pessoas_por_unidade_check`: `CHECK ((pessoas_por_unidade > (0)::numeric))`

Gatilhos:
- `trg_hist_parametros_dimensionamento AFTER INSERT OR DELETE OR UPDATE ON public.parametros_dimensionamento FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **tudo** `editar` · linha: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())` · ao gravar: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())`
- **ler** `ler` · linha: `(empresa_id = fn_minha_empresa())`

## planilha_alteracoes

Última alteração de cada item da planilha (item ou memória). Grava só por gatilho.

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `planilha_item_id` | bigint | sim |  |
| `evento_id` | bigint | sim |  |
| `alterado_em` | timestamp with time zone | sim | padrão `now()` |
| `alterado_por` | uuid |  |  |

Regras:
- `planilha_alteracoes_pkey`: `PRIMARY KEY (planilha_item_id)`
- `planilha_alteracoes_alterado_por_fkey`: `FOREIGN KEY (alterado_por) REFERENCES usuarios(id) ON DELETE SET NULL`
- `planilha_alteracoes_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE`
- `planilha_alteracoes_planilha_item_id_fkey`: `FOREIGN KEY (planilha_item_id) REFERENCES planilha_itens(id) ON DELETE CASCADE`

Índices:
- `CREATE INDEX planilha_alteracoes_evento USING btree (evento_id, alterado_em DESC)`

Permissões (RLS):
- **ler** `ler` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_sou_admin() AS fn_sou_admin))`

## planilha_itens

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `catalogo_item_id` | bigint | sim |  |
| `tipo_memoria` | tipo_memoria | sim | padrão `'nenhuma'::tipo_memoria` |
| `descritivo` | text |  |  |
| `observacao` | text |  |  |
| `fornecedor_id` | bigint |  |  |
| `responsavel_id` | uuid |  |  |
| `unidade` | text |  |  |
| `quantidade` | numeric | sim | padrão `0` |
| `valor_unitario` | numeric(12,2) | sim | padrão `0` |
| `frequencia` | numeric | sim | padrão `1` |
| `status_producao` | status_etapa | sim | padrão `'pendente'::status_etapa` |
| `ordem` | integer | sim | padrão `0` |
| `arquivado` | boolean | sim | padrão `false` |
| `criado_em` | timestamp with time zone | sim | padrão `now()` |
| `atualizado_em` | timestamp with time zone | sim | padrão `now()` |
| `fornecedor_nome` | text |  |  |
| `situacao` | situacao_valor | sim | padrão `'sem_valor'::situacao_valor` |
| `valor_estimado` | numeric(14,2) |  |  |
| `criado_por` | uuid |  |  |
| `atracao_id` | bigint |  |  |

Regras:
- `planilha_itens_pkey`: `PRIMARY KEY (id)`
- `planilha_itens_id_evento_id_tipo_memoria_key`: `UNIQUE (id, evento_id, tipo_memoria)`
- `planilha_itens_atracao_id_fkey`: `FOREIGN KEY (atracao_id) REFERENCES atracoes(id) ON DELETE CASCADE`
- `planilha_itens_catalogo_item_id_fkey`: `FOREIGN KEY (catalogo_item_id) REFERENCES catalogo_itens(id)`
- `planilha_itens_criado_por_fkey`: `FOREIGN KEY (criado_por) REFERENCES usuarios(id)`
- `planilha_itens_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE`
- `planilha_itens_fornecedor_id_fkey`: `FOREIGN KEY (fornecedor_id) REFERENCES fornecedores(id)`
- `planilha_itens_responsavel_id_fkey`: `FOREIGN KEY (responsavel_id) REFERENCES usuarios(id)`
- `planilha_itens_frequencia_check`: `CHECK ((frequencia > (0)::numeric))`
- `planilha_itens_quantidade_check`: `CHECK ((quantidade >= (0)::numeric))`

Índices:
- `CREATE INDEX planilha_itens_atracao_idx USING btree (atracao_id) WHERE (atracao_id IS NOT NULL)`
- `CREATE INDEX planilha_itens_evento_id_idx USING btree (evento_id)`

Gatilhos:
- `trg_hist_planilha_itens AFTER INSERT OR DELETE OR UPDATE ON public.planilha_itens FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_permissao_item BEFORE UPDATE ON public.planilha_itens FOR EACH ROW EXECUTE FUNCTION fn_permissao_item()`
- `trg_planilha_alteracao AFTER INSERT OR UPDATE ON public.planilha_itens FOR EACH ROW EXECUTE FUNCTION fn_planilha_alteracao()`
- `trg_planilha_criado_por BEFORE INSERT OR UPDATE ON public.planilha_itens FOR EACH ROW EXECUTE FUNCTION fn_planilha_criado_por()`
- `trg_planilha_fornecedor BEFORE INSERT OR UPDATE OF fornecedor_nome, fornecedor_id ON public.planilha_itens FOR EACH ROW EXECUTE FUNCTION fn_planilha_fornecedor()`
- `trg_planilha_situacao BEFORE INSERT OR DELETE OR UPDATE ON public.planilha_itens FOR EACH ROW EXECUTE FUNCTION fn_planilha_situacao()`
- `trg_planilha_tarefas AFTER INSERT OR UPDATE ON public.planilha_itens FOR EACH ROW EXECUTE FUNCTION fn_planilha_tarefas()`
- `trg_planilha_tipo_memoria BEFORE INSERT OR UPDATE OF catalogo_item_id ON public.planilha_itens FOR EACH ROW EXECUTE FUNCTION fn_planilha_tipo_memoria()`
- `trg_upd_planilha_itens BEFORE UPDATE ON public.planilha_itens FOR EACH ROW EXECUTE FUNCTION fn_set_atualizado_em()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`
- **apagar** `apagar` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_sou_admin() AS fn_sou_admin))`
- **ler** `ler` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`
- **alterar** `alterar` · linha: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))` · ao gravar: `(fn_acesso_evento(evento_id) AND ( SELECT fn_ve_valores() AS fn_ve_valores))`

## pontos_atencao

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `planilha_item_id` | bigint |  |  |
| `mensagem` | text | sim |  |
| `prioridade` | integer | sim | padrão `50` |
| `status` | status_ponto | sim | padrão `'aberto'::status_ponto` |
| `edicoes` | jsonb | sim | padrão `'[]'::jsonb` |
| `criado_por` | uuid |  |  |
| `criado_em` | timestamp with time zone | sim | padrão `now()` |
| `atualizado_em` | timestamp with time zone | sim | padrão `now()` |
| `resolvido_por` | uuid |  |  |
| `resolvido_em` | timestamp with time zone |  |  |

Regras:
- `pontos_atencao_pkey`: `PRIMARY KEY (id)`
- `pontos_atencao_criado_por_fkey`: `FOREIGN KEY (criado_por) REFERENCES usuarios(id)`
- `pontos_atencao_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE`
- `pontos_atencao_planilha_item_id_fkey`: `FOREIGN KEY (planilha_item_id) REFERENCES planilha_itens(id) ON DELETE CASCADE`
- `pontos_atencao_resolvido_por_fkey`: `FOREIGN KEY (resolvido_por) REFERENCES usuarios(id)`
- `pontos_atencao_mensagem_check`: `CHECK ((length(btrim(mensagem)) > 0))`
- `pontos_atencao_prioridade_check`: `CHECK (((prioridade >= 0) AND (prioridade <= 100)))`

Índices:
- `CREATE INDEX pontos_atencao_evento USING btree (evento_id, status)`
- `CREATE INDEX pontos_atencao_item USING btree (planilha_item_id)`

Gatilhos:
- `trg_hist_pontos_atencao AFTER INSERT OR DELETE OR UPDATE ON public.pontos_atencao FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_ponto_atencao BEFORE INSERT OR UPDATE ON public.pontos_atencao FOR EACH ROW EXECUTE FUNCTION fn_ponto_atencao()`

Permissões (RLS):
- **criar** `criar` · ao gravar: `fn_acesso_evento(evento_id)`
- **apagar** `apagar` · linha: `(fn_acesso_evento(evento_id) AND fn_sou_admin())`
- **ler** `ler` · linha: `fn_acesso_evento(evento_id)`
- **alterar** `editar` · linha: `fn_acesso_evento(evento_id)` · ao gravar: `fn_acesso_evento(evento_id)`

## pontos_atencao_comentarios

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `ponto_id` | bigint | sim |  |
| `evento_id` | bigint | sim |  |
| `usuario_id` | uuid |  |  |
| `texto` | text | sim |  |
| `criado_em` | timestamp with time zone | sim | padrão `now()` |

Regras:
- `pontos_atencao_comentarios_pkey`: `PRIMARY KEY (id)`
- `pontos_atencao_comentarios_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE`
- `pontos_atencao_comentarios_ponto_id_fkey`: `FOREIGN KEY (ponto_id) REFERENCES pontos_atencao(id) ON DELETE CASCADE`
- `pontos_atencao_comentarios_usuario_id_fkey`: `FOREIGN KEY (usuario_id) REFERENCES usuarios(id)`
- `pontos_atencao_comentarios_texto_check`: `CHECK ((length(btrim(texto)) > 0))`

Índices:
- `CREATE INDEX pontos_atencao_comentarios_ponto USING btree (ponto_id)`

Gatilhos:
- `trg_hist_pontos_atencao_comentarios AFTER INSERT OR DELETE OR UPDATE ON public.pontos_atencao_comentarios FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_ponto_comentario BEFORE INSERT OR UPDATE ON public.pontos_atencao_comentarios FOR EACH ROW EXECUTE FUNCTION fn_ponto_comentario()`

Permissões (RLS):
- **criar** `criar` · ao gravar: `fn_acesso_evento(evento_id)`
- **apagar** `apagar` · linha: `(fn_acesso_evento(evento_id) AND ((usuario_id = auth.uid()) OR fn_sou_admin()))`
- **ler** `ler` · linha: `fn_acesso_evento(evento_id)`
- **alterar** `editar` · linha: `(fn_acesso_evento(evento_id) AND (usuario_id = auth.uid()))` · ao gravar: `fn_acesso_evento(evento_id)`

## roomlist

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `hospedagem_id` | bigint | sim |  |
| `hospede` | text | sim |  |
| `funcao` | text |  |  |
| `tipo_quarto` | text |  |  |
| `numero_quarto` | text |  |  |

Regras:
- `roomlist_pkey`: `PRIMARY KEY (id)`
- `roomlist_hospedagem_id_fkey`: `FOREIGN KEY (hospedagem_id) REFERENCES hospedagens(id) ON DELETE CASCADE`
- `roomlist_tipo_quarto_check`: `CHECK ((tipo_quarto = ANY (ARRAY['single'::text, 'duplo'::text, 'triplo'::text, 'quadruplo'::text])))`

Gatilhos:
- `trg_hist_roomlist AFTER INSERT OR DELETE OR UPDATE ON public.roomlist FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `(EXISTS ( SELECT 1 FROM (hospedagens h JOIN atracoes a ON ((a.id = h.atracao_id))) WHERE ((h.id = roomlist.hospedagem_id) AND fn_acesso_evento(a.evento_id))))`
- **apagar** `apagar` · linha: `(( SELECT fn_sou_admin() AS fn_sou_admin) AND (EXISTS ( SELECT 1 FROM (hospedagens h JOIN atracoes a ON ((a.id = h.atracao_id))) WHERE ((h.id = roomlist.hospedagem_id) AND fn_acesso_evento(a.evento_id)))))`
- **ler** `ler` · linha: `(EXISTS ( SELECT 1 FROM (hospedagens h JOIN atracoes a ON ((a.id = h.atracao_id))) WHERE ((h.id = roomlist.hospedagem_id) AND fn_acesso_evento(a.evento_id))))`
- **alterar** `alterar` · linha: `(EXISTS ( SELECT 1 FROM (hospedagens h JOIN atracoes a ON ((a.id = h.atracao_id))) WHERE ((h.id = roomlist.hospedagem_id) AND fn_acesso_evento(a.evento_id))))` · ao gravar: `(EXISTS ( SELECT 1 FROM (hospedagens h JOIN atracoes a ON ((a.id = h.atracao_id))) WHERE ((h.id = roomlist.hospedagem_id) AND fn_acesso_evento(a.evento_id))))`

## setores

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `evento_id` | bigint | sim |  |
| `nome` | text | sim |  |
| `ordem` | integer | sim | padrão `0` |

Regras:
- `setores_pkey`: `PRIMARY KEY (id)`
- `setores_evento_id_nome_key`: `UNIQUE (evento_id, nome)`
- `setores_id_evento_id_key`: `UNIQUE (id, evento_id)`
- `setores_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE`

Índices:
- `CREATE INDEX setores_evento_id_ordem_idx USING btree (evento_id, ordem)`

Gatilhos:
- `trg_hist_setores AFTER INSERT OR DELETE OR UPDATE ON public.setores FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `fn_acesso_evento(evento_id)`
- **apagar** `apagar` · linha: `(( SELECT fn_sou_admin() AS fn_sou_admin) AND fn_acesso_evento(evento_id))`
- **ler** `ler` · linha: `fn_acesso_evento(evento_id)`
- **alterar** `alterar` · linha: `fn_acesso_evento(evento_id)` · ao gravar: `fn_acesso_evento(evento_id)`

## tarefas

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `empresa_id` | bigint | sim |  |
| `evento_id` | bigint |  |  |
| `planilha_item_id` | bigint |  |  |
| `ponto_id` | bigint |  |  |
| `tipo` | tipo_tarefa | sim | padrão `'manual'::tipo_tarefa` |
| `titulo` | text |  |  |
| `descricao` | text |  |  |
| `responsavel_id` | uuid |  |  |
| `prazo` | date | sim | padrão `(fn_hoje() + 3)` |
| `status` | status_tarefa | sim | padrão `'aberta'::status_tarefa` |
| `criado_por` | uuid |  |  |
| `criado_em` | timestamp with time zone | sim | padrão `now()` |
| `atualizado_em` | timestamp with time zone | sim | padrão `now()` |
| `concluida_por` | uuid |  |  |
| `concluida_em` | timestamp with time zone |  |  |
| `frete_fase` | text |  | Só na tarefa de frete: em que fase ela está (criar a lista ou fazer o frete) |
| `cronograma_linha_id` | bigint |  |  |
| `mao_obra_data` | date |  | Só na tarefa diária da Mão de obra: o dia cuja quantidade precisa ser definida |

Regras:
- `tarefas_pkey`: `PRIMARY KEY (id)`
- `tarefas_concluida_por_fkey`: `FOREIGN KEY (concluida_por) REFERENCES usuarios(id)`
- `tarefas_criado_por_fkey`: `FOREIGN KEY (criado_por) REFERENCES usuarios(id)`
- `tarefas_cronograma_linha_id_fkey`: `FOREIGN KEY (cronograma_linha_id) REFERENCES cronograma_linhas(id) ON DELETE SET NULL`
- `tarefas_empresa_id_fkey`: `FOREIGN KEY (empresa_id) REFERENCES empresas(id)`
- `tarefas_evento_id_fkey`: `FOREIGN KEY (evento_id) REFERENCES eventos(id) ON DELETE CASCADE`
- `tarefas_planilha_item_id_fkey`: `FOREIGN KEY (planilha_item_id) REFERENCES planilha_itens(id) ON DELETE CASCADE`
- `tarefas_ponto_id_fkey`: `FOREIGN KEY (ponto_id) REFERENCES pontos_atencao(id) ON DELETE SET NULL`
- `tarefas_responsavel_id_fkey`: `FOREIGN KEY (responsavel_id) REFERENCES usuarios(id)`
- `tarefas_check`: `CHECK (((tipo <> 'manual'::tipo_tarefa) OR (length(btrim(COALESCE(titulo, ''::text))) > 0)))`
- `tarefas_check1`: `CHECK (((tipo = 'manual'::tipo_tarefa) OR ((evento_id IS NOT NULL) AND ((tipo = 'frete'::tipo_tarefa) OR (planilha_item_id IS NOT NULL)))))`
- `tarefas_frete_fase_check`: `CHECK ((frete_fase = ANY (ARRAY['criar'::text, 'fazer'::text])))`

Índices:
- `CREATE UNIQUE INDEX tarefas_atividade_aberta_un USING btree (cronograma_linha_id) WHERE ((status = 'aberta'::status_tarefa) AND (cronograma_linha_id IS NOT NULL))`
- `CREATE INDEX tarefas_cronograma_linha_idx USING btree (cronograma_linha_id) WHERE (cronograma_linha_id IS NOT NULL)`
- `CREATE INDEX tarefas_evento USING btree (evento_id, status)`
- `CREATE INDEX tarefas_item USING btree (planilha_item_id)`
- `CREATE INDEX tarefas_mao_obra USING btree (evento_id, mao_obra_data) WHERE (mao_obra_data IS NOT NULL)`
- `CREATE INDEX tarefas_responsavel USING btree (responsavel_id, status, prazo)`
- `CREATE UNIQUE INDEX tarefas_uma_automatica_aberta USING btree (planilha_item_id) WHERE ((tipo <> 'manual'::tipo_tarefa) AND (status = 'aberta'::status_tarefa))`

Gatilhos:
- `trg_hist_tarefas AFTER INSERT OR DELETE OR UPDATE ON public.tarefas FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_permissao_tarefa BEFORE UPDATE ON public.tarefas FOR EACH ROW EXECUTE FUNCTION fn_permissao_tarefa()`
- `trg_tarefa BEFORE INSERT OR DELETE OR UPDATE ON public.tarefas FOR EACH ROW EXECUTE FUNCTION fn_tarefa()`
- `trg_tarefa_registra AFTER INSERT OR UPDATE ON public.tarefas FOR EACH ROW EXECUTE FUNCTION fn_tarefa_registra()`

Permissões (RLS):
- **criar** `criar` · ao gravar: `((tipo = 'manual'::tipo_tarefa) AND ( SELECT fn_ve_valores() AS fn_ve_valores) AND fn_acesso_tarefa(evento_id, empresa_id, auth.uid(), responsavel_id))`
- **apagar** `apagar` · linha: `((tipo = 'manual'::tipo_tarefa) AND ( SELECT fn_sou_admin() AS fn_sou_admin) AND fn_acesso_tarefa(evento_id, empresa_id, criado_por, responsavel_id))`
- **ler** `ler` · linha: `fn_acesso_tarefa(evento_id, empresa_id, criado_por, responsavel_id)`
- **alterar** `editar` · linha: `fn_acesso_tarefa(evento_id, empresa_id, criado_por, responsavel_id)` · ao gravar: `fn_acesso_tarefa(evento_id, empresa_id, criado_por, responsavel_id)`

## tarefas_atividade

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `tarefa_id` | bigint | sim |  |
| `usuario_id` | uuid |  |  |
| `sistema` | boolean | sim | padrão `false` |
| `texto` | text | sim |  |
| `criado_em` | timestamp with time zone | sim | padrão `now()` |

Regras:
- `tarefas_atividade_pkey`: `PRIMARY KEY (id)`
- `tarefas_atividade_tarefa_id_fkey`: `FOREIGN KEY (tarefa_id) REFERENCES tarefas(id) ON DELETE CASCADE`
- `tarefas_atividade_usuario_id_fkey`: `FOREIGN KEY (usuario_id) REFERENCES usuarios(id)`
- `tarefas_atividade_texto_check`: `CHECK ((length(btrim(texto)) > 0))`

Índices:
- `CREATE INDEX tarefas_atividade_tarefa USING btree (tarefa_id, criado_em)`

Gatilhos:
- `trg_tarefa_atividade BEFORE INSERT OR DELETE OR UPDATE ON public.tarefas_atividade FOR EACH ROW EXECUTE FUNCTION fn_tarefa_atividade()`

Permissões (RLS):
- **criar** `criar` · ao gravar: `((NOT sistema) AND (EXISTS ( SELECT 1 FROM tarefas t WHERE (t.id = tarefas_atividade.tarefa_id))))`
- **apagar** `apagar` · linha: `((NOT sistema) AND ((usuario_id = auth.uid()) OR fn_sou_admin()))`
- **ler** `ler` · linha: `((EXISTS ( SELECT 1 FROM tarefas t WHERE (t.id = tarefas_atividade.tarefa_id))) AND (( SELECT fn_ve_valores() AS fn_ve_valores) OR (NOT sistema) OR (texto !~~ '%valor%'::text)))`
- **alterar** `editar` · linha: `((usuario_id = auth.uid()) AND (NOT sistema))` · ao gravar: `(usuario_id = auth.uid())`

## tipos_documento

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `empresa_id` | bigint | sim |  |
| `nome` | text | sim |  |
| `padrao` | boolean | sim | padrão `true` |

Regras:
- `tipos_documento_pkey`: `PRIMARY KEY (id)`
- `tipos_documento_empresa_id_nome_key`: `UNIQUE (empresa_id, nome)`
- `tipos_documento_empresa_id_fkey`: `FOREIGN KEY (empresa_id) REFERENCES empresas(id)`

Gatilhos:
- `trg_hist_tipos_documento AFTER INSERT OR DELETE OR UPDATE ON public.tipos_documento FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **tudo** `editar` · linha: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())` · ao gravar: `((empresa_id = fn_minha_empresa()) AND fn_sou_admin())`
- **ler** `ler` · linha: `(empresa_id = fn_minha_empresa())`

## transportes

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | bigint | sim | numeração automática |
| `atracao_id` | bigint | sim |  |
| `veiculo` | tipo_veiculo | sim |  |
| `trecho` | trecho_transporte | sim |  |
| `origem` | text |  |  |
| `destino` | text |  |  |
| `saida_em` | timestamp with time zone |  |  |
| `chegada_em` | timestamp with time zone |  |  |
| `passageiros` | integer |  |  |
| `fornecedor_id` | bigint |  |  |
| `motorista` | text |  |  |
| `voo_localizador` | text |  |  |

Regras:
- `transportes_pkey`: `PRIMARY KEY (id)`
- `transportes_atracao_id_fkey`: `FOREIGN KEY (atracao_id) REFERENCES atracoes(id) ON DELETE CASCADE`
- `transportes_fornecedor_id_fkey`: `FOREIGN KEY (fornecedor_id) REFERENCES fornecedores(id)`
- `transportes_passageiros_check`: `CHECK ((passageiros >= 0))`

Gatilhos:
- `trg_hist_transportes AFTER INSERT OR DELETE OR UPDATE ON public.transportes FOR EACH ROW EXECUTE FUNCTION fn_historico()`

Permissões (RLS):
- **criar** `incluir` · ao gravar: `(EXISTS ( SELECT 1 FROM atracoes a WHERE ((a.id = transportes.atracao_id) AND fn_acesso_evento(a.evento_id))))`
- **apagar** `apagar` · linha: `(( SELECT fn_sou_admin() AS fn_sou_admin) AND (EXISTS ( SELECT 1 FROM atracoes a WHERE ((a.id = transportes.atracao_id) AND fn_acesso_evento(a.evento_id)))))`
- **ler** `ler` · linha: `(EXISTS ( SELECT 1 FROM atracoes a WHERE ((a.id = transportes.atracao_id) AND fn_acesso_evento(a.evento_id))))`
- **alterar** `alterar` · linha: `(EXISTS ( SELECT 1 FROM atracoes a WHERE ((a.id = transportes.atracao_id) AND fn_acesso_evento(a.evento_id))))` · ao gravar: `(EXISTS ( SELECT 1 FROM atracoes a WHERE ((a.id = transportes.atracao_id) AND fn_acesso_evento(a.evento_id))))`

## usuario_acessos

Último acesso de cada usuário. Só o planejamento lê; grava só por fn_registrar_acesso().

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `usuario_id` | uuid | sim |  |
| `ultimo_acesso` | timestamp with time zone | sim | padrão `now()` |
| `acessos` | integer | sim | padrão `1` |

Regras:
- `usuario_acessos_pkey`: `PRIMARY KEY (usuario_id)`
- `usuario_acessos_usuario_id_fkey`: `FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE`

Permissões (RLS):
- **ler** `ler` · linha: `(fn_sou_planejamento() AND (EXISTS ( SELECT 1 FROM usuarios u WHERE ((u.id = usuario_acessos.usuario_id) AND (u.empresa_id = fn_minha_empresa())))))`

## usuario_integracoes

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `usuario_id` | uuid | sim |  |
| `provedor` | text | sim |  |
| `usuario_externo` | text |  |  |
| `workspace_externo` | text |  |  |
| `vault_secret_id` | uuid |  |  |
| `conectado_em` | timestamp with time zone | sim | padrão `now()` |

Regras:
- `usuario_integracoes_pkey`: `PRIMARY KEY (usuario_id, provedor)`
- `usuario_integracoes_usuario_id_fkey`: `FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE`
- `usuario_integracoes_provedor_check`: `CHECK ((provedor = 'asana'::text))`

Permissões (RLS):
- **tudo** `proprio` · linha: `(usuario_id = auth.uid())` · ao gravar: `(usuario_id = auth.uid())`

## usuarios

| Coluna | Tipo | Obrigatória | Observação |
|---|---|---|---|
| `id` | uuid | sim |  |
| `empresa_id` | bigint | sim |  |
| `nome` | text | sim |  |
| `email` | text | sim |  |
| `telefone` | text |  |  |
| `papel` | papel_usuario | sim |  |
| `ativo` | boolean | sim | padrão `true` |
| `criado_em` | timestamp with time zone | sim | padrão `now()` |
| `atualizado_em` | timestamp with time zone | sim | padrão `now()` |

Regras:
- `usuarios_pkey`: `PRIMARY KEY (id)`
- `usuarios_email_key`: `UNIQUE (email)`
- `usuarios_empresa_id_fkey`: `FOREIGN KEY (empresa_id) REFERENCES empresas(id)`
- `usuarios_id_fkey`: `FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE`

Gatilhos:
- `trg_hist_usuarios AFTER INSERT OR DELETE OR UPDATE ON public.usuarios FOR EACH ROW EXECUTE FUNCTION fn_historico()`
- `trg_upd_usuarios BEFORE UPDATE ON public.usuarios FOR EACH ROW EXECUTE FUNCTION fn_set_atualizado_em()`

Permissões (RLS):
- **tudo** `editar` · linha: `((empresa_id = fn_minha_empresa()) AND ( SELECT fn_sou_planejamento() AS fn_sou_planejamento))` · ao gravar: `((empresa_id = fn_minha_empresa()) AND ( SELECT fn_sou_planejamento() AS fn_sou_planejamento))`
- **ler** `ler` · linha: `(empresa_id = fn_minha_empresa())`

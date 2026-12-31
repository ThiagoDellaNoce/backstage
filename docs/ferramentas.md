# Ferramentas do Claude Code

Como instalar, conferir e usar.

## Ferramentas do Claude Code

Instalação é **por computador** (não vem com o repositório). Antes de usar, confira com os comandos da coluna "Conferir"; se faltar, avise o Della.
Instaladas e testadas **no Mac do Della em 28/12/2026** (Intel, 8 GB, Ventura; sem Homebrew e sem senha de administrador: tudo em `~/.local`).

| Ferramenta | Quando usar | Instalar | Conferir |
|---|---|---|---|
| **Superpowers** | Toda tarefa de código, principalmente tela nova e bug: ideia → plano → teste → revisão → entrega | `/plugin install superpowers@claude-plugins-official` | `claude plugin list` |
| **Chrome DevTools MCP** | Abrir a tela alterada no Chrome: clicar, preencher, console, rede e captura, em 1440 px e em **390 px** | `claude mcp add chrome-devtools --scope user -- npx -y chrome-devtools-mcp@latest --isolated --no-usage-statistics --no-performance-crux` | `claude mcp list` |
| **MarkItDown** | Ler planilha, PDF, Word ou PowerPoint como texto antes de abrir o arquivo inteiro | `uv tool install --python 3.12 --no-build 'markitdown[all]'` (não use o Python 3.9 do Mac; sem o `--no-build` a instalação falha no Mac Intel) | `markitdown --version` |
| **FFmpeg + FFprobe** | Converter e conferir vídeo; o HyperFrames precisa dos dois | Mac Intel: zips de https://evermeet.cx/ffmpeg/ em `~/.local/bin` | `ffmpeg -version` e `ffprobe -version` |
| **HyperFrames** | Vídeo feito em HTML que vira MP4 (tutorial, apresentação) | `claude plugin marketplace add heygen-com/hyperframes` e `claude plugin install hyperframes@hyperframes` | `npx -y hyperframes doctor` |

- **Chrome DevTools MCP**: as duas opções `--no-…` desligam o envio de estatísticas e de endereços ao Google; não tire. No celular, use `emulate` com
  `390x844x2,mobile,touch` e confira se `window.innerWidth` continua **390** (se crescer, algo está vazando da tela).
- **MarkItDown**: `markitdown arquivo.xlsx -o saida.md`. Em planilha, `NaN` = célula vazia e `Unnamed: N` = coluna sem título; cores e células pintadas
  **não** saem (para o cronograma do MOLDE use `js/importar-ler.js`). Em PDF, junte `2>/dev/null` e confira tabelas de várias colunas, que podem embaralhar.
  Não use com arquivo de cliente as opções que mandam conteúdo para fora (Azure, descrição de imagem por IA, transcrição de áudio).
- **Graphify: testado e não adotado.** Em 5 perguntas sobre este código devolveu 12.246 caracteres, contra 9.196 da busca com `git grep`. Reavaliar se o projeto crescer
  muito. Se voltar: instalar `graphifyy[sql]` (sem o `[sql]` ele ignora todo o banco) e pôr `graphify-out/` no `.gitignore`.
- **OmniRoute: não instalar** sem aprovação do Della (manda o código para outros provedores).

### HyperFrames (vídeos)

- Comece pela skill `/hyperframes:hyperframes`. O programa roda por `npx -y hyperframes …` (Node 22.19 ou mais novo).
- **Vídeo não entra em `app/`**: essa pasta é publicada no site. Crie o projeto fora do repositório; o `init` escreve um `CLAUDE.md` próprio na pasta do vídeo.
- Ordem: `init nome` → editar o `index.html` → `lint` → `check` → `preview` (o Della vê) → `render --quality draft --workers 1` → versão final sem o `draft`.
  O Mac tem 8 GB: um render por vez, com `--workers 1`.
- Visual: cores da seção Design, fonte Inter e logos de `app/img/marca/` (nunca trocar a logo por texto).
- **Só dados de exemplo** nos vídeos, como nas capturas; nada de evento, cliente ou valor real.
- Ficam no computador: `preview`, `lint`, `check`, `render`. **Mandam conteúdo para fora, só com aprovação do Della**: `publish`, `share`, `cloud render`,
  `audio --quality best`, `snapshot --describe` e a skill `media-use` (busca de música, voz e imagem).
- Estatísticas de uso desligadas neste Mac (`npx -y hyperframes telemetry disable`); em outro computador, desligue antes de usar.

### Testes

Como funcionam e o que falta cobrir: `docs/testes.md`.

```
npm run teste:regras                       # contas e regras puras
npm run teste:telas                        # todas as telas num navegador, com dados inventados
npm run teste:banco                        # migrations e permissões num PostgreSQL 16 temporário
npm run banco:retrato                      # reescreve docs/banco/ depois de uma migration nova
npm run dev                                # app local em http://localhost:5500
```

**Trava e testes automáticos** (28/12/2026, `.claude/settings.json` + `.claude/hooks/`): valem para o Claude Code em qualquer computador; precisa de Node.
- Migration que já está no git não pode ser editada, apagada nem movida: crie outra. A nova, ainda sem commit, é livre.
- `.env` não é lido nem editado. Publicar (`deploy`, `wrangler deploy`) e `supabase db push` sempre perguntam antes.
- Mexeu em `app/js/*.js`, `telas/` ou `tests/js/`: os testes rodam sozinhos e só avisam se algo quebrar.
- Não cobre o conector do Supabase nem o que um script abrir por dentro. Teste: `tests/js/trava.test.mjs`.

Banco: `supabase/tests/` num Postgres local. Telas internas sem login real: cliente falso em `docs/pdf/fotos/` (só dados inventados vão para o git).

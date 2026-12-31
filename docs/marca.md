# Marca do Backstage

Aprovada em 30/11/2026. Canvas com todas as versões e aplicações: https://claude.ai/artifact/QwLsAQitnPyLEkC7sT3oXr (página "v3 · fita gaffer").

## Conceito

O nome inteiro é escrito com **pedaços de fita gaffer**, do jeito que a produção etiqueta case e marca palco.
Cada letra é montada com 2 a 6 tiras da mesma largura (fita 1,3), com as pontas rasgadas e coladas levemente tortas.
O **CK** sai na fita da cor de destaque: lido em voz alta, é o check do backstage.

- Mote: **Do check ao evento.**
- Ícone: dois pedaços de fita laranja formando um check (favicon, ícone do app, selo de "conferido").
- Não existe fonte da logo: as letras são desenhos. Não redigitar "BACKSTAGE" com fonte no lugar da logo.

## Versões

| Arquivo (`docs/marca/`) | Uso |
|---|---|
| `logo/backstage-logo-fundo-escuro.svg` | Principal. Fita branca + CK laranja. App, telas, palco, vídeo. |
| `logo/backstage-logo-fundo-claro.svg` | Fita preta + CK laranja. Documentos, impressos, e-mail. |
| `logo/backstage-logo-tema-verde.svg` | Fita branca + CK verde (tema Verde). |
| `logo/backstage-logo-uma-cor-branca.svg` · `-preta.svg` | Uma cor só: silk, gravação, carimbo. |
| `logo-empilhada/…` | BACK / STAGE em duas linhas: formatos quadrados, crachá. |
| `icone/backstage-icone-*.svg` | Ícone do app em roxo (padrão), escuro, verde e laranja. |
| `png/…` | PNGs para quem não abre SVG (Word, PowerPoint, WhatsApp). |

## No app

- Arquivos em `app/img/marca/`: `logo-roxo.svg`, `logo-verde.svg`, `logo-vermelho.svg`, `logo-pb.svg`, `logo-rosa.svg`, `logo-azul.svg`, `favicon.svg`, `favicon.ico`,
  `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`.
- A logo troca com o tema pela variável **`--logo`** em `css/tokens.css` (uma por tema). O CK usa a cor de destaque:
  Roxo → laranja `#f1613a` · Verde → `#1db954` · Vermelho → `#ff4d4d` · P&B → branco (letras em cinza) · Roxo light mode → fita escura e CK `#e8552d` · Timeline (rosa, fundo claro) → fita escura e CK `#f28daa` · Azul → `#2f529e`.
- Menu lateral: `.side .marca` (telas/estilos/estrutura.css) mostra a imagem; o texto "backstage" continua no HTML para leitores de tela.
- Login: o `<h1>` usa a mesma imagem (login.css).
- Todas as páginas têm `favicon.ico`, `favicon.svg` e `apple-touch-icon.png` no `<head>`. Página nova: copie essas 3 linhas.

## Cores

| Cor | Hex |
|---|---|
| Roxo (primária) | `#6B3E92` |
| Laranja (CK, destaque) | `#F1613A` |
| Fundo | `#121016` |
| Fita branca / texto | `#F3F3F3` |
| Verde (tema Verde) | `#1DB954` |
| Rosa (tema Rosa) | `#FFC5D3` |
| Azul (tema Azul) | `#2F529E` |

## Regras

1. O CK é sempre a fita da cor de destaque do tema. Em uma cor só, tudo vira a mesma cor.
2. Fita branca no fundo escuro, fita preta no fundo claro.
3. Não esticar, não girar, não redesenhar as letras com fonte.
4. Área livre em volta da logo: pelo menos a largura de uma letra.

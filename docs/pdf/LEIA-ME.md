# Scripts que geram o PDF da documentação

- `montar04.py` + `conteudo04.py`: montaram a v0.4 a partir da v0.3 (guardados como referência; a v0.3 não está mais no repositório).
- `montar05.py` + `conteudo05.py`: montam `docs/Backstage_Documentacao_v0.5.pdf` editando a v0.4 (pegue a v0.4 no git:
  `git show c74b0f7:docs/Backstage_Documentacao_v0.4.pdf > docs/Backstage_Documentacao_v0.4.pdf`).
- `montar06.py` + `conteudo06.py`: montam `docs/Backstage_Documentacao_v0.6.pdf` editando a v0.5 (pegue a v0.5 no git:
  `git show 5e5f79c:docs/Backstage_Documentacao_v0.5.pdf > docs/Backstage_Documentacao_v0.5.pdf`) (capa, sumário e rodapés novos,
  Novidades da v0.6, 7.39 tela Bugs com a captura `shots06/bugs.png`, 7.40 Vigias no Claude e o checklist do item 9). Roda no Windows e no Linux
  (acha o Chrome sozinho; ou defina `CHROME`). Rodar: `python docs/pdf/montar06.py`.
- `montar07.py` + `conteudo07.py`: montam `docs/Backstage_Documentacao_v0.7.pdf` editando a v0.6 (pegue a v0.6 no git:
  `git show <commit da v0.6>:docs/Backstage_Documentacao_v0.6.pdf > docs/Backstage_Documentacao_v0.6.pdf`; o commit está em `git log -- docs/Backstage_Documentacao_v0.6.pdf`)
  (capa, sumário e rodapés novos, Novidades da v0.7, Conferência de 19/12, 2.10, 4.10, 5.17, 6.4 e 7.41 a 7.49). As capturas ficam em `shots07/`
  e usam **dados de exemplo** (nomes trocados e valores multiplicados por um fator fixo), porque o repositório é público.
- Precisa de Python com `pymupdf` e do Google Chrome (impressão em PDF sem cabeçalho). Rodar: `python docs/pdf/montar05.py`.
- Os scripts gravam arquivos temporários (HTML/PDF intermediários) na própria pasta; não commitar.

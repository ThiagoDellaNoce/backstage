# Scripts que geram o PDF da documentação

- `montar04.py` + `conteudo04.py`: montaram a v0.4 a partir da v0.3 (guardados como referência; a v0.3 não está mais no repositório).
- `montar05.py` + `conteudo05.py`: montam `docs/Backstage_Documentacao_v0.5.pdf` editando a v0.4 (pegue a v0.4 no git:
  `git show c74b0f7:docs/Backstage_Documentacao_v0.4.pdf > docs/Backstage_Documentacao_v0.4.pdf`).
- Precisa de Python com `pymupdf` e do Google Chrome (impressão em PDF sem cabeçalho). Rodar: `python docs/pdf/montar05.py`.
- Os scripts gravam arquivos temporários (HTML/PDF intermediários) na própria pasta; não commitar.

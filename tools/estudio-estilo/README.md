# Exemplo do estilo de edição (docs/estilo-zion.md)

Scripts usados para reeditar o corte "Enquanto você desiste, o inimigo insiste" (4/12/2026) no estilo de referência. Para outro corte, troque a transcrição, as pausas (`silencedetect`) e as frases/palavras-chave em `montar.py`.

1. `tempos_palavras.py`: tempo de cada palavra lido da legenda queimada do Clyps (a palavra amarela muda quando é dita). A versão limpa (`?variant=clean`) fica 3 s adiantada.
2. `ffmpeg -i limpo.mp4 -af silencedetect=noise=-30dB:d=0.22 -f null -` para achar as pausas.
3. `montar.py`: gancho em cartão → tela cheia com as pausas encurtadas para 0,1 s (cada corte troca aberto/fechado) → final em cartão; tudo a 1,1x; legenda palavra por palavra; cor; voz em −14 LUFS com a trilha em ducking. Gera a trilha chamando `trilha.py <duração> <fim do gancho> <saída.wav>` (pad original, sem direitos de terceiros).

Fontes em `fontsdir/` (Google Fonts, instanciadas com fontTools `instantiateVariableFont`): Archivo Bold (700) como `Archivo Bold Z`, Archivo ExtraBold (800) como `Archivo XBold Z`, Playfair Display Black Italic (900) como `Playfair Accent`.

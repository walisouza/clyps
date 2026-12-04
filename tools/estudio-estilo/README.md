# Exemplo do estilo de edição (docs/estilo-zion.md)

Scripts usados para reeditar o corte "Enquanto você desiste, o inimigo insiste" (4/12/2026) no estilo de referência. Eles são um ponto de partida: para outro corte, troque os tempos das frases e das palavras-chave em `legendas.py`, o trecho do gancho e os planos fechados em `montar.sh`.

- `legendas.py`: gera `legendas.ass` (linha de contexto + palavra-chave que entra quando é falada, destaque em serifada itálica, gancho digitado palavra a palavra).
- `trilha.py`: gera `trilha.wav`, um pad original (sem direitos de terceiros) com impacto grave na virada do gancho e curva que cresce até o clímax.
- `montar.sh`: ffmpeg que monta gancho em cartão (3 s) → tela cheia alternando aberto/fechado → final em cartão, aplica a cor, as legendas e mixa voz (−14 LUFS) com a trilha em ducking.

Fontes: Sora (instâncias SemiBold 600, ExtraBold 800 e Light 300) e Playfair Display Black Italic (900), do Google Fonts, salvas como `fontsdir/` com os nomes de família `Sora Semi`, `Sora Heavy`, `Sora Lite` e `Playfair Accent` (fontTools `instantiateVariableFont`).

Os tempos das palavras saíram da legenda queimada do Clyps (`/source`, a palavra amarela muda quando é dita), com a versão limpa (`?variant=clean`) 3 s adiantada.

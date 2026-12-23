# Reel de louvor com karaokê

Gera um Reel vertical (1080x1920, 30 fps) com fundo claro desfocado, quadros de vidro fosco, a letra acendendo sílaba por sílaba e a chamada final com a logo. Roda no seu computador, não usa IA e não publica nada.

## Preparar (uma vez)

Precisa de Python 3.10+ e ffmpeg.

```bash
cd templates/louvor-karaoke
pip install -r requirements.txt
python3 gerar.py exemplo/projeto.json teste.mp4
```

## Fazer um Reel novo

1. Copie a pasta `exemplo` para `meus/nome-do-louvor`. O Git ignora a pasta `meus/`: o repositório é público, e assim fotos e vídeos das pessoas não vão para lá.
2. Coloque ali o vídeo do louvor, a foto de fundo, a logo e, se quiser, as fotos das pessoas. Ajuste os nomes no `projeto.json`.
3. Se a música mudou, refaça a letra (abaixo).
4. Confira um quadro e gere o vídeo:

```bash
python3 gerar.py meus/nome-do-louvor/projeto.json quadro.png --quadro 12
python3 gerar.py meus/nome-do-louvor/projeto.json reel.mp4
```

Com o mesmo áudio, basta trocar `fundo`. Um vídeo com outro áudio, ou com outro corte, precisa de tempos novos na letra.

## projeto.json

Os caminhos são relativos à pasta do próprio arquivo.

| Campo | O que é |
|---|---|
| `louvor` | Vídeo (ou áudio) do louvor. Só o som é usado; a imagem do vídeo não aparece |
| `inicio`, `fim` | Trecho do vídeo, em segundos. `fim: null` vai até o final |
| `fundo`, `desfoque` | Foto clara de fundo e força do desfoque (7 é leve) |
| `letra` | Arquivo com frases e tempos |
| `cantor` | `nome` e `foto` de quem canta. Sem foto, aparece a inicial. Só o primeiro nome vai para a tela |
| `participantes` | As 4 pessoas dos quadros menores (só o avatar aparece) |
| `final` | Linhas da chamada, `logo` (PNG com fundo transparente) e `duracao` mínima em segundos |

## Letra e tempos

Os tempos são sempre os do vídeo original, mesmo com `inicio` diferente de zero. Na `letra.txt`, uma linha em branco separa os blocos (até 4 linhas cada) e `|` separa as sílabas.

**Sem IA:** anote quando cada linha começa e termina. O tempo é dividido por igual entre as sílabas.

```
[12.0-16.5] se|nhor, a|qui es|tou
[16.8-20.0] em si|lên|cio, em paz
```

```bash
python3 letra.py letra.txt letra.json
```

**Com transcrição:** use um JSON do Whisper com o tempo de cada palavra (`word`, `start`, `end`) e a letra sem os tempos. O script avisa quais palavras a transcrição não reconheceu.

```bash
python3 letra.py letra.txt letra.json --palavras palavras.json
```

O Whisper dá o tempo da palavra, não o da sílaba, e erra mais em canto do que em fala. Para acertar uma nota longa, edite o `letra.json` e dê o tempo de cada sílaba: `{"texto": "si|lên|cio", "tempos": [16.8, 17.1, 18.9, 19.4]}` (início de cada sílaba e o fim da última).

Deixe cerca de 2 s entre os blocos. Com menos, um sai enquanto o outro entra.

## Substitutos a trocar

- `SUBSTITUTO-logo.png`: letras "PWJ" no lugar da logo oficial.
- `SUBSTITUTO-fundo.jpg`: imagem gerada por código, no lugar da foto.
- `SUBSTITUTO-louvor.m4a`: som sintético, no lugar do louvor. A letra de exemplo também é inventada.

A fonte é a Archivo oficial (licença OFL, em `fontes/`).

## Limites

O anel de quem canta segue o volume do som na faixa da voz. Com instrumentos altos, ele também reage a eles.

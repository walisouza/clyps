# Estilo de edição dos cortes (referência: Zion Church)

Este é o estilo padrão do Estúdio para cortes de pregação. A referência são os reels e Shorts públicos da Zion Church (Instagram @zionsaopaulo e YouTube @ZionChurch), analisados quadro a quadro em dezembro de 2026. Usamos a **linguagem** de edição deles (ritmo, tipografia, cor, trilha). **Não** usamos a marca, o logo, as artes de palco, as fontes proprietárias nem as músicas deles: a trilha é sempre original ou licenciada.

Quando o pedido do usuário disser outra coisa (ex.: "quero um dubstep"), o pedido vale mais que este guia.

## Amostra analisada

| Vídeo | Formato | O que mostrou |
|---|---|---|
| Reel "Liderar também é ter coragem de falar a verdade" (73 s) | 9:16 | Troca de câmera a cada 2–4 s; legenda em duas linhas (contexto pequeno + palavra-chave grande) |
| Reel "Jesus sabe" (45 s) | 9:16 | Gancho de 5–6 s em tela escura só com texto; palavra de destaque em serifada itálica vermelha; palavra gigante atrás do pregador |
| Short "Não seja um altar vazio" (42 s) | 9:16 | Vídeo encolhe para um cartão com cantos arredondados sobre fundo preto, com texto editorial em volta; colagem P&B; uma palavra por vez |
| Reel "Onde a sua mente está fixada?" (34 s) | 16:9 | Plano único, uma palavra por vez com fade, palco escuro |
| Reel "A gratidão transforma…" (65 s) | 4:3 | Testemunhos curtos (3–6 s por pessoa), legenda pequena ao lado do rosto |
| Reel "Em meio a tantas pessoas…" (13 s) | 9:16 | Montagem de adoração, corte a cada ~1–1,5 s, câmera lenta, cor azul-petróleo |

## 1. Gancho (0–3 s)

- Abrir com **a frase mais forte do trecho**, mesmo que ela apareça de novo depois. Nada de vinheta, logo ou título parado.
- Formato preferido: **tela quase preta (#0A0C11)** com o vídeo do pregador num **cartão** (600×1066 px num quadro 1080×1920, cantos com raio ~46 px, centralizado na parte de baixo, y≈720) e o texto **aparecendo palavra por palavra no tempo da fala**, em cima do cartão.
- Fechar o gancho com a palavra-chave em destaque (serifada itálica vermelha) e **corte seco** para o vídeo em tela cheia, com um impacto grave (sub drop) na virada.
- Duração do gancho: 2,5 a 6 s. Para cortes curtos (< 60 s), 3 s.

## 2. Ritmo e cortes

- **Velocidade (pedido do Wallie):** encurtar toda pausa maior que 0,22 s para 0,1 s (jump cut) e acelerar o corte inteiro para **1,1x** (`setpts=PTS/1.1` + `atempo=1.1`, a voz não muda de tom). No exemplo, 54 s viraram 44 s.
- Cada jump cut troca o enquadramento (aberto ↔ fechado), o que esconde o corte.

- **Troca de enquadramento a cada 2–5 s** (média ~3,5 s), sempre no início de uma frase, nunca no meio de uma palavra.
- Com câmera única (o caso do Clyps), simular multicâmera alternando **aberto** (quadro inteiro) e **fechado** (zoom de 1,35× a 1,5× no rosto/peito, rosto no terço de cima).
- Corte seco entre planos. Sem transições de efeito (wipe, glitch, flash). O único "efeito" é o cartão (encolher o vídeo para o cartão) em 1–2 momentos-chave: gancho, frase de impacto ou final.
- Se houver plateia/adoração disponível, inserir 1–2 s de plateia nos pontos altos.
- Final: fechar na frase de conclusão, de preferência em cartão, e segurar ~0,5–1 s depois da última palavra. Sem tela de "siga-nos".

## 3. Legendas

- **Duas camadas por frase**:
  - **Linha de contexto**: **Archivo Bold** (≈92 px num quadro 1080×1920), branca, frase normal.
  - **Palavra-chave**: grande, **Archivo ExtraBold** (≈172 px, reduz até 110 px se não couber em 1000 px), branca, com "pop" de 90% → 100% em 0,12 s.
  - **Destaque** (1 a cada 3–5 frases, nas palavras de peso: "não desiste", "alguém", "atalaia"): Playfair Display Black Italic (≈158 px) em vermelho-coral **#E5413B**. O Wallie aprovou os destaques assim.
- **Sincronia palavra por palavra (pedido do Wallie):** cada palavra, da linha pequena e da grande, aparece no instante em que é dita (as próximas ficam invisíveis no lugar, para a linha não pular). Tempo das palavras: legenda queimada do Clyps ou transcrição com tempos.
- Texto **centralizado**, na altura do peito do pregador (linha pequena com a base em y≈1050, grande com o topo em y≈1070). No cartão, o texto vai acima do cartão (y≈330–560).
- Frases de 2 a 6 palavras na linha de contexto; 1 a 3 na palavra-chave. A frase fica até a próxima começar (corte seco entre frases).
- Sombra suave (sem contorno, sem caixa de fundo). Ponto final ou vírgula na palavra-chave quando a frase termina ali.
- Sem palavra a palavra em amarelo (o estilo padrão do Clyps): neste estilo a ênfase vem do tamanho, não da cor de karaokê.
- Fontes livres (Google Fonts, OFL): Archivo (escolha do Wallie) e Playfair Display.
- Opcional quando houver recorte do pregador (Photoshop na nuvem `image_select_subject`/`image_remove_background` quadro a quadro, ou outra segmentação): palavra gigante (≈300 px, 40% de opacidade) **atrás** do pregador.

## 4. Cor

- Palco escuro e contraste alto: pretos firmes, sombras levemente frias (azul-petróleo), pele quente, saturação um pouco abaixo do natural, vinheta suave e grão fino.
- Receita ffmpeg (a que o Estúdio usa):

```
eq=contrast=1.12:brightness=-0.035:saturation=0.86:gamma=0.96,
curves=master='0/0 0.12/0.06 0.5/0.47 0.85/0.88 1/0.96',
colorbalance=rs=-0.03:gs=-0.005:bs=0.05:rh=0.03:bh=-0.025,
vignette=PI/4.6, noise=alls=3:allf=t
```

- Se o vídeo original for claro (parede branca, luz de teto), a receita escurece o fundo e ajuda o texto branco a aparecer.
- Saída 1080×1920, 30 fps. Vídeo menor que isso: subir com `scale=...:flags=lanczos` + `unsharp=5:5:0.7`.

## 5. Trilha e áudio

- **Pad cinematográfico/ambiente**, sem bateria marcada (medimos o espectro: grave contínuo, quase nada de agudo rítmico). Tons menores ou progressão vi–IV–I–V, acordes longos de ~4 s.
- **Curva de intensidade**: baixa no gancho, entra com um impacto grave na virada, cresce devagar até o clímax da mensagem (geralmente nos últimos 20–30%) e fecha junto com a última frase.
- Volume: trilha **15–20 dB abaixo da voz**, com ducking (sidechain) quando a pessoa fala.
- Voz: passa-alta 80 Hz, redução de ruído leve, compressão 3:1, final em **−14 LUFS** (pico −1 dBTP).
- Trilha sempre original (gerada pelo Claude ou por ferramenta com licença comercial) ou de banco licenciado (Adobe Stock). Nunca música da Zion ou de terceiros sem licença.

## 6. Checklist do Estúdio

1. Ler a transcrição e escolher a frase-gancho (a mais forte, de preferência com contraste: "o diabo não desiste").
2. Montar gancho em cartão (~3 s) → corte seco → tela cheia com pausas encurtadas, alternando aberto/fechado a cada corte → final. Tudo a 1,1x.
3. Legendas em duas camadas (Archivo Bold), palavra por palavra no tempo da fala, 1 destaque a cada 3–5 frases.
4. Aplicar a cor acima, 1080×1920, 30 fps.
5. Trilha pad original com ducking; voz em −14 LUFS.
6. Revisar 3 quadros (gancho, meio, final) antes de devolver.
7. Informar o custo no `note` do pedido.

O exemplo de referência é o corte "Enquanto você desiste, o inimigo insiste" reeditado neste estilo (pedido de 4/12/2026).

## 7. Template automático no Clyps (sem IA)

O estilo **Pregação** (opção de legenda em "Novo corte" e no editor do clipe) aplica este guia direto no Clyps, com ffmpeg, sem gastar tokens: pausas acima de 0,25 s viram 0,1 s, o corte fica 1,1x, cada jump cut alterna aberto/fechado (zoom 1,4x), legenda em duas camadas palavra por palavra (Archivo Bold / ExtraBold, destaque Playfair Italic vermelho a cada 4 frases), a cor desta página e a trilha pad original (`server/assets/trilha-pregacao.mp3`) com ducking. Código em `server/src/pregacao.ts`; fontes em `server/assets/fonts` (OFL).

O que o template não faz (fica para o Estúdio, com o Claude): escolher a frase-gancho e montar o cartão de abertura, e corrigir palavras erradas da transcrição.

### Tons e entrelinha

O template tem três tons, cada um tirado de um grupo dos reels analisados (escolha em "Novo corte" e no editor):

- **Escuro**: pregação no palco ("Liderar…", "Onde a sua mente…"): pretos firmes, sombras frias, vinheta forte. É o padrão.
- **Meio-termo**: adoração e "Jesus sabe": azul-petróleo nas sombras e nos médios, contraste moderado.
- **Claro**: testemunhos ("A gratidão transforma…"): luz natural quente, pouco contraste, quase sem vinheta e sombra do texto mais forte.

A **entrelinha** (editor do clipe, de −60 a 200 px num quadro 1080×1920) afasta ou aproxima a linha pequena da palavra-chave.

## 8. Outros templates (reels enviados pelo Wallie em 4/12)

Todos usam o mesmo ritmo (pausas encurtadas, 1,1x, enquadramento alternado, trilha com ducking) e o mesmo **gancho automático**: o título do corte em letras grandes nos primeiros ~2,5 s, com o vídeo escurecido por trás. A legenda começa depois do gancho.

| Template | Referência | Legenda | Cor |
|---|---|---|---|
| **Impacto** | reel "Deus ainda não terminou" (Dunamis) | uma palavra por linha, em escada, Anton caixa alta; palavra forte em vermelho #E5231B | contraste duro, cor contida, grão |
| **Limpo** | reel azul "Nem todo silêncio…" | Archivo Bold discreta, até 4 palavras, abaixo do peito | azul frio (tom meio) |
| **Jovem** | reel do Vox | Anton caixa alta no centro, até 6 palavras, leve brilho | filme teal & orange |

A entrelinha do editor vale para todos (na Pregação afasta a frase da palavra-chave; no Impacto, as palavras da escada; no Limpo e no Jovem, desloca a legenda).

### Ajustes manuais e padrão

No editor do clipe, com qualquer template, dá para mexer na **vinheta** (0 a 150% da do template), no **brilho** (−30 a +30) e em quanto o vídeo **escurece atrás do gancho** (0 a 90%). O botão **★ Salvar como padrão** guarda a legenda inteira (template, tom, tamanho, posição, cor, entrelinha, vinheta, brilho e gancho) na conta (`users.caption_defaults`). O "Novo corte" já abre com esse padrão, e os próximos cortes saem com ele.

## 9. Cor profissional (celular Samsung) e LUTs

Baseado nas skills color-grade-ai (MIT) e color-correct que o Wallie trouxe: primeiro corrige, depois aplica o look.

1. **Correção automática por clipe** (`server/src/color.ts`, ligada por padrão): mede 8 quadros do próprio corte e corrige o balanço de branco (Shades of Gray p=6, ignorando pele e pixels saturados, no máximo ±12%), o preto lavado, o realce estourado (parede branca, telão) e a exposição só quando a mediana foge de 0,3–0,6 (meia força). Tira ruído leve (`hqdn3d`) e quase não reforça a nitidez, porque o Samsung já exagera.
2. **LUT criativo** (`server/assets/luts/*.cube`, 36³, gerados por `tools/gerar_luts.py`): Natural, Zion escuro/azul/claro, Dunamis impacto, Vox filme e Guisolfi cinema. Cada template tem o seu LUT padrão; no editor dá para trocar e ajustar a intensidade (0–100%). Os mesmos arquivos funcionam no Premiere (Lumetri > Criativo > Look) e no Resolve.

## 10. Rotoscopia e template Cinema (Guisolfi)

- **Palavras atrás da pessoa**: opção no editor. O Clyps gera a máscara da pessoa quadro a quadro com o MediaPipe Selfie Segmenter (`server/assets/segmask.py`, modelo baixado no Docker) e desenha as palavras grandes entre o fundo e a pessoa. Deixa o render cerca de 2x mais lento. Sem o modelo, o texto vai na frente.
- **Cinema** (reels do @chamadegui): faixa larga 16:9 no meio do quadro vertical com barras pretas, palavras espalhadas pela largura em Archivo ExtraBold, uma frase forte em vermelho a cada 3, LUT Guisolfi (práticos laranja, sombras verde-azuladas, realce contido).

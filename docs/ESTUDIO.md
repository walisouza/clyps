# Estúdio: a ponte entre o Clyps e o Claude

O Clyps corta, legenda e publica. Edições mais pesadas (voz de estúdio, cor, nitidez, outros formatos, capa) são feitas pelo Claude nos apps criativos conectados à conta dele: **Adobe for creativity**, **Canva** e **HyperFrames**, além de ffmpeg para cor, nitidez, montagem e trilha (a Magnific não é usada).

**Estilo padrão:** todo corte segue [estilo-zion.md](estilo-zion.md) (gancho, ritmo, legendas, cor e trilha), a não ser que o pedido diga outra coisa. O Clyps não guarda chave de nenhum desses apps: ele só guarda o pedido e recebe o arquivo pronto.

```
Clyps (VPS)                                   Claude (projeto CLYPS)
───────────                                   ──────────────────────
[✦ Estúdio] no clipe → pedido "pending"
                       GET  /api/bridge/requests        ← busca pedidos
                       POST /api/bridge/requests/:id/claim
                       GET  …/source  ou publicSourceUrl ← baixa o clipe
                                                          edita (Adobe, ffmpeg…)     
                       PUT  …/results?label=…           ← devolve 1+ arquivos
                       POST …/done  {note}   ou  …/fail {error}
lista embaixo do clipe: "Pronto" + botões de download
```

## Ligar

1. Na VPS, gere um token e coloque no `.env`: `BRIDGE_TOKEN=$(openssl rand -hex 32)`.
2. `docker compose up -d --force-recreate app`.
3. Defina `PUBLIC_URL` (o mesmo do Publicar) para os links saírem com o domínio certo.
4. Guarde o token só onde o Claude for ler (variável de ambiente da sessão ou do gatilho agendado). Não coloque o token no código.

Sem `BRIDGE_TOKEN` (ou com menos de 24 caracteres) o botão continua aparecendo, mas o modal avisa que o Estúdio está desligado e a API da ponte responde 503.

## API da ponte

Todas as rotas pedem `Authorization: Bearer $BRIDGE_TOKEN`. Vinte tentativas com token errado em 15 min bloqueiam o IP por 15 min.

| Rota | O que faz |
|---|---|
| `GET /api/studio` (login do app) | Todos os pedidos do usuário; usado pela página **Estúdio** (`/estudio`), que é para onde o botão do Pulso leva. |
| `GET /api/bridge/operations` | Catálogo das edições, com a dica de qual app/ferramenta usar, e os tipos de arquivo aceitos. |
| `GET /api/bridge/requests?status=open` | Pedidos abertos (`pending` e `working`). Também aceita `pending`, `working`, `done`, `failed`. |
| `GET /api/bridge/requests/:id` | Um pedido. |
| `POST /api/bridge/requests/:id/claim` | Marca como `working`. Só funciona em `pending` (evita dois Claudes no mesmo pedido). Depois de 90 min sem concluir, volta para a fila. |
| `GET /api/bridge/requests/:id/source` | Arquivo do clipe como está (com legenda). `?variant=clean`: versão limpa, sem legenda e com 3 s de folga. |
| `PUT /api/bridge/requests/:id/results?label=Nome` | Corpo = o arquivo. `Content-Type`: `video/mp4`, `video/quicktime`, `video/webm`, `audio/mpeg`, `audio/mp4`, `audio/wav`, `image/png`, `image/jpeg`, `image/webp`. Até 2 GB. Pode mandar vários. |
| `POST /api/bridge/requests/:id/done` | `{ "note": "o que foi feito" }`. Exige pelo menos um resultado. |
| `POST /api/bridge/requests/:id/fail` | `{ "error": "motivo" }`. O usuário pode tentar de novo pelo app. |

Cada pedido traz `clip` (título, formato, duração, transcrição, legenda do post), `instructions`, `operations` (com `hint`), `sourceUrl` e `publicSourceUrl` (link público assinado por 24 h, para ferramentas que baixam o vídeo por URL).

## O que cada edição usa

| Edição | App | Ferramenta |
|---|---|---|
| Voz de estúdio | Adobe (Podcast) | `media_enhance_speech` |
| Outros formatos | Adobe Express | `video_resize` |
| Edição completa | Clyps (automático) | Sozinha e sem instruções, o próprio Clyps faz na hora com o template Pregação (`server/src/studio-auto.ts`), sem fila e sem IA. Com instruções ou outras edições, vai para o Claude (gancho em cartão etc.). |
| Correção de cor | ffmpeg | receita de cor de [estilo-zion.md](estilo-zion.md) |
| Mais nitidez | ffmpeg | `scale=1080:1920:flags=lanczos` + `unsharp` |
| Capa do clipe | Adobe | `video_render_frame` + Photoshop na nuvem (`image_remove_background`, `image_generative_expand`, `image_apply_adjustments`) |
| Pedido livre | qualquer um | o Claude escolhe pelas instruções |

O catálogo fica em `server/src/studio.ts` (`STUDIO_OPERATIONS`). Para incluir uma edição nova, acrescente um item lá e o rótulo em `web/src/components/StudioList.tsx`.

## Limites honestos

- Os conectores da Adobe rodam na nuvem (Express, Photoshop na nuvem, Podcast, Firefly). Eles não abrem projetos do After Effects nem do Premiere no computador. Para isso, o próximo passo é o Claude controlar esses apps no seu computador (Remote Control ou uso do computador), com o mesmo protocolo da ponte.
- O resultado não substitui o clipe, mas pode ser publicado: no **Publicar**, o campo "Qual vídeo" lista as versões em vídeo do Estúdio e o clipe original. O padrão é a **Edição completa** mais recente (templates); sem ela, sai o clipe original. A Meta baixa a versão por um link assinado (`/api/public/results/:id/...`), e a lista de publicações mostra qual versão saiu.
- Ao concluir, o `note` do pedido informa o custo (créditos de apps usados; ffmpeg não tem custo).
- O Claude processa quando é acionado: pedindo no projeto ("processa o Estúdio") ou por um gatilho agendado que olha a fila.

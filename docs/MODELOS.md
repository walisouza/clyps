# Modelos

Os modelos são receitas prontas (cor, texto, ritmo, formato) que o usuário aplica nos cortes com um clique na página **Modelos**. Tudo é feito com ffmpeg no próprio servidor: sem IA e sem custo.

## Como funciona

- `server/src/modelos.ts`: o catálogo (`MODELOS`) e a montagem do render (legenda, fundo, efeitos).
- `server/src/modelos-run.ts`: fila local em série, "Variar automático" e as prévias dos cards.
- `server/src/keywords.ts`: palavras-chave do corte, locais (frequência, tamanho, nomes próprios, dicionário do nicho; cerca de uma a cada 2 a 4 s).
- O render reaproveita `burnPregacao` (`server/src/pregacao.ts`) por meio de `finalizeFromClean`; o que é próprio do modelo entra em `extra` (`BurnExtra`).
- Cada aplicação vira um pedido do Estúdio (operação `modelo`) com o resultado em vídeo, rotulado `Modelo · <nome>`. Aparece no corte e na página Estúdio (Ver, Baixar, Publicar). O Claude (ponte) não atende esses pedidos.

API: `GET /api/modelos` (inclui os "Meus modelos", categoria `meus`), `POST /api/modelos/aplicar` (`{ modeloId, clipIds }` ou `{ modeloId: 'variar', jobId }`) e `GET /api/modelos/:id/preview.jpg` (prévia guardada em `DATA_DIR/modelos-preview`).

## Adicionar um modelo

Acrescente um objeto em `MODELOS` (`server/src/modelos.ts`):

```ts
{
  id: 'meu-modelo',            // único, sem espaços (vai na URL da prévia)
  nome: 'Meu modelo',
  categoria: 'cor',            // 'cor' | 'texto' | 'ritmo' | 'formato' | 'igreja'
  descricao: 'Uma frase curta para o card.',
  emAlta: false,               // true mostra o selo EM ALTA e entra no filtro "Em alta"
  base: 'limpo',               // template de partida: pregacao | impacto | limpo | jovem | cinema
  lut: 'none',                 // 'none', 'auto' (o do template) ou um LUT de server/assets/luts
  lutForca: 100,               // 0 a 100
  filtro: "hue=s=0,eq=contrast=1.2",  // filtro ffmpeg extra, depois do LUT
  grao: 6, vinheta: 100,       // opcionais
  musica: false,               // trilha de fundo (padrão: não)
  legenda: { tipo: 'frase', destaque: '#FFD21F', chaves: true }, // sem isso, usa a legenda do template base
  fundo: 'desfoque',           // opcional: 'gradiente' (só áudio), 'desfoque' ou 'podcast'
  efeitos: ['zoom'],           // opcional: 'zoom' | 'flash' | 'glitch'
}
```

- Legenda: `frase` (até 4 palavras, a falada em destaque), `palavra` (uma por vez), `chave` (palavra-chave gigante no centro) ou `podcast` (título fixo + frase). `destaque` é a cor das palavras-chave; `centro` e `tamanho` ajustam a posição e a escala.
- Efeito novo: acrescente um valor em `Efeito` e um ramo em `efeitosFilter` (a cadeia é aplicada ao vídeo final; `ctx` traz os tempos das palavras e dos cortes).
- Fundo novo: acrescente um ramo em `modeloExtra` (`compose` recompõe o quadro; `background` gera um gradiente sem o vídeo).
- A prévia do card é gerada sozinha na primeira vez (com o primeiro corte do usuário, ou um quadro de exemplo) e se renova quando a receita muda.
- Teste: renderize o modelo num corte (ou use um script com `finalizeFromClean` e `modeloExtra`) e confira o mp4 com `ffprobe`.

## Editor de corte e Modelos (fase 2)

O editor (`web/src/pages/ClipEditor.tsx`) tem layout de editor de vídeo: ferramentas à esquerda (Modelos, Legenda, Texto, Cor, Formato, Corte), painel da aba, player 9:16, inspetor com os ajustes finos e linha do tempo (alças de início/fim, cabeça de reprodução, blocos de legenda). A aba **Modelos** aplica qualquer modelo ao corte aberto (`POST /api/modelos/aplicar` com `clipIds: [id]`); o resultado aparece na página do vídeo, não no editor.

### Meus modelos

"Salvar como modelo" (barra do editor) guarda a combinação atual de legenda e cor (estilo/template, tom, LUT e intensidade, vinheta, brilho, tamanho, destaque, posição, entrelinha, rotoscopia) na tabela `user_modelos` (`server/src/meus-modelos.ts`). Eles aparecem em `GET /api/modelos` com `categoria: 'meus'` e id `meu:<uuid>`, e se aplicam pelo mesmo `POST /api/modelos/aplicar`: o render usa a legenda do corte com esses ajustes por cima (o mesmo caminho do "Salvar" do editor, sem receita de modelo). CRUD: `GET/POST /api/meus-modelos`, `PUT/DELETE /api/meus-modelos/:id`. Na página Modelos há o chip "Meus modelos".

### Palavras-chave escolhidas à mão

- `GET /api/clips/:id/keywords` devolve as palavras candidatas do corte (`keywordCandidates` em `server/src/keywords.ts`); as que a escolha automática (`pickKeywords`) usaria vêm com `auto: true`.
- A aba Legenda mostra chips; a escolha é salva ao clicar em Salvar, em `clips.keywords_json` (lista de palavras em minúsculas; `null` = automático). Vale para todas as ocorrências da palavra.
- Os modelos que usam palavra-chave (P&B + palavra colorida, Palavra-chave gigante, Zoom punch, o destaque de qualquer modelo com `chaves: true`, e o flash/glitch quando faltam cortes) chamam `resolveKeywords(words, escolha)`: com escolha manual usam só ela, sem escolha usam `pickKeywords`. Para um modelo novo respeitar a escolha, use `resolveKeywords` em vez de `pickKeywords` e passe `keywords` em `modeloExtra`.
- Os templates de igreja (Pregação, Impacto, Limpo, Jovem, Cinema) escolhem a palavra forte pela estrutura da frase (`pregacao.ts`, o mesmo código dos cortes automáticos) e não leem essa escolha.

### Dicionário pessoal

Pares "errado → certo" em `users.dictionary` (JSON), criados pelo botão "Sempre corrigir" que aparece na aba Texto quando uma palavra é trocada (`server/src/dictionary.ts`; `GET/POST /api/account/dictionary`, `DELETE /api/account/dictionary/:palavra`). É aplicado ao abrir o editor (`suggested` em `GET /api/clips/:id/editor`) e nos resultados dos Modelos e dos Meus modelos (`renderModelo`/`renderMeuModelo`). O pipeline de cortes automáticos não usa o dicionário.

### Prévias do editor

A cor no player é um filtro CSS aproximado (`web/src/pages/editor/preview.ts`): serve só de referência; o LUT, a vinheta e o grão de verdade saem do servidor ao salvar. A zona segura (Reels, TikTok, Shorts) é um overlay opcional com valores aproximados.

## Aba Trends (fase 3)

A página `/em-alta` (`web/src/pages/Trends.tsx`) tem seis blocos: estilos em alta, assuntos do Google, nicho, ideias de gancho e formatos que funcionam. Os dados editáveis ficam em `server/assets/` e são relidos quando o arquivo muda, sem reiniciar o servidor (`server/src/trends-dados.ts`).

### trends-estilos.json

```json
{ "atualizadoEm": "2026-12-01", "estilos": [ { "modeloId": "zoom-punch", "motivo": "Frase curta de por que está em alta." } ] }
```

- `modeloId` é o `id` de uma receita de `server/src/modelos.ts`; ids que não existem são ignorados.
- A ordem do arquivo é a ordem na página. `atualizadoEm` (AAAA-MM-DD) aparece como "Atualizado em …".
- O JSON tem prioridade: quando tem ao menos um estilo válido, só esses modelos ganham o selo EM ALTA (inclusive na página Modelos e no filtro "Em alta"); o `emAlta` das receitas só vale se o arquivo estiver vazio ou inválido.
- "Aplicar" leva a `/modelos?modelo=<id>`, que abre o modal de aplicar daquele modelo.
- API: `GET /api/trends/estilos`.

### ganchos.json

```json
{ "atualizadoEm": "2026-12-01", "ganchos": [ { "tipo": "pergunta", "texto": "Frase para os 3 primeiros segundos." } ] }
```

Tipos usados: pergunta, contraste, numero, promessa, pare, segredo (o tipo é só o rótulo do card). API: `GET /api/trends/ganchos`. Os cards copiam o texto com um toque.

### Gancho a partir de um assunto

O botão "Usar como gancho" dos assuntos do Google e do nicho monta a frase no navegador, sem IA, sorteando uma de 8 frases-modelo em `web/src/lib/ganchos.ts` (`{assunto}` é trocado pelo título). Para mudar as frases, edite a lista `FRASES` nesse arquivo.

### Projetos

`GET /api/jobs/:id/thumb.jpg` gera (ffmpeg) e guarda em `DATA_DIR/thumbs` um quadro do primeiro corte, usado na grade da página Projetos.

# Modelos

Os modelos são receitas prontas (cor, texto, ritmo, formato) que o usuário aplica nos cortes com um clique na página **Modelos**. Tudo é feito com ffmpeg no próprio servidor: sem IA e sem custo.

## Como funciona

- `server/src/modelos.ts`: o catálogo (`MODELOS`) e a montagem do render (legenda, fundo, efeitos).
- `server/src/modelos-run.ts`: fila local em série, "Variar automático" e as prévias dos cards.
- `server/src/keywords.ts`: palavras-chave do corte, locais (frequência, tamanho, nomes próprios, dicionário do nicho; cerca de uma a cada 2 a 4 s).
- O render reaproveita `burnPregacao` (`server/src/pregacao.ts`) por meio de `finalizeFromClean`; o que é próprio do modelo entra em `extra` (`BurnExtra`).
- Cada aplicação vira um pedido do Estúdio (operação `modelo`) com o resultado em vídeo, rotulado `Modelo · <nome>`. Aparece no corte e na página Estúdio (Ver, Baixar, Publicar). O Claude (ponte) não atende esses pedidos.

API: `GET /api/modelos`, `POST /api/modelos/aplicar` (`{ modeloId, clipIds }` ou `{ modeloId: 'variar', jobId }`) e `GET /api/modelos/:id/preview.jpg` (prévia guardada em `DATA_DIR/modelos-preview`).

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

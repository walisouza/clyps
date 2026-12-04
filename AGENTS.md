# Clyps: instruções para agentes de IA

Este arquivo vale para qualquer agente que trabalhe neste repositório: **Claude Code**, **OpenAI Codex** e **Google Antigravity** leem `AGENTS.md` sozinhos. Responda ao usuário (Wallie) sempre em **português**, de forma simples.

## O projeto

- `server/`: Node 22 + Express + SQLite (TypeScript, roda com `tsx`). Checagem: `cd server && npx tsc --noEmit`.
- `web/`: React + Vite. Checagem: `cd web && npx tsc --noEmit -p .`.
- Produção: https://clyps.wallie.site, numa VPS com `docker compose` (`./scripts/update.sh --force`).

## Estúdio: a fila de edições

No app, cada clipe tem o botão **✦ Estúdio**, que cria um pedido de edição. Qualquer agente pode processar a fila pela API da ponte (`/api/bridge/*`, protocolo em [docs/ESTUDIO.md](docs/ESTUDIO.md)). O jeito mais fácil é o servidor MCP do repositório, [tools/estudio-mcp](tools/estudio-mcp/estudio.mjs), que também funciona como linha de comando. Como ligar cada ferramenta: [docs/AGENTES.md](docs/AGENTES.md).

Fluxo de cada pedido:

1. `estudio_listar_pedidos` e escolha um `pending`.
2. `estudio_pegar_pedido` (marca o pedido com o nome do seu agente; dois agentes nunca pegam o mesmo).
3. `estudio_baixar_clipe` (use `limpo: true` para a versão sem legenda e com 3 s de folga).
4. Edite seguindo `instructions` e as `operations` do pedido.
5. `estudio_enviar_resultado` para cada arquivo pronto, com um rótulo claro.
6. `estudio_concluir` com uma nota curta do que foi feito **e o custo**. Se não der, `estudio_falhar` com o motivo.

Sem MCP, o mesmo pela linha de comando: `node tools/estudio-mcp/estudio.mjs --agent=codex listar` (veja `--help` no topo do arquivo).

## Regras do Wallie (obrigatórias)

- **Edições só com Adobe ou ffmpeg.** Não use Magnific. Se a sua ferramenta não tem os conectores da Adobe, faça com `ffmpeg` local.
- **Informe o custo no fim de cada pedido** (créditos gastos; se não souber os tokens, diga isso).
- **Nunca coloque o `BRIDGE_TOKEN` (nem outro segredo) no repositório**, em commits, logs ou mensagens. Ele fica só na VPS (`.env`) e no arquivo local `~/.config/clyps/bridge-token` de quem processa a fila.
- Estilo dos cortes: legenda bem sincronizada com a fala (palavra por palavra, sem atraso) e ritmo rápido (corte silêncios e respiros). O guia completo, quando existir no repo, fica em `docs/estilo-zion.md`.

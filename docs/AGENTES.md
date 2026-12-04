# Conectar o Codex e o Antigravity ao Estúdio

O Estúdio do Clyps é uma fila: você pede a edição no app e um agente de IA pega o pedido, edita e devolve o arquivo. Até agora só o Claude fazia isso. Agora qualquer agente faz, pelo mesmo caminho:

- **`AGENTS.md`** na raiz do repositório: as regras (só Adobe ou ffmpeg, informar o custo, nunca expor o token). O Codex e o Antigravity leem esse arquivo sozinhos quando você abre a pasta do `clyps`.
- **`tools/estudio-mcp/estudio.mjs`**: um servidor MCP pequeno, sem dependências (só precisa do Node 18 ou mais novo). Ele dá ao agente as ferramentas `estudio_listar_pedidos`, `estudio_pegar_pedido`, `estudio_baixar_clipe`, `estudio_enviar_resultado`, `estudio_concluir` e `estudio_falhar`.
- No app, cada pedido mostra **quem** editou: "Codex editando…", "Pronto · por Antigravity".

## Passo 1 (uma vez só, no seu computador)

1. Clone o repositório: `git clone https://github.com/walisouza/clyps.git`
2. Guarde o token da ponte num arquivo só seu (copie o valor de `BRIDGE_TOKEN` do `.env` da VPS):

   ```bash
   mkdir -p ~/.config/clyps
   nano ~/.config/clyps/bridge-token      # cole o token, salve e feche
   chmod 600 ~/.config/clyps/bridge-token
   ```

   No Windows, o arquivo fica em `C:\Users\SEU_USUARIO\.config\clyps\bridge-token`.
3. Teste: `node tools/estudio-mcp/estudio.mjs listar` (dentro da pasta `clyps`). Deve aparecer `"total": ...` com os pedidos abertos.

O token nunca vai para o repositório nem para os arquivos de configuração abaixo.

## Codex (OpenAI)

Jeito mais rápido, no terminal, de dentro da pasta `clyps`:

```bash
codex mcp add clyps-estudio -- node "$(pwd)/tools/estudio-mcp/estudio.mjs" --agent=codex
codex mcp list        # confere se apareceu
```

Ou cole o bloco de [exemplos/codex-config.toml](../tools/estudio-mcp/exemplos/codex-config.toml) em `~/.codex/config.toml`, trocando o caminho. Vale para o Codex no terminal, no app e na extensão do VS Code.

Depois é só pedir: **"processa o Estúdio do Clyps"**.

## Antigravity (Google)

1. No Antigravity, abra o menu `…` do painel do agente → **MCP Servers** → **Manage MCP Servers** → **View raw config**. Isso abre o `mcp_config.json` (fica em `~/.gemini/config/mcp_config.json`).
2. Cole o conteúdo de [exemplos/antigravity-mcp_config.json](../tools/estudio-mcp/exemplos/antigravity-mcp_config.json) (se já houver outros servidores, junte dentro de `"mcpServers"`), troque o caminho e salve.
3. Abra a pasta `clyps` como workspace. O Antigravity lê o `AGENTS.md` sozinho.

Depois é só pedir: **"processa o Estúdio do Clyps"**.

O Antigravity às vezes não repassa variáveis de ambiente para o servidor MCP; por isso o token é lido do arquivo `~/.config/clyps/bridge-token`, e não de uma variável.

## Claude

Continua funcionando como antes. Se quiser o mesmo servidor MCP no Claude Code, use [exemplos/claude-mcp.json](../tools/estudio-mcp/exemplos/claude-mcp.json) como `.mcp.json`. No Claude Code na nuvem, o token já entra pelo proxy do ambiente; rode com `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=~/.ccr/ca-bundle.crt`.

## Sem MCP (qualquer agente que rode comandos)

```bash
node tools/estudio-mcp/estudio.mjs --agent=codex listar
node tools/estudio-mcp/estudio.mjs --agent=codex pegar ID
node tools/estudio-mcp/estudio.mjs baixar ID limpo
node tools/estudio-mcp/estudio.mjs enviar ID saida.mp4 "Versão final"
node tools/estudio-mcp/estudio.mjs concluir ID "o que foi feito + custo"
```

## O que cada agente consegue fazer

- **Codex e Antigravity** editam no seu computador, com `ffmpeg` (corte, velocidade, legenda queimada, áudio, cor). Instale o ffmpeg antes (`brew install ffmpeg`, `winget install ffmpeg` ou `sudo apt install ffmpeg`).
- **Adobe**: os conectores da Adobe (Podcast, Express, Photoshop na nuvem) estão ligados à sua conta do Claude. No Codex e no Antigravity, eles só funcionam se você também conectar a Adobe lá; sem isso, o agente usa o ffmpeg.
- **Magnific**: não usar no Estúdio (regra sua).

## Variáveis opcionais

| Variável | Padrão | Para quê |
|---|---|---|
| `CLYPS_URL` | `https://clyps.wallie.site` | Outro servidor (ex.: teste local) |
| `CLYPS_BRIDGE_TOKEN` | — | Token direto, em vez do arquivo |
| `CLYPS_BRIDGE_TOKEN_FILE` | `~/.config/clyps/bridge-token` | Outro caminho para o arquivo do token |
| `CLYPS_AGENT` ou `--agent=` | `agente` | Nome que aparece no app |

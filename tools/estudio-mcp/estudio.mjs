#!/usr/bin/env node
/**
 * Fila do Estúdio do Clyps para qualquer agente (Claude, Codex, Antigravity…).
 *
 * Sem dependências: só Node 18+. Funciona de dois jeitos:
 *   - servidor MCP (stdio):  node estudio.mjs --agent=codex
 *   - linha de comando:      node estudio.mjs listar | ver ID | pegar ID | baixar ID [limpo] [pasta]
 *                            | enviar ID ARQUIVO "Rótulo" | concluir ID "nota" | falhar ID "motivo" | operacoes
 *
 * Configuração (nunca coloque o token no repositório):
 *   CLYPS_URL                 padrão https://clyps.wallie.site
 *   CLYPS_BRIDGE_TOKEN        o BRIDGE_TOKEN da VPS; ou
 *   CLYPS_BRIDGE_TOKEN_FILE   arquivo com o token (padrão ~/.config/clyps/bridge-token)
 *   CLYPS_AGENT / --agent=    nome do agente que aparece no app (codex, antigravity, claude…)
 */
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';

const argv = process.argv.slice(2);
const flag = (name) => argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const positional = argv.filter((a) => !a.startsWith('--'));

const BASE = (flag('url') || process.env.CLYPS_URL || 'https://clyps.wallie.site').replace(/\/+$/, '');
const AGENT = flag('agent') || process.env.CLYPS_AGENT || 'agente';

function token() {
  if (process.env.CLYPS_BRIDGE_TOKEN) return process.env.CLYPS_BRIDGE_TOKEN.trim();
  const file = process.env.CLYPS_BRIDGE_TOKEN_FILE || path.join(homedir(), '.config', 'clyps', 'bridge-token');
  if (existsSync(file)) return readFileSync(file, 'utf8').trim();
  // Sem token: o pedido vai sem header (útil quando um proxy injeta a autenticação, como no Claude Code na nuvem).
  return '';
}

const MIME = {
  '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4',
  '.wav': 'audio/wav', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
};

async function call(method, route, { json, body, headers = {}, raw = false } = {}) {
  const t = token();
  const res = await fetch(`${BASE}/api/bridge${route}`, {
    method,
    headers: { ...(t ? { Authorization: `Bearer ${t}` } : {}), ...(json ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: json ? JSON.stringify(json) : body,
    ...(body ? { duplex: 'half' } : {}),
  });
  if (raw && res.ok) return res;
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { error: text.slice(0, 300) }; }
  if (!res.ok) throw new Error(`${res.status}: ${data.error || res.statusText}`);
  return data;
}

/** Resumo curto de um pedido, para não encher o contexto do agente. */
const resumo = (r) => ({
  id: r.id, status: r.status, agent: r.agent ?? null, operations: r.operations, instructions: r.instructions,
  clip: r.clip, sourceUrl: r.sourceUrl, publicSourceUrl: r.publicSourceUrl,
  results: r.results?.map((x) => ({ label: x.label, mime: x.mime, size: x.size })), createdAt: r.createdAt,
});

const actions = {
  async operacoes() { return call('GET', '/operations'); },
  async listar({ status = 'open' } = {}) {
    const { requests } = await call('GET', `/requests?status=${encodeURIComponent(status)}`);
    return { total: requests.length, requests: requests.map(resumo) };
  },
  async ver({ id }) { return resumo((await call('GET', `/requests/${id}`)).request); },
  async pegar({ id }) { await call('POST', `/requests/${id}/claim`, { json: { agent: AGENT } }); return { ok: true, id, agent: AGENT }; },
  async baixar({ id, limpo = false, pasta }) {
    const dir = pasta || path.join(tmpdir(), 'clyps-estudio', id);
    await mkdir(dir, { recursive: true });
    const res = await call('GET', `/requests/${id}/source${limpo ? '?variant=clean' : ''}`, { raw: true });
    const file = path.join(dir, limpo ? 'clipe-limpo.mp4' : 'clipe.mp4');
    await writeFile(file, Buffer.from(await res.arrayBuffer()));
    return { arquivo: file, bytes: (await stat(file)).size };
  },
  async enviar({ id, arquivo, rotulo }) {
    const mime = MIME[path.extname(arquivo).toLowerCase()];
    if (!mime) throw new Error(`Extensão não aceita: ${path.extname(arquivo)}. Use ${Object.keys(MIME).join(' ')}.`);
    const { size } = await stat(arquivo);
    const label = encodeURIComponent(rotulo || path.basename(arquivo));
    return call('PUT', `/requests/${id}/results?label=${label}`, {
      body: Readable.toWeb(createReadStream(arquivo)),
      headers: { 'Content-Type': mime, 'Content-Length': String(size) },
    });
  },
  async concluir({ id, nota }) { return call('POST', `/requests/${id}/done`, { json: { note: nota || '' } }); },
  async falhar({ id, erro }) { return call('POST', `/requests/${id}/fail`, { json: { error: erro || '' } }); },
};

// ── MCP (JSON-RPC por stdio, uma mensagem por linha) ──

const idProp = { id: { type: 'string', description: 'ID do pedido do Estúdio.' } };
const TOOLS = [
  ['estudio_operacoes', 'operacoes', 'Catálogo das edições do Estúdio e tipos de arquivo aceitos.', {}, []],
  ['estudio_listar_pedidos', 'listar', 'Lista pedidos do Estúdio. status: open (padrão), pending, working, done, failed.',
    { status: { type: 'string', enum: ['open', 'pending', 'working', 'done', 'failed'] } }, []],
  ['estudio_ver_pedido', 'ver', 'Detalhes de um pedido: clipe, transcrição, instruções e links do vídeo.', idProp, ['id']],
  ['estudio_pegar_pedido', 'pegar', 'Pega um pedido "pending" (marca como em edição por este agente). Faça isso antes de editar.', idProp, ['id']],
  ['estudio_baixar_clipe', 'baixar', 'Baixa o vídeo do clipe para uma pasta local e devolve o caminho. limpo=true: sem legenda e com 3 s de folga.',
    { ...idProp, limpo: { type: 'boolean' }, pasta: { type: 'string', description: 'Pasta de destino (opcional).' } }, ['id']],
  ['estudio_enviar_resultado', 'enviar', 'Envia um arquivo pronto (mp4, mov, webm, mp3, m4a, wav, png, jpg, webp) para o pedido. Pode enviar vários.',
    { ...idProp, arquivo: { type: 'string', description: 'Caminho local do arquivo.' }, rotulo: { type: 'string', description: 'Nome que aparece no app.' } }, ['id', 'arquivo']],
  ['estudio_concluir', 'concluir', 'Conclui o pedido (exige pelo menos um resultado). A nota aparece no app: diga o que foi feito e o custo.',
    { ...idProp, nota: { type: 'string' } }, ['id']],
  ['estudio_falhar', 'falhar', 'Marca o pedido como falho, com o motivo. O usuário pode tentar de novo.', { ...idProp, erro: { type: 'string' } }, ['id']],
].map(([name, action, description, properties, required]) => ({ name, action, description, inputSchema: { type: 'object', properties, required } }));

const send = (msg) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...msg })}\n`);

async function handle(msg) {
  const { id, method, params } = msg;
  if (id === undefined) return; // notificação (ex.: notifications/initialized)
  try {
    if (method === 'initialize') {
      return send({ id, result: {
        protocolVersion: params?.protocolVersion || '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'clyps-estudio', version: '1.0.0' },
        instructions: 'Fila de edições do Clyps. Fluxo: listar → pegar → baixar → editar (só Adobe ou ffmpeg) → enviar → concluir com nota e custo. Leia AGENTS.md do repo clyps.',
      } });
    }
    if (method === 'ping') return send({ id, result: {} });
    if (method === 'tools/list') return send({ id, result: { tools: TOOLS.map(({ action, ...t }) => t) } });
    if (method === 'tools/call') {
      const tool = TOOLS.find((t) => t.name === params?.name);
      if (!tool) return send({ id, error: { code: -32602, message: `Ferramenta desconhecida: ${params?.name}` } });
      try {
        const out = await actions[tool.action](params.arguments || {});
        return send({ id, result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] } });
      } catch (err) {
        return send({ id, result: { isError: true, content: [{ type: 'text', text: String(err.message || err) }] } });
      }
    }
    send({ id, error: { code: -32601, message: `Método não suportado: ${method}` } });
  } catch (err) {
    send({ id, error: { code: -32603, message: String(err.message || err) } });
  }
}

function serveMcp() {
  const rl = createInterface({ input: process.stdin });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch { return send({ id: null, error: { code: -32700, message: 'JSON inválido' } }); }
    for (const m of Array.isArray(msg) ? msg : [msg]) handle(m);
  });
}

// ── Linha de comando ──

async function cli([cmd, id, a, b]) {
  const args = {
    operacoes: {}, listar: { status: id || 'open' }, ver: { id }, pegar: { id },
    baixar: { id, limpo: a === 'limpo', pasta: a === 'limpo' ? b : a },
    enviar: { id, arquivo: a, rotulo: b }, concluir: { id, nota: a }, falhar: { id, erro: a },
  }[cmd];
  if (!args) {
    console.error('Uso: estudio.mjs [--agent=nome] listar|ver ID|pegar ID|baixar ID [limpo] [pasta]|enviar ID ARQUIVO "Rótulo"|concluir ID "nota"|falhar ID "motivo"|operacoes\nSem comando: servidor MCP por stdio.');
    process.exit(2);
  }
  console.log(JSON.stringify(await actions[cmd](args), null, 2));
}

if (positional.length) cli(positional).catch((err) => { console.error(err.message || err); process.exit(1); });
else serveMcp();

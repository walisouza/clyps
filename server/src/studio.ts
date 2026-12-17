import { randomUUID, timingSafeEqual } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { pipeline as pipe } from 'node:stream/promises';
import { config } from './config.js';
import { db, type ClipRow } from './db.js';
import { UserError } from './errors.js';
import { clipsDir } from './pipeline.js';

/**
 * Estúdio: a ponte entre o Clyps e o Claude.
 *
 * O Clyps não fala direto com a Adobe ou o Canva: quem tem esses conectores é o Claude.
 * Então o Clyps guarda um pedido de edição (clipe + operações + instruções), o Claude busca os
 * pedidos pela API da ponte (com o BRIDGE_TOKEN), baixa o clipe, faz a edição nos apps conectados e
 * devolve os arquivos prontos, que aparecem embaixo do clipe para baixar.
 */

export type StudioOperation = {
  id: string;
  label: string;
  description: string;
  /** Para o Claude: qual app e qual ferramenta usar. Não aparece no app. */
  hint: string;
};

/** Estilo padrão de edição dos cortes; o Claude segue este guia em todo pedido, salvo instrução contrária. */
export const STUDIO_STYLE_GUIDE = 'docs/estilo-zion.md';

export const STUDIO_OPERATIONS: StudioOperation[] = [
  {
    id: 'estilo',
    label: 'Edição completa',
    description: 'Cortes nas pausas, 1,1x, legenda palavra por palavra, cor e trilha. Sozinha e sem instruções, o Clyps faz na hora; com instruções ou outras edições, vai para o Claude.',
    hint: 'Seguir docs/estilo-zion.md inteiro: gancho em cartão de 3 s, troca de enquadramento a cada 2–5 s, legenda em duas camadas (Archivo Bold + destaque Playfair Italic), cor da receita ffmpeg, trilha pad original com ducking, voz em -14 LUFS. Apps: ffmpeg e Adobe for creativity (sem Magnific).',
  },
  {
    id: 'voz',
    label: 'Voz de estúdio',
    description: 'Limpa ruído, eco e chiado da fala.',
    hint: 'Adobe Podcast Enhance Speech (media_enhance_speech) no áudio do clipe; devolver o vídeo com o áudio tratado.',
  },
  {
    id: 'formatos',
    label: 'Outros formatos',
    description: 'Versões em 9:16, 1:1 e 16:9 com reenquadramento inteligente.',
    hint: 'Adobe Express video_resize, uma saída por formato que o clipe ainda não tem.',
  },
  {
    id: 'cor',
    label: 'Correção de cor',
    description: 'Ajuste de cor e luz com cara de cinema.',
    hint: 'ffmpeg com a receita de cor de docs/estilo-zion.md (pretos firmes, sombras frias, pele quente, vinheta). Sem Magnific.',
  },
  {
    id: 'nitidez',
    label: 'Mais nitidez',
    description: 'Aumenta a resolução e a definição do vídeo.',
    hint: 'ffmpeg: scale para 1080x1920 com flags=lanczos + unsharp=5:5:0.7. Sem Magnific.',
  },
  {
    id: 'capa',
    label: 'Capa do clipe',
    description: 'Thumbnail a partir do melhor quadro, com recorte e fundo tratados.',
    hint: 'Adobe video_render_frame para o quadro + Photoshop na nuvem (image_remove_background, image_generative_expand, image_apply_adjustments); devolver PNG ou JPG.',
  },
  {
    id: 'livre',
    label: 'Pedido livre',
    description: 'Descreva o que quer; o Claude escolhe os apps.',
    hint: 'Ler as instruções; o estilo padrão é docs/estilo-zion.md. Apps: Adobe for creativity, Canva, HyperFrames e ffmpeg (sem Magnific).',
  },
];

const OPERATION_IDS = new Set(STUDIO_OPERATIONS.map((o) => o.id));
const MAX_INSTRUCTIONS = 4000;
/** Pedido "em edição" por mais que isso volta para a fila (o Claude que pegou provavelmente parou). */
const CLAIM_TIMEOUT_MIN = 90;

export type StudioStatus = 'pending' | 'working' | 'done' | 'failed' | 'cancelled';

export type StudioRequestRow = {
  id: string;
  user_id: string;
  clip_id: string;
  operations: string;
  instructions: string;
  status: StudioStatus;
  note: string | null;
  error: string | null;
  created_at: string;
  claimed_at: string | null;
  completed_at: string | null;
};

export type StudioResultRow = {
  id: string;
  request_id: string;
  user_id: string;
  file_path: string;
  mime: string;
  label: string;
  size: number;
  created_at: string;
};

/** Tipos de arquivo que o Claude pode devolver. */
export const RESULT_TYPES: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};
const MAX_RESULT_BYTES = 2 * 1024 ** 3;

const now = () => new Date().toISOString();

// ── Lado do app (usuário logado) ──

export function createRequest(userId: string, clip: ClipRow, body: { operations?: unknown; instructions?: unknown }): StudioRequestRow {
  const ops = Array.isArray(body.operations) ? [...new Set(body.operations.map(String))].filter((o) => OPERATION_IDS.has(o)) : [];
  const instructions = String(body.instructions ?? '').trim().slice(0, MAX_INSTRUCTIONS);
  if (!ops.length) throw new UserError('Escolha pelo menos uma edição.');
  if (ops.includes('livre') && !instructions) throw new UserError('Descreva o pedido livre nas instruções.');
  const open = db()
    .prepare(`select count(*) as n from studio_requests where clip_id = ? and status in ('pending', 'working')`)
    .get(clip.id) as { n: number };
  if (open.n >= 3) throw new UserError('Este clipe já tem 3 pedidos em andamento. Espere um terminar.');
  const id = randomUUID();
  db()
    .prepare(`insert into studio_requests (id, user_id, clip_id, operations, instructions) values (?, ?, ?, ?, ?)`)
    .run(id, userId, clip.id, JSON.stringify(ops), instructions);
  return getRequest(id)!;
}

export function getRequest(id: string): StudioRequestRow | undefined {
  return db().prepare('select * from studio_requests where id = ?').get(id) as StudioRequestRow | undefined;
}

export function listForClip(clipId: string, userId: string): StudioRequestRow[] {
  return db()
    .prepare(`select * from studio_requests where clip_id = ? and user_id = ? and status != 'cancelled' order by created_at desc limit 20`)
    .all(clipId, userId) as StudioRequestRow[];
}

export function listForJob(jobId: string, userId: string): StudioRequestRow[] {
  return db()
    .prepare(
      `select r.* from studio_requests r join clips c on c.id = r.clip_id
       where c.job_id = ? and r.user_id = ? and r.status != 'cancelled' order by r.created_at desc`,
    )
    .all(jobId, userId) as StudioRequestRow[];
}

export function listForUser(userId: string): (StudioRequestRow & { clip_title: string; job_id: string })[] {
  return db()
    .prepare(
      `select r.*, c.title as clip_title, c.job_id as job_id from studio_requests r join clips c on c.id = r.clip_id
       where r.user_id = ? and r.status != 'cancelled' order by r.created_at desc limit 100`,
    )
    .all(userId) as (StudioRequestRow & { clip_title: string; job_id: string })[];
}

export function cancelRequest(id: string, userId: string): boolean {
  const r = db()
    .prepare(`update studio_requests set status = 'cancelled', completed_at = ? where id = ? and user_id = ? and status in ('pending', 'failed')`)
    .run(now(), id, userId);
  return r.changes > 0;
}

export function retryRequest(id: string, userId: string): boolean {
  const r = db()
    .prepare(`update studio_requests set status = 'pending', error = null, claimed_at = null, completed_at = null where id = ? and user_id = ? and status = 'failed'`)
    .run(id, userId);
  return r.changes > 0;
}

export function resultsFor(requestIds: string[]): StudioResultRow[] {
  if (!requestIds.length) return [];
  const marks = requestIds.map(() => '?').join(',');
  return db().prepare(`select * from studio_results where request_id in (${marks}) order by created_at`).all(...requestIds) as StudioResultRow[];
}

export function getResult(id: string, userId: string): StudioResultRow | undefined {
  return db().prepare('select * from studio_results where id = ? and user_id = ?').get(id, userId) as StudioResultRow | undefined;
}

/** Versões em vídeo do clipe feitas no Estúdio, da mais nova para a mais antiga. */
export function videoResultsForClip(clipId: string, userId: string): StudioResultRow[] {
  return db()
    .prepare(
      `select x.* from studio_results x join studio_requests r on r.id = x.request_id
       where r.clip_id = ? and x.user_id = ? and x.mime like 'video/%' order by x.created_at desc`,
    )
    .all(clipId, userId) as StudioResultRow[];
}

/** Versão que vai para a publicação por padrão: a edição completa (templates) mais recente, se houver. */
export function preferredResult(results: StudioResultRow[]): StudioResultRow | undefined {
  return results.find((x) => /^edi[cç][aã]o completa/i.test(x.label.trim()));
}

export function requestJson(r: StudioRequestRow, results: StudioResultRow[]) {
  return {
    id: r.id,
    clipId: r.clip_id,
    operations: JSON.parse(r.operations || '[]') as string[],
    instructions: r.instructions,
    status: r.status,
    note: r.note,
    error: r.error,
    createdAt: r.created_at,
    completedAt: r.completed_at,
    results: results
      .filter((x) => x.request_id === r.id)
      .map((x) => ({ id: x.id, label: x.label, mime: x.mime, size: x.size, createdAt: x.created_at })),
  };
}

// ── Lado da ponte (Claude, com BRIDGE_TOKEN) ──

export function bridgeConfigured(): boolean {
  return config.bridgeToken.length >= 24;
}

export function checkBridgeToken(header: string | undefined): boolean {
  if (!bridgeConfigured()) return false;
  const got = Buffer.from(String(header ?? '').replace(/^Bearer\s+/i, '').trim());
  const want = Buffer.from(config.bridgeToken);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Pedidos que já passaram do tempo "em edição" voltam para a fila. */
function releaseStaleClaims(): void {
  db()
    .prepare(
      `update studio_requests set status = 'pending', claimed_at = null
       where status = 'working' and operations <> '["modelo"]' and claimed_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?)`,
    )
    .run(`-${CLAIM_TIMEOUT_MIN} minutes`);
}

export function bridgeList(status: StudioStatus | 'open'): (StudioRequestRow & { clip: ClipRow })[] {
  releaseStaleClaims();
  // Pedidos de modelo são feitos pelo próprio Clyps (modelos-run.ts), não pelo Claude.
  const where = (status === 'open' ? `r.status in ('pending', 'working')` : `r.status = ?`) + ` and r.operations <> '["modelo"]'`;
  const rows = db()
    .prepare(`select r.* from studio_requests r where ${where} order by r.created_at limit 50`)
    .all(...(status === 'open' ? [] : [status])) as StudioRequestRow[];
  return rows
    .map((r) => ({ ...r, clip: db().prepare('select * from clips where id = ?').get(r.clip_id) as ClipRow }))
    .filter((r) => r.clip);
}

export function claim(id: string): boolean {
  releaseStaleClaims();
  const r = db()
    .prepare(`update studio_requests set status = 'working', claimed_at = ?, error = null where id = ? and status = 'pending'`)
    .run(now(), id);
  return r.changes > 0;
}

export async function saveResult(req: StudioRequestRow, clip: ClipRow, body: Readable, mime: string, label: string, declared: number): Promise<StudioResultRow> {
  const ext = RESULT_TYPES[mime];
  if (!ext) throw new UserError(`Tipo de arquivo não aceito: ${mime || 'desconhecido'}.`);
  if (req.status !== 'working') throw new UserError('Pegue o pedido (claim) antes de enviar o resultado.');
  if (declared > MAX_RESULT_BYTES) throw new UserError('Arquivo grande demais.');
  const id = randomUUID();
  const dir = path.join(clipsDir(clip.job_id), 'studio', req.id);
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `${id}.${ext}`);
  let size = 0;
  body.on('data', (chunk: Buffer) => {
    size += chunk.length;
    if (size > MAX_RESULT_BYTES) body.destroy(new Error('too_large'));
  });
  try {
    await pipe(body, createWriteStream(file));
    if (size === 0) throw new UserError('Arquivo vazio.');
  } catch (err) {
    await rm(file, { force: true });
    throw err instanceof UserError ? err : new UserError('O envio do resultado falhou.');
  }
  db()
    .prepare(`insert into studio_results (id, request_id, user_id, file_path, mime, label, size) values (?, ?, ?, ?, ?, ?, ?)`)
    .run(id, req.id, req.user_id, file, mime, label.slice(0, 120) || 'Resultado', size);
  return db().prepare('select * from studio_results where id = ?').get(id) as StudioResultRow;
}

export function complete(id: string, note: string): boolean {
  const n = (db().prepare('select count(*) as n from studio_results where request_id = ?').get(id) as { n: number }).n;
  if (!n) throw new UserError('Envie pelo menos um arquivo antes de concluir.');
  const r = db()
    .prepare(`update studio_requests set status = 'done', note = ?, completed_at = ? where id = ? and status = 'working'`)
    .run(note.slice(0, 2000) || null, now(), id);
  return r.changes > 0;
}

export function fail(id: string, error: string): boolean {
  const r = db()
    .prepare(`update studio_requests set status = 'failed', error = ?, completed_at = ? where id = ? and status in ('pending', 'working')`)
    .run(error.slice(0, 1000) || 'A edição não pôde ser feita.', now(), id);
  return r.changes > 0;
}

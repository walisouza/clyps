import { randomUUID } from 'node:crypto';
import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { db, type ClipRow } from './db.js';
import { clipCaptions, clipFraming, clipWords, cleanKindOf, isEditable } from './editor.js';
import { clipsDir } from './pipeline.js';
import { isTemplate } from './pregacao.js';
import { finalizeFromClean } from './render.js';
import { fail, type StudioRequestRow } from './studio.js';
import type { Aspect } from './types.js';

/**
 * Pedidos do Estúdio que o próprio Clyps resolve, sem passar pelo Claude: hoje, a "Edição completa"
 * sozinha e sem instruções, que é exatamente o template Pregação (server/src/pregacao.ts).
 * Com instruções ou outras edições junto, o pedido continua na fila para o Claude.
 */
export function isAutomatic(r: Pick<StudioRequestRow, 'operations' | 'instructions'>): boolean {
  const ops = JSON.parse(r.operations || '[]') as string[];
  return ops.length === 1 && ops[0] === 'estilo' && !r.instructions.trim();
}

const queue: string[] = [];
let running = false;

export function enqueueAuto(requestId: string): void {
  if (!queue.includes(requestId)) queue.push(requestId);
  void drain();
}

/** Procura pedidos automáticos parados na fila (ao subir o servidor e de tempos em tempos). */
export function scanAuto(): void {
  const rows = db().prepare(`select * from studio_requests where status = 'pending' order by created_at`).all() as StudioRequestRow[];
  rows.filter(isAutomatic).forEach((r) => enqueueAuto(r.id));
}

async function drain(): Promise<void> {
  if (running) return;
  running = true;
  try {
    while (queue.length) await processOne(queue.shift()!);
  } finally {
    running = false;
  }
}

async function processOne(id: string): Promise<void> {
  const now = () => new Date().toISOString();
  // Pega o pedido como o Claude faria (só se ainda estiver na fila).
  const claimed = db()
    .prepare(`update studio_requests set status = 'working', claimed_at = ?, error = null where id = ? and status = 'pending'`)
    .run(now(), id);
  if (!claimed.changes) return;
  const req = db().prepare('select * from studio_requests where id = ?').get(id) as StudioRequestRow;
  const clip = db().prepare('select * from clips where id = ?').get(req.clip_id) as ClipRow | undefined;
  try {
    if (!clip || !isEditable(clip)) throw new Error('A versão limpa deste clipe não está mais no servidor.');
    const resultId = randomUUID();
    const dir = path.join(clipsDir(clip.job_id), 'studio', req.id);
    await mkdir(dir, { recursive: true });
    const file = path.join(dir, `${resultId}.mp4`);
    const started = Date.now();
    await finalizeFromClean({
      clean: clip.clean_path!,
      cleanStart: clip.clean_start_ms! / 1000,
      words: clipWords(clip),
      start: clip.start_ms / 1000,
      end: clip.end_ms / 1000,
      captions: (() => {
        const c = clipCaptions(clip);
        return { ...c, enabled: true, style: isTemplate(c.style) ? c.style : ('pregacao' as const) };
      })(),
      title: clip.title,
      aspect: clip.aspect as Aspect,
      cleanKind: cleanKindOf(clip),
      framing: clipFraming(clip),
      out: file,
    });
    const { size } = await stat(file);
    db()
      .prepare(`insert into studio_results (id, request_id, user_id, file_path, mime, label, size) values (?, ?, ?, ?, ?, ?, ?)`)
      .run(resultId, req.id, req.user_id, file, 'video/mp4', 'Edição completa (template Pregação)', size);
    const secs = Math.round((Date.now() - started) / 1000);
    db()
      .prepare(`update studio_requests set status = 'done', note = ?, completed_at = ? where id = ?`)
      .run(
        `Feito automaticamente pelo Clyps em ${secs} s com o template Pregação: pausas encurtadas, 1,1x, enquadramento alternado, legenda palavra por palavra, cor e trilha. Sem IA e sem custo.`,
        now(),
        id,
      );
  } catch (err) {
    console.error(`[estúdio ${id}] template falhou:`, err);
    fail(id, `O template automático falhou: ${String((err as Error)?.message ?? err).split('\n')[0].slice(0, 200)}`);
  }
}

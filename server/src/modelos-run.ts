import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { db, type ClipRow } from './db.js';
import { clipCaptions, clipFraming, clipWords, cleanKindOf, isEditable } from './editor.js';
import { UserError } from './errors.js';
import { run } from './exec.js';
import { defaultFraming, framingFilter } from './framing.js';
import { getDictionary, fixWords, type Dictionary } from './dictionary.js';
import { parseKeywordChoice, pickKeywords } from './keywords.js';
import { getMeu, MEU_PREFIX, meuCaptions, type MeuModeloRow } from './meus-modelos.js';
import { getModelo, MODELOS, modeloCaptions, modeloExtra, type Modelo } from './modelos.js';
import { probe } from './media.js';
import { clipsDir } from './pipeline.js';
import { outputDuration, planCuts, remap } from './pregacao.js';
import { finalizeFromClean, wordsIn } from './render.js';
import { fail, type StudioRequestRow } from './studio.js';
import { normalizeCaptions, type Aspect, type Word } from './types.js';

/**
 * Aplicação de modelos (server/src/modelos.ts) nos cortes: cada aplicação vira um pedido do Estúdio
 * (operação "modelo") com o resultado em vídeo, processado aqui, numa fila local em série, sem o Claude.
 */

const MODELO_OPS = '["modelo"]';
const PREFIX = 'modelo:';
const now = () => new Date().toISOString();

export const isModeloRequest = (r: Pick<StudioRequestRow, 'operations'>) => r.operations === MODELO_OPS;

// ── Fila de aplicação ──

const queue: string[] = [];
let current: string | null = null;
let running = false;

export function enqueueModelo(requestId: string): void {
  if (requestId !== current && !queue.includes(requestId)) queue.push(requestId);
  void drain();
}

/** Procura pedidos de modelo parados (ao subir o servidor, depois de "tentar de novo" e de tempos em tempos). */
export function scanModelos(): void {
  const rows = db()
    .prepare(`select id from studio_requests where operations = ? and status in ('pending', 'working') order by created_at`)
    .all(MODELO_OPS) as { id: string }[];
  rows.forEach((r) => enqueueModelo(r.id));
}

async function drain(): Promise<void> {
  if (running) return;
  running = true;
  try {
    while (queue.length) {
      current = queue.shift()!;
      await processOne(current);
      current = null;
    }
  } finally {
    running = false;
    current = null;
  }
}

/** Gera o vídeo do corte com o modelo. `out` é o mp4 final. O dicionário pessoal e as palavras-chave do corte valem aqui. */
export async function renderModelo(m: Modelo, clip: ClipRow, out: string, dict: Dictionary = {}): Promise<void> {
  const words = fixWords(clipWords(clip), dict);
  if (!words.length) throw new UserError('Este corte não tem fala transcrita para o modelo usar.');
  const igreja = m.categoria === 'igreja';
  await finalizeFromClean({
    clean: clip.clean_path!,
    cleanStart: clip.clean_start_ms! / 1000,
    words,
    start: clip.start_ms / 1000,
    end: clip.end_ms / 1000,
    captions: modeloCaptions(m, clipCaptions(clip)),
    // O título vira gancho nos modelos de igreja; no Podcast ele é desenhado pela própria legenda do modelo.
    title: igreja ? clip.title : undefined,
    aspect: clip.aspect as Aspect,
    cleanKind: cleanKindOf(clip),
    framing: clipFraming(clip),
    out,
    extra: modeloExtra(m, { title: clip.title, keywords: parseKeywordChoice(clip.keywords_json) }),
  });
}

/** Aplica um "meu modelo" (combinação de legenda e cor salva no editor) ao corte. */
export async function renderMeuModelo(row: MeuModeloRow, clip: ClipRow, out: string, dict: Dictionary = {}): Promise<void> {
  const words = fixWords(clipWords(clip), dict);
  if (!words.length) throw new UserError('Este corte não tem fala transcrita para o modelo usar.');
  await finalizeFromClean({
    clean: clip.clean_path!,
    cleanStart: clip.clean_start_ms! / 1000,
    words,
    start: clip.start_ms / 1000,
    end: clip.end_ms / 1000,
    captions: meuCaptions(row, clipCaptions(clip)),
    aspect: clip.aspect as Aspect,
    cleanKind: cleanKindOf(clip),
    framing: clipFraming(clip),
    out,
    title: clip.title,
  });
}

async function processOne(id: string): Promise<void> {
  const claimed = db()
    .prepare(`update studio_requests set status = 'working', claimed_at = ?, error = null where id = ? and status in ('pending', 'working') and operations = ?`)
    .run(now(), id, MODELO_OPS);
  if (!claimed.changes) return;
  const req = db().prepare('select * from studio_requests where id = ?').get(id) as StudioRequestRow;
  const clip = db().prepare('select * from clips where id = ?').get(req.clip_id) as ClipRow | undefined;
  const ref = req.instructions.slice(PREFIX.length);
  const meu = ref.startsWith(MEU_PREFIX) ? getMeu(req.user_id, ref) : undefined;
  const modelo = meu ? undefined : getModelo(ref);
  const nome = meu?.nome ?? modelo?.nome ?? '';
  try {
    if (!modelo && !meu) throw new UserError('Este modelo não existe mais.');
    if (!clip || !isEditable(clip)) throw new UserError('A versão limpa deste corte não está mais no servidor.');
    const resultId = randomUUID();
    const dir = path.join(clipsDir(clip.job_id), 'studio', req.id);
    await mkdir(dir, { recursive: true });
    const file = path.join(dir, `${resultId}.mp4`);
    const started = Date.now();
    const dict = getDictionary(req.user_id);
    if (meu) await renderMeuModelo(meu, clip, file, dict);
    else await renderModelo(modelo!, clip, file, dict);
    const { size } = await stat(file);
    db()
      .prepare(`insert into studio_results (id, request_id, user_id, file_path, mime, label, size) values (?, ?, ?, ?, ?, ?, ?)`)
      .run(resultId, req.id, req.user_id, file, 'video/mp4', `Modelo · ${nome}`, size);
    const secs = Math.round((Date.now() - started) / 1000);
    db()
      .prepare(`update studio_requests set status = 'done', note = ?, completed_at = ? where id = ?`)
      .run(`Modelo "${nome}" aplicado pelo Clyps em ${secs} s. Sem IA e sem custo.`, now(), id);
  } catch (err) {
    console.error(`[modelo ${id}] falhou:`, err);
    fail(id, `O modelo falhou: ${String((err as Error)?.message ?? err).split('\n')[0].slice(0, 200)}`);
  }
}

// ── Aplicar ──

const MAX_PER_CALL = 40;
const MAX_OPEN = 80;

function shuffle<T>(a: T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

/** Um modelo para cada corte, sem repetir enquanto houver modelos (depois recomeça com outra ordem). */
export function sortearModelos(n: number): Modelo[] {
  const out: Modelo[] = [];
  let pool: Modelo[] = [];
  let last: string | undefined;
  while (out.length < n) {
    if (!pool.length) {
      pool = shuffle(MODELOS);
      if (pool.length > 1 && pool[0].id === last) pool.push(pool.shift()!);
    }
    const m = pool.shift()!;
    out.push(m);
    last = m.id;
  }
  return out;
}

export type Aplicacao = { requests: StudioRequestRow[]; modelos: { clipId: string; modeloId: string; nome: string }[]; skipped: { clipId: string; motivo: string }[] };

export function aplicarModelos(userId: string, body: { modeloId?: unknown; clipIds?: unknown; jobId?: unknown }): Aplicacao {
  const modeloId = String(body.modeloId ?? '');
  let clips: ClipRow[];
  if (modeloId === 'variar') {
    const jobId = String(body.jobId ?? '');
    if (!jobId) throw new UserError('Escolha o vídeo para variar os modelos.');
    clips = db().prepare('select * from clips where job_id = ? and user_id = ? order by idx').all(jobId, userId) as ClipRow[];
    if (!clips.length) throw new UserError('Este vídeo ainda não tem cortes.');
  } else {
    if (modeloId.startsWith(MEU_PREFIX) ? !getMeu(userId, modeloId) : !getModelo(modeloId)) throw new UserError('Modelo não encontrado.');
    const ids = Array.isArray(body.clipIds) ? [...new Set(body.clipIds.map(String))] : [];
    if (!ids.length) throw new UserError('Escolha pelo menos um corte.');
    clips = ids
      .map((id) => db().prepare('select * from clips where id = ? and user_id = ?').get(id, userId) as ClipRow | undefined)
      .filter((c): c is ClipRow => Boolean(c));
    if (!clips.length) throw new UserError('Corte não encontrado.');
  }
  if (clips.length > MAX_PER_CALL) throw new UserError(`Escolha no máximo ${MAX_PER_CALL} cortes por vez.`);
  const open = db()
    .prepare(`select count(*) as n from studio_requests where user_id = ? and operations = ? and status in ('pending', 'working')`)
    .get(userId, MODELO_OPS) as { n: number };
  if (open.n + clips.length > MAX_OPEN) throw new UserError('Já há muitos modelos na fila. Espere alguns terminarem.');

  const meu = modeloId.startsWith(MEU_PREFIX) ? getMeu(userId, modeloId) : undefined;
  const picks: { id: string; nome: string }[] =
    modeloId === 'variar' ? sortearModelos(clips.length) : clips.map(() => (meu ? { id: `${MEU_PREFIX}${meu.id}`, nome: meu.nome } : getModelo(modeloId)!));
  const out: Aplicacao = { requests: [], modelos: [], skipped: [] };
  clips.forEach((clip, i) => {
    const m = picks[i];
    if (!isEditable(clip)) return void out.skipped.push({ clipId: clip.id, motivo: 'Este corte não tem a versão limpa no servidor (foi gerado antes dos modelos). Crie o corte de novo.' });
    if (!clipWords(clip).length) return void out.skipped.push({ clipId: clip.id, motivo: 'Este corte não tem fala transcrita.' });
    const id = randomUUID();
    db()
      .prepare(`insert into studio_requests (id, user_id, clip_id, operations, instructions, status, claimed_at) values (?, ?, ?, ?, ?, 'working', ?)`)
      .run(id, userId, clip.id, MODELO_OPS, `${PREFIX}${m.id}`, now());
    out.requests.push(db().prepare('select * from studio_requests where id = ?').get(id) as StudioRequestRow);
    out.modelos.push({ clipId: clip.id, modeloId: m.id, nome: m.nome });
    enqueueModelo(id);
  });
  return out;
}

// ── Prévia dos cards ──

const previewDir = () => path.join(config.dataDir, 'modelos-preview');
const PREVIEW_SECONDS = 4.2;
const PREVIEW_VERSION = 1;
const DEMO_WORDS: Word[] = (
  'Deus tem um propósito para a sua vida e a graça de Jesus nos sustenta todos os dias'.split(' ').map((word, i) => ({ word, start: 0.3 + i * 0.4, end: 0.3 + i * 0.4 + 0.32 }))
);

let lane: Promise<unknown> = Promise.resolve();
const inflight = new Map<string, Promise<string>>();

/** Clipe do usuário usado nas prévias: o mais recente que tenha versão limpa. */
function previewClip(userId: string): ClipRow | undefined {
  const rows = db()
    .prepare(`select c.* from clips c join jobs j on j.id = c.job_id where c.user_id = ? and c.clean_path is not null order by j.created_at desc, c.idx limit 10`)
    .all(userId) as ClipRow[];
  return rows.find((c) => isEditable(c));
}

/** Quadro de exemplo (pessoa estilizada sobre gradiente) para quem ainda não tem cortes. */
async function demoSource(): Promise<string> {
  const mp4 = path.join(previewDir(), 'demo-src.mp4');
  if (existsSync(mp4)) return mp4;
  await mkdir(previewDir(), { recursive: true });
  const png = path.join(previewDir(), 'demo-bg.png');
  const W = 540, H = 960;
  const sx = W / 1080;
  const px = (v: number) => (v * sx).toFixed(1);
  const layers: [string, [number, number, number]][] = [
    [`lte(hypot(X-${px(540)},Y-${px(690)}),${px(185)})`, [226, 172, 138]], // rosto
    [`between(X,${px(470)},${px(610)})*between(Y,${px(820)},${px(980)})`, [196, 140, 110]], // pescoço
    [`lte(pow((X-${px(540)})/${px(430)},2)+pow((Y-${px(1560)})/${px(560)},2),1)`, [34, 44, 72]], // ombros
  ];
  const ch = (i: number, bg: string) => layers.reduceRight((acc, [c, rgb]) => `if(${c},${rgb[i]},${acc})`, bg);
  const vf = `format=rgb24,geq=r='${ch(0, `70+150*Y/${H}`)}':g='${ch(1, `110+60*Y/${H}`)}':b='${ch(2, `150-70*Y/${H}`)}'`;
  await run('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=c=black:s=${W}x${H}:d=1`, '-vf', vf, '-frames:v', '1', png]);
  await run('ffmpeg', [
    '-y', '-v', 'error', '-loop', '1', '-framerate', '30', '-t', String(PREVIEW_SECONDS + 0.5), '-i', png,
    '-f', 'lavfi', '-i', `sine=frequency=220:duration=${PREVIEW_SECONDS + 0.5}`,
    '-vf', 'format=yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-c:a', 'aac', '-shortest', mp4,
  ]);
  return mp4;
}

/** Trecho curto do corte do usuário, já reenquadrado e pequeno (largura 540), para as prévias saírem rápido. */
async function proxyFromClip(clip: ClipRow, out: string): Promise<void> {
  const info = await probe(clip.clean_path!);
  const aspect = clip.aspect as Aspect;
  const target = aspect === '1:1' ? { w: 540, h: 540 } : aspect === '4:5' ? { w: 540, h: 676 } : { w: 540, h: 960 };
  const cleanKind = cleanKindOf(clip);
  const framing = cleanKind === 'framed' ? { ...clipFraming(clip), layout: 'fill' as const } : clipFraming(clip);
  const fr = framingFilter({ w: info.width, h: info.height }, target, framing);
  const offset = clip.start_ms / 1000 - clip.clean_start_ms! / 1000;
  await run('ffmpeg', [
    '-y', '-v', 'error', '-ss', Math.max(0, offset).toFixed(3), '-t', PREVIEW_SECONDS.toFixed(2), '-i', clip.clean_path!,
    '-filter_complex', `${fr};[base]format=yuv420p[v]`, '-map', '[v]', '-map', '0:a?',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-c:a', 'aac', out,
  ]);
}

async function renderPreview(m: Modelo, userId: string, file: string): Promise<void> {
  await mkdir(previewDir(), { recursive: true });
  const tmpMp4 = `${file}.tmp.mp4`;
  const proxy = `${file}.src.mp4`;
  const tmpJpg = `${file}.tmp.jpg`;
  try {
    const clip = previewClip(userId);
    let words: Word[] = DEMO_WORDS;
    let src: string;
    let title = 'Deus tem um plano para você';
    if (clip) {
      await proxyFromClip(clip, proxy);
      src = proxy;
      const own = wordsIn(clipWords(clip), clip.start_ms / 1000, clip.start_ms / 1000 + PREVIEW_SECONDS);
      if (own.length >= 4) words = own;
      title = clip.title;
    } else {
      src = await demoSource();
    }
    const p = await probe(src);
    const dur = Math.min(PREVIEW_SECONDS, p.duration - 0.05);
    await finalizeFromClean({
      clean: src,
      cleanStart: 0,
      words,
      start: 0,
      end: dur,
      captions: modeloCaptions(m, normalizeCaptions({})),
      aspect: '9:16',
      // Já está no tamanho final (pequeno): o ffmpeg não reenquadra nem aumenta.
      cleanKind: 'framed',
      framing: defaultFraming('9:16', 'fill'),
      out: tmpMp4,
      extra: modeloExtra(m, { title }),
    });
    // Quadro: no instante de uma palavra-chave (já nos tempos do vídeo final, depois dos cortes).
    const keys = [...pickKeywords(words)].sort((a, b) => a - b);
    const word = words[keys[Math.min(1, keys.length - 1)] ?? Math.min(4, words.length - 1)];
    const total = outputDuration(planCuts(words, dur));
    const t = Math.min(Math.max(0.3, remap(planCuts(words, dur), word.start + 0.12)), Math.max(0.3, total - 0.25));
    await run('ffmpeg', ['-y', '-v', 'error', '-ss', t.toFixed(2), '-i', tmpMp4, '-frames:v', '1', '-vf', 'scale=400:-2', '-q:v', '3', tmpJpg]);
    await rename(tmpJpg, file);
  } finally {
    await Promise.all([tmpMp4, proxy, tmpJpg, `${tmpMp4}.ass`].map((f) => rm(f, { force: true })));
  }
}

function previewFile(m: Modelo, userId: string): string {
  const clip = previewClip(userId);
  const hash = createHash('sha1').update(JSON.stringify([PREVIEW_VERSION, m, clip?.id ?? 'demo', clip?.version ?? 0, clip?.title ?? ''])).digest('hex').slice(0, 10);
  return path.join(previewDir(), `${m.id}-${hash}.jpg`);
}

export const previewReady = (m: Modelo, userId: string): boolean => existsSync(previewFile(m, userId));

/** Caminho da prévia do modelo (gera e guarda em disco na primeira vez; uma geração por vez). */
export function previewFor(m: Modelo, userId: string): Promise<string> {
  const file = previewFile(m, userId);
  if (existsSync(file)) return Promise.resolve(file);
  let p = inflight.get(file);
  if (!p) {
    p = (lane = lane.catch(() => undefined).then(() => (existsSync(file) ? undefined : renderPreview(m, userId, file))))
      .then(() => file)
      .finally(() => inflight.delete(file));
    inflight.set(file, p);
  }
  return p;
}

/** Começa a gerar em segundo plano as prévias que faltam, para os cards aparecerem logo. */
export function warmPreviews(userId: string): void {
  for (const m of MODELOS) {
    if (!existsSync(previewFile(m, userId))) previewFor(m, userId).catch((err) => console.error(`[prévia ${m.id}]`, String((err as Error)?.message ?? err).slice(0, 300)));
  }
}

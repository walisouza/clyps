import { fileURLToPath } from 'node:url';
import { run } from './exec.js';
import { escapeFilterPath } from './media.js';
import type { CaptionTone, Word } from './types.js';

/**
 * Template "Pregação" (docs/estilo-zion.md), feito pelo próprio Clyps com ffmpeg, sem IA:
 * - pausas maiores que 0,25 s viram 0,1 s (jump cut) e o corte todo fica 1,1x mais rápido;
 * - cada jump cut alterna enquadramento aberto e fechado (simula duas câmeras);
 * - legenda em duas camadas, palavra por palavra: linha de contexto (Archivo Bold) + palavra-chave
 *   grande (Archivo ExtraBold), com destaque em serifada itálica vermelha a cada 4 frases;
 * - cor de palco (pretos firmes, sombras frias, pele quente, vinheta) e trilha pad original com ducking.
 */

export const PREGACAO_SPEED = 1.1;
const MAX_PAUSE = 0.25;
const KEEP_PAUSE = 0.1;
const PUNCH = 1.4;
const ACCENT = '&H003B41E5'; // #E5413B no formato do ASS

export const ASSETS_DIR = fileURLToPath(new URL('../assets/', import.meta.url));
export const FONTS_DIR = `${ASSETS_DIR}fonts`;
export const MUSIC_FILE = `${ASSETS_DIR}trilha-pregacao.mp3`;

/**
 * Tons do template, cada um tirado de um grupo de reels analisados (docs/estilo-zion.md):
 * - escuro: pregação no palco (pretos firmes, sombras frias, pele quente, vinheta forte);
 * - meio: adoração/"Jesus sabe" (azul-petróleo nas sombras e nos médios, contraste moderado);
 * - claro: testemunhos (luz natural quente, pouco contraste, quase sem vinheta).
 */
export const TONES: Record<CaptionTone, { grade: string; vignette: string; shadow: number }> = {
  escuro: {
    grade:
      "eq=contrast=1.12:brightness=-0.035:saturation=0.86:gamma=0.96," +
      "curves=master='0/0 0.12/0.05 0.5/0.44 0.85/0.76 1/0.86'," +
      'colorbalance=rs=-0.03:gs=-0.005:bs=0.05:rh=0.03:bh=-0.025',
    vignette: 'vignette=PI/3.6',
    shadow: 0.035,
  },
  meio: {
    grade:
      "eq=contrast=1.07:brightness=-0.015:saturation=0.9:gamma=0.98," +
      "curves=master='0/0.02 0.25/0.2 0.5/0.48 0.8/0.8 1/0.95'," +
      'colorbalance=rs=-0.08:gs=-0.01:bs=0.12:rm=-0.05:gm=0.01:bm=0.06:rh=0.02:bh=-0.01',
    vignette: 'vignette=PI/4.4',
    shadow: 0.045,
  },
  claro: {
    grade:
      "eq=contrast=1.03:brightness=0.02:saturation=1.02:gamma=1.03," +
      "curves=master='0/0.03 0.5/0.52 1/0.98'," +
      'colorbalance=rs=0.01:bs=-0.03:rm=0.02:bm=-0.02:rh=0.03:gh=0.01:bh=-0.03',
    vignette: 'vignette=PI/6',
    shadow: 0.06,
  },
};

export type Cut = { start: number; end: number };

/** Trechos mantidos (tempos do clipe): começa na 1ª palavra, encurta as pausas, termina logo depois da última. */
export function planCuts(words: Word[], duration: number): Cut[] {
  const ws = words.filter((w) => w.word.trim());
  if (!ws.length) return [{ start: 0, end: duration }];
  const cuts: Cut[] = [];
  let start = Math.max(0, ws[0].start - 0.08);
  for (let i = 1; i < ws.length; i++) {
    const gap = ws[i].start - ws[i - 1].end;
    if (gap > MAX_PAUSE) {
      cuts.push({ start, end: ws[i - 1].end + KEEP_PAUSE / 2 });
      start = ws[i].start - KEEP_PAUSE / 2;
    }
  }
  cuts.push({ start, end: Math.min(duration, ws[ws.length - 1].end + 0.35) });
  return cuts.filter((c) => c.end - c.start > 0.05);
}

/** Tempo no vídeo final (depois dos cortes e da aceleração) de um instante do clipe. */
export function remap(cuts: Cut[], t: number, speed = PREGACAO_SPEED): number {
  let acc = 0;
  for (const c of cuts) {
    if (t < c.start) return acc / speed;
    if (t <= c.end) return (acc + t - c.start) / speed;
    acc += c.end - c.start;
  }
  return acc / speed;
}

export const outputDuration = (cuts: Cut[], speed = PREGACAO_SPEED) =>
  cuts.reduce((s, c) => s + c.end - c.start, 0) / speed;

function assTime(sec: number): string {
  const cs = Math.max(0, Math.round(sec * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
}

const clean = (t: string) => t.replace(/[{}\\\r\n]/g, '').trim();
const STOP = new Set(
  ('a o as os e é de da do das dos na no nas nos em um uma uns umas que se pra para com por ao aos à às ele ela eles elas ' +
    'eu tu nós vós você vocês me te lhe nos mas ou já sim não tem têm vai vão está estão ser foi era isso esse essa este ' +
    'esta aquele aquela aquilo quando porque como mais muito bem então aí lá aqui assim gente todos todo toda tudo ah oh').split(' '),
);
const SACRED = /^(deus|senhor|jesus|cristo|espírito)$/i;
const bare = (w: Word) => clean(w.word).toLowerCase().replace(/[^\p{L}]/gu, '');
/** Palavra que merece virar palavra-chave: não é conectivo e tem corpo (ou é um nome sagrado). */
const isKey = (w: Word) => {
  const b = bare(w);
  return SACRED.test(b) || (b.length >= 5 && !STOP.has(b));
};

/**
 * Frases que terminam numa palavra forte: fecha depois de uma palavra-chave quando já há 3+ palavras,
 * numa pausa ou fim de frase, ou ao passar de 7 palavras (aí fecha na última palavra forte e o resto vai para a próxima).
 */
function phrases(words: Word[]): Word[][] {
  const out: Word[][] = [];
  let cur: Word[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    cur.push(w);
    const next = words[i + 1];
    const pause = !next || next.start - w.end > 0.5 || /[.!?…]$/.test(w.word.trim());
    if (pause || (isKey(w) && cur.length >= 3)) {
      out.push(cur);
      cur = [];
    } else if (cur.length >= 7) {
      let k = -1;
      for (let j = cur.length - 1; j >= 1; j--) if (isKey(cur[j])) { k = j; break; }
      if (k < 0) k = cur.length - 1;
      out.push(cur.slice(0, k + 1));
      cur = cur.slice(k + 1);
    }
  }
  if (cur.length) out.push(cur);
  return out;
}

/** Palavra-chave = última palavra forte da frase ("de Deus", "o Senhor" levam o conectivo junto); o resto vai na linha pequena. */
function splitKeyword(p: Word[]): { small: Word[]; key: Word[] } {
  let k = p.length - 1;
  for (let j = p.length - 1; j >= 0; j--) if (isKey(p[j])) { k = j; break; }
  let s = k;
  if (k >= 1 && SACRED.test(bare(p[k])) && STOP.has(bare(p[k - 1]))) s = k - 1;
  return { small: p.slice(0, s), key: p.slice(s) };
}

/** Legenda ASS do template, já nos tempos do vídeo final (`words` em tempos do vídeo final). */
export function buildPregacaoAss(
  words: Word[],
  width: number,
  height: number,
  scale = 1,
  /** Espaço extra entre a linha pequena e a palavra-chave, em px de um quadro 1080x1920 (negativo aproxima). */
  lineGap = 0,
  tone: CaptionTone = 'escuro',
): string {
  const k = Math.min(2, Math.max(0.5, scale));
  const smallSize = Math.round(width * 0.085 * k);
  const bigSize = Math.round(width * 0.16 * k);
  const accentSize = Math.round(width * 0.146 * k);
  const maxW = width * 0.92;
  const gap = (lineGap * height) / 1920;
  const ys = Math.round(height * 0.547 - gap / 2);
  const yb = Math.round(height * 0.557 + gap / 2);
  const shadow = TONES[tone].shadow;
  const margin = Math.round(width * 0.05);
  const style = (name: string, font: string, size: number, color: string, italic: number, spacing: number) =>
    `Style: ${name},${font},${size},${color},${color},&H00000000,&H96000000,0,${italic},0,0,100,100,${spacing},0,1,0,${Math.max(2, Math.round(size * shadow))},5,${margin},${margin},0,1`;
  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${width}`,
    `PlayResY: ${height}`,
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    style('Small', 'Archivo Bold Z', smallSize, '&H00FFFFFF', 0, 0),
    style('Big', 'Archivo XBold Z', bigSize, '&H00FFFFFF', 0, -3),
    style('Accent', 'Playfair Accent', accentSize, ACCENT, 1, 0),
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];
  const events: string[] = [];
  // Largura aproximada (em ems) para reduzir a palavra-chave quando não cabe numa linha.
  const fit = (text: string, size: number, em: number) => {
    const w = text.length * size * em;
    return w <= maxW ? size : Math.max(Math.round(size * 0.65), Math.floor((size * maxW) / w));
  };
  const line = (st: 'Small' | 'Big' | 'Accent', ws: Word[], end: number, an: 2 | 8, y: number, size: number, pop: boolean) => {
    const texts = ws.map((w) => clean(w.word));
    ws.forEach((w, i) => {
      const a = w.start - 0.03;
      const b = i + 1 < ws.length ? ws[i + 1].start - 0.03 : end;
      if (b <= a) return;
      const parts = texts.map((t, j) => (j <= i ? t : `{\\alpha&HFF&}${t}{\\alpha&H00&}`));
      const anim = (pop ? '\\fscx90\\fscy90\\t(0,120,\\fscx100\\fscy100)' : '') + (i === 0 ? '\\fad(60,0)' : '');
      events.push(`Dialogue: 0,${assTime(a)},${assTime(b)},${st},,0,0,0,,{\\an${an}\\pos(${Math.round(width / 2)},${y})\\fs${size}${anim}}${parts.join(' ')}`);
    });
  };
  const ps = phrases(words.filter((w) => clean(w.word)));
  ps.forEach((p, i) => {
    const next = ps[i + 1];
    const last = p[p.length - 1];
    const end = next && next[0].start - last.end < 1 ? next[0].start - 0.03 : last.end + 0.3;
    const { small, key } = splitKeyword(p);
    const accent = i % 4 === 3;
    const keyText = key.map((w) => clean(w.word)).join(' ');
    if (small.length) line('Small', small, end, 2, ys, smallSize, false);
    if (accent) line('Accent', key, end, 8, yb, fit(keyText, accentSize, 0.5), true);
    else line('Big', key, end, 8, yb, fit(keyText, bigSize, 0.6), true);
  });
  return [...header, ...events, ''].join('\n');
}

/**
 * Gera o clipe do template a partir da versão limpa. `framing` leva [0:v] para [base] no tamanho final;
 * `words` em tempos do clipe (0 = início do corte).
 */
export async function burnPregacao(input: {
  clean: string;
  out: string;
  offsetSec: number;
  durationSec: number;
  framing: string;
  width: number;
  height: number;
  words: Word[];
  assPath: string;
  scale?: number;
  lineGap?: number;
  tone?: CaptionTone;
  writeAss: (path: string, content: string) => Promise<void>;
}): Promise<void> {
  const cuts = planCuts(input.words, input.durationSec);
  const outWords = input.words.map((w) => ({ word: w.word, start: remap(cuts, w.start), end: remap(cuts, w.end) }));
  await input.writeAss(input.assPath, buildPregacaoAss(outWords, input.width, input.height, input.scale, input.lineGap, input.tone));
  const n = cuts.length;
  const { width: W, height: H } = input;
  const pw = Math.round(W / PUNCH / 2) * 2;
  const ph = Math.round(H / PUNCH / 2) * 2;
  const f: string[] = [
    input.framing,
    `[base]fps=30,split=${n}${cuts.map((_, i) => `[s${i}]`).join('')}`,
    `[0:a]asplit=${n}${cuts.map((_, i) => `[t${i}]`).join('')}`,
  ];
  cuts.forEach((c, i) => {
    const punch = i % 2 === 1 ? `,crop=${pw}:${ph}:(iw-ow)/2:ih*0.06,scale=${W}:${H}:flags=lanczos` : '';
    f.push(`[s${i}]trim=${c.start.toFixed(3)}:${c.end.toFixed(3)},setpts=PTS-STARTPTS${punch},setsar=1[v${i}]`);
    const d = c.end - c.start;
    f.push(`[t${i}]atrim=${c.start.toFixed(3)}:${c.end.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=0.015,afade=t=out:st=${Math.max(0, d - 0.02).toFixed(3)}:d=0.02[u${i}]`);
  });
  f.push(
    `${cuts.map((_, i) => `[v${i}]`).join('')}concat=n=${n}:v=1:a=0,setpts=PTS/${PREGACAO_SPEED},fps=30,${TONES[input.tone ?? 'escuro'].grade},unsharp=5:5:0.5,${TONES[input.tone ?? 'escuro'].vignette},format=yuv420p,` +
      `ass='${escapeFilterPath(input.assPath)}':fontsdir='${escapeFilterPath(FONTS_DIR)}'[v]`,
  );
  f.push(
    `${cuts.map((_, i) => `[u${i}]`).join('')}concat=n=${n}:v=0:a=1,atempo=${PREGACAO_SPEED},aresample=44100,aformat=channel_layouts=stereo,asplit[voz][sc]`,
  );
  f.push('[1:a]volume=-15dB,aformat=channel_layouts=stereo,afade=t=in:d=1.5[mus]');
  f.push('[mus][sc]sidechaincompress=threshold=0.03:ratio=5:attack=20:release=400[musd]');
  f.push('[voz][musd]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=9[a]');
  const total = outputDuration(cuts);
  await run('ffmpeg', [
    '-y', '-v', 'error',
    '-ss', Math.max(0, input.offsetSec).toFixed(3), '-t', input.durationSec.toFixed(3), '-i', input.clean,
    '-stream_loop', '-1', '-i', MUSIC_FILE,
    '-filter_complex', f.join(';'),
    '-map', '[v]', '-map', '[a]',
    '-t', total.toFixed(3),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '160k',
    '-movflags', '+faststart',
    input.out,
  ]);
}

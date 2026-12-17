import { fileURLToPath } from 'node:url';
import { run } from './exec.js';
import { escapeFilterPath } from './media.js';
import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { correctionFilter, LUT_IDS, lutChain, measureClip, type LutId } from './color.js';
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
export const SEGMENT_SCRIPT = `${ASSETS_DIR}segmask.py`;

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
    vignette: 'vignette=PI/4.5',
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

export function assTime(sec: number): string {
  const cs = Math.max(0, Math.round(sec * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
}

export const clean = (t: string) => t.replace(/[{}\\\r\n]/g, '').trim();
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

/** Templates completos (legenda + cor + ritmo), cada um tirado de um grupo de reels analisados. */
export type TemplateId = 'pregacao' | 'impacto' | 'limpo' | 'jovem' | 'cinema';
export const TEMPLATE_IDS: readonly TemplateId[] = ['pregacao', 'impacto', 'limpo', 'jovem', 'cinema'];
export const isTemplate = (s: string): s is TemplateId => (TEMPLATE_IDS as readonly string[]).includes(s);

/** Look de cada template: LUT padrão (server/assets/luts), vinheta e grão. */
const TEMPLATE_LOOK: Record<Exclude<TemplateId, 'pregacao'>, { lut: LutId; vignette: string; grain: number }> = {
  impacto: { lut: 'dunamis_impacto', vignette: 'vignette=PI/5', grain: 7 }, // reel do Dunamis
  limpo: { lut: 'zion_azul', vignette: 'vignette=PI/5', grain: 0 }, // reel azul da Zion
  jovem: { lut: 'vox_filme', vignette: 'vignette=PI/5', grain: 5 }, // Vox
  cinema: { lut: 'guisolfi_cinema', vignette: 'vignette=PI/5', grain: 4 }, // Guisolfi
};
const TONE_LUT: Record<CaptionTone, LutId> = { escuro: 'zion_escuro', meio: 'zion_azul', claro: 'zion_claro' };

export function templateLook(t: TemplateId, tone: CaptionTone): { lut: LutId; vignette: string; grain: number } {
  if (t === 'pregacao') return { lut: TONE_LUT[tone], vignette: TONES[tone].vignette, grain: 0 };
  return TEMPLATE_LOOK[t];
}

const RED = '&H001B23E5'; // #E5231B
const upper = (t: string) => t.toLocaleUpperCase('pt-BR');

export type AssOptions = {
  template?: TemplateId;
  scale?: number;
  /** Espaço extra entre as linhas da legenda, em px de um quadro 1080x1920 (negativo aproxima). */
  lineGap?: number;
  tone?: CaptionTone;
  /** Gancho: título grande nos primeiros segundos (as palavras ditas nesse tempo não viram legenda). */
  hook?: { text: string; end: number };
  /** Palavras grandes atrás da pessoa (precisa da máscara da rotoscopia na montagem). */
  behind?: boolean;
};

/** Legenda ASS do template, já nos tempos do vídeo final (`words` em tempos do vídeo final). */
export function buildPregacaoAss(words: Word[], width: number, height: number, opts: AssOptions = {}): string {
  const template = opts.template ?? 'pregacao';
  const tone = opts.tone ?? 'escuro';
  /** Camada das palavras grandes: 5 = vai para trás da pessoa (rotoscopia), 0 = na frente. */
  const BACK = opts.behind ? 5 : 0;
  const k = Math.min(2, Math.max(0.5, opts.scale ?? 1));
  const unit = height / 1920;
  const gap = (opts.lineGap ?? 0) * unit;
  const maxW = width * 0.92;
  const shadow = template === 'pregacao' ? TONES[tone].shadow : 0.045;
  const margin = Math.round(width * 0.05);
  const style = (name: string, font: string, size: number, color: string, italic: number, spacing: number, outline = 0) =>
    `Style: ${name},${font},${size},${color},${color},&H00000000,&H96000000,0,${italic},0,0,100,100,${spacing},0,1,${outline},${Math.max(2, Math.round(size * shadow))},5,${margin},${margin},0,1`;
  const sizes = {
    small: Math.round(width * 0.085 * k),
    big: Math.round(width * 0.16 * k),
    accent: Math.round(width * 0.146 * k),
    stack: Math.round(width * 0.135 * k),
    clean: Math.round(width * 0.068 * k),
    young: Math.round(width * 0.13 * k),
    cine: Math.round(width * 0.1 * k),
    hook: Math.round(width * 0.15 * k),
  };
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
    style('Small', 'Archivo Bold Z', sizes.small, '&H00FFFFFF', 0, 0),
    style('Big', 'Archivo XBold Z', sizes.big, '&H00FFFFFF', 0, -3),
    style('Accent', 'Playfair Accent', sizes.accent, ACCENT, 1, 0),
    style('Stack', 'Anton', sizes.stack, '&H00FFFFFF', 0, 1),
    style('StackRed', 'Anton', sizes.stack, RED, 0, 1),
    style('Clean', 'Archivo Bold Z', sizes.clean, '&H00FFFFFF', 0, 0),
    style('Young', 'Anton', sizes.young, '&H00FFFFFF', 0, 2),
    style('HookRed', 'Anton', sizes.hook, RED, 1, 1),
    style('Cine', 'Archivo XBold Z', sizes.cine, '&H00FFFFFF', 0, -2),
    style('CineRed', 'Archivo XBold Z', sizes.cine, RED, 0, -2),
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];
  const events: string[] = [];
  const POP = '\\fscx90\\fscy90\\t(0,120,\\fscx100\\fscy100)';
  const fit = (text: string, size: number, em: number) => {
    const w = text.length * size * em;
    return w <= maxW ? size : Math.max(Math.round(size * 0.65), Math.floor((size * maxW) / w));
  };
  /** Linha que revela cada palavra no instante em que é dita (as próximas ficam invisíveis no lugar). */
  const line = (st: string, ws: Word[], end: number, an: number, x: number, y: number, size: number, pop: boolean, up = false, extra = '', layer = 0) => {
    const texts = ws.map((w) => (up ? upper(clean(w.word)) : clean(w.word)));
    ws.forEach((w, i) => {
      const a = w.start - 0.03;
      const b = i + 1 < ws.length ? ws[i + 1].start - 0.03 : end;
      if (b <= a) return;
      const parts = texts.map((t, j) => (j <= i ? t : `{\\alpha&HFF&}${t}{\\alpha&H00&}`));
      const anim = (pop ? POP : '') + (i === 0 ? '\\fad(60,0)' : '') + extra;
      events.push(`Dialogue: ${layer},${assTime(a)},${assTime(b)},${st},,0,0,0,,{\\an${an}\\pos(${Math.round(x)},${Math.round(y)})\\fs${size}${anim}}${parts.join(' ')}`);
    });
  };

  // Gancho: o título do corte, grande, logo de cara (como a abertura dos reels de referência).
  const hookEnd = opts.hook && opts.hook.text.trim() ? opts.hook.end : 0;
  if (hookEnd > 0) {
    const text = clean(opts.hook!.text).replace(/[.!?…]+$/, '');
    const ws = text.split(/\s+/);
    const lines: string[] = [];
    let cur = '';
    for (const w of ws) {
      if ((cur + ' ' + w).trim().length > 14 && cur) {
        lines.push(cur);
        cur = w;
      } else cur = (cur + ' ' + w).trim();
    }
    if (cur) lines.push(cur);
    const shown = lines.slice(0, 4);
    const lh = sizes.hook * 0.98;
    const top = height * 0.5 - (lh * shown.length) / 2 + lh / 2;
    shown.forEach((l, i) => {
      const a = Math.min(hookEnd - 0.4, 0.05 + i * 0.18);
      const serif = template === 'pregacao';
      const fs = serif ? fit(l, sizes.accent, 0.5) : fit(l, sizes.hook, 0.47);
      events.push(
        `Dialogue: 1,${assTime(a)},${assTime(hookEnd)},${serif ? 'Accent' : 'HookRed'},,0,0,0,,{\\an5\\pos(${Math.round(width / 2 + (i % 2 ? 1 : -1) * width * 0.04)},${Math.round(top + i * lh)})\\fs${fs}\\fad(80,60)${POP}}${serif ? l : upper(l)}`,
      );
    });
  }

  const ws = words.filter((w) => clean(w.word) && w.start >= hookEnd - 0.05);
  const ps = phrases(ws);
  ps.forEach((p, i) => {
    const next = ps[i + 1];
    const last = p[p.length - 1];
    const end = next && next[0].start - last.end < 1 ? next[0].start - 0.03 : last.end + 0.3;
    if (template === 'pregacao') {
      const ys = height * 0.547 - gap / 2;
      const yb = height * 0.557 + gap / 2;
      const { small, key } = splitKeyword(p);
      const keyText = key.map((w) => clean(w.word)).join(' ');
      if (small.length) line('Small', small, end, 2, width / 2, ys, sizes.small, false);
      if (i % 4 === 3) line('Accent', key, end, 8, width / 2, yb, fit(keyText, sizes.accent, 0.5), true, false, '', BACK);
      else line('Big', key, end, 8, width / 2, yb, fit(keyText, sizes.big, 0.6), true, false, '', BACK);
    } else if (template === 'impacto') {
      // Uma palavra por linha, em escada, caixa alta condensada; a palavra forte em vermelho.
      const chunk = p.slice(-5);
      const keyIdx = (() => {
        for (let j = chunk.length - 1; j >= 0; j--) if (isKey(chunk[j])) return j;
        return chunk.length - 1;
      })();
      const lh = sizes.stack * 0.92 + gap;
      const top = height * 0.5 - (lh * (chunk.length - 1)) / 2;
      chunk.forEach((w, j) => {
        const x = width / 2 + (j % 2 ? 1 : -1) * width * 0.07 * (j === 0 ? 0.5 : 1);
        const t = upper(clean(w.word));
        events.push(
          `Dialogue: ${BACK},${assTime(w.start - 0.03)},${assTime(end)},${j === keyIdx ? 'StackRed' : 'Stack'},,0,0,0,,{\\an5\\pos(${Math.round(x)},${Math.round(top + j * lh)})\\fs${fit(t, sizes.stack, 0.42)}\\fad(40,0)${POP}}${t}`,
        );
      });
    } else if (template === 'limpo') {
      // Discreta: até 4 palavras numa linha, abaixo do peito.
      for (let j = 0; j < p.length; j += 4) {
        const part = p.slice(j, j + 4);
        const e = j + 4 < p.length ? p[j + 4].start - 0.03 : end;
        line('Clean', part, e, 5, width / 2, height * 0.66 + gap, sizes.clean, false);
      }
    } else if (template === 'cinema') {
      // Guisolfi: palavras espalhadas na faixa de cinema, até 3 por linha, uma frase forte em vermelho a cada 3.
      const red = i % 3 === 2;
      const rows: Word[][] = [];
      for (let j = 0; j < p.length; j += 3) rows.push(p.slice(j, j + 3));
      const lh = sizes.cine * 1.05 + gap;
      const top = height * 0.5 - (lh * (rows.length - 1)) / 2;
      rows.forEach((row, r) => {
        const slots = row.length;
        row.forEach((w, j) => {
          const t = clean(w.word);
          const x = slots === 1 ? width / 2 : width * (0.2 + (0.6 * j) / (slots - 1)) + (r % 2 ? width * 0.04 : 0);
          events.push(
            `Dialogue: ${BACK},${assTime(w.start - 0.03)},${assTime(end)},${red ? 'CineRed' : 'Cine'},,0,0,0,,{\\an5\\pos(${Math.round(x)},${Math.round(top + r * lh)})\\fs${fit(t, sizes.cine, 0.58 * 3)}\\fad(50,0)${POP}}${t}`,
          );
        });
      });
    } else {
      // Jovem: caixa alta condensada, até 6 palavras em 2 linhas no centro, com brilho.
      const text = p.map((w) => upper(clean(w.word))).join(' ');
      line('Young', p, end, 5, width / 2, height * 0.5 + gap, fit(text, sizes.young, 0.21), true, true, '\\blur1.5', BACK);
    }
  });
  return [...header, ...events, ''].join('\n');
}

/** Máscara da pessoa (rotoscopia) com o MediaPipe; sem Python/modelo no servidor, devolve false. */
async function segmentPerson(video: string, out: string): Promise<boolean> {
  const model = process.env.SEGMENTER_MODEL || '/usr/share/clyps/selfie_segmenter.tflite';
  if (!existsSync(model)) return false;
  try {
    await run('python3', [SEGMENT_SCRIPT, video, model, out]);
    return existsSync(out);
  } catch (err) {
    console.error('[template] rotoscopia falhou, texto vai na frente:', String((err as Error)?.message ?? err).slice(0, 300));
    return false;
  }
}

/** Separa o ASS em duas legendas: a da frente e a de trás da pessoa (camada 5). */
function splitAss(ass: string): { front: string; back: string } {
  const [head, events = ''] = ass.split('[Events]\n');
  const lines = events.split('\n');
  const fmt = lines[0];
  const body = lines.slice(1).filter(Boolean);
  const back = body.filter((l) => l.startsWith('Dialogue: 5,'));
  const front = body.filter((l) => !l.startsWith('Dialogue: 5,'));
  const mk = (ls: string[]) => `${head}[Events]\n${fmt}\n${ls.join('\n')}\n`;
  return { front: mk(front), back: mk(back) };
}

/** Contexto que os modelos (server/src/modelos.ts) recebem para montar legenda e efeitos nos tempos do vídeo final. */
export type BurnCtx = {
  cuts: Cut[];
  /** Palavras já nos tempos do vídeo final. */
  words: Word[];
  duration: number;
  /** Instantes (vídeo final) em que um corte do ritmo une dois trechos. */
  cutTimes: number[];
  width: number;
  height: number;
};

/** Ajustes extras do render de um modelo; sem isso, o render é exatamente o do template. */
export type BurnExtra = {
  /** Filtros ffmpeg de cor, aplicados depois do LUT. */
  grade?: string;
  /** Grão (0 = nenhum); sem valor, o do template. */
  grain?: number;
  /** Trilha de fundo (padrão: sim). */
  music?: boolean;
  /** Legenda ASS própria, no lugar da do template. */
  ass?: (c: BurnCtx) => string;
  /** Efeitos de ritmo (zoom, flash, glitch), no fim da cadeia de vídeo. */
  effects?: (c: BurnCtx) => string;
  /** Recomposição do quadro (ex.: vídeo no terço de cima, fundo desfocado). */
  compose?: (c: BurnCtx) => string;
  /** Sem o vídeo: fundo em gradiente gerado pelo ffmpeg, só com o áudio do corte. */
  background?: { c0: string; c1: string };
};

export type BurnInput = {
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
  template?: TemplateId;
  /** Título do corte, usado como gancho na abertura. */
  title?: string;
  /** Ajustes do usuário: vinheta (0 a 150%), brilho (-30 a 30) e escurecimento do gancho (0 a 90%). */
  vignette?: number;
  brightness?: number;
  hookDim?: number;
  /** LUT: 'auto' = o do template, 'none' = sem LUT, ou um dos LUT_IDS. Intensidade 0 a 100. */
  lut?: string;
  lutStrength?: number;
  /** Correção automática de branco/exposição/ruído antes do LUT (padrão: ligada). */
  autoColor?: boolean;
  /** Palavras grandes atrás da pessoa (rotoscopia). */
  behind?: boolean;
  /** Só para modelos. */
  extra?: BurnExtra;
  writeAss: (path: string, content: string) => Promise<void>;
};

/**
 * Gera o clipe do template a partir da versão limpa, em duas passagens:
 * 1) cortes nas pausas + 1,1x + correção de cor + LUT + vinheta + gancho escurecido + áudio mixado;
 * 2) legendas (e, com rotoscopia, as palavras grandes atrás da pessoa).
 * `framing` leva [0:v] para [base] no tamanho final; `words` em tempos do clipe (0 = início do corte).
 */
export async function burnPregacao(input: BurnInput): Promise<void> {
  const cuts = planCuts(input.words, input.durationSec);
  const outWords = input.words.map((w) => ({ word: w.word, start: remap(cuts, w.start), end: remap(cuts, w.end) }));
  const template = input.template ?? 'pregacao';
  const look = templateLook(template, input.tone ?? 'escuro');
  const firstWord = outWords.find((w) => w.word.trim());
  const hook = input.title?.trim() ? { text: input.title, end: Math.max(2.2, Math.min(3.2, (firstWord?.start ?? 0) + 2.6)) } : undefined;
  const ex = input.extra ?? {};
  const total = outputDuration(cuts);
  const ctx: BurnCtx = {
    cuts,
    words: outWords,
    duration: total,
    cutTimes: cuts.slice(1).map((_, i) => cuts.slice(0, i + 1).reduce((a, c) => a + c.end - c.start, 0) / PREGACAO_SPEED),
    width: input.width,
    height: input.height,
  };
  const ass = ex.ass
    ? ex.ass(ctx)
    : buildPregacaoAss(outWords, input.width, input.height, {
        template, scale: input.scale, lineGap: input.lineGap, tone: input.tone, hook, behind: input.behind,
      });

  // Cor: correção medida no próprio clipe + LUT do template (ou o escolhido) com intensidade.
  const measure = input.autoColor === false ? null : await measureClip(input.clean, input.offsetSec, input.durationSec);
  const correction = input.autoColor === false ? 'null' : correctionFilter(measure);
  const lutId: LutId | null =
    input.lut === 'none' ? null : input.lut && (LUT_IDS as readonly string[]).includes(input.lut) ? (input.lut as LutId) : look.lut;
  const strength = Math.min(1, Math.max(0, (input.lutStrength ?? 100) / 100));
  const vigPct = (input.vignette ?? 100) / 100;
  const baseAngle = Math.PI / Number(look.vignette.split('PI/')[1] ?? 4);
  const vig = vigPct < 0.05 ? '' : `vignette=angle=${Math.min(1.5, baseAngle * vigPct).toFixed(3)},`;
  const bright = input.brightness ? `eq=brightness=${(input.brightness / 250).toFixed(3)},` : '';
  const dim = Math.min(0.9, Math.max(0, (input.hookDim ?? 60) / 100));
  const { width: W, height: H } = input;
  // Cinema: faixa larga no meio do quadro vertical, barras pretas em cima e embaixo (reels do Guisolfi).
  const bandH = Math.round((W * 9) / 16 / 2) * 2;
  const letterbox =
    template === 'cinema' && H > W
      ? `crop=${W}:${bandH}:0:${Math.max(0, Math.round(H * 0.4 - bandH / 2))},pad=${W}:${H}:0:(oh-ih)/2:black,`
      : '';

  const n = cuts.length;
  const pw = Math.round(W / PUNCH / 2) * 2;
  const ph = Math.round(H / PUNCH / 2) * 2;
  const f: string[] = [];
  if (ex.background) {
    // Modelo "só texto": nada do vídeo, só o áudio; o fundo é um gradiente do próprio ffmpeg.
    f.push(`[0:a]asplit=${n}${cuts.map((_, i) => `[t${i}]`).join('')}`);
  } else {
    f.push(
      input.framing,
      `[base]fps=30,split=${n}${cuts.map((_, i) => `[s${i}]`).join('')}`,
      `[0:a]asplit=${n}${cuts.map((_, i) => `[t${i}]`).join('')}`,
    );
  }
  cuts.forEach((c, i) => {
    const punch = i % 2 === 1 ? `,crop=${pw}:${ph}:(iw-ow)/2:ih*0.06,scale=${W}:${H}:flags=lanczos` : '';
    if (!ex.background) f.push(`[s${i}]trim=${c.start.toFixed(3)}:${c.end.toFixed(3)},setpts=PTS-STARTPTS${punch},setsar=1[v${i}]`);
    const d = c.end - c.start;
    f.push(`[t${i}]atrim=${c.start.toFixed(3)}:${c.end.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=0.015,afade=t=out:st=${Math.max(0, d - 0.02).toFixed(3)}:d=0.02[u${i}]`);
  });
  if (ex.background) {
    const { c0, c1 } = ex.background;
    f.push(
      `gradients=size=${W}x${H}:rate=30:duration=${(total + 0.5).toFixed(2)}:c0=${c0}:c1=${c1}:x0=0:y0=0:x1=${W}:y1=${H}:speed=0.015,setsar=1,format=yuv420p[v]`,
    );
  } else {
    f.push(`${cuts.map((_, i) => `[v${i}]`).join('')}concat=n=${n}:v=1:a=0,setpts=PTS/${PREGACAO_SPEED},fps=30,format=gbrp,${correction}[cc]`);
    f.push(lutChain('cc', 'lut', lutId, strength));
    const grain = ex.grain ?? look.grain;
    const fx = ex.effects ? ex.effects(ctx) : '';
    f.push(
      `[lut]${bright}unsharp=5:5:0.3,${ex.grade ? `${ex.grade},` : ''}${ex.compose ? `${ex.compose(ctx)},` : ''}${vig}${letterbox}${hook && dim > 0 ? `drawbox=c=black@${dim.toFixed(2)}:t=fill:enable='lt(t,${hook.end.toFixed(2)})',` : ''}` +
        `${grain ? `noise=alls=${grain}:allf=t,` : ''}${fx ? `${fx},` : ''}format=yuv420p[v]`,
    );
  }
  const voice = `${cuts.map((_, i) => `[u${i}]`).join('')}concat=n=${n}:v=0:a=1,atempo=${PREGACAO_SPEED},aresample=44100,aformat=channel_layouts=stereo`;
  if (ex.music === false) {
    f.push(`${voice},loudnorm=I=-14:TP=-1.0:LRA=9[a]`);
  } else {
    f.push(`${voice},asplit[voz][sc]`);
    f.push('[1:a]volume=-15dB,aformat=channel_layouts=stereo,afade=t=in:d=1.5[mus]');
    f.push('[mus][sc]sidechaincompress=threshold=0.03:ratio=5:attack=20:release=400[musd]');
    f.push('[voz][musd]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=9[a]');
  }
  const graded = `${input.out}.base.mp4`;
  const maskFile = `${input.out}.mask.mp4`;
  const frontAss = input.assPath;
  const backAss = `${input.assPath}.back.ass`;
  try {
    await run('ffmpeg', [
      '-y', '-v', 'error',
      '-ss', Math.max(0, input.offsetSec).toFixed(3), '-t', input.durationSec.toFixed(3), '-i', input.clean,
      ...(ex.music === false ? [] : ['-stream_loop', '-1', '-i', MUSIC_FILE]),
      '-filter_complex', f.join(';'),
      '-map', '[v]', '-map', '[a]',
      '-t', total.toFixed(3),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '192k',
      graded,
    ]);
    const parts = splitAss(ass);
    const hasBack = input.behind && parts.back.includes('Dialogue:');
    const masked = hasBack ? await segmentPerson(graded, maskFile) : false;
    const fontsdir = escapeFilterPath(FONTS_DIR);
    let chain: string;
    if (masked) {
      await input.writeAss(frontAss, parts.front);
      await input.writeAss(backAss, parts.back);
      chain =
        `[0:v]split[bg][fg];[bg]ass='${escapeFilterPath(backAss)}':fontsdir='${fontsdir}'[bgt];` +
        `[1:v]format=gray,scale=${W}:${H}[m];[fg][m]alphamerge[p];[bgt][p]overlay=format=auto,` +
        `ass='${escapeFilterPath(frontAss)}':fontsdir='${fontsdir}',format=yuv420p[v]`;
    } else {
      await input.writeAss(frontAss, ass);
      chain = `[0:v]ass='${escapeFilterPath(frontAss)}':fontsdir='${fontsdir}',format=yuv420p[v]`;
    }
    await run('ffmpeg', [
      '-y', '-v', 'error', '-i', graded, ...(masked ? ['-i', maskFile] : []),
      '-filter_complex', chain, '-map', '[v]', '-map', '0:a',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
      '-c:a', 'copy', '-movflags', '+faststart',
      input.out,
    ]);
  } finally {
    await rm(graded, { force: true });
    await rm(maskFile, { force: true });
    await rm(backAss, { force: true });
  }
}

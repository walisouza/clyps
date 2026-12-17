import { resolveKeywords } from './keywords.js';
import { assTime, clean, type BurnCtx, type BurnExtra, type TemplateId } from './pregacao.js';
import type { CaptionSettings, CaptionSize, Word } from './types.js';

/**
 * Catálogo de modelos: o usuário escolhe, clica e o Clyps aplica no corte, tudo com ffmpeg, sem IA e sem custo.
 * Cada modelo é uma receita (dados), em cima do render dos templates (server/src/pregacao.ts):
 *   base      template que dá a legenda/ritmo/cor de partida (e a trilha, nos modelos de igreja)
 *   lut       LUT de cor (server/assets/luts); 'none' = sem LUT, 'auto' = o do template
 *   filtro    filtro ffmpeg extra de cor, aplicado depois do LUT
 *   legenda   legenda própria (frase, palavra, chave, podcast); sem isso usa a do template base
 *   fundo     recomposição do quadro (gradiente só com áudio, desfoque, podcast)
 *   efeitos   ritmo: zoom punch, flash nos cortes, glitch
 * Para criar um modelo novo, acrescente uma receita em MODELOS (veja docs/MODELOS.md).
 */

export type Categoria = 'cor' | 'texto' | 'ritmo' | 'formato' | 'igreja';
/** Categoria dos modelos que o usuário salvou (server/src/meus-modelos.ts); não existe em MODELOS. */
export const CATEGORIA_MEUS = 'meus';
export type Efeito = 'zoom' | 'flash' | 'glitch';

export type LegendaModelo = {
  /** frase: até 4 palavras com a falada em destaque; palavra: uma por vez; chave: palavra-chave gigante; podcast: título fixo + frase. */
  tipo: 'frase' | 'palavra' | 'chave' | 'podcast';
  /** Cor (#RRGGBB) das palavras-chave (ou, em palavra/chave, da palavra em destaque). */
  destaque?: string;
  /** Pinta as palavras-chave com `destaque` dentro da frase. */
  chaves?: boolean;
  /** Frase no centro do quadro, em vez de embaixo. */
  centro?: boolean;
  /** Tamanho relativo (1 = normal). */
  tamanho?: number;
};

export type Modelo = {
  id: string;
  nome: string;
  categoria: Categoria;
  descricao: string;
  emAlta: boolean;
  base: TemplateId;
  lut?: string;
  lutForca?: number;
  filtro?: string;
  /** Grão (0 a 20). */
  grao?: number;
  /** Força da vinheta (0 a 150, 100 = a do template). */
  vinheta?: number;
  /** Trilha de fundo (padrão: só nos modelos de igreja e no cinema). */
  musica?: boolean;
  legenda?: LegendaModelo;
  fundo?: 'gradiente' | 'desfoque' | 'podcast';
  efeitos?: Efeito[];
};

const AMARELO = '#FFD21F';

export const MODELOS: Modelo[] = [
  // ── Cor ──
  {
    id: 'preto-e-branco', nome: 'Preto e branco', categoria: 'cor', emAlta: false, base: 'limpo', lut: 'none',
    descricao: 'Imagem em preto e branco, com contraste forte e grão leve.',
    filtro: "hue=s=0,eq=contrast=1.18:brightness=-0.02,curves=master='0/0 0.25/0.17 0.5/0.5 0.75/0.85 1/1'",
    grao: 9, vinheta: 110, legenda: { tipo: 'frase' },
  },
  {
    id: 'pb-palavra-cor', nome: 'P&B + palavra colorida', categoria: 'cor', emAlta: true, base: 'limpo', lut: 'none',
    descricao: 'Preto e branco com as palavras-chave em amarelo.',
    filtro: "hue=s=0,eq=contrast=1.18:brightness=-0.02,curves=master='0/0 0.25/0.17 0.5/0.5 0.75/0.85 1/1'",
    grao: 8, vinheta: 110, legenda: { tipo: 'frase', destaque: AMARELO, chaves: true },
  },
  {
    id: 'duotone-azul', nome: 'Duotone azul', categoria: 'cor', emAlta: false, base: 'limpo', lut: 'none',
    descricao: 'Pretos marinho e claros azul-gelo: a cara do Clyps.',
    filtro: "hue=s=0,eq=contrast=1.1,curves=r='0/0.02 1/0.8':g='0/0.07 1/0.93':b='0/0.2 1/1'",
    grao: 4, vinheta: 90, legenda: { tipo: 'frase', destaque: '#9CC4FF', chaves: true },
  },
  {
    id: 'vibrante', nome: 'Colorido vibrante', categoria: 'cor', emAlta: false, base: 'limpo', lut: 'none',
    descricao: 'Cores bem vivas e pele com vida.',
    filtro: 'eq=saturation=1.4:contrast=1.06:brightness=0.01,vibrance=intensity=0.55',
    grao: 0, vinheta: 60, legenda: { tipo: 'frase', destaque: AMARELO, chaves: true },
  },
  {
    id: 'vintage-quente', nome: 'Quente vintage', categoria: 'cor', emAlta: false, base: 'limpo', lut: 'zion_claro', lutForca: 60,
    descricao: 'Tons quentes de filme antigo, com grão e vinheta.',
    filtro: "curves=master='0/0.05 0.5/0.5 1/0.93',colorbalance=rs=0.05:bs=-0.07:rm=0.06:bm=-0.05:rh=0.06:bh=-0.08,eq=saturation=0.92",
    grao: 12, vinheta: 140, legenda: { tipo: 'frase' },
  },
  {
    id: 'frio-noturno', nome: 'Frio noturno', categoria: 'cor', emAlta: false, base: 'limpo', lut: 'none',
    descricao: 'Azulado, escuro e com contraste: clima de noite.',
    filtro: "curves=r='0/0 0.5/0.43 1/0.9':g='0/0 0.5/0.49 1/0.97':b='0/0.05 0.5/0.57 1/1',eq=contrast=1.14:brightness=-0.045:saturation=0.88",
    grao: 5, vinheta: 130, legenda: { tipo: 'frase', destaque: '#8FD3FF', chaves: true },
  },

  // ── Texto ──
  {
    id: 'so-texto', nome: 'Só texto', categoria: 'texto', emAlta: true, base: 'limpo', lut: 'none',
    descricao: 'Fundo azul escuro e a fala em letras grandes, palavra por palavra. Só o áudio do corte.',
    fundo: 'gradiente', legenda: { tipo: 'palavra', destaque: AMARELO },
  },
  {
    id: 'texto-desfoque', nome: 'Texto no desfoque', categoria: 'texto', emAlta: false, base: 'limpo', lut: 'none',
    descricao: 'O vídeo desfocado e escurecido ao fundo, com a frase grande no centro.',
    fundo: 'desfoque', vinheta: 80, legenda: { tipo: 'frase', centro: true, tamanho: 1.8, destaque: AMARELO, chaves: true },
  },
  {
    id: 'palavra-gigante', nome: 'Palavra-chave gigante', categoria: 'texto', emAlta: true, base: 'limpo', lut: 'none',
    descricao: 'As palavras-chave aparecem enormes no centro, enquanto a fala segue embaixo.',
    filtro: 'eq=brightness=-0.05:contrast=1.08', vinheta: 120, legenda: { tipo: 'chave', destaque: AMARELO },
  },

  // ── Ritmo ──
  {
    id: 'zoom-punch', nome: 'Zoom punch', categoria: 'ritmo', emAlta: true, base: 'limpo', lut: 'none',
    descricao: 'Um zoom rápido (1,12x) a cada palavra-chave, para dar impacto.',
    filtro: 'eq=contrast=1.06:saturation=1.08', vinheta: 90, legenda: { tipo: 'frase', destaque: AMARELO, chaves: true },
    efeitos: ['zoom'],
  },
  {
    id: 'flash-cortes', nome: 'Flash nos cortes', categoria: 'ritmo', emAlta: false, base: 'limpo', lut: 'none',
    descricao: 'Um flash branco curto em cada corte do ritmo.',
    filtro: 'eq=contrast=1.08:saturation=1.1', vinheta: 90, legenda: { tipo: 'frase' }, efeitos: ['flash'],
  },
  {
    id: 'glitch', nome: 'Glitch', categoria: 'ritmo', emAlta: false, base: 'limpo', lut: 'none',
    descricao: 'Cores que se separam e ruído digital nas trocas.',
    filtro: 'eq=contrast=1.1:saturation=1.05', grao: 5, legenda: { tipo: 'frase', destaque: '#6FE7FF', chaves: true }, efeitos: ['glitch'],
  },

  // ── Formato ──
  {
    id: 'cinema-letterbox', nome: 'Cinema letterbox', categoria: 'formato', emAlta: false, base: 'cinema', musica: true,
    descricao: 'Faixas pretas de cinema, palavras espalhadas e cor de filme.',
  },
  {
    id: 'podcast', nome: 'Podcast', categoria: 'formato', emAlta: false, base: 'limpo', lut: 'none',
    descricao: 'Vídeo no alto, título fixo grande e a legenda embaixo, sobre fundo escuro.',
    fundo: 'podcast', vinheta: 0, legenda: { tipo: 'podcast', destaque: '#8FB6FF', chaves: true },
  },

  // ── Igreja (os templates) ──
  { id: 'pregacao', nome: 'Pregação', categoria: 'igreja', emAlta: false, base: 'pregacao', musica: true, descricao: 'Cortes nas pausas, legenda em duas camadas, cor de palco e trilha.' },
  { id: 'impacto', nome: 'Impacto', categoria: 'igreja', emAlta: false, base: 'impacto', musica: true, descricao: 'Palavras empilhadas em caixa alta, a forte em vermelho.' },
  { id: 'limpo', nome: 'Limpo', categoria: 'igreja', emAlta: false, base: 'limpo', musica: true, descricao: 'Legenda discreta e cor azulada, sem exagero.' },
  { id: 'jovem', nome: 'Jovem', categoria: 'igreja', emAlta: false, base: 'jovem', musica: true, descricao: 'Caixa alta condensada com brilho e cor de filme.' },
];

export const CATEGORIAS: { id: Categoria; nome: string }[] = [
  { id: 'cor', nome: 'Cor' },
  { id: 'texto', nome: 'Texto' },
  { id: 'ritmo', nome: 'Ritmo' },
  { id: 'formato', nome: 'Formato' },
  { id: 'igreja', nome: 'Igreja' },
];

export const getModelo = (id: string): Modelo | undefined => MODELOS.find((m) => m.id === id);

// ── Legenda dos modelos ──

const FONT_BOLD = 'Archivo XBold Z';
const FONT_COND = 'Anton';

/** #RRGGBB para o formato do ASS (&HBBGGRR&). */
export function assColor(hex: string): string {
  const h = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : 'FFFFFF';
  return `&H${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}&`.toUpperCase();
}

type Item = { w: Word; key: boolean; text: string };

function assHeader(W: number, H: number, styles: { name: string; font: string; size: number; outline: number }[]): string[] {
  return [
    '[Script Info]', 'ScriptType: v4.00+', `PlayResX: ${W}`, `PlayResY: ${H}`, 'WrapStyle: 0', 'ScaledBorderAndShadow: yes', '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    ...styles.map(
      (s) => `Style: ${s.name},${s.font},${s.size},&H00FFFFFF,&H00FFFFFF,&H00000000,&H96000000,0,0,0,0,100,100,0,0,1,${s.outline},${Math.round(s.size * 0.03)},5,${Math.round(W * 0.06)},${Math.round(W * 0.06)},0,1`,
    ),
    '', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];
}

/** Agrupa em frases curtas: quebra em pausas, pontuação ou ao passar de `max` palavras. */
function groupItems(items: Item[], max: number): Item[][] {
  const out: Item[][] = [];
  let cur: Item[] = [];
  items.forEach((it, i) => {
    cur.push(it);
    const next = items[i + 1];
    const brk = !next || next.w.start - it.w.end > 0.45 || /[.!?…,;:]["”']?$/.test(it.w.word.trim());
    if (brk || cur.length >= max) {
      out.push(cur);
      cur = [];
    }
  });
  if (cur.length) out.push(cur);
  return out;
}

const upper = (t: string) => t.toLocaleUpperCase('pt-BR');
const fitSize = (text: string, size: number, maxW: number, em: number) => {
  const w = text.length * size * em;
  return w <= maxW ? size : Math.max(Math.round(size * 0.5), Math.floor((size * maxW) / w));
};

/** Legenda ASS de um modelo, nos tempos do vídeo final (ctx.words). */
export function buildModelAss(ctx: BurnCtx, m: Modelo, title: string | undefined, scale: number, keywords?: string[] | null): string {
  const L = m.legenda!;
  const { width: W, height: H } = ctx;
  const k = Math.min(2, Math.max(0.5, scale)) * (L.tamanho ?? 1);
  const keys = resolveKeywords(ctx.words, keywords);
  const accent = L.destaque ? assColor(L.destaque) : null;
  const items: Item[] = ctx.words
    .map((w, i) => ({ w, key: keys.has(i), text: clean(w.word) }))
    .filter((it) => it.text);
  const events: string[] = [];
  const POP = '\\fscx90\\fscy90\\t(0,110,\\fscx100\\fscy100)';
  const ev = (layer: number, a: number, b: number, style: string, x: number, y: number, tags: string, text: string) => {
    if (b - a < 0.02) return;
    events.push(`Dialogue: ${layer},${assTime(a)},${assTime(b)},${style},,0,0,0,,{\\an5\\pos(${Math.round(x)},${Math.round(y)})${tags}}${text}`);
  };

  /** Frase com a palavra falada em destaque (as já ditas e as próximas ficam num cinza claro). */
  const frase = (list: Item[], y: number, size: number, style: string, maxWords: number, layer: number) => {
    const groups = groupItems(list, maxWords);
    groups.forEach((g, gi) => {
      const nextStart = groups[gi + 1]?.[0].w.start;
      const last = g[g.length - 1].w;
      const end = nextStart !== undefined && nextStart - last.end < 0.8 ? nextStart - 0.03 : last.end + 0.3;
      g.forEach((it, j) => {
        const a = it.w.start - 0.03;
        const b = j + 1 < g.length ? g[j + 1].w.start - 0.03 : end;
        const text = g
          .map((x, n) => {
            const keyCol = L.chaves && accent && x.key;
            const col = keyCol ? accent : n === j ? '&HFFFFFF&' : '&HC9C9C9&';
            const t = L.tipo === 'podcast' || L.centro ? upper(x.text) : x.text;
            return `{\\1c${col}}${t}`;
          })
          .join(' ');
        ev(layer, a, b, style, W / 2, y, `\\fs${size}${j === 0 ? '\\fad(60,0)' : ''}`, text);
      });
    });
  };

  if (L.tipo === 'frase') {
    const size = Math.round(W * 0.078 * k);
    const y = L.centro ? H * 0.5 : H * 0.74;
    frase(items, y, size, 'Frase', L.centro ? 3 : 4, 0);
    return [...assHeader(W, H, [{ name: 'Frase', font: FONT_BOLD, size, outline: Math.max(3, Math.round(size * 0.075)) }]), ...events, ''].join('\n');
  }

  if (L.tipo === 'palavra') {
    const size = Math.round(W * 0.23 * k);
    items.forEach((it, i) => {
      const next = items[i + 1];
      const a = it.w.start - 0.02;
      const b = next && next.w.start - it.w.end < 0.5 ? next.w.start - 0.02 : it.w.end + 0.2;
      const t = upper(it.text);
      const col = it.key && accent ? accent : '&HFFFFFF&';
      ev(0, a, b, 'Palavra', W / 2, H * 0.5, `\\1c${col}\\fs${fitSize(t, size, W * 0.9, 0.66)}${POP}`, t);
    });
    return [...assHeader(W, H, [{ name: 'Palavra', font: FONT_COND, size, outline: 0 }]), ...events, ''].join('\n');
  }

  if (L.tipo === 'chave') {
    const small = Math.round(W * 0.062 * k);
    const big = Math.round(W * 0.23 * k);
    frase(items, H * 0.8, small, 'Frase', 4, 0);
    const kws = items.filter((it) => it.key);
    kws.forEach((it, i) => {
      const next = kws[i + 1];
      const b = Math.min(it.w.end + 0.55, next ? next.w.start - 0.05 : Infinity);
      const t = upper(it.text);
      ev(2, it.w.start - 0.03, b, 'Gigante', W / 2, H * 0.42, `\\1c${accent ?? '&HFFFFFF&'}\\fs${fitSize(t, big, W * 0.92, 0.62)}\\fad(40,60)${POP}`, t);
    });
    return [
      ...assHeader(W, H, [
        { name: 'Frase', font: FONT_BOLD, size: small, outline: Math.max(3, Math.round(small * 0.08)) },
        { name: 'Gigante', font: FONT_COND, size: big, outline: Math.round(big * 0.035) },
      ]),
      ...events,
      '',
    ].join('\n');
  }

  // podcast: título fixo grande sob o vídeo e a legenda embaixo
  const small = Math.round(W * 0.062 * k);
  const tsize = Math.round(W * 0.092);
  const { y: stripBottom } = podcastBox(W, H);
  const lines: string[] = [];
  let cur = '';
  for (const w of upper(clean(title ?? '')).replace(/[.!?…]+$/, '').split(/\s+/).filter(Boolean)) {
    if (cur && (cur + ' ' + w).length > 17) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  const shown = lines.slice(0, 3);
  shown.forEach((l, i) => {
    ev(0, 0, ctx.duration + 1, 'Titulo', W / 2, stripBottom + H * 0.045 + tsize * 0.55 + i * tsize * 1.0, `\\fs${fitSize(l, tsize, W * 0.9, 0.5)}`, l);
  });
  frase(items, H * 0.82, small, 'Frase', 4, 1);
  return [
    ...assHeader(W, H, [
      { name: 'Titulo', font: FONT_COND, size: tsize, outline: 0 },
      { name: 'Frase', font: FONT_BOLD, size: small, outline: Math.max(2, Math.round(small * 0.06)) },
    ]),
    ...events,
    '',
  ].join('\n');
}

/** Caixa do vídeo no modelo Podcast: faixa no terço de cima. `y` = borda de baixo. */
function podcastBox(W: number, H: number) {
  const h = Math.round((H * 0.36) / 2) * 2;
  const top = Math.round((H * 0.07) / 2) * 2;
  return { w: W, h, top, y: top + h };
}

// ── Efeitos de ritmo ──

const f2 = (n: number) => n.toFixed(2);

/** Instantes de corte do ritmo; sem cortes suficientes, usa as palavras-chave. */
function beatTimes(ctx: BurnCtx, minCuts: number, keywords?: string[] | null): number[] {
  if (ctx.cutTimes.length >= minCuts) return ctx.cutTimes;
  const keys = [...resolveKeywords(ctx.words, keywords)].map((i) => ctx.words[i].start);
  return [...ctx.cutTimes, ...keys].sort((a, b) => a - b);
}

export function efeitosFilter(efeitos: Efeito[], ctx: BurnCtx, keywords?: string[] | null): string {
  const { width: W, height: H } = ctx;
  const out: string[] = [];
  if (efeitos.includes('zoom')) {
    const times = [...resolveKeywords(ctx.words, keywords)].map((i) => ctx.words[i].start).sort((a, b) => a - b).slice(0, 60);
    if (times.length) {
      // 1,12x de repente em cada palavra-chave, voltando a 1x em ~0,4 s.
      const terms = times.map((a) => `between(t,${f2(a)},${f2(a + 0.4)})*pow(1-(t-${f2(a)})/0.4,2)`).join('+');
      const z = `(1+0.12*(${terms}))`;
      out.push(`scale=w='2*round(${W}*${z}/2)':h='2*round(${H}*${z}/2)':eval=frame:flags=bilinear,crop=${W}:${H},setsar=1`);
    }
  }
  if (efeitos.includes('flash')) {
    const times = beatTimes(ctx, 3, keywords).slice(0, 60);
    if (times.length) {
      out.push(`drawbox=x=0:y=0:w=iw:h=ih:c=white@0.6:t=fill:enable='${times.map((a) => `between(t,${f2(a)},${f2(a + 0.09)})`).join('+')}'`);
    }
  }
  if (efeitos.includes('glitch')) {
    const times = beatTimes(ctx, 99, keywords).slice(0, 60);
    if (times.length) {
      const en = times.map((a) => `between(t,${f2(a)},${f2(a + 0.16)})`).join('+');
      out.push(`rgbashift=rh=-18:bh=18:gv=7:enable='${en}'`, `noise=alls=38:allf=t+u:enable='${en}'`);
    }
  }
  return out.join(',');
}

// ── Montagem do render ──

/** Ajustes extras do render (cor, legenda, fundo e efeitos) para o burnPregacao. */
export function modeloExtra(m: Modelo, opts: { title?: string; scale?: number; /** Palavras-chave escolhidas no editor; sem isso, as automáticas. */ keywords?: string[] | null } = {}): BurnExtra | undefined {
  const extra: BurnExtra = { music: m.musica ?? false };
  if (m.filtro) extra.grade = m.filtro;
  if (m.grao !== undefined) extra.grain = m.grao;
  if (m.legenda) extra.ass = (ctx) => buildModelAss(ctx, m, opts.title, opts.scale ?? 1, opts.keywords);
  if (m.fundo === 'gradiente') extra.background = { c0: '0x06122f', c1: '0x1b46b8' };
  if (m.fundo === 'desfoque') {
    extra.compose = (ctx) =>
      `scale=trunc(iw/8)*2:trunc(ih/8)*2,gblur=sigma=9,scale=${ctx.width}:${ctx.height}:flags=bilinear,eq=brightness=-0.24:saturation=0.9`;
  }
  if (m.fundo === 'podcast') {
    extra.compose = (ctx) => {
      const b = podcastBox(ctx.width, ctx.height);
      const cy = Math.max(0, Math.round((ctx.height - b.h) * 0.22));
      return (
        `crop=${b.w}:${b.h}:0:${cy},pad=${ctx.width}:${ctx.height}:0:${b.top}:color=0x0a1124,` +
        `drawbox=x=0:y=${b.y}:w=${ctx.width}:h=6:c=0x2463eb:t=fill`
      );
    };
  }
  if (m.efeitos?.length) extra.effects = (ctx) => efeitosFilter(m.efeitos!, ctx, opts.keywords);
  return extra;
}

/** Legenda do corte com os ajustes do modelo (LUT, vinheta…); nos modelos de igreja, mantém os ajustes do corte. */
export function modeloCaptions(m: Modelo, base: CaptionSettings): CaptionSettings {
  if (m.categoria === 'igreja') return { ...base, enabled: true, style: m.base, behind: false };
  const size: CaptionSize = 'medium';
  return {
    ...base,
    enabled: true,
    style: m.base,
    size,
    lut: m.lut ?? 'auto',
    lutStrength: m.lutForca ?? 100,
    vignette: m.vinheta ?? 100,
    brightness: 0,
    hookDim: 0,
    autoColor: true,
    behind: false,
  };
}

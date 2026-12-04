export type Word = { word: string; start: number; end: number };

export type Aspect = '9:16' | '1:1' | '4:5' | 'original';
export type Layout = 'fill' | 'blur';
/** `pregacao`: template completo do estilo de referência (docs/estilo-zion.md), não só a legenda. */
export type CaptionStyle = 'karaoke' | 'bold' | 'minimal' | 'pregacao' | 'impacto' | 'limpo' | 'jovem' | 'cinema' | 'none';
export type CaptionPosition = 'bottom' | 'center' | 'top';
export type ClipLength = 'short' | 'medium' | 'long';
export type CaptionSize = 'small' | 'medium' | 'large';
export const CAPTION_SCALE: Record<CaptionSize, number> = { small: 0.8, medium: 1, large: 1.3 };
/** Tom do template Pregação, a partir dos reels de referência: escuro (palco), meio (azul de adoração), claro (testemunho). */
export type CaptionTone = 'escuro' | 'meio' | 'claro';
export const CAPTION_TONES = ['escuro', 'meio', 'claro'] as const;
/** Espaço extra entre a linha pequena e a palavra-chave do template (px num quadro 1080x1920). */
export const LINE_GAP_RANGE = [-60, 200] as const;
/** LUTs do editor (server/assets/luts) mais 'auto' (o do template) e 'none'. */
export const LUT_CHOICES = ['auto', 'none', 'natural', 'zion_escuro', 'zion_azul', 'zion_claro', 'dunamis_impacto', 'vox_filme', 'guisolfi_cinema'] as const;
export type AudioEnhance = 'off' | 'light' | 'strong' | 'auphonic';

export type JobOptions = {
  language: 'pt' | 'en' | 'es';
  maxClips: number;
  clipLength: ClipLength;
  aspect: Aspect;
  layout: Layout;
  captionStyle: CaptionStyle;
  captionPosition: CaptionPosition;
  highlightColor: string;
  captionSize: CaptionSize;
  captionTone: CaptionTone;
  audioEnhance: AudioEnhance;
  context?: string;
};

export type Selection = {
  start: number;
  end: number;
  title: string;
  reason: string;
  score: number;
  /** Texto sugerido para o post nas redes sociais. */
  post?: string;
  /** Energia do trecho (0 a 100), calculada pelo áudio. */
  energy?: number;
};

export const LENGTH_RANGES: Record<ClipLength, [number, number]> = {
  short: [15, 40],
  medium: [30, 60],
  long: [45, 90],
};

export function normalizeOptions(raw: unknown): JobOptions {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pick = <T extends string>(v: unknown, allowed: readonly T[], d: T): T =>
    allowed.includes(v as T) ? (v as T) : d;
  const maxClips = Math.round(Number(o.maxClips));
  return {
    language: pick(o.language, ['pt', 'en', 'es'] as const, 'pt'),
    maxClips: Number.isFinite(maxClips) ? Math.min(20, Math.max(1, maxClips)) : 6,
    clipLength: pick(o.clipLength, ['short', 'medium', 'long'] as const, 'medium'),
    aspect: pick(o.aspect, ['9:16', '1:1', '4:5', 'original'] as const, '9:16'),
    layout: pick(o.layout, ['fill', 'blur'] as const, 'fill'),
    captionStyle: pick(o.captionStyle, ['karaoke', 'bold', 'minimal', 'pregacao', 'impacto', 'limpo', 'jovem', 'cinema', 'none'] as const, 'karaoke'),
    captionPosition: pick(o.captionPosition, ['bottom', 'center', 'top'] as const, 'bottom'),
    highlightColor: /^#[0-9a-fA-F]{6}$/.test(String(o.highlightColor)) ? String(o.highlightColor) : '#FFE14D',
    captionSize: pick(o.captionSize, ['small', 'medium', 'large'] as const, 'medium'),
    captionTone: pick(o.captionTone, CAPTION_TONES, 'escuro'),
    audioEnhance: pick(o.audioEnhance, ['off', 'light', 'strong', 'auphonic'] as const, 'light'),
    context: typeof o.context === 'string' && o.context.trim() ? o.context.trim().slice(0, 1000) : undefined,
  };
}

/** Legenda de um clipe já gerado (editável depois). */
export type CaptionSettings = {
  enabled: boolean;
  style: Exclude<CaptionStyle, 'none'>;
  position: CaptionPosition;
  highlightColor: string;
  size: CaptionSize;
  /** Só no template Pregação. */
  tone: CaptionTone;
  lineGap: number;
  /** Templates: força da vinheta (0 a 150%, 100 = a do template). */
  vignette: number;
  /** Templates: brilho extra (-30 a 30). */
  brightness: number;
  /** Templates: quanto o vídeo escurece atrás do gancho (0 a 90%). */
  hookDim: number;
  /** Templates: LUT ('auto' = o do template, 'none' ou um dos LUTs) e intensidade (0 a 100). */
  lut: string;
  lutStrength: number;
  /** Templates: correção automática de branco, exposição e ruído (celular). */
  autoColor: boolean;
  /** Templates: palavras grandes atrás da pessoa (rotoscopia). */
  behind: boolean;
};

/** Número inteiro dentro do intervalo; sem valor válido, usa o padrão. */
function num(v: unknown, min: number, max: number, d: number): number {
  if (v === null || v === undefined || v === '' || !Number.isFinite(Number(v))) return d;
  return Math.min(max, Math.max(min, Math.round(Number(v))));
}

export function normalizeCaptions(raw: unknown, fallback?: CaptionSettings): CaptionSettings {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const base: CaptionSettings = fallback ?? { enabled: true, style: 'karaoke', position: 'bottom', highlightColor: '#FFE14D', size: 'medium', tone: 'escuro', lineGap: 0, vignette: 100, brightness: 0, hookDim: 60, lut: 'auto', lutStrength: 100, autoColor: true, behind: false };
  const sizes = ['small', 'medium', 'large'] as const;
  const styles = ['karaoke', 'bold', 'minimal', 'pregacao', 'impacto', 'limpo', 'jovem', 'cinema'] as const;
  const positions = ['bottom', 'center', 'top'] as const;
  return {
    enabled: typeof o.enabled === 'boolean' ? o.enabled : base.enabled,
    style: styles.includes(o.style as any) ? (o.style as CaptionSettings['style']) : base.style,
    position: positions.includes(o.position as any) ? (o.position as CaptionPosition) : base.position,
    highlightColor: /^#[0-9a-fA-F]{6}$/.test(String(o.highlightColor)) ? String(o.highlightColor) : base.highlightColor,
    size: sizes.includes(o.size as any) ? (o.size as CaptionSize) : base.size,
    tone: CAPTION_TONES.includes(o.tone as any) ? (o.tone as CaptionTone) : (base.tone ?? 'escuro'),
    lineGap: Number.isFinite(Number(o.lineGap))
      ? Math.min(LINE_GAP_RANGE[1], Math.max(LINE_GAP_RANGE[0], Math.round(Number(o.lineGap))))
      : (base.lineGap ?? 0),
    vignette: num(o.vignette, 0, 150, base.vignette ?? 100),
    brightness: num(o.brightness, -30, 30, base.brightness ?? 0),
    hookDim: num(o.hookDim, 0, 90, base.hookDim ?? 60),
    lut: LUT_CHOICES.includes(String(o.lut) as any) ? String(o.lut) : (base.lut ?? 'auto'),
    lutStrength: num(o.lutStrength, 0, 100, base.lutStrength ?? 100),
    autoColor: typeof o.autoColor === 'boolean' ? o.autoColor : (base.autoColor ?? true),
    behind: typeof o.behind === 'boolean' ? o.behind : (base.behind ?? false),
  };
}

/** Configuração inicial da legenda a partir das opções do corte. */
export function captionsFromOptions(opts: JobOptions): CaptionSettings {
  return {
    enabled: opts.captionStyle !== 'none',
    style: opts.captionStyle === 'none' ? 'karaoke' : opts.captionStyle,
    position: opts.captionPosition,
    highlightColor: opts.highlightColor,
    size: opts.captionSize,
    tone: opts.captionTone ?? 'escuro',
    lineGap: 0,
    vignette: 100,
    brightness: 0,
    hookDim: 60,
    lut: 'auto',
    lutStrength: 100,
    autoColor: true,
    behind: false,
  };
}

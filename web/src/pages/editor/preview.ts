import type { CaptionSettings } from '../../lib/types';

/**
 * Prévia de cor do editor: um filtro CSS aproximado do LUT/tom/brilho escolhidos. Serve só para ter uma ideia
 * enquanto o usuário ajusta; o resultado de verdade (LUT, vinheta, grão) sai do servidor ao salvar.
 */

type Look = { gray?: number; sepia?: number; sat?: number; contrast?: number; bright?: number; hue?: number };

const LOOKS: Record<string, Look> = {
  natural: { sat: 1.05, contrast: 1.02 },
  zion_escuro: { contrast: 1.14, bright: 0.9, sat: 0.9, hue: -4 },
  zion_azul: { contrast: 1.06, bright: 0.97, sat: 0.95, sepia: 0.22, hue: 170 },
  zion_claro: { contrast: 0.96, bright: 1.08, sat: 1.1, sepia: 0.12 },
  dunamis_impacto: { contrast: 1.25, sat: 1.2, bright: 0.95 },
  vox_filme: { contrast: 1.1, sat: 1.2, sepia: 0.15, hue: -8 },
  guisolfi_cinema: { contrast: 1.15, sat: 0.85, bright: 0.95, sepia: 0.1, hue: 10 },
};

const TONE_LUT = { escuro: 'zion_escuro', meio: 'zion_azul', claro: 'zion_claro' } as const;
/** LUT que cada template usa quando está em "Automático" (server/src/pregacao.ts, TEMPLATE_LOOK). */
const TEMPLATE_LUT: Record<string, string> = { impacto: 'dunamis_impacto', limpo: 'zion_azul', jovem: 'vox_filme', cinema: 'guisolfi_cinema' };

export const TEMPLATES = ['pregacao', 'impacto', 'limpo', 'jovem', 'cinema'];
export const isTemplateStyle = (s: string) => TEMPLATES.includes(s);

const mix = (v: number | undefined, id: number, k: number) => id + ((v ?? id) - id) * k;

/** Filtro CSS para o <video>; '' quando o render não aplicaria cor (legenda desligada ou estilo que não é template). */
export function colorFilter(c: CaptionSettings): string {
  if (!c.enabled || !isTemplateStyle(c.style)) return '';
  const lutId = c.lut ?? 'auto';
  const id = lutId === 'auto' ? (c.style === 'pregacao' ? TONE_LUT[c.tone ?? 'escuro'] : TEMPLATE_LUT[c.style]) : lutId;
  const look = id && id !== 'none' ? LOOKS[id] : undefined;
  const k = Math.min(1, Math.max(0, (c.lutStrength ?? 100) / 100));
  const parts: string[] = [];
  if (look) {
    if (look.gray) parts.push(`grayscale(${(look.gray * k).toFixed(2)})`);
    if (look.sepia) parts.push(`sepia(${(look.sepia * k).toFixed(2)})`);
    parts.push(`saturate(${mix(look.sat, 1, k).toFixed(2)})`);
    parts.push(`contrast(${mix(look.contrast, 1, k).toFixed(2)})`);
    parts.push(`brightness(${mix(look.bright, 1, k).toFixed(2)})`);
    if (look.hue) parts.push(`hue-rotate(${Math.round(look.hue * k)}deg)`);
  }
  const b = c.brightness ?? 0;
  if (b) parts.push(`brightness(${(1 + b / 150).toFixed(2)})`);
  return parts.join(' ');
}

/** Força (0 a 0,7) do escurecimento das bordas, a partir da vinheta de 0 a 150%. */
export const vignetteAlpha = (c: CaptionSettings): number =>
  c.enabled && isTemplateStyle(c.style) ? Math.min(0.7, ((c.vignette ?? 100) / 100) * 0.4) : 0;

/** Onde a interface de cada rede cobre o vídeo (aproximado, em % do quadro). */
export const SAFE_ZONES = {
  reels: { label: 'Reels', top: 14, bottom: 20, right: 15 },
  tiktok: { label: 'TikTok', top: 10, bottom: 22, right: 17 },
  shorts: { label: 'Shorts', top: 12, bottom: 18, right: 14 },
} as const;
export type SafePlatform = keyof typeof SAFE_ZONES;

/** Troca de palavras entre o texto original e o editado (mesmo número de palavras): pares "antes → depois". */
export function wordSwaps(before: string, after: string): { from: string; to: string }[] {
  const a = before.trim().split(/\s+/).filter(Boolean);
  const b = after.trim().split(/\s+/).filter(Boolean);
  if (a.length !== b.length) return [];
  const strip = (w: string) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  const out: { from: string; to: string }[] = [];
  a.forEach((w, i) => {
    const f = strip(w);
    const t = strip(b[i]);
    if (f && t && f !== t && !/\s/.test(f + t) && f.toLocaleLowerCase('pt-BR') !== t.toLocaleLowerCase('pt-BR') && !out.some((o) => o.from === f)) out.push({ from: f, to: t });
  });
  return out.slice(0, 3);
}

export const fmt = (t: number): string => {
  const s = Math.max(0, t);
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`;
};

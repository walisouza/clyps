import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/**
 * Cor dos templates, em duas etapas (como um colorista faria; ver skills color-grade-ai e color-correct):
 *  1. Correção automática por clipe, medida em quadros do próprio vídeo: balanço de branco (Shades of Gray, p=6),
 *     exposição (mediana da luminância), ponto de preto e realce estourado. Feita para celular (Samsung):
 *     tira ruído leve e não reforça a nitidez que o aparelho já exagera.
 *  2. Look criativo por LUT .cube (server/assets/luts), com intensidade ajustável.
 */

export const LUT_IDS = ['natural', 'zion_escuro', 'zion_azul', 'zion_claro', 'dunamis_impacto', 'vox_filme', 'guisolfi_cinema'] as const;
export type LutId = (typeof LUT_IDS)[number];
export const LUTS_DIR = fileURLToPath(new URL('../assets/luts/', import.meta.url));

export type Measure = { median: number; p1: number; p99: number; gains: [number, number, number] };

/** Lê `frames` quadros pequenos (64 px de largura) espalhados pelo trecho e mede a imagem. */
export async function measureClip(file: string, offsetSec: number, durationSec: number, frames = 8): Promise<Measure | null> {
  const w = 64;
  const fps = Math.max(0.2, frames / Math.max(1, durationSec));
  const buf = await new Promise<Buffer>((resolve, reject) => {
    const p = spawn('ffmpeg', [
      '-v', 'error', '-ss', Math.max(0, offsetSec).toFixed(3), '-t', durationSec.toFixed(3), '-i', file,
      '-vf', `fps=${fps.toFixed(4)},scale=${w}:-2,format=rgb24`, '-frames:v', String(frames), '-f', 'rawvideo', '-',
    ]);
    const chunks: Buffer[] = [];
    p.stdout.on('data', (c: Buffer) => chunks.push(c));
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error(`ffmpeg saiu com ${code}`))));
  }).catch(() => null);
  if (!buf || buf.length < 300) return null;
  const lum: number[] = [];
  let sr = 0, sg = 0, sb = 0;
  for (let i = 0; i + 2 < buf.length; i += 3) {
    const r = buf[i] / 255, g = buf[i + 1] / 255, b = buf[i + 2] / 255;
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    lum.push(y);
    // Balanço de branco: ignora pretos, estourados e pixels muito saturados (pele, figurino).
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (y > 0.08 && mx < 0.97 && mx - mn < 0.35) {
      sr += r ** 6; sg += g ** 6; sb += b ** 6;
    }
  }
  lum.sort((a, b) => a - b);
  const q = (p: number) => lum[Math.min(lum.length - 1, Math.floor(p * lum.length))];
  const mr = sr ** (1 / 6), mg = sg ** (1 / 6), mb = sb ** (1 / 6);
  const avg = (mr + mg + mb) / 3 || 1;
  const clampGain = (v: number) => Math.min(1.12, Math.max(0.88, v));
  const gains: [number, number, number] = mr && mg && mb ? [clampGain(avg / mr), clampGain(avg / mg), clampGain(avg / mb)] : [1, 1, 1];
  return { median: q(0.5), p1: q(0.01), p99: q(0.99), gains };
}

/** Filtros de correção a partir da medição (antes do LUT). */
export function correctionFilter(m: Measure | null): string {
  const f = ['hqdn3d=1.5:1.2:4:3']; // ruído de sensor de celular, leve para não "plastificar" a pele
  if (!m) return f.join(',');
  const [gr, gg, gb] = m.gains;
  // Só corrige o branco quando o desvio é perceptível (mais de 2%).
  if (Math.max(Math.abs(gr - 1), Math.abs(gg - 1), Math.abs(gb - 1)) > 0.02) {
    f.push(`colorchannelmixer=rr=${gr.toFixed(3)}:gg=${gg.toFixed(3)}:bb=${gb.toFixed(3)}`);
  }
  const pts: string[] = [];
  const black = m.p1 > 0.06 ? Math.min(0.1, m.p1 - 0.02) : 0; // preto lavado -> preto de verdade
  pts.push(`${black.toFixed(3)}/0`);
  if (m.p99 > 0.96) pts.push('0.78/0.76', '1/0.93'); // segura o realce estourado (parede branca, telão)
  else pts.push('1/1');
  f.push(`curves=master='${pts.join(' ')}'`);
  // Exposição: só corrige quando a mediana foge muito de 0,3–0,6 (escuro demais ou lavado), e com metade da força.
  if (m.median > 0.02 && m.median < 0.98 && (m.median < 0.3 || m.median > 0.6)) {
    const target = m.median < 0.3 ? 0.36 : 0.52;
    const gamma = Math.log(m.median) / Math.log(target);
    const g = Math.min(1.25, Math.max(0.85, 1 + (gamma - 1) * 0.5));
    if (Math.abs(g - 1) > 0.03) f.push(`eq=gamma=${g.toFixed(3)}`); // eq: saída = entrada^(1/gamma)
  }
  return f.join(',');
}

/** Cadeia "[in] -> [out]" que aplica o LUT com intensidade (0 a 1) misturando com o original. */
export function lutChain(input: string, output: string, lut: LutId | null, strength: number): string {
  if (!lut || strength <= 0.01) return `[${input}]null[${output}]`;
  const file = `${LUTS_DIR}${lut}.cube`.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
  if (strength >= 0.99) return `[${input}]lut3d='${file}':interp=tetrahedral[${output}]`;
  return (
    `[${input}]split[${input}_a][${input}_b];[${input}_b]lut3d='${file}':interp=tetrahedral[${input}_l];` +
    `[${input}_l][${input}_a]blend=all_mode=normal:all_opacity=${strength.toFixed(2)}[${output}]`
  );
}

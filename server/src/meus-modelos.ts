import { randomUUID } from 'node:crypto';
import { db } from './db.js';
import { UserError } from './errors.js';
import { LUT_CHOICES, normalizeCaptions, type CaptionSettings } from './types.js';

/**
 * "Meus modelos": a combinação de legenda e cor do editor (estilo/template, tom, LUT, intensidade, vinheta, brilho,
 * tamanho, destaque, posição…) guardada com um nome e aplicável em outros cortes pelo mesmo POST /api/modelos/aplicar.
 */

export const MEU_PREFIX = 'meu:';
export const MAX_MEUS = 60;

/** O que um modelo do usuário guarda (o resto da legenda do corte, como o texto, não entra). */
export type MeuConfig = Pick<
  CaptionSettings,
  'style' | 'position' | 'highlightColor' | 'size' | 'tone' | 'lineGap' | 'vignette' | 'brightness' | 'hookDim' | 'lut' | 'lutStrength' | 'autoColor' | 'behind'
>;

export type MeuModeloRow = { id: string; user_id: string; nome: string; config: string; created_at: string };

export function sanitizeConfig(raw: unknown): MeuConfig {
  const c = normalizeCaptions(raw);
  return {
    style: c.style, position: c.position, highlightColor: c.highlightColor, size: c.size, tone: c.tone, lineGap: c.lineGap,
    vignette: c.vignette, brightness: c.brightness, hookDim: c.hookDim,
    lut: (LUT_CHOICES as readonly string[]).includes(c.lut) ? c.lut : 'auto',
    lutStrength: c.lutStrength, autoColor: c.autoColor, behind: c.behind,
  };
}

const cleanName = (n: unknown) => String(n ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);

export function listMeus(userId: string): MeuModeloRow[] {
  return db().prepare('select * from user_modelos where user_id = ? order by created_at desc, rowid desc').all(userId) as MeuModeloRow[];
}

export function getMeu(userId: string, id: string): MeuModeloRow | undefined {
  return db().prepare('select * from user_modelos where id = ? and user_id = ?').get(id.startsWith(MEU_PREFIX) ? id.slice(MEU_PREFIX.length) : id, userId) as MeuModeloRow | undefined;
}

export function createMeu(userId: string, nome: unknown, config: unknown): MeuModeloRow {
  const name = cleanName(nome);
  if (!name) throw new UserError('Dê um nome ao modelo.');
  if (listMeus(userId).length >= MAX_MEUS) throw new UserError(`Você já tem ${MAX_MEUS} modelos salvos. Apague algum para salvar outro.`);
  const id = randomUUID();
  db().prepare('insert into user_modelos (id, user_id, nome, config) values (?, ?, ?, ?)').run(id, userId, name, JSON.stringify(sanitizeConfig(config)));
  return getMeu(userId, id)!;
}

export function renameMeu(userId: string, id: string, nome: unknown): MeuModeloRow {
  const name = cleanName(nome);
  if (!name) throw new UserError('Dê um nome ao modelo.');
  const row = getMeu(userId, id);
  if (!row) throw new UserError('Modelo não encontrado.');
  db().prepare('update user_modelos set nome = ? where id = ?').run(name, row.id);
  return { ...row, nome: name };
}

export function deleteMeu(userId: string, id: string): boolean {
  const row = getMeu(userId, id);
  if (!row) return false;
  db().prepare('delete from user_modelos where id = ?').run(row.id);
  return true;
}

export function meuConfig(row: MeuModeloRow): MeuConfig {
  try {
    return sanitizeConfig(JSON.parse(row.config));
  } catch {
    return sanitizeConfig({});
  }
}

/** Legenda do corte com os ajustes do modelo do usuário por cima. */
export function meuCaptions(row: MeuModeloRow, base: CaptionSettings): CaptionSettings {
  return { ...base, ...meuConfig(row), enabled: true };
}

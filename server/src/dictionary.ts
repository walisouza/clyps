import { db } from './db.js';
import type { Word } from './types.js';

/**
 * Dicionário pessoal: pares "errado → certo" que o usuário salvou no editor (ex.: Jesús → Jesus).
 * Guardado em users.dictionary (JSON). Vale ao abrir o editor e nos resultados dos Modelos; o pipeline
 * de cortes automáticos não usa.
 */

export type Dictionary = Record<string, string>;
const MAX_PAIRS = 300;
const MAX_LEN = 60;

const norm = (s: string) => s.trim().toLocaleLowerCase('pt-BR');
const LETTER_EDGES = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/su;

export function cleanPair(from: unknown, to: unknown): { from: string; to: string } | null {
  const f = String(from ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_LEN);
  const t = String(to ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_LEN);
  if (!f || !t || /\s/.test(f) || /\s/.test(t) || norm(f) === norm(t)) return null;
  return { from: f, to: t };
}

export function getDictionary(userId: string): Dictionary {
  const row = db().prepare('select dictionary from users where id = ?').get(userId) as { dictionary: string | null } | undefined;
  try {
    const v = JSON.parse(row?.dictionary ?? '{}');
    const out: Dictionary = {};
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      for (const [k, val] of Object.entries(v)) {
        const p = cleanPair(k, val);
        if (p) out[norm(p.from)] = p.to;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveDictionary(userId: string, dict: Dictionary): void {
  db().prepare('update users set dictionary = ? where id = ?').run(JSON.stringify(dict), userId);
}

/** Acrescenta (ou troca) um par; devolve o dicionário novo. */
export function addPair(userId: string, from: unknown, to: unknown): Dictionary | null {
  const p = cleanPair(from, to);
  if (!p) return null;
  const dict = getDictionary(userId);
  if (Object.keys(dict).length >= MAX_PAIRS && !(norm(p.from) in dict)) return null;
  dict[norm(p.from)] = p.to;
  saveDictionary(userId, dict);
  return dict;
}

export function removePair(userId: string, from: string): Dictionary {
  const dict = getDictionary(userId);
  delete dict[norm(from)];
  saveDictionary(userId, dict);
  return dict;
}

/** Troca uma palavra (com a pontuação em volta) se estiver no dicionário; mantém a maiúscula inicial. */
export function fixToken(token: string, dict: Dictionary): string {
  const m = LETTER_EDGES.exec(token);
  if (!m || !m[2]) return token;
  const to = dict[norm(m[2])];
  if (!to) return token;
  const capital = /^\p{Lu}/u.test(m[2]) && !/\p{Lu}/u.test(to);
  const fixed = capital ? to.charAt(0).toLocaleUpperCase('pt-BR') + to.slice(1) : to;
  return `${m[1]}${fixed}${m[3]}`;
}

/** Aplica o dicionário a um texto. */
export function fixText(text: string, dict: Dictionary): string {
  if (!Object.keys(dict).length) return text;
  return text.split(/(\s+)/).map((t) => (/^\s+$/.test(t) ? t : fixToken(t, dict))).join('');
}

/** Aplica o dicionário às palavras (mantém os tempos e o espaço inicial de cada palavra). */
export function fixWords(words: Word[], dict: Dictionary): Word[] {
  if (!Object.keys(dict).length) return words;
  return words.map((w) => {
    const lead = /^\s*/.exec(w.word)![0];
    return { ...w, word: lead + fixToken(w.word.trim(), dict) };
  });
}

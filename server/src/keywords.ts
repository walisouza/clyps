import type { Word } from './types.js';

/**
 * Palavras-chave de um corte, escolhidas localmente (sem IA e sem custo): pontua cada palavra por
 * frequência, tamanho, nome próprio e um dicionário do nicho (igreja), ignora conectivos do português
 * e devolve cerca de uma palavra a cada 2 a 4 segundos. Usada pelos modelos de palavra colorida,
 * palavra gigante e zoom punch (server/src/modelos.ts).
 */

const STOPWORDS = new Set(
  (
    'a o as os um uma uns umas e é ou mas se que de da do das dos em na no nas nos num numa por para pra pro com sem sobre ' +
    'entre até desde ao aos à às pelo pela pelos pelas ele ela eles elas eu tu nós vós você vocês me te lhe lhes nos vos ' +
    'meu minha meus minhas teu tua teus tuas seu sua seus suas nosso nossa nossos nossas este esta estes estas esse essa ' +
    'esses essas isto isso aquilo aquele aquela aqueles aquelas aqui ali lá aí cá ser são sou era eram foi foram será ' +
    'seja sejam estar está estão estou estava estavam estive esteve ter tem têm tenho tinha tinham teve terá haver há ' +
    'havia houve ir vai vão vou ia iam fui fomos fazer faz faço fez fazem poder pode podem posso podia ' +
    'muito muita muitos muitas pouco pouca mais menos tão tanto tanta já ainda também só apenas sempre nunca ' +
    'agora hoje ontem amanhã então assim porque pois porém contudo quando onde como qual quais quem quanto ' +
    'cada todo toda todos todas tudo nada algo alguém ninguém outro outra outros outras mesmo mesma ' +
    'bem mal sim não né ah oh eh hã tá ok gente cara coisa coisas vez vezes ' +
    'ver vejo viu disse diz dizer falar fala falou quer querer queria sabe saber sei ' +
    'the and of to in is it you that'
  ).split(' '),
);

/** Palavras do nicho que quase sempre merecem destaque. */
const NICHE = new Set(
  (
    'deus jesus cristo senhor espírito santo fé graça amor cruz vida oração orar milagre milagres salvação perdão ' +
    'esperança paz glória palavra igreja propósito promessa promessas bênção bençãos benção coração verdade luz alma reino ' +
    'ressurreição sangue pecado misericórdia adoração louvor vitória cura liberdade confiança temor santidade jejum ' +
    'família aleluia amém eterno eterna céu bíblia evangelho pai filho fiel fidelidade presença poder unção ' +
    'transformação restauração propósitos destino chamado obediência humildade gratidão alegria'
  ).split(' '),
);

export const bare = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const isUpperStart = (w: string) => /^\p{Lu}/u.test(w.trim().replace(/^[^\p{L}]+/u, ''));
const endsSentence = (w: string) => /[.!?…]["”')\]]*$/.test(w.trim());

export type KeywordOptions = {
  /** Distância mínima (s) entre duas palavras-chave. */
  minGap?: number;
  /** Maior intervalo (s) sem palavra-chave, quando houver candidata. */
  maxGap?: number;
};

/** Pontuação de cada palavra como palavra-chave (0 = nunca). */
function scoreWords(words: Word[], forms: string[]): number[] {
  const count = new Map<string, number>();
  for (const f of forms) if (f) count.set(f, (count.get(f) ?? 0) + 1);

  const score = words.map((w, i) => {
    const f = forms[i];
    if (!f) return 0;
    const niche = NICHE.has(f);
    if (!niche && (STOPWORDS.has(f) || f.length < 4)) return 0;
    let s = 0;
    if (niche) s += 4;
    if (f.length >= 5) s += 1 + Math.min(2, (f.length - 5) * 0.25);
    const n = count.get(f) ?? 1;
    if (n > 1) s += 1.2 * Math.log2(1 + n - 1);
    const startsSentence = i === 0 || endsSentence(words[i - 1].word);
    if (isUpperStart(w.word) && !startsSentence) s += 2;
    if (/[!]/.test(w.word)) s += 0.5;
    return s;
  });
  return score;
}

/** Índices (em `words`) das palavras-chave. */
export function pickKeywords(words: Word[], opts: KeywordOptions = {}): Set<number> {
  const minGap = opts.minGap ?? 2.2;
  const maxGap = opts.maxGap ?? 4;
  const forms = words.map((w) => bare(w.word));
  const score = scoreWords(words, forms);

  const picked: number[] = [];
  const far = (i: number, gap: number) => picked.every((j) => Math.abs(words[j].start - words[i].start) >= gap);
  const order = words.map((_, i) => i).sort((a, b) => score[b] - score[a] || a - b);

  // 1) as melhores, espaçadas.
  for (const i of order) if (score[i] >= 2.5 && far(i, minGap)) picked.push(i);

  // 2) buracos longos: a melhor candidata que ainda couber (com folga menor).
  if (words.length) {
    for (let guard = 0; guard < 200; guard++) {
      picked.sort((a, b) => a - b);
      const edges = [-1, ...picked, words.length];
      let filled = false;
      for (let k = 0; k + 1 < edges.length && !filled; k++) {
        const t0 = edges[k] < 0 ? words[0].start : words[edges[k]].start;
        const t1 = edges[k + 1] >= words.length ? words[words.length - 1].end : words[edges[k + 1]].start;
        if (t1 - t0 <= maxGap) continue;
        let best = -1;
        for (let i = edges[k] + 1; i < edges[k + 1]; i++) {
          if (score[i] < 0.9) continue;
          const t = words[i].start;
          if (t - t0 < 1.4 && edges[k] >= 0) continue;
          if (t1 - t < 1.4 && edges[k + 1] < words.length) continue;
          if (best < 0 || score[i] > score[best]) best = i;
        }
        if (best >= 0) {
          picked.push(best);
          filled = true;
        }
      }
      if (!filled) break;
    }
  }
  return new Set(picked);
}

export type KeywordChip = { form: string; label: string; auto: boolean; count: number };

/**
 * Palavras que o editor oferece como chips: as escolhidas automaticamente (`auto`) e outras candidatas
 * (não são conectivos, 4+ letras), uma por palavra, na ordem em que aparecem.
 */
export function keywordCandidates(words: Word[]): KeywordChip[] {
  const forms = words.map((w) => bare(w.word));
  const score = scoreWords(words, forms);
  const auto = new Set([...pickKeywords(words)].map((i) => forms[i]));
  const out = new Map<string, KeywordChip>();
  words.forEach((w, i) => {
    const f = forms[i];
    if (!f) return;
    const cur = out.get(f);
    if (cur) {
      cur.count++;
      return;
    }
    if (!auto.has(f) && score[i] < 0.9) return;
    out.set(f, { form: f, label: w.word.trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''), auto: auto.has(f), count: 1 });
  });
  return [...out.values()].slice(0, 80);
}

/** Escolha manual (formas das palavras, em minúsculas) ou, sem ela, a automática. Manual vale para todas as ocorrências. */
export function resolveKeywords(words: Word[], manual?: string[] | null, opts: KeywordOptions = {}): Set<number> {
  if (!manual) return pickKeywords(words, opts);
  const chosen = new Set(manual);
  const out = new Set<number>();
  words.forEach((w, i) => {
    if (chosen.has(bare(w.word))) out.add(i);
  });
  return out;
}

/** Lê a escolha guardada no corte (`clips.keywords_json`): lista de formas, ou null = automático. */
export function parseKeywordChoice(json: string | null | undefined): string[] | null {
  if (!json) return null;
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.map((x) => bare(String(x))).filter(Boolean).slice(0, 200) : null;
  } catch {
    return null;
  }
}

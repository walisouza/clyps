import { readFileSync, statSync } from 'node:fs';
import { ASSETS_DIR } from './pregacao.js';
import { getModelo } from './modelos.js';

// Dados editáveis da aba Trends (server/assets/trends-estilos.json e ganchos.json).
// São relidos quando o arquivo muda, sem reiniciar o servidor.

export type EstiloEmAlta = { modeloId: string; motivo: string };
export type Gancho = { tipo: string; texto: string };

const cache = new Map<string, { mtime: number; data: unknown }>();

function lerJson<T>(nome: string, vazio: T): T {
  const file = `${ASSETS_DIR}${nome}`;
  try {
    const mtime = statSync(file).mtimeMs;
    const hit = cache.get(nome);
    if (hit && hit.mtime === mtime) return hit.data as T;
    const data = JSON.parse(readFileSync(file, 'utf8')) as T;
    cache.set(nome, { mtime, data });
    return data;
  } catch (err) {
    console.error(`[trends] não foi possível ler ${nome}:`, (err as Error).message);
    return vazio;
  }
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** Estilos em alta (só os que existem no catálogo). `definido` é falso se o arquivo não existe ou está vazio. */
export function estilosEmAlta(): { atualizadoEm: string | null; estilos: EstiloEmAlta[]; definido: boolean } {
  const raw = lerJson<{ atualizadoEm?: unknown; estilos?: unknown }>('trends-estilos.json', {});
  const lista = Array.isArray(raw.estilos) ? raw.estilos : [];
  const estilos = lista
    .map((e) => ({ modeloId: str((e as EstiloEmAlta)?.modeloId), motivo: str((e as EstiloEmAlta)?.motivo) }))
    .filter((e) => e.modeloId && getModelo(e.modeloId));
  return { atualizadoEm: str(raw.atualizadoEm) || null, estilos, definido: estilos.length > 0 };
}

/** O JSON tem prioridade sobre o `emAlta` das receitas; sem JSON válido vale o das receitas. */
export function modeloEmAlta(id: string, flagDaReceita: boolean): boolean {
  const e = estilosEmAlta();
  return e.definido ? e.estilos.some((x) => x.modeloId === id) : flagDaReceita;
}

export function ganchos(): { atualizadoEm: string | null; ganchos: Gancho[] } {
  const raw = lerJson<{ atualizadoEm?: unknown; ganchos?: unknown }>('ganchos.json', {});
  const lista = Array.isArray(raw.ganchos) ? raw.ganchos : [];
  return {
    atualizadoEm: str(raw.atualizadoEm) || null,
    ganchos: lista.map((g) => ({ tipo: str((g as Gancho)?.tipo) || 'gancho', texto: str((g as Gancho)?.texto) })).filter((g) => g.texto),
  };
}

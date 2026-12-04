import { useState } from 'react';
import { api } from '../lib/api';
import type { StudioRequest } from '../lib/types';

const AGENTS: Record<string, string> = { claude: 'Claude', codex: 'Codex', antigravity: 'Antigravity', gemini: 'Gemini' };
/** Nome bonito do agente que pegou o pedido. */
const agentLabel = (a?: string | null) => (a ? AGENTS[a] ?? a.charAt(0).toUpperCase() + a.slice(1) : 'Agente');

const STATUS: Record<StudioRequest['status'], string> = {
  pending: 'Na fila',
  working: 'Editando…',
  done: 'Pronto',
  failed: 'Falhou',
  cancelled: 'Cancelado',
};

const LABEL: Record<string, string> = {
  voz: 'Voz de estúdio',
  formatos: 'Outros formatos',
  cor: 'Correção de cor',
  nitidez: 'Mais nitidez',
  capa: 'Capa',
  livre: 'Pedido livre',
};

const kb = (n: number) => (n > 1024 ** 2 ? `${(n / 1024 ** 2).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Pedidos do Estúdio de um clipe, com status e os arquivos que o Claude devolveu. */
export default function StudioList({ requests, onChange }: { requests: StudioRequest[]; onChange: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function act(id: string, fn: () => Promise<unknown>) {
    setBusy(id);
    setErr(null);
    try {
      await fn();
      onChange();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Falhou.');
    } finally {
      setBusy(null);
    }
  }

  if (!requests.length) return null;
  return (
    <ul className="post-list studio-list pulso-theme">
      {requests.map((r) => (
        <li key={r.id} className={`studio-row ${r.status}`}>
          <div className="post-row">
            <span className="studio-dot" aria-hidden="true">✦</span>
            <strong>{r.status === 'working' ? `${agentLabel(r.agent)} editando…` : STATUS[r.status]}</strong>
            {r.status === 'done' && r.agent && <span className="muted">por {agentLabel(r.agent)}</span>}
            <span className="muted">{r.operations.map((o) => LABEL[o] ?? o).join(' · ')}</span>
            {r.status === 'pending' && (
              <button type="button" className="link" disabled={busy === r.id} onClick={() => act(r.id, () => api.studio.cancel(r.id))}>
                Cancelar
              </button>
            )}
            {r.status === 'failed' && (
              <button type="button" className="link" disabled={busy === r.id} onClick={() => act(r.id, () => api.studio.retry(r.id))}>
                Tentar de novo
              </button>
            )}
          </div>
          {r.error && r.status === 'failed' && <p className="error small">{r.error}</p>}
          {r.note && <p className="small">{r.note}</p>}
          {r.results.length > 0 && (
            <div className="chips-row">
              {r.results.map((x) => (
                <a key={x.id} className="chip" href={api.studio.resultUrl(x.id, true)}>
                  ↓ {x.label} <span className="muted">· {kb(x.size)}</span>
                </a>
              ))}
            </div>
          )}
        </li>
      ))}
      {err && <li className="error small">{err}</li>}
    </ul>
  );
}

import { useState } from 'react';
import { api } from '../lib/api';
import type { StudioRequest } from '../lib/types';

const STATUS: Record<StudioRequest['status'], string> = {
  pending: 'Na fila do Claude',
  working: 'Claude editando…',
  done: 'Pronto',
  failed: 'Falhou',
  cancelled: 'Cancelado',
};

const LABEL: Record<string, string> = {
  estilo: 'Edição completa',
  voz: 'Voz de estúdio',
  formatos: 'Outros formatos',
  cor: 'Correção de cor',
  nitidez: 'Mais nitidez',
  capa: 'Capa',
  livre: 'Pedido livre',
  modelo: 'Modelo',
};

const kb = (n: number) => (n > 1024 ** 2 ? `${(n / 1024 ** 2).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Pedidos do Estúdio de um clipe, com status e os arquivos que o Claude devolveu. */
export default function StudioList({ requests, onChange }: { requests: StudioRequest[]; onChange: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  /** Resultado aberto no player, para assistir antes de baixar. */
  const [open, setOpen] = useState<string | null>(null);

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
            <strong>{r.operations.includes('modelo') && (r.status === 'pending' || r.status === 'working') ? 'Aplicando o modelo…' : STATUS[r.status]}</strong>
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
            <div className="studio-results">
              {r.results.map((x) => (
                <div key={x.id} className="studio-result">
                  <div className="chips-row">
                    <button
                      type="button"
                      className={`chip${open === x.id ? ' strong' : ''}`}
                      aria-expanded={open === x.id}
                      onClick={() => setOpen(open === x.id ? null : x.id)}
                    >
                      {open === x.id ? '✕ Fechar' : '▶ Ver'} · {x.label}
                    </button>
                    <a className="chip" href={api.studio.resultUrl(x.id, true)}>
                      ↓ Baixar <span className="muted">· {kb(x.size)}</span>
                    </a>
                  </div>
                  {open === x.id && <Preview mime={x.mime} src={api.studio.resultUrl(x.id)} label={x.label} />}
                </div>
              ))}
            </div>
          )}
        </li>
      ))}
      {err && <li className="error small">{err}</li>}
    </ul>
  );
}

/** Player do resultado no próprio app: vídeo, áudio ou imagem, direto do servidor (sem baixar). */
function Preview({ mime, src, label }: { mime: string; src: string; label: string }) {
  if (mime.startsWith('video/')) {
    return <video className="studio-preview" src={src} controls autoPlay playsInline preload="metadata" aria-label={label} />;
  }
  if (mime.startsWith('audio/')) return <audio className="studio-preview-audio" src={src} controls autoPlay aria-label={label} />;
  if (mime.startsWith('image/')) return <img className="studio-preview" src={src} alt={label} />;
  return null;
}

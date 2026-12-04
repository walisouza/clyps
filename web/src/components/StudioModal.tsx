import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { Clip, StudioOperation } from '../lib/types';

/**
 * Estúdio: pede ao Claude uma edição avançada do clipe nos apps conectados
 * (Adobe, Magnific, Canva…). O pedido entra numa fila; o resultado aparece embaixo do clipe.
 */
export default function StudioModal({ clip, onClose, onDone }: { clip: Clip; onClose: () => void; onDone: () => void }) {
  const [ops, setOps] = useState<StudioOperation[] | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [instructions, setInstructions] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.studio
      .operations()
      .then((r) => {
        setOps(r.operations);
        setEnabled(r.enabled);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Erro ao carregar o Estúdio.'));
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }

  async function submit() {
    setError(null);
    if (!selected.size) return setError('Escolha pelo menos uma edição.');
    if (selected.has('livre') && !instructions.trim()) return setError('Descreva o pedido livre nas instruções.');
    setBusy(true);
    try {
      await api.studio.create(clip.id, { operations: [...selected], instructions });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível enviar o pedido.');
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal card pulso-theme studio-modal" role="dialog" aria-modal="true" aria-labelledby="studio-title">
        <div className="modal-head">
          <h2 id="studio-title">Estúdio · “{clip.title}”</h2>
          <button type="button" className="link" onClick={onClose} aria-label="Fechar">
            Fechar
          </button>
        </div>
        <p className="muted small">
          O Claude faz estas edições nos apps conectados (Adobe, Magnific, Canva) e devolve os arquivos aqui, embaixo do clipe. O clipe original
          não muda.
        </p>

        {!enabled && (
          <p className="notice-box small" role="status">
            O Estúdio ainda não está ligado no servidor. Defina <code>BRIDGE_TOKEN</code> no <code>.env</code> da VPS e reinicie o app.
          </p>
        )}
        {!ops && !error && <p className="muted">Carregando…</p>}

        {ops && (
          <fieldset className="field">
            <legend>Edições</legend>
            <div className="studio-ops">
              {ops.map((o) => (
                <label key={o.id} className={`target studio-op${selected.has(o.id) ? ' on' : ''}`}>
                  <input type="checkbox" checked={selected.has(o.id)} onChange={() => toggle(o.id)} />
                  <span>
                    <strong>{o.label}</strong>
                    <span className="muted small"> {o.description}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {ops && (
          <label className="field">
            Instruções {selected.has('livre') ? '' : '(opcional)'}
            <textarea
              rows={4}
              maxLength={4000}
              value={instructions}
              placeholder="Ex.: cor mais quente, tirar o barulho do ventilador, capa com o pastor em destaque e fundo azul."
              onChange={(e) => setInstructions(e.target.value)}
            />
          </label>
        )}

        {error && <p className="error">{error}</p>}
        {ops && (
          <div className="row">
            <button type="button" className="primary" onClick={submit} disabled={busy || !enabled}>
              {busy ? 'Enviando…' : 'Mandar para o Claude'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

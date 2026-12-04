import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import StudioList from '../components/StudioList';
import { api } from '../lib/api';
import type { StudioRequest } from '../lib/types';

type Row = StudioRequest & { clipTitle: string; jobId: string };

/** Todos os pedidos do Estúdio num lugar só (é para cá que o botão do Pulso leva). */
export default function Studio() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    async function tick() {
      try {
        const r = await api.studio.list();
        if (!alive) return;
        setRows(r.requests);
        setEnabled(r.enabled);
        if (r.requests.some((x) => x.status === 'pending' || x.status === 'working')) timer = setTimeout(tick, 15000);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Erro ao carregar.');
      }
    }
    tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [reload]);

  // Agrupa por clipe, mantendo a ordem do pedido mais recente.
  const groups: { clipId: string; title: string; jobId: string; items: Row[] }[] = [];
  for (const r of rows ?? []) {
    let g = groups.find((x) => x.clipId === r.clipId);
    if (!g) groups.push((g = { clipId: r.clipId, title: r.clipTitle, jobId: r.jobId, items: [] }));
    g.items.push(r);
  }

  return (
    <div className="stack pulso-theme studio-page">
      <div className="page-head">
        <span className="pulso-kicker">ESTÚDIO · ADOBE, MAGNIFIC E CANVA</span>
        <h1>
          Edições que pedem <span>mais estúdio.</span>
        </h1>
        <p className="muted">
          Edições avançadas feitas pelo Claude nos apps conectados (Adobe, Magnific, Canva). Para pedir uma, abra um corte e use o botão{' '}
          <strong>✦ Estúdio</strong> no clipe.
        </p>
      </div>
      {!enabled && (
        <p className="notice-box small" role="status">
          O Estúdio ainda não está ligado no servidor. Defina <code>BRIDGE_TOKEN</code> no <code>.env</code> da VPS e reinicie o app.
        </p>
      )}
      {error && <p className="error">{error}</p>}
      {!rows && !error && <p className="muted">Carregando…</p>}
      {rows && rows.length === 0 && (
        <section className="card">
          <p>Nenhum pedido ainda.</p>
          <Link to="/historico" className="link">
            Escolher um corte no Histórico
          </Link>
        </section>
      )}
      {groups.map((g) => (
        <section key={g.clipId} className="card">
          <div className="row">
            <h3>{g.title}</h3>
            <Link to={`/jobs/${g.jobId}`} className="link small">
              Abrir o corte
            </Link>
          </div>
          <StudioList requests={g.items} onChange={() => setReload((n) => n + 1)} />
        </section>
      ))}
    </div>
  );
}

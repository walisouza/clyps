import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { STATUS_LABEL, formatDuration, type Job } from '../lib/types';

export default function History() {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [semThumb, setSemThumb] = useState<Set<string>>(new Set());

  useEffect(() => {
    api
      .listJobs()
      .then(({ jobs: list }) => setJobs(list))
      .catch((e) => setError(e instanceof Error ? e.message : 'Erro ao carregar.'));
  }, []);

  return (
    <div className="stack pulso-theme history-page">
      <div className="page-head">
        <span className="pulso-kicker">TODOS OS SEUS VÍDEOS</span>
        <h1>Projetos</h1>
        <p className="muted">Cada vídeo enviado e os cortes que saíram dele.</p>
      </div>
      {error && <p className="error">{error}</p>}
      {jobs === null && !error && <p className="muted">Carregando…</p>}
      {jobs?.length === 0 && (
        <p className="card muted">
          Nenhum corte ainda. <Link to="/" className="link">Criar o primeiro</Link>.
        </p>
      )}
      {jobs && jobs.length > 0 && (
        <ul className="job-grid">
          {jobs.map((j) => (
            <li key={j.id}>
              <Link to={`/jobs/${j.id}`} className="job-card">
                <div className="job-thumb">
                  {j.status === 'completed' && !semThumb.has(j.id) ? (
                    <img
                      src={`/api/jobs/${j.id}/thumb.jpg`}
                      alt=""
                      loading="lazy"
                      onError={() => setSemThumb((s) => new Set(s).add(j.id))}
                    />
                  ) : (
                    <span>{j.status === 'processing' || j.status === 'queued' ? 'Processando…' : 'Sem prévia'}</span>
                  )}
                  <span className={`badge ${j.status}`}>{STATUS_LABEL[j.status]}</span>
                </div>
                <div className="job-card-body">
                  <span className="job-title">{j.title || j.source_url || 'Vídeo enviado'}</span>
                  <span className="muted small">
                    {j.duration_seconds ? formatDuration(Number(j.duration_seconds)) : '—'} · {new Date(j.created_at).toLocaleDateString('pt-BR')}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import type { AplicarModeloResult, Clip, Job, Modelo, ModeloCategoria } from '../lib/types';
import { formatDuration } from '../lib/types';

type Filtro = 'todos' | 'alta' | ModeloCategoria;
const CHIPS: { id: Filtro; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'alta', label: '🔥 Em alta' },
  { id: 'cor', label: 'Cor' },
  { id: 'texto', label: 'Texto' },
  { id: 'ritmo', label: 'Ritmo' },
  { id: 'formato', label: 'Formato' },
  { id: 'igreja', label: 'Igreja' },
  { id: 'meus', label: 'Meus modelos' },
];
const CAT_LABEL: Record<ModeloCategoria, string> = { cor: 'Cor', texto: 'Texto', ritmo: 'Ritmo', formato: 'Formato', igreja: 'Igreja', meus: 'Meu modelo' };

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const jobName = (j: Job) => j.title || j.source_url || 'Vídeo enviado';

/** Vitrine de modelos: o usuário escolhe, clica e aplica nos cortes (tudo com ffmpeg, sem IA e sem custo). */
export default function Modelos() {
  const [params] = useSearchParams();
  const clipParam = params.get('clip');
  const [modelos, setModelos] = useState<Modelo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [q, setQ] = useState('');

  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobId, setJobId] = useState<string>(params.get('job') ?? '');
  const [clips, setClips] = useState<Clip[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set(clipParam ? [clipParam] : []));
  /** Modo "aplicar o mesmo em todos": o botão Aplicar de um card vai direto para todos os cortes do vídeo. */
  const [all, setAll] = useState(false);

  const [modal, setModal] = useState<Modelo | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string; jobId?: string; skipped?: string[] } | null>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const abriu = useRef(false);

  // Catálogo (e, enquanto faltam prévias, de novo a cada poucos segundos).
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const r = await api.modelos.list();
        if (!alive) return;
        setModelos(r.modelos);
        // /modelos?modelo=<id>: abre direto o modal de aplicar (vindo de Trends).
        const wanted = params.get('modelo');
        if (wanted && !abriu.current) {
          const m = r.modelos.find((x) => x.id === wanted);
          if (m) {
            abriu.current = true;
            setModal(m);
          }
        }
        if (r.modelos.some((m) => !m.previewPronto)) timer = setTimeout(load, 4000);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Erro ao carregar os modelos.');
      }
    }
    load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);

  // Vídeos prontos do usuário.
  useEffect(() => {
    api
      .listJobs()
      .then(async ({ jobs: list }) => {
        const done = list.filter((j) => j.status === 'completed');
        setJobs(done);
        // Só veio o corte (/modelos?clip=…): descobre o vídeo dele entre os mais recentes.
        if (clipParam && !params.get('job')) {
          for (const j of done.slice(0, 10)) {
            const d = await api.getJob(j.id).catch(() => null);
            if (d?.clips.some((c) => c.id === clipParam)) {
              setJobId(j.id);
              break;
            }
          }
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cortes do vídeo escolhido.
  useEffect(() => {
    if (!jobId) return setClips([]);
    let alive = true;
    api
      .getJob(jobId)
      .then((d) => alive && setClips(d.clips))
      .catch(() => alive && setClips([]));
    return () => {
      alive = false;
    };
  }, [jobId]);

  const lista = useMemo(() => {
    const nq = norm(q.trim());
    return (modelos ?? []).filter((m) => {
      if (filtro === 'alta' && !m.emAlta) return false;
      if (filtro !== 'todos' && filtro !== 'alta' && m.categoria !== filtro) return false;
      return !nq || norm(`${m.nome} ${m.descricao} ${CAT_LABEL[m.categoria]}`).includes(nq);
    });
  }, [modelos, filtro, q]);

  const editable = clips.filter((c) => c.editable);

  function show(n: typeof notice) {
    setNotice(n);
    requestAnimationFrame(() => noticeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  }

  function report(r: AplicarModeloResult, job: string) {
    const skipped = r.skipped.map((s) => s.motivo);
    show({
      kind: 'ok',
      text: `${r.queued} corte${r.queued > 1 ? 's' : ''} na fila: ${[...new Set(r.modelos.map((m) => m.nome))].join(', ')}. Cada um leva de alguns segundos a poucos minutos; o resultado aparece no vídeo, embaixo do corte.`,
      jobId: job,
      skipped: skipped.length ? [...new Set(skipped)] : undefined,
    });
  }

  async function send(body: { modeloId: string; clipIds?: string[]; jobId?: string }, job: string) {
    setBusy(true);
    setNotice(null);
    try {
      report(await api.modelos.aplicar(body), job);
      setModal(null);
    } catch (e) {
      show({ kind: 'err', text: e instanceof Error ? e.message : 'Não foi possível aplicar o modelo.' });
      setModal(null);
    } finally {
      setBusy(false);
    }
  }

  async function apagar(m: Modelo) {
    if (!window.confirm(`Apagar o modelo “${m.nome}”?`)) return;
    try {
      await api.meusModelos.remove(m.id);
      setModelos((l) => l?.filter((x) => x.id !== m.id) ?? null);
    } catch (e) {
      show({ kind: 'err', text: e instanceof Error ? e.message : 'Não foi possível apagar o modelo.' });
    }
  }

  function aplicar(m: Modelo) {
    if (all && jobId) void send({ modeloId: m.id, clipIds: editable.map((c) => c.id) }, jobId);
    else setModal(m);
  }

  return (
    <div className="stack pulso-theme modelos-page">
      <div className="page-head">
        <span className="pulso-kicker">UM CLIQUE, SEM TOKENS</span>
        <h1>Modelos</h1>
        <p className="muted">Cor, texto e ritmo prontos para aplicar nos seus cortes. Feitos aqui no Clyps, sem IA e sem custo.</p>
      </div>

      <section className="modelos-bar card">
        <label className="modelos-video">
          <span>Vídeo</span>
          <select
            value={jobId}
            onChange={(e) => {
              setJobId(e.target.value);
              setPicked(new Set());
              setAll(false);
            }}
          >
            <option value="">Escolha o vídeo (ou escolha ao aplicar)</option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {jobName(j)}
              </option>
            ))}
          </select>
        </label>
        {jobId && (
          <div className="modelos-bar-actions">
            <button
              type="button"
              className={`chip${all ? ' strong' : ''}`}
              aria-pressed={all}
              disabled={!editable.length}
              onClick={() => setAll((v) => !v)}
              title="Ao clicar em Aplicar num modelo, ele vai direto para todos os cortes do vídeo"
            >
              {all ? '✓ ' : ''}Aplicar o mesmo em todos
            </button>
            <button
              type="button"
              className="chip"
              disabled={busy || !editable.length}
              onClick={() => void send({ modeloId: 'variar', jobId }, jobId)}
              title="Cada corte recebe um modelo diferente, sorteado"
            >
              🎲 Variar automático
            </button>
            <span className="muted small">
              {clips.length ? `${editable.length} de ${clips.length} cortes podem receber modelo` : 'Carregando cortes…'}
              {all && editable.length > 0 && ' · Agora clique em Aplicar num modelo.'}
            </span>
          </div>
        )}
      </section>

      <div ref={noticeRef}>
        {notice && (
          <div className={`notice-box modelos-notice ${notice.kind}`} role="status">
            <span>{notice.text}</span>
            {notice.skipped?.map((s) => (
              <span key={s} className="small">
                Pulado: {s}
              </span>
            ))}
            {notice.jobId && (
              <Link to={`/jobs/${notice.jobId}`} className="link">
                Ver o vídeo e os resultados
              </Link>
            )}
          </div>
        )}
      </div>

      <div className="modelos-filters">
        <input type="search" className="modelos-search" placeholder="Buscar modelo" aria-label="Buscar modelo" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips-row modelos-chips" role="group" aria-label="Categorias">
          {CHIPS.map((c) => (
            <button key={c.id} type="button" className={`chip${filtro === c.id ? ' strong' : ''}`} aria-pressed={filtro === c.id} onClick={() => setFiltro(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="error">{error}</p>}
      {!modelos && !error && <p className="muted">Carregando…</p>}
      {modelos && lista.length === 0 && (
        <p className="card muted">
          {filtro === 'meus'
            ? 'Você ainda não salvou nenhum modelo. No editor de um corte, ajuste legenda e cor e clique em “Salvar como modelo”.'
            : 'Nenhum modelo encontrado.'}
        </p>
      )}
      <div className="modelos-grid">
        {lista.map((m) => (
          <article key={m.id} className="modelo-card">
            <div className={`modelo-thumb${m.categoria === 'meus' ? ' meu' : m.previewPronto ? '' : ' loading'}`}>
              {m.previewPronto && m.previewUrl ? (
                <img src={m.previewUrl} alt={`Prévia do modelo ${m.nome}`} loading="lazy" />
              ) : m.categoria === 'meus' ? (
                <span className="modelo-wait">Seu modelo<br />estilo {m.style ?? 'salvo'}</span>
              ) : (
                <span className="modelo-wait">Gerando prévia…</span>
              )}
              {m.emAlta && <span className="modelo-hot">EM ALTA</span>}
            </div>
            <div className="modelo-body">
              <h3>{m.nome}</h3>
              <span className="muted small">{CAT_LABEL[m.categoria]}</span>
              <button type="button" className="primary modelo-apply" disabled={busy} onClick={() => aplicar(m)}>
                Aplicar
              </button>
              {m.categoria === 'meus' && (
                <button type="button" className="link muted small" onClick={() => void apagar(m)}>
                  Apagar
                </button>
              )}
            </div>
          </article>
        ))}
      </div>

      {modal && (
        <ApplyModal
          modelo={modal}
          jobs={jobs}
          jobId={jobId}
          clips={clips}
          initial={picked}
          busy={busy}
          onJob={(id) => {
            setJobId(id);
            setPicked(new Set());
          }}
          onClose={() => setModal(null)}
          onSend={(ids) => void send({ modeloId: modal.id, clipIds: ids }, jobId)}
        />
      )}
    </div>
  );
}

function ApplyModal(props: {
  modelo: Modelo;
  jobs: Job[];
  jobId: string;
  clips: Clip[];
  initial: Set<string>;
  busy: boolean;
  onJob: (id: string) => void;
  onClose: () => void;
  onSend: (clipIds: string[]) => void;
}) {
  const { modelo, jobs, jobId, clips, busy } = props;
  const [sel, setSel] = useState<Set<string>>(new Set(props.initial));
  const editable = clips.filter((c) => c.editable);
  // Ao abrir pela ação de um corte, só ele vem marcado; sem nenhum marcado, nada vem marcado.
  const allOn = editable.length > 0 && editable.every((c) => sel.has(c.id));
  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const chosen = editable.filter((c) => sel.has(c.id)).map((c) => c.id);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && props.onClose()}>
      <div className="modal card studio-modal" role="dialog" aria-modal="true" aria-labelledby="aplicar-title">
        <div className="modal-head">
          <h2 id="aplicar-title">Aplicar “{modelo.nome}”</h2>
          <button type="button" className="link" onClick={props.onClose}>
            Fechar
          </button>
        </div>
        <p className="muted small">{modelo.descricao}</p>
        <label>
          Vídeo
          <select
            value={jobId}
            onChange={(e) => {
              props.onJob(e.target.value);
              setSel(new Set());
            }}
          >
            <option value="">Escolha o vídeo</option>
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {jobName(j)}
              </option>
            ))}
          </select>
        </label>
        {jobId && (
          <fieldset className="field">
            <legend>Cortes</legend>
            {!clips.length && <p className="muted small">Carregando…</p>}
            {editable.length > 1 && (
              <label className="target modelo-all">
                <input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(editable.map((c) => c.id)))} />
                <span>Todos os cortes ({editable.length})</span>
              </label>
            )}
            <div className="modelo-clips">
              {clips.map((c) => (
                <label key={c.id} className={`target${sel.has(c.id) ? ' on' : ''}${c.editable ? '' : ' off'}`}>
                  <input type="checkbox" disabled={!c.editable} checked={sel.has(c.id)} onChange={() => toggle(c.id)} />
                  <span>
                    {c.title}
                    <small className="muted">
                      {' '}
                      · {formatDuration(c.start_ms / 1000)} → {formatDuration(c.end_ms / 1000)}
                      {!c.editable && ' · sem versão limpa'}
                    </small>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <button type="button" className="primary" disabled={busy || !chosen.length} onClick={() => props.onSend(chosen)}>
          {busy ? 'Enviando…' : chosen.length ? `Aplicar em ${chosen.length} corte${chosen.length > 1 ? 's' : ''}` : 'Escolha os cortes'}
        </button>
      </div>
    </div>
  );
}

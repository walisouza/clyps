import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { copiar, ganchoParaAssunto } from '../lib/ganchos';
import type { EstilosData, GanchosData, TrendsData } from '../lib/types';

function ago(iso: string | null): string {
  if (!iso) return '';
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `há ${h} h` : `há ${Math.round(h / 24)} d`;
}

function dataBr(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00` : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('pt-BR');
}

/** Botão que copia um texto e mostra "copiado" por um instante. */
function CopyBtn({ text, label, done = 'copiado', className = 'tag-chip', title }: { text: string; label: string; done?: string; className?: string; title?: string }) {
  const [ok, setOk] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(t.current), []);
  return (
    <button
      type="button"
      className={`${className}${ok ? ' on' : ''}`}
      title={title}
      onClick={async () => {
        await copiar(text);
        setOk(true);
        clearTimeout(t.current);
        t.current = setTimeout(() => setOk(false), 1600);
      }}
    >
      {ok ? done : label}
    </button>
  );
}

/** Gancho sorteado na hora (cada clique sorteia outra frase) e copiado. */
function GanchoBtn({ assunto, hashtag }: { assunto: string; hashtag: string }) {
  const [ok, setOk] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(t.current), []);
  return (
    <button
      type="button"
      className={`trend-gancho${ok ? ' on' : ''}`}
      title="Copia uma frase de gancho com este assunto e a hashtag"
      onClick={async () => {
        await copiar(ganchoParaAssunto(assunto, hashtag));
        setOk(true);
        clearTimeout(t.current);
        t.current = setTimeout(() => setOk(false), 1600);
      }}
    >
      {ok ? 'Gancho copiado' : 'Usar como gancho'}
    </button>
  );
}

const FORMATOS = [
  { titulo: 'Legenda grande para quem assiste sem som', texto: 'Boa parte do público vê o vídeo no mudo. Texto grande e de poucas palavras entrega a ideia mesmo sem áudio.', link: '/modelos?modelo=so-texto', cta: 'Ver o modelo Só texto' },
  { titulo: 'Gancho nos 2 primeiros segundos', texto: 'Quem não é fisgado logo rola a tela. Abra com uma pergunta, um contraste ou uma promessa antes de qualquer introdução.', link: '#ganchos', cta: 'Ver ideias de gancho' },
  { titulo: 'Cortes de 20 a 45 segundos', texto: 'Trechos curtos terminam inteiros, mais gente assiste até o fim e o vídeo ganha alcance. Uma ideia por corte.', link: '/', cta: 'Criar cortes' },
  { titulo: 'Respeite a zona segura', texto: 'Os botões e a legenda do Reels, TikTok e Shorts cobrem parte da tela. Mantenha o texto longe das bordas.', link: '/historico', cta: 'Abrir um corte no editor' },
  { titulo: 'Varie o look entre os posts', texto: 'Trocar cor, legenda e ritmo de um post para o outro evita a sensação de vídeo repetido e mantém a atenção do seguidor.', link: '/modelos', cta: 'Variar com os modelos' },
];

export default function Trends() {
  const [data, setData] = useState<TrendsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [estilos, setEstilos] = useState<EstilosData | null>(null);
  const [ganchos, setGanchos] = useState<GanchosData | null>(null);

  async function load(refresh = false) {
    setLoading(true);
    setError(null);
    try {
      setData(await api.trends(refresh));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar.');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
    api.trendsEstilos().then(setEstilos).catch(() => setEstilos({ atualizadoEm: null, estilos: [] }));
    api.trendsGanchos().then(setGanchos).catch(() => setGanchos({ atualizadoEm: null, ganchos: [] }));
  }, []);

  const rising = data?.nicheQueries.filter((q) => q.kind === 'rising') ?? [];
  const top = data?.nicheQueries.filter((q) => q.kind === 'top') ?? [];

  return (
    <div className="stack pulso-theme trends-page">
      <div className="page-head">
        <span className="pulso-kicker">O QUE ESTÁ FUNCIONANDO AGORA</span>
        <h1>Trends</h1>
        <p className="muted">
          Estilos de edição em alta, assuntos do Google no Brasil e ideias de gancho para os primeiros segundos. As hashtags daqui também aparecem como sugestão na
          legenda de cada corte.
        </p>
        <div className="row trends-actions">
          <button type="button" className="chip strong" onClick={() => load(true)} disabled={loading}>
            {loading ? 'Atualizando…' : 'Atualizar assuntos'}
          </button>
          {data && <span className="muted small">Google Trends · {data.geo}</span>}
        </div>
      </div>

      {/* 1. Estilos em alta */}
      <section className="stack trends-sec">
        <SecHead titulo="Estilos em alta" info={estilos?.atualizadoEm ? `Atualizado em ${dataBr(estilos.atualizadoEm)}` : null} />
        {!estilos && <p className="muted small">Carregando…</p>}
        {estilos && estilos.estilos.length === 0 && <p className="card muted small">Nenhum estilo em alta definido agora.</p>}
        {estilos && estilos.estilos.length > 0 && (
          <div className="estilos-grid">
            {estilos.estilos.map((e) => (
              <article key={e.modeloId} className="card estilo-card">
                <div className={`estilo-thumb${e.previewPronto ? '' : ' loading'}`}>
                  <img src={e.previewUrl} alt={`Prévia do modelo ${e.nome}`} loading="lazy" onError={(ev) => (ev.currentTarget.style.visibility = 'hidden')} />
                  <span className="modelo-hot">EM ALTA</span>
                </div>
                <div className="estilo-body">
                  <h3>{e.nome}</h3>
                  <p className="muted small">{e.motivo}</p>
                  <Link className="primary modelo-apply estilo-apply" to={`/modelos?modelo=${encodeURIComponent(e.modeloId)}`}>
                    Aplicar
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {error && <p className="error">{error}</p>}

      {/* 2. Assuntos em alta agora */}
      <section className="stack trends-sec">
        <SecHead titulo="Assuntos em alta agora" info={data ? (data.trendingAt ? `Atualizado ${ago(data.trendingAt)}` : 'Sem leitura ainda') : null} />
        {!data && !error && <p className="muted small">Lendo o Google Trends…</p>}
        {data?.trendingError && <p className="notice-box small">{data.trendingError}</p>}
        {data && data.trending.length === 0 && !data.trendingError && <p className="card muted small">Nenhum assunto em alta agora.</p>}
        {data && data.trending.length > 0 && (
          <div className="trend-grid">
            {data.trending.map((t) => (
              <article key={t.title} className={`card trend${t.niche ? ' niche' : ''}`}>
                {t.picture && <img src={t.picture} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.display = 'none')} />}
                <div className="trend-body">
                  <div className="row">
                    {t.niche && <span className="badge completed">{data.niche.name.split(' ')[0].toLowerCase()}</span>}
                    <span className="small muted">
                      {t.traffic} buscas{t.startedAt ? ` · ${ago(t.startedAt)}` : ''}
                    </span>
                  </div>
                  <h3>{t.title}</h3>
                  {t.news[0] && (
                    <a className="small link trend-news" href={t.news[0].url} target="_blank" rel="noreferrer">
                      {t.news[0].title} · {t.news[0].source}
                    </a>
                  )}
                  <div className="row trend-actions">
                    <GanchoBtn assunto={t.title} hashtag={t.hashtag} />
                    {t.hashtag && <CopyBtn text={t.hashtag} label={t.hashtag} title="Copiar hashtag" />}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 3. No seu nicho */}
      <section className="stack trends-sec">
        <SecHead titulo="No seu nicho" info={data ? (data.nicheAt ? `Atualizado ${ago(data.nicheAt)}` : 'Sem leitura ainda') : null} />
        {data && (
          <p className="muted small">
            Buscas dos últimos 7 dias junto com: {data.niche.seeds.join(', ')}.
          </p>
        )}
        {data?.nicheError && <p className="notice-box small">{data.nicheError}</p>}
        {data && data.nicheQueries.length === 0 && !data.nicheError && <p className="card muted small">Nada em alta no nicho agora.</p>}
        {data && data.nicheQueries.length > 0 && (
          <div className="card niche-card">
            <ul className="niche-list">
              {[...rising, ...top].map((q) => (
                <li key={`${q.kind}-${q.seed}-${q.query}`}>
                  <span className="trend-q">{q.query}</span>
                  <span className={`badge ${q.kind === 'rising' ? 'processing' : 'completed'}`}>
                    {q.kind === 'rising' ? 'subindo' : 'top'}
                    {q.kind === 'rising' && q.value && q.value !== 'Aumento repentino' && !/breakout/i.test(q.value) ? ` ${q.value}` : ''}
                  </span>
                  <span className="niche-actions">
                    {q.hashtag && <CopyBtn text={q.hashtag} label={q.hashtag} title="Copiar hashtag" />}
                    <GanchoBtn assunto={q.query} hashtag={q.hashtag} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* 4. Ideias de gancho */}
      <section className="stack trends-sec" id="ganchos">
        <SecHead titulo="Ideias de gancho" info={ganchos?.atualizadoEm ? `Atualizado em ${dataBr(ganchos.atualizadoEm)}` : null} />
        <p className="muted small">Frases para abrir o vídeo e prender nos 3 primeiros segundos. Toque para copiar e adapte ao seu assunto.</p>
        {!ganchos && <p className="muted small">Carregando…</p>}
        {ganchos && ganchos.ganchos.length === 0 && <p className="card muted small">Nenhuma ideia cadastrada.</p>}
        {ganchos && ganchos.ganchos.length > 0 && (
          <div className="ganchos-grid">
            {ganchos.ganchos.map((g, i) => (
              <GanchoCard key={i} tipo={g.tipo} texto={g.texto} />
            ))}
          </div>
        )}
      </section>

      {/* 5. Formatos que funcionam */}
      <section className="stack trends-sec">
        <SecHead titulo="Formatos que funcionam" info={null} />
        <div className="formatos-grid">
          {FORMATOS.map((f) => (
            <article key={f.titulo} className="card formato-card">
              <h3>{f.titulo}</h3>
              <p className="muted small">{f.texto}</p>
              {f.link.startsWith('#') ? (
                <a className="link" href={f.link}>
                  {f.cta} →
                </a>
              ) : (
                <Link className="link" to={f.link}>
                  {f.cta} →
                </Link>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function SecHead({ titulo, info }: { titulo: string; info: string | null }) {
  return (
    <div className="trends-sec-head">
      <h2>{titulo}</h2>
      {info && <span className="muted small">{info}</span>}
    </div>
  );
}

function GanchoCard({ tipo, texto }: { tipo: string; texto: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      className={`card gancho-card${ok ? ' on' : ''}`}
      onClick={async () => {
        await copiar(texto);
        setOk(true);
        setTimeout(() => setOk(false), 1600);
      }}
    >
      <span className="badge">{tipo}</span>
      <span className="gancho-texto">{texto}</span>
      <span className="gancho-copy">{ok ? 'Copiado' : 'Copiar'}</span>
    </button>
  );
}

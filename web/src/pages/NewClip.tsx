import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import CookiesPanel from '../components/CookiesPanel';
import LinkPreview from '../components/LinkPreview';
import Segmented from '../components/Segmented';
import { api } from '../lib/api';
import { sharedLink } from '../lib/pwa';
import type { Features, JobOptions } from '../lib/types';

const DEFAULTS: JobOptions = {
  language: 'pt',
  maxClips: 6,
  clipLength: 'medium',
  aspect: '9:16',
  layout: 'fill',
  captionStyle: 'karaoke',
  captionPosition: 'bottom',
  highlightColor: '#FFE14D',
  captionSize: 'medium',
  captionTone: 'escuro',
  audioEnhance: 'light',
};

const MAX_UPLOAD_BYTES = 4 * 1024 ** 3;
const ACCEPTED = ['video/mp4', 'video/quicktime', 'video/webm'];

export default function NewClip({ features }: { features?: Features }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [source, setSource] = useState<'url' | 'upload'>('url');
  // Link que chegou pelo "Compartilhar" do celular, com o Clyps instalado.
  const [url, setUrl] = useState(() => sharedLink(location.search) ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [opts, setOpts] = useState<JobOptions>(DEFAULTS);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tooLong, setTooLong] = useState(false);
  // Último estilo escolhido, para religar a legenda do jeito que estava.
  const [lastStyle, setLastStyle] = useState<Exclude<JobOptions['captionStyle'], 'none'>>('karaoke');

  const set = <K extends keyof JobOptions>(key: K, value: JobOptions[K]) => setOpts((o) => ({ ...o, [key]: value }));

  useEffect(() => {
    if (location.search && sharedLink(location.search)) navigate('/', { replace: true });
  }, [location.search, navigate]);

  // Começa com a legenda/template que o usuário salvou como padrão no editor.
  useEffect(() => {
    api
      .captionDefaults()
      .then(({ captions: c }) => {
        if (!c) return;
        setOpts((o) => ({
          ...o,
          captionStyle: c.enabled ? c.style : 'none',
          captionSize: c.size,
          captionPosition: c.position,
          highlightColor: c.highlightColor,
          captionTone: c.tone ?? o.captionTone,
        }));
        if (c.enabled) setLastStyle(c.style);
      })
      .catch(() => {});
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    try {
      let created: { id: string };
      if (source === 'url') {
        if (!/^https?:\/\/\S+$/i.test(url.trim())) throw new Error('Cole um link válido (começando com http).');
        if (tooLong) throw new Error('Esse vídeo passa do limite de duração.');
        setBusy('Criando o corte…');
        created = await api.createJob({ sourceType: 'url', url: url.trim() }, opts);
      } else {
        if (!file) throw new Error('Escolha um arquivo de vídeo.');
        if (!ACCEPTED.includes(file.type)) throw new Error('Formato não aceito. Use MP4, MOV ou WebM.');
        if (file.size > MAX_UPLOAD_BYTES) throw new Error('O arquivo passa de 4 GB.');
        setBusy('Enviando o vídeo… 0%');
        const { uploadId } = await api.upload(file, (p) => setBusy(`Enviando o vídeo… ${p}%`));
        setBusy('Criando o corte…');
        created = await api.createJob({ sourceType: 'upload', uploadId, title: file.name }, opts);
      }
      navigate(`/jobs/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo deu errado.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <form className="stack pulso-theme pulso-page" onSubmit={submit}>
      <div className="page-head">
        <span className="pulso-kicker">COMECE POR AQUI</span>
        <h1>Novo corte</h1>
        <p className="muted">
          Envie um vídeo com fala. A IA transcreve, escolhe os melhores trechos e entrega os clipes já no formato e com
          legenda.
        </p>
      </div>

      <section className="card">
        <Segmented
          label="Fonte do vídeo"
          value={source}
          onChange={setSource}
          options={[
            { value: 'url', label: 'Link' },
            { value: 'upload', label: 'Arquivo' },
          ]}
        />
        {source === 'url' ? (
          <div className="field">
            <label htmlFor="video-url">Link do vídeo</label>
            <input
              id="video-url"
              type="url"
              placeholder="YouTube, Facebook, Instagram, TikTok, Twitch…"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
            <LinkPreview url={url} onTooLong={setTooLong} />
            <small className="muted">
              Qualquer link público de vídeo. Para vídeos privados ou que exigem login, envie seus cookies abaixo.
            </small>
            <CookiesPanel />
          </div>
        ) : (
          <label className="field">
            Arquivo (MP4, MOV ou WebM, até 4 GB)
            <input type="file" accept={ACCEPTED.join(',')} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
        )}
        <Segmented
          label="Idioma da fala"
          value={opts.language}
          onChange={(v) => set('language', v)}
          options={[
            { value: 'pt', label: 'Português' },
            { value: 'en', label: 'English' },
            { value: 'es', label: 'Español' },
          ]}
        />
      </section>

      <section className="card">
        <h2>Cortes</h2>
        <Segmented
          label="Duração de cada clipe"
          value={opts.clipLength}
          onChange={(v) => set('clipLength', v)}
          options={[
            { value: 'short', label: 'Curto', hint: '15–40s' },
            { value: 'medium', label: 'Médio', hint: '30–60s' },
            { value: 'long', label: 'Longo', hint: '45–90s' },
          ]}
        />
        <label className="field">
          Quantidade máxima: <strong>{opts.maxClips}</strong>
          <input
            type="range"
            min={1}
            max={15}
            value={opts.maxClips}
            onChange={(e) => set('maxClips', Number(e.target.value))}
          />
        </label>
        <label className="field">
          Contexto para a IA (opcional)
          <textarea
            rows={2}
            maxLength={1000}
            placeholder="Ex.: podcast de marketing; priorize dicas práticas e histórias com número."
            value={opts.context ?? ''}
            onChange={(e) => set('context', e.target.value)}
          />
        </label>
      </section>

      <section className="card">
        <h2>Formato e legenda</h2>
        <Segmented
          label="Formato"
          value={opts.aspect}
          onChange={(v) => set('aspect', v)}
          options={[
            { value: '9:16', label: '9:16', hint: 'Shorts, Reels' },
            { value: '1:1', label: '1:1', hint: 'Quadrado' },
            { value: '4:5', label: '4:5', hint: 'Feed' },
            { value: 'original', label: 'Original' },
          ]}
        />
        {opts.aspect !== 'original' && (
          <Segmented
            label="Enquadramento"
            value={opts.layout}
            onChange={(v) => set('layout', v)}
            options={[
              { value: 'fill', label: 'Preencher', hint: 'corta as laterais' },
              { value: 'blur', label: 'Inteiro', hint: 'fundo desfocado' },
            ]}
          />
        )}
        <Segmented
          label="Legenda"
          value={opts.captionStyle === 'none' ? 'off' : 'on'}
          onChange={(v) => set('captionStyle', v === 'off' ? 'none' : lastStyle)}
          options={[
            { value: 'on', label: 'Ligada', hint: 'queimada no vídeo' },
            { value: 'off', label: 'Desligada', hint: 'vídeo sem texto' },
          ]}
        />
        {opts.captionStyle !== 'none' && (
          <Segmented
            label="Estilo da legenda"
            value={opts.captionStyle}
            onChange={(v) => {
              setLastStyle(v);
              set('captionStyle', v);
            }}
            options={[
              { value: 'karaoke', label: 'Karaokê', hint: 'palavra destacada' },
              { value: 'bold', label: 'Impacto', hint: 'poucas palavras, grande' },
              { value: 'minimal', label: 'Discreta' },
              { value: 'pregacao', label: 'Pregação', hint: 'template: frase + palavra-chave, destaque vermelho' },
              { value: 'impacto', label: 'Impacto', hint: 'template: palavras em escada, caixa alta, vermelho' },
              { value: 'limpo', label: 'Limpo', hint: 'template: legenda discreta, tom azul' },
              { value: 'jovem', label: 'Jovem', hint: 'template: caixa alta no centro, filme teal & orange' },
              { value: 'cinema', label: 'Cinema', hint: 'template: faixa larga, palavras espalhadas (Guisolfi)' },
            ]}
          />
        )}
        {opts.captionStyle === 'pregacao' && (
          <Segmented
            label="Tom do template"
            value={opts.captionTone ?? 'escuro'}
            onChange={(v) => set('captionTone', v)}
            options={[
              { value: 'claro', label: 'Claro', hint: 'luz natural, testemunho' },
              { value: 'meio', label: 'Meio-termo', hint: 'azul de adoração' },
              { value: 'escuro', label: 'Escuro', hint: 'palco, contraste alto' },
            ]}
          />
        )}
        {opts.captionStyle !== 'none' && (
          <Segmented
            label="Tamanho da legenda"
            value={opts.captionSize}
            onChange={(v) => set('captionSize', v)}
            options={[
              { value: 'small', label: 'Pequena' },
              { value: 'medium', label: 'Média' },
              { value: 'large', label: 'Grande' },
            ]}
          />
        )}
        {opts.captionStyle !== 'none' && (
          <div className="row">
            <Segmented
              label="Posição"
              value={opts.captionPosition}
              onChange={(v) => set('captionPosition', v)}
              options={[
                { value: 'bottom', label: 'Embaixo' },
                { value: 'center', label: 'Centro' },
                { value: 'top', label: 'Em cima' },
              ]}
            />
            {opts.captionStyle !== 'minimal' && (
              <label className="field color">
                Cor do destaque
                <input type="color" value={opts.highlightColor} onChange={(e) => set('highlightColor', e.target.value)} />
              </label>
            )}
          </div>
        )}
      </section>

      <section className="card">
        <h2>Áudio</h2>
        <Segmented
          label="Tratamento de voz"
          value={opts.audioEnhance}
          onChange={(v) => set('audioEnhance', v)}
          options={[
            { value: 'off', label: 'Original', hint: 'sem alteração' },
            { value: 'light', label: 'Leve', hint: 'nivela volume, tira chiado' },
            { value: 'strong', label: 'Forte', hint: 'celular, eco e ruído' },
            ...(features?.auphonic
              ? [{ value: 'auphonic' as const, label: 'Profissional', hint: 'Auphonic, eco pesado' }]
              : []),
          ]}
        />
        {opts.audioEnhance === 'strong' && (
          <p className="muted small">
            Reduz ruído de fundo e boa parte do eco, realça a voz e nivela o volume. Em salas com eco muito forte a
            melhora é parcial; nesse caso use Profissional.
          </p>
        )}
        {opts.audioEnhance === 'auphonic' && (
          <p className="muted small">
            Cada clipe passa pelo Auphonic, que remove ruído e reverberação com IA. Leva alguns minutos a mais e consome
            os créditos de horas da sua conta Auphonic (só a duração dos clipes, não do vídeo inteiro).
          </p>
        )}
      </section>

      {error && <p className="error">{error}</p>}
      <button className="primary big" disabled={busy !== null}>
        {busy ?? 'Gerar cortes'}
      </button>
    </form>
  );
}

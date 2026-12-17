import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Segmented from '../components/Segmented';
import { api } from '../lib/api';
import { MAX_ZOOM, placement, targetSize, type Framing } from '../lib/framing';
import type { CaptionSettings, EditorData, KeywordChip, Modelo } from '../lib/types';
import Timeline from './editor/Timeline';
import { SAFE_ZONES, colorFilter, fmt, isTemplateStyle, vignetteAlpha, wordSwaps, type SafePlatform } from './editor/preview';

const MIN_LEN = 2;
const SIZE_SCALE = { small: 0.8, medium: 1, large: 1.3 } as const;

type Tab = 'modelos' | 'legenda' | 'texto' | 'cor' | 'formato' | 'corte';

const ico = (d: string) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);
const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: 'modelos', label: 'Modelos', icon: ico('M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z') },
  { id: 'legenda', label: 'Legenda', icon: ico('M3 6.5A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4 3.5V17H4.5A1.5 1.5 0 0 1 3 15.5zM7 10h10M7 13h6') },
  { id: 'texto', label: 'Texto', icon: ico('M5 6V4.5h14V6M12 4.5V19.5M9 19.5h6') },
  { id: 'cor', label: 'Cor', icon: ico('M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 2-1 1.6-2-.5-1.3.3-2.5 1.7-2.5H17a3.5 3.5 0 0 0 3.5-3.5C20.5 7 16.8 3.5 12 3.5zM7.5 11h.01M10 7.5h.01M14.5 7.5h.01') },
  { id: 'formato', label: 'Formato', icon: ico('M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M9 9h6v6H9z') },
  { id: 'corte', label: 'Corte', icon: ico('M6 6.5a2.5 2.5 0 1 0 0 .01zM6 17.5a2.5 2.5 0 1 0 0 .01zM8 8l12 8.5M8 16l12-8.5') },
];

const STYLE_OPTIONS = [
  { value: 'karaoke', label: 'Karaokê' },
  { value: 'bold', label: 'Impacto' },
  { value: 'minimal', label: 'Discreta' },
  { value: 'pregacao', label: 'Pregação' },
  { value: 'impacto', label: 'Impacto (template)' },
  { value: 'limpo', label: 'Limpo (template)' },
  { value: 'jovem', label: 'Jovem (template)' },
  { value: 'cinema', label: 'Cinema (template)' },
] as const;

export default function ClipEditor() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const stopAtEnd = useRef(false);
  const bgRef = useRef<HTMLVideoElement>(null);
  const drag = useRef<{ px: number; py: number; x: number; y: number; moved: boolean } | null>(null);

  const [data, setData] = useState<EditorData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [tab, setTab] = useState<Tab>('legenda');
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [captions, setCaptions] = useState<CaptionSettings | null>(null);
  const [defaultsMsg, setDefaultsMsg] = useState<string | null>(null);
  const [texts, setTexts] = useState<string[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [post, setPost] = useState('');
  const [time, setTime] = useState(0);
  const [framing, setFraming] = useState<Framing | null>(null);
  const [srcSize, setSrcSize] = useState<{ w: number; h: number } | null>(null);
  const [playing, setPlaying] = useState(false);

  // Palavras-chave: chips do corte e a escolha (null = as automáticas).
  const [chips, setChips] = useState<KeywordChip[] | null>(null);
  const [kwChoice, setKwChoice] = useState<string[] | null>(null);
  // Zona segura sobre o player.
  const [safeOn, setSafeOn] = useState(false);
  const [platform, setPlatform] = useState<SafePlatform>('reels');
  // Dicionário pessoal.
  const [dict, setDict] = useState<Record<string, string>>({});
  const [dictMsg, setDictMsg] = useState<string | null>(null);
  // Modelos dentro do editor.
  const [modelos, setModelos] = useState<Modelo[] | null>(null);
  const [modeloSel, setModeloSel] = useState<string | null>(null);
  const [modeloCat, setModeloCat] = useState<string>('todos');
  const [modeloMsg, setModeloMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [applying, setApplying] = useState(false);
  // Salvar como modelo.
  const [namingModel, setNamingModel] = useState(false);
  const [modelName, setModelName] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    api
      .getEditor(id)
      .then((d) => {
        setData(d);
        setStart(d.clip.startMs / 1000);
        setEnd(d.clip.endMs / 1000);
        setCaptions(d.captions);
        setFraming(d.framing);
        // Os textos já vêm com o dicionário pessoal aplicado.
        setTexts(d.suggested);
        setDict(d.dictionary);
        setKwChoice(d.keywords);
        setTitle(d.clip.title);
        setPost(d.clip.postCaption ?? '');
        setTime(d.clip.startMs / 1000);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Erro ao abrir o editor.'));
    api
      .getKeywords(id)
      .then((r) => setChips(r.chips))
      .catch(() => setChips([]));
  }, [id]);

  // Modelos: carrega ao abrir a aba (e de novo enquanto faltam prévias).
  useEffect(() => {
    if (tab !== 'modelos') return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const r = await api.modelos.list();
        if (!alive) return;
        setModelos(r.modelos);
        if (r.modelos.some((m) => !m.previewPronto)) timer = setTimeout(load, 4000);
      } catch (e) {
        if (alive) setModeloMsg({ kind: 'err', text: e instanceof Error ? e.message : 'Não foi possível carregar os modelos.' });
      }
    }
    void load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [tab]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const cleanStart = data ? data.clean.startMs / 1000 : 0;
  const cleanEnd = data ? data.clean.endMs / 1000 : 0;
  const total = Math.max(0.1, cleanEnd - cleanStart);

  // Ao abrir, posiciona o vídeo no início do corte.
  function onLoaded() {
    const v = videoRef.current;
    if (!v || !data) return;
    if (v.videoWidth && v.videoHeight) setSrcSize({ w: v.videoWidth, h: v.videoHeight });
    v.currentTime = Math.max(0, start - cleanStart);
  }

  // O fundo desfocado é uma segunda cópia do vídeo, sem som, que acompanha a principal.
  function syncBg() {
    const v = videoRef.current;
    const b = bgRef.current;
    if (!v || !b) return;
    if (Math.abs(b.currentTime - v.currentTime) > 0.25) b.currentTime = v.currentTime;
    if (v.paused !== b.paused) void (v.paused ? b.pause() : b.play().catch(() => {}));
  }

  function togglePlay() {
    const v = videoRef.current;
    if (!v) return;
    stopAtEnd.current = false;
    if (v.paused) void v.play();
    else v.pause();
  }

  function onTimeUpdate() {
    const v = videoRef.current;
    if (!v) return;
    const abs = cleanStart + v.currentTime;
    setTime(abs);
    syncBg();
    if (stopAtEnd.current && abs >= end) {
      v.pause();
      stopAtEnd.current = false;
    }
  }

  function seek(abs: number) {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.min(Math.max(0, abs - cleanStart), total);
    setTime(abs);
  }

  function playSelection() {
    const v = videoRef.current;
    if (!v) return;
    seek(start);
    stopAtEnd.current = true;
    void v.play();
  }

  // Espaço dá play/pausa (fora dos campos de texto).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (e.code !== 'Space' || !t || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(t.tagName)) return;
      e.preventDefault();
      togglePlay();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const clampStart = (v: number) => Math.min(Math.max(cleanStart, v), end - MIN_LEN);
  const clampEnd = (v: number) => Math.max(Math.min(cleanEnd, v), start + MIN_LEN);

  // Prévia da legenda sobre o vídeo (aproximada: o resultado final é gerado no servidor).
  const preview = useMemo(() => {
    if (!data || !captions?.enabled || time < start || time > end) return null;
    const i = data.segments.findIndex((s) => time >= s.start - 0.05 && time <= s.end + 0.35);
    if (i < 0 || !texts[i]?.trim()) return null;
    const unchanged = texts[i] === data.segments[i].text;
    const seg = data.segments[i];
    const words = unchanged
      ? data.words.filter((w) => w.start >= seg.start - 1e-6 && w.end <= seg.end + 1e-6).map((w) => ({ ...w, word: w.word.trim() }))
      : texts[i].trim().split(/\s+/).map((w) => ({ word: w, start: -1, end: -1 }));
    return words.map((w, k) => {
      const active = captions.style !== 'minimal' && unchanged && time >= w.start && time < w.end + 0.05;
      const text = captions.style === 'bold' ? w.word.toUpperCase() : w.word;
      return (
        <span key={k} style={active ? { color: captions.highlightColor } : undefined}>
          {text}{' '}
        </span>
      );
    });
  }, [data, captions, texts, time, start, end]);

  const visibleSegments = useMemo(
    () => (data ? data.segments.map((s, i) => ({ ...s, i })).filter((s) => s.end >= start && s.start <= end) : []),
    [data, start, end],
  );
  const editedCount = data ? texts.filter((t, i) => t !== data.segments[i].text).length : 0;

  async function save() {
    if (!data || !captions || !id) return;
    setSaving(true);
    setSaveError(null);
    try {
      await api.saveEditor(id, {
        version: data.clip.version,
        startMs: Math.round(start * 1000),
        endMs: Math.round(end * 1000),
        title,
        postCaption: post,
        captions,
        texts,
        framing: framing!,
        keywords: kwChoice,
      });
      navigate(`/jobs/${data.clip.jobId}`);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Não foi possível salvar.');
      setSaving(false);
    }
  }

  async function saveAsModel() {
    if (!captions) return;
    const nome = modelName.trim();
    if (!nome) return;
    try {
      await api.meusModelos.create(nome, captions);
      setNamingModel(false);
      setModelName('');
      setModelos(null);
      setToast(`Modelo “${nome}” salvo. Ele está em Modelos › Meus modelos e vale para qualquer corte.`);
    } catch (e) {
      setToast(e instanceof Error ? e.message : 'Não foi possível salvar o modelo.');
    }
  }

  async function applyModelo(m: Modelo) {
    if (!id) return;
    setApplying(true);
    setModeloMsg(null);
    try {
      const r = await api.modelos.aplicar({ modeloId: m.id, clipIds: [id] });
      setModeloMsg({
        kind: 'ok',
        text: `“${m.nome}” entrou na fila (${r.queued} corte). Leva de alguns segundos a poucos minutos. O resultado aparece como um vídeo novo embaixo do corte, na página do vídeo, e não neste editor.`,
      });
    } catch (e) {
      setModeloMsg({ kind: 'err', text: e instanceof Error ? e.message : 'Não foi possível aplicar o modelo.' });
    } finally {
      setApplying(false);
    }
  }

  async function deleteMeu(m: Modelo) {
    try {
      await api.meusModelos.remove(m.id);
      setModelos((l) => l?.filter((x) => x.id !== m.id) ?? null);
      if (modeloSel === m.id) setModeloSel(null);
    } catch (e) {
      setModeloMsg({ kind: 'err', text: e instanceof Error ? e.message : 'Não foi possível apagar.' });
    }
  }

  async function alwaysFix(from: string, to: string) {
    setDictMsg(null);
    try {
      const r = await api.dictionary.add(from, to);
      setDict(r.dictionary);
      setDictMsg(`Pronto: “${from}” vira “${to}” daqui em diante, ao abrir o editor e nos modelos.`);
    } catch (e) {
      setDictMsg(e instanceof Error ? e.message : 'Não foi possível salvar no dicionário.');
    }
  }

  async function forget(from: string) {
    try {
      setDict((await api.dictionary.remove(from)).dictionary);
    } catch (e) {
      setDictMsg(e instanceof Error ? e.message : 'Não foi possível remover.');
    }
  }

  if (error) {
    return (
      <div className="ed-fail">
        <p className="error">{error}</p>
        <button className="link" onClick={() => navigate(-1)}>
          ← Voltar
        </button>
      </div>
    );
  }
  if (!data || !captions || !framing) return <p className="muted ed-fail">Carregando o editor…</p>;

  const setCap = <K extends keyof CaptionSettings>(k: K, v: CaptionSettings[K]) => setCaptions({ ...captions, [k]: v });
  const setFrame = <K extends keyof Framing>(k: K, v: Framing[K]) => setFraming({ ...framing, [k]: v });
  // Clipes antigos guardaram a versão limpa já reenquadrada: só dá para dar zoom dentro dela.
  const legacy = data.cleanKind === 'framed';
  const canChangeLayout = !legacy && data.clip.aspect !== 'original';
  const target = srcSize ? targetSize(data.clip.aspect, data.cleanKind, srcSize) : null;
  const place = srcSize && target ? placement(srcSize, target, framing) : null;
  const slackX = place && target ? target.w - place.fw : 0;
  const slackY = place && target ? target.h - place.fh : 0;
  const ratio = target ? target.w / target.h : 9 / 16;
  const box = (p: { fw: number; fh: number; ox: number; oy: number }) =>
    target
      ? {
          left: `${(p.ox / target.w) * 100}%`,
          top: `${(p.oy / target.h) * 100}%`,
          width: `${(p.fw / target.w) * 100}%`,
          height: `${(p.fh / target.h) * 100}%`,
        }
      : undefined;
  const bgPlace = srcSize && target ? placement(srcSize, target, { layout: 'fill', zoom: 1, x: 0.5, y: 0.5 }) : null;
  const showBg = Boolean(place && target && (place.ox > 0.5 || place.oy > 0.5 || place.ox + place.fw < target.w - 0.5 || place.oy + place.fh < target.h - 0.5));

  const filter = colorFilter(captions);
  const vig = vignetteAlpha(captions);
  const isTpl = isTemplateStyle(captions.style);
  const zone = SAFE_ZONES[platform];

  // Palavras-chave marcadas: a escolha manual ou, sem ela, as automáticas.
  const kwOn = new Set(kwChoice ?? (chips ?? []).filter((c) => c.auto).map((c) => c.form));
  function toggleKw(form: string) {
    const next = new Set(kwOn);
    if (next.has(form)) next.delete(form);
    else next.add(form);
    setKwChoice([...next]);
  }

  // Arrastar o vídeo muda a posição; um toque sem arrastar dá play/pausa.
  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { px: e.clientX, py: e.clientY, x: framing!.x, y: framing!.y, moved: false };
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || !target) return;
    const dx = e.clientX - d.px;
    const dy = e.clientY - d.py;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    d.moved = true;
    const k = target.w / e.currentTarget.getBoundingClientRect().width;
    const clamp = (n: number) => Math.min(1, Math.max(0, n));
    setFraming({
      ...framing!,
      x: Math.abs(slackX) > 1 ? clamp(d.x + (dx * k) / slackX) : framing!.x,
      y: Math.abs(slackY) > 1 ? clamp(d.y + (dy * k) / slackY) : framing!.y,
    });
  }
  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) togglePlay();
  }

  function pickSegment(i: number) {
    setSel(i);
    setTab('texto');
    seek(data!.segments[i].start);
    requestAnimationFrame(() => document.getElementById(`seg-${i}`)?.scrollIntoView({ block: 'nearest' }));
  }

  // ── Abas ──

  const slider = (label: ReactNode, value: number, min: number, max: number, step: number, onChange: (n: number) => void, disabled = false) => (
    <label className="field slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );

  const modelosVisiveis = (modelos ?? []).filter((m) => modeloCat === 'todos' || m.categoria === modeloCat);
  const modeloAtual = (modelos ?? []).find((m) => m.id === modeloSel) ?? null;

  const panels: Record<Tab, { panel: ReactNode; inspector: ReactNode }> = {
    // ── Modelos ──
    modelos: {
      panel: (
        <>
          <h3 className="ed-h">Modelos</h3>
          <div className="ed-chips" role="group" aria-label="Categorias">
            {[
              ['todos', 'Todos'],
              ['cor', 'Cor'],
              ['texto', 'Texto'],
              ['ritmo', 'Ritmo'],
              ['formato', 'Formato'],
              ['igreja', 'Igreja'],
              ['meus', 'Meus modelos'],
            ].map(([k, l]) => (
              <button key={k} type="button" className={`chip${modeloCat === k ? ' strong' : ''}`} aria-pressed={modeloCat === k} onClick={() => setModeloCat(k)}>
                {l}
              </button>
            ))}
          </div>
          {!modelos && !modeloMsg && <p className="muted small">Carregando…</p>}
          {modelos && modeloCat === 'meus' && modelosVisiveis.length === 0 && (
            <p className="muted small">Você ainda não salvou nenhum. Ajuste legenda e cor e use “Salvar como modelo” no alto.</p>
          )}
          <div className="ed-models">
            {modelosVisiveis.map((m) => (
              <button key={m.id} type="button" className={`ed-model${modeloSel === m.id ? ' on' : ''}`} onClick={() => setModeloSel(m.id)} aria-pressed={modeloSel === m.id}>
                <span className={`ed-model-thumb${m.previewPronto && m.previewUrl ? '' : ' empty'}`}>
                  {m.previewPronto && m.previewUrl ? <img src={m.previewUrl} alt="" loading="lazy" /> : <small>{m.previewUrl ? 'Gerando…' : 'Meu modelo'}</small>}
                  {m.emAlta && <em>EM ALTA</em>}
                </span>
                <span className="ed-model-name">{m.nome}</span>
              </button>
            ))}
          </div>
        </>
      ),
      inspector: (
        <>
          <h3 className="ed-h">{modeloAtual ? modeloAtual.nome : 'Escolha um modelo'}</h3>
          {modeloAtual ? (
            <>
              <p className="muted small">{modeloAtual.descricao}</p>
              <button type="button" className="primary" disabled={applying} onClick={() => void applyModelo(modeloAtual)}>
                {applying ? 'Enviando…' : 'Aplicar a este corte'}
              </button>
              {modeloAtual.categoria === 'meus' && (
                <button type="button" className="chip" onClick={() => void deleteMeu(modeloAtual)}>
                  Apagar este modelo
                </button>
              )}
            </>
          ) : (
            <p className="muted small">Toque num modelo para ver o que ele faz e aplicar neste corte.</p>
          )}
          {modeloMsg && <p className={`ed-note ${modeloMsg.kind}`}>{modeloMsg.text}</p>}
          <p className="muted small">
            O modelo usa o corte como está salvo (início, fim, textos e enquadramento). Se você mudou algo aqui, clique em Salvar antes. O vídeo com o modelo
            aparece na página do corte, e o editor continua mostrando o vídeo sem legenda.
          </p>
        </>
      ),
    },

    // ── Legenda ──
    legenda: {
      panel: (
        <>
          <h3 className="ed-h">Legenda</h3>
          <Segmented
            label="Legenda"
            value={captions.enabled ? 'on' : 'off'}
            onChange={(v) => setCap('enabled', v === 'on')}
            options={[
              { value: 'on', label: 'Ligada' },
              { value: 'off', label: 'Desligada' },
            ]}
          />
          {captions.enabled && (
            <>
              <Segmented label="Estilo" value={captions.style} onChange={(v) => setCap('style', v)} options={[...STYLE_OPTIONS]} />
              {captions.style === 'pregacao' && (
                <Segmented
                  label="Tom do template"
                  value={captions.tone ?? 'escuro'}
                  onChange={(v) => setCap('tone', v)}
                  options={[
                    { value: 'claro', label: 'Claro' },
                    { value: 'meio', label: 'Meio-termo' },
                    { value: 'escuro', label: 'Escuro' },
                  ]}
                />
              )}
              <Segmented
                label="Tamanho"
                value={captions.size}
                onChange={(v) => setCap('size', v)}
                options={[
                  { value: 'small', label: 'Pequena' },
                  { value: 'medium', label: 'Média' },
                  { value: 'large', label: 'Grande' },
                ]}
              />
              <Segmented
                label="Posição"
                value={captions.position}
                onChange={(v) => setCap('position', v)}
                options={[
                  { value: 'top', label: 'Em cima' },
                  { value: 'center', label: 'Centro' },
                  { value: 'bottom', label: 'Embaixo' },
                ]}
              />
              {captions.style !== 'minimal' && (
                <label className="field color">
                  Cor do destaque
                  <input type="color" value={captions.highlightColor} onChange={(e) => setCap('highlightColor', e.target.value)} />
                </label>
              )}
              <div className="row">
                <button
                  type="button"
                  className="chip"
                  disabled={defaultsMsg === 'Salvando…'}
                  onClick={async () => {
                    setDefaultsMsg('Salvando…');
                    try {
                      await api.saveCaptionDefaults(captions);
                      setDefaultsMsg('Salvo: os próximos cortes saem com esta legenda.');
                    } catch (e) {
                      setDefaultsMsg(e instanceof Error ? e.message : 'Não deu para salvar.');
                    }
                  }}
                >
                  ★ Salvar como padrão
                </button>
                {defaultsMsg && <span className="muted small">{defaultsMsg}</span>}
              </div>
            </>
          )}
        </>
      ),
      inspector: (
        <>
          <h3 className="ed-h">Palavras-chave</h3>
          <p className="muted small">
            As palavras marcadas ganham destaque nos modelos <strong>P&amp;B + palavra colorida</strong>, <strong>Palavra-chave gigante</strong> e{' '}
            <strong>Zoom punch</strong>. Toque para marcar ou desmarcar.
          </p>
          {!chips && <p className="muted small">Procurando…</p>}
          {chips && chips.length === 0 && <p className="muted small">Este corte não tem fala suficiente para sugerir palavras.</p>}
          <div className="ed-kw">
            {(chips ?? []).map((c) => (
              <button key={c.form} type="button" className={`ed-kwchip${kwOn.has(c.form) ? ' on' : ''}`} aria-pressed={kwOn.has(c.form)} onClick={() => toggleKw(c.form)}>
                {c.label}
                {c.count > 1 && <small>×{c.count}</small>}
              </button>
            ))}
          </div>
          {chips && chips.length > 0 && (
            <div className="row">
              <span className="muted small">{kwChoice ? 'Escolha manual, salva ao clicar em Salvar.' : 'Escolhidas automaticamente.'}</span>
              {kwChoice && (
                <button type="button" className="chip" onClick={() => setKwChoice(null)}>
                  Voltar ao automático
                </button>
              )}
            </div>
          )}
          {captions.enabled && isTpl && (
            <>
              <h3 className="ed-h">Ajustes do template</h3>
              {slider(`Entrelinha: ${captions.lineGap ?? 0} px`, captions.lineGap ?? 0, -60, 200, 5, (n) => setCap('lineGap', n))}
              <label className="field checkbox">
                <input type="checkbox" checked={captions.behind ?? false} onChange={(e) => setCap('behind', e.target.checked)} />
                Palavras grandes atrás da pessoa (rotoscopia, deixa o render mais lento)
              </label>
            </>
          )}
        </>
      ),
    },

    // ── Texto ──
    texto: {
      panel: (
        <>
          <h3 className="ed-h">
            Texto da legenda {editedCount > 0 && <span className="badge processing">{editedCount} editado(s)</span>}
          </h3>
          {!captions.enabled && <p className="ed-note">A legenda está desligada: o texto abaixo não aparece no vídeo. Ligue na aba Legenda.</p>}
          <p className="muted small">Corrija o que a transcrição errou. Apague o texto de um trecho para tirá-lo da legenda.</p>
          {visibleSegments.length === 0 && <p className="muted small">Não há fala dentro do corte.</p>}
          <div className="seg-list">
            {visibleSegments.map((s) => (
              <div key={s.i} id={`seg-${s.i}`} className={`seg-row${time >= s.start && time <= s.end ? ' current' : ''}${sel === s.i ? ' picked' : ''}`}>
                <button type="button" className="chip mono" onClick={() => seek(s.start)} title="Ir para este trecho">
                  {fmt(s.start - cleanStart)}
                </button>
                <input
                  value={texts[s.i]}
                  maxLength={300}
                  onChange={(e) => setTexts(texts.map((t, k) => (k === s.i ? e.target.value : t)))}
                  onFocus={() => {
                    setSel(s.i);
                    seek(s.start);
                  }}
                />
              </div>
            ))}
          </div>
        </>
      ),
      inspector: (
        <>
          <h3 className="ed-h">{sel !== null ? `Trecho em ${fmt(data.segments[sel].start - cleanStart)}` : 'Trecho selecionado'}</h3>
          {sel === null && <p className="muted small">Clique num trecho da lista ou num bloco da faixa de legenda, na linha do tempo.</p>}
          {sel !== null && (
            <>
              <label className="field">
                Texto
                <textarea rows={3} maxLength={300} value={texts[sel]} onChange={(e) => setTexts(texts.map((t, k) => (k === sel ? e.target.value : t)))} />
              </label>
              {texts[sel] !== data.segments[sel].text && (
                <button type="button" className="chip" onClick={() => setTexts(texts.map((t, k) => (k === sel ? data.segments[sel].text : t)))}>
                  Desfazer o que mudei
                </button>
              )}
              {wordSwaps(data.segments[sel].text, texts[sel])
                .filter((w) => dict[w.from.toLocaleLowerCase('pt-BR')] !== w.to)
                .map((w) => (
                  <button key={w.from} type="button" className="ed-fix" onClick={() => void alwaysFix(w.from, w.to)}>
                    Sempre corrigir <strong>{w.from}</strong> → <strong>{w.to}</strong>
                  </button>
                ))}
            </>
          )}
          {dictMsg && <p className="ed-note ok">{dictMsg}</p>}
          <h3 className="ed-h">Meu dicionário</h3>
          {Object.keys(dict).length === 0 ? (
            <p className="muted small">Quando você trocar uma palavra (ex.: Jesús → Jesus), aparece “Sempre corrigir” para guardar a troca aqui.</p>
          ) : (
            <ul className="ed-dict">
              {Object.entries(dict).map(([from, to]) => (
                <li key={from}>
                  <span>
                    {from} → <strong>{to}</strong>
                  </span>
                  <button type="button" className="link" onClick={() => void forget(from)} aria-label={`Remover ${from} do dicionário`}>
                    remover
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="muted small">O dicionário vale ao abrir o editor e nos resultados dos Modelos. Os cortes automáticos não usam.</p>
        </>
      ),
    },

    // ── Cor ──
    cor: {
      panel: (
        <>
          <h3 className="ed-h">Cor</h3>
          {!isTpl || !captions.enabled ? (
            <>
              <p className="ed-note">
                LUT, vinheta e brilho valem nos estilos de <strong>template</strong> (Pregação, Impacto, Limpo, Jovem e Cinema) com a legenda ligada.
              </p>
              <button
                type="button"
                className="chip strong"
                onClick={() => setCaptions({ ...captions, enabled: true, style: isTpl ? captions.style : 'limpo' })}
              >
                Usar o template Limpo
              </button>
            </>
          ) : (
            <>
              {captions.style === 'pregacao' && (
                <Segmented
                  label="Tom do template"
                  value={captions.tone ?? 'escuro'}
                  onChange={(v) => setCap('tone', v)}
                  options={[
                    { value: 'claro', label: 'Claro' },
                    { value: 'meio', label: 'Meio-termo' },
                    { value: 'escuro', label: 'Escuro' },
                  ]}
                />
              )}
              <label className="field">
                LUT (look de cor)
                <select value={captions.lut ?? 'auto'} onChange={(e) => setCap('lut', e.target.value)}>
                  <option value="auto">Automático (o do template)</option>
                  <option value="natural">Natural (só corrige o celular)</option>
                  <option value="zion_escuro">Zion · palco escuro</option>
                  <option value="zion_azul">Zion · azul de adoração</option>
                  <option value="zion_claro">Zion · testemunho claro</option>
                  <option value="dunamis_impacto">Dunamis · impacto</option>
                  <option value="vox_filme">Vox · filme teal &amp; orange</option>
                  <option value="guisolfi_cinema">Guisolfi · cinema</option>
                  <option value="none">Sem LUT</option>
                </select>
              </label>
              {(captions.lut ?? 'auto') !== 'none' && slider(`Intensidade do LUT: ${captions.lutStrength ?? 100}%`, captions.lutStrength ?? 100, 0, 100, 5, (n) => setCap('lutStrength', n))}
              <label className="field checkbox">
                <input type="checkbox" checked={captions.autoColor ?? true} onChange={(e) => setCap('autoColor', e.target.checked)} />
                Correção automática do celular (branco, exposição, ruído)
              </label>
            </>
          )}
        </>
      ),
      inspector: (
        <>
          <h3 className="ed-h">Ajustes finos</h3>
          {isTpl && captions.enabled ? (
            <>
              {slider(`Vinheta (bordas escuras): ${captions.vignette ?? 100}%`, captions.vignette ?? 100, 0, 150, 5, (n) => setCap('vignette', n))}
              {slider(`Brilho: ${(captions.brightness ?? 0) > 0 ? '+' : ''}${captions.brightness ?? 0}`, captions.brightness ?? 0, -30, 30, 1, (n) => setCap('brightness', n))}
              {slider(`Escurecer atrás do gancho: ${captions.hookDim ?? 60}%`, captions.hookDim ?? 60, 0, 90, 5, (n) => setCap('hookDim', n))}
            </>
          ) : (
            <p className="muted small">Escolha um template para liberar os ajustes.</p>
          )}
          <p className="ed-note">
            A cor no player é só uma <strong>prévia aproximada</strong>. O resultado final, com o LUT, a vinheta e o grão de verdade, sai do servidor ao salvar.
          </p>
        </>
      ),
    },

    // ── Formato ──
    formato: {
      panel: (
        <>
          <h3 className="ed-h">Enquadramento</h3>
          {canChangeLayout && (
            <Segmented
              label="Vídeo na tela"
              value={framing.layout}
              onChange={(v) => setFrame('layout', v)}
              options={[
                { value: 'fill', label: 'Preencher' },
                { value: 'blur', label: 'Inteiro com fundo' },
              ]}
            />
          )}
          {slider(
            <>
              Zoom <span className="mono">{framing.zoom.toFixed(2).replace('.', ',')}×</span>
            </>,
            framing.zoom, 1, MAX_ZOOM, 0.05, (n) => setFrame('zoom', n),
          )}
          {slider('Horizontal', framing.x, 0, 1, 0.005, (n) => setFrame('x', n), Math.abs(slackX) <= 1)}
          {slider('Vertical', framing.y, 0, 1, 0.005, (n) => setFrame('y', n), Math.abs(slackY) <= 1)}
          <div className="row">
            <button type="button" className="chip" onClick={() => setFraming({ ...framing, zoom: 1, x: 0.5, y: 0.5 })}>
              Centralizar
            </button>
            <span className="muted small">Arraste o vídeo para escolher o que aparece.</span>
          </div>
          {legacy && (
            <p className="muted small">
              Este clipe foi gerado antes do enquadramento: dá para dar zoom e mover dentro do que já estava na tela. Cortes novos guardam o vídeo inteiro e
              permitem enquadrar à vontade.
            </p>
          )}
        </>
      ),
      inspector: (
        <>
          <h3 className="ed-h">Formato</h3>
          <p className="small">
            Proporção <strong>{data.clip.aspect}</strong>
            {target && (
              <span className="muted">
                {' '}
                · {Math.round(target.w)}×{Math.round(target.h)}
              </span>
            )}
          </p>
          <h3 className="ed-h">Zona segura</h3>
          <label className="field checkbox">
            <input type="checkbox" checked={safeOn} onChange={(e) => setSafeOn(e.target.checked)} />
            Mostrar no player onde o app cobre o vídeo
          </label>
          <Segmented
            label="Rede"
            value={platform}
            onChange={setPlatform}
            options={(Object.keys(SAFE_ZONES) as SafePlatform[]).map((k) => ({ value: k, label: SAFE_ZONES[k].label }))}
          />
          <p className="muted small">
            Valores aproximados: no {zone.label}, o topo cobre {zone.top}%, a base {zone.bottom}% e a lateral direita {zone.right}%. Mantenha rosto e legenda dentro do
            retângulo tracejado.
          </p>
        </>
      ),
    },

    // ── Corte ──
    corte: {
      panel: (
        <>
          <h3 className="ed-h">Corte</h3>
          <div className="trim-row">
            <span className="trim-label">Início</span>
            <span className="mono">{fmt(start - cleanStart)}</span>
            <button type="button" className="chip" onClick={() => setStart(clampStart(start - 0.5))}>−0,5s</button>
            <button type="button" className="chip" onClick={() => setStart(clampStart(start + 0.5))}>+0,5s</button>
            <button type="button" className="chip strong" onClick={() => setStart(clampStart(time))}>Marcar aqui</button>
          </div>
          <div className="trim-row">
            <span className="trim-label">Fim</span>
            <span className="mono">{fmt(end - cleanStart)}</span>
            <button type="button" className="chip" onClick={() => setEnd(clampEnd(end - 0.5))}>−0,5s</button>
            <button type="button" className="chip" onClick={() => setEnd(clampEnd(end + 0.5))}>+0,5s</button>
            <button type="button" className="chip strong" onClick={() => setEnd(clampEnd(time))}>Marcar aqui</button>
          </div>
          <p className="muted small">
            “Marcar aqui” usa o ponto onde o vídeo está pausado. Você também pode arrastar as alças azuis na linha do tempo. O corte pode ir até a borda da faixa.
          </p>
        </>
      ),
      inspector: (
        <>
          <h3 className="ed-h">Publicação</h3>
          <label className="field">
            Título
            <input type="text" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="field">
            Legenda do post
            <textarea rows={6} value={post} maxLength={2200} onChange={(e) => setPost(e.target.value)} />
          </label>
        </>
      ),
    },
  };

  const cur = panels[tab];

  return (
    <div className="ed" data-tab={tab}>
      <header className="ed-top">
        <Link to={`/jobs/${data.clip.jobId}`} className="ed-back" aria-label="Voltar ao corte">
          ← <span>Voltar</span>
        </Link>
        <div className="ed-title">
          <strong>Corte {data.clip.position} de {data.clip.total}</strong>
          <span className="muted">{title}</span>
        </div>
        <div className="ed-top-actions">
          <div className="ed-pop">
            <button type="button" className="chip" onClick={() => setNamingModel((v) => !v)} aria-expanded={namingModel}>
              Salvar como modelo
            </button>
            {namingModel && (
              <form
                className="ed-pop-box"
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveAsModel();
                }}
              >
                <label>
                  Nome do modelo
                  <input type="text" autoFocus maxLength={40} value={modelName} onChange={(e) => setModelName(e.target.value)} placeholder="Ex.: Pregação azul grande" />
                </label>
                <p className="muted small">Guarda estilo, tom, LUT, vinheta, brilho, tamanho, destaque e posição. Você aplica em outros cortes na aba Modelos.</p>
                <div className="row">
                  <button type="submit" className="primary" disabled={!modelName.trim()}>
                    Salvar modelo
                  </button>
                  <button type="button" className="link" onClick={() => setNamingModel(false)}>
                    Cancelar
                  </button>
                </div>
              </form>
            )}
          </div>
          <button type="button" className="primary" onClick={save} disabled={saving || data.clip.rerendering}>
            {saving ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </header>

      {(data.clip.rerendering || saveError || toast) && (
        <div className="ed-banner" role="status">
          {data.clip.rerendering && <span>Este clipe ainda está sendo atualizado. Aguarde terminar para salvar outra edição.</span>}
          {saveError && <span className="error">{saveError}</span>}
          {toast && <span>{toast}</span>}
        </div>
      )}

      <div className="ed-main">
        <nav className="ed-tools" aria-label="Ferramentas">
          {TABS.map((t) => (
            <button key={t.id} type="button" className={`ed-tool${tab === t.id ? ' on' : ''}`} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </nav>

        <div className="ed-body">
          <section className="ed-panel" aria-label={`Aba ${tab}`}>{cur.panel}</section>
          <aside className="ed-inspector" aria-label="Ajustes finos">{cur.inspector}</aside>
        </div>

        <section className="ed-stage" aria-label="Player">
          <div className="ed-stage-bar">
            <button type="button" className={`chip${safeOn ? ' strong' : ''}`} aria-pressed={safeOn} onClick={() => setSafeOn((v) => !v)}>
              Zona segura
            </button>
            {safeOn && (
              <div className="ed-seg" role="group" aria-label="Rede">
                {(Object.keys(SAFE_ZONES) as SafePlatform[]).map((k) => (
                  <button key={k} type="button" className={platform === k ? 'on' : ''} aria-pressed={platform === k} onClick={() => setPlatform(k)}>
                    {SAFE_ZONES[k].label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="ed-frame-wrap">
            <div
              className={`player-frame framed${place ? '' : ' loading'}`}
              style={{ ['--ratio' as string]: String(ratio), aspectRatio: String(ratio) }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => (drag.current = null)}
              title="Arraste para enquadrar · toque para dar play"
            >
              {showBg && bgPlace && (
                <video
                  ref={bgRef}
                  className="frame-bg"
                  src={api.clipUrl(data.clip.id, false, data.clip.version, 'clean')}
                  muted
                  playsInline
                  preload="auto"
                  style={{ ...box(bgPlace), ...(filter ? { filter: `blur(14px) brightness(0.9) ${filter}` } : {}) }}
                  onLoadedMetadata={syncBg}
                />
              )}
              <video
                ref={videoRef}
                className="frame-video"
                src={api.clipUrl(data.clip.id, false, data.clip.version, 'clean')}
                playsInline
                preload="auto"
                style={{ ...(place ? box(place) : {}), ...(filter ? { filter } : {}) }}
                onLoadedMetadata={onLoaded}
                onTimeUpdate={onTimeUpdate}
                onSeeked={onTimeUpdate}
                onPlay={() => { setPlaying(true); syncBg(); }}
                onPause={() => { setPlaying(false); syncBg(); }}
              />
              {vig > 0 && <div className="frame-vignette" style={{ ['--vig' as string]: vig.toFixed(2) }} />}
              {preview && (
                <div className={`cap-preview cap-${captions.position} cap-${captions.style}`} style={{ ['--cap-scale' as string]: SIZE_SCALE[captions.size] }}>
                  {preview}
                </div>
              )}
              {safeOn && (
                <div className="safe-zone" aria-hidden="true">
                  <div className="safe-cover top" style={{ height: `${zone.top}%` }} />
                  <div className="safe-cover bottom" style={{ height: `${zone.bottom}%` }} />
                  <div className="safe-cover right" style={{ top: `${zone.top}%`, bottom: `${zone.bottom}%`, width: `${zone.right}%` }} />
                  <div className="safe-box" style={{ top: `${zone.top}%`, bottom: `${zone.bottom}%`, right: `${zone.right}%` }}>
                    <span>Zona segura · {zone.label}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="ed-transport">
            <button type="button" className="chip strong" onClick={togglePlay} aria-label={playing ? 'Pausar' : 'Tocar'}>
              {playing ? '❚❚ Pausar' : '▶ Tocar'}
            </button>
            <button type="button" className="chip" onClick={playSelection}>
              ▶ Assistir o corte
            </button>
            <span className="mono ed-time">
              {fmt(time - cleanStart)} · corte <strong>{(end - start).toFixed(1)}s</strong>
            </span>
          </div>
          {filter && <p className="ed-hint">Cor do player: prévia aproximada. O resultado final sai do servidor.</p>}
        </section>
      </div>

      <footer className="ed-timeline">
        <Timeline
          cleanStart={cleanStart}
          total={total}
          start={start}
          end={end}
          time={time}
          segments={data.segments}
          texts={texts}
          selected={sel}
          captionsOn={captions.enabled}
          onSeek={seek}
          onStart={(t) => setStart(clampStart(t))}
          onEnd={(t) => setEnd(clampEnd(t))}
          onPickSegment={pickSegment}
        />
      </footer>
    </div>
  );
}

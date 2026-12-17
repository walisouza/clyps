import { useRef, type PointerEvent } from 'react';
import type { Segment } from '../../lib/types';
import { fmt } from './preview';

type Props = {
  cleanStart: number;
  total: number;
  start: number;
  end: number;
  time: number;
  segments: Segment[];
  texts: string[];
  selected: number | null;
  captionsOn: boolean;
  onSeek: (abs: number) => void;
  onStart: (abs: number) => void;
  onEnd: (abs: number) => void;
  onPickSegment: (i: number) => void;
};

/** Linha do tempo estilo editor de vídeo: faixa do vídeo com alças de início/fim, faixa de legenda e cabeça de reprodução. */
export default function Timeline(p: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const mode = useRef<'seek' | 'start' | 'end' | null>(null);
  const pct = (t: number) => `${(((t - p.cleanStart) / p.total) * 100).toFixed(3)}%`;
  const at = (clientX: number) => {
    const r = trackRef.current!.getBoundingClientRect();
    return p.cleanStart + Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * p.total;
  };

  function down(e: PointerEvent<HTMLDivElement>, m: 'seek' | 'start' | 'end') {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    mode.current = m;
    if (m === 'seek') p.onSeek(at(e.clientX));
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (!mode.current) return;
    const t = at(e.clientX);
    if (mode.current === 'seek') p.onSeek(t);
    else if (mode.current === 'start') p.onStart(t);
    else p.onEnd(t);
  }
  const up = () => (mode.current = null);

  // Marcas de tempo (a cada 5 s, ou 10/30 s em vídeos longos).
  const step = p.total > 240 ? 30 : p.total > 90 ? 10 : 5;
  const ticks: number[] = [];
  for (let t = 0; t <= p.total + 0.01; t += step) ticks.push(t);

  return (
    <div className="tl" aria-label="Linha do tempo">
      <div className="tl-labels">
        <span className="tl-rule-label" />
        <span className="tl-track-label">Vídeo</span>
        <span className="tl-track-label">Legenda</span>
      </div>
      <div className="tl-scroll">
        <div className="tl-body" ref={trackRef} onPointerDown={(e) => down(e, 'seek')} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <div className="tl-ruler">
            {ticks.map((t) => (
              <span key={t} className="tl-tick" style={{ left: `${(t / p.total) * 100}%` }}>
                {fmt(t).replace(/\.0$/, '')}
              </span>
            ))}
          </div>

          <div className="tl-video">
            <div className="tl-dim" style={{ left: 0, width: pct(p.start) }} />
            <div className="tl-dim" style={{ left: pct(p.end), right: 0 }} />
            <div className="tl-range" style={{ left: pct(p.start), width: `calc(${pct(p.end)} - ${pct(p.start)})` }}>
              <span className="tl-range-text">corte · {(p.end - p.start).toFixed(1)}s</span>
            </div>
            <div
              className="tl-handle start"
              style={{ left: pct(p.start) }}
              role="slider"
              aria-label="Início do corte"
              aria-valuenow={Math.round((p.start - p.cleanStart) * 10) / 10}
              onPointerDown={(e) => down(e, 'start')}
              title="Arraste para mudar o início"
            />
            <div
              className="tl-handle end"
              style={{ left: pct(p.end) }}
              role="slider"
              aria-label="Fim do corte"
              aria-valuenow={Math.round((p.end - p.cleanStart) * 10) / 10}
              onPointerDown={(e) => down(e, 'end')}
              title="Arraste para mudar o fim"
            />
          </div>

          <div className={`tl-caps${p.captionsOn ? '' : ' off'}`}>
            {p.segments.map((s, i) => {
              if (!p.texts[i]?.trim()) return null;
              const inside = s.end >= p.start && s.start <= p.end;
              return (
                <button
                  key={i}
                  type="button"
                  className={`tl-seg${p.selected === i ? ' on' : ''}${inside ? '' : ' out'}`}
                  style={{ left: pct(s.start), width: `max(6px, calc(${pct(s.end)} - ${pct(s.start)}))` }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => p.onPickSegment(i)}
                  title={p.texts[i]}
                >
                  <span>{p.texts[i]}</span>
                </button>
              );
            })}
          </div>

          <div className="tl-playhead" style={{ left: pct(p.time) }}>
            <span className="tl-playhead-cap" />
          </div>
        </div>
      </div>
    </div>
  );
}

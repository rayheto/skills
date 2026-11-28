import React, { useEffect, useState } from 'react';
import type { DeviceFrameStyle, StateFrameStep } from '../../types/feature-map';

interface Props {
  frameStyle: DeviceFrameStyle;
  steps: StateFrameStep[];
  intervalMs?: number;
  autoPlay: boolean;
  size: 'card' | 'detail';
}

const FRAME_DIM: Record<DeviceFrameStyle, { card: [number, number]; detail: [number, number] }> = {
  watch: { card: [92, 108], detail: [114, 134] },
  phone: { card: [88, 118], detail: [108, 144] },
  browser: { card: [148, 102], detail: [176, 120] },
  plain: { card: [140, 102], detail: [170, 122] },
};

export const StateFramesAnim: React.FC<Props> = ({
  frameStyle,
  steps,
  intervalMs = 2600,
  autoPlay,
  size,
}) => {
  const [idx, setIdx] = useState(0);
  const [manual, setManual] = useState(false);

  useEffect(() => {
    if (!autoPlay || manual || steps.length <= 1) return;
    const timer = window.setInterval(() => setIdx((i) => (i + 1) % steps.length), intervalMs);
    return () => window.clearInterval(timer);
  }, [autoPlay, manual, steps.length, intervalMs]);

  if (steps.length === 0) return null;
  const activeIdx = idx % steps.length;
  const current = steps[activeIdx];
  const rawAccent = current.accent ?? '#38bdf8';
  const accent = /^#[0-9a-fA-F]{6}$/.test(rawAccent) ? rawAccent : '#38bdf8';
  const [w, h] = (FRAME_DIM[frameStyle] ?? FRAME_DIM.plain)[size];

  const pick = (i: number) => {
    setManual(true);
    setIdx(i);
  };

  return (
    <div>
      <div className="stage-split">
        <div className="stage-side-info">
          <div className="stage-pill" style={{ borderColor: `${accent}66`, color: accent }}>
            {current.badge}
          </div>
          <div className="stage-mini-desc">{current.caption}</div>
        </div>

        <div
          className="device-frame"
          style={{ filter: current.dimmed ? 'none' : `drop-shadow(0 0 10px ${accent}44)` }}
        >
          {frameStyle === 'watch' && <div className="watch-strap" style={{ width: Math.round(w * 0.56) }} />}
          <div
            className={`device-shell frame-${frameStyle}`}
            style={{ borderColor: current.dimmed ? '#334155' : `${accent}99` }}
          >
            {frameStyle === 'browser' && (
              <div className="browser-dots">
                <span />
                <span />
                <span />
              </div>
            )}
            <div className="device-screen" style={{ width: w, height: h }}>
              {current.image ? (
                <img
                  src={current.image}
                  alt={current.label}
                  draggable={false}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    display: 'block',
                    opacity: current.dimmed ? 0.06 : 1,
                    transition: 'opacity 0.4s ease',
                  }}
                />
              ) : (
                <div className={`screen-mock ${current.dimmed ? 'is-dimmed' : ''}`}>
                  <div className="screen-mock-title">{current.screenTitle ?? current.label}</div>
                  {(current.screenLines ?? []).map((line) => (
                    <div key={line} className="screen-mock-line">
                      {line}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          {frameStyle === 'watch' && <div className="watch-strap" style={{ width: Math.round(w * 0.56) }} />}
        </div>
      </div>

      <div className="stage-controls nodrag nopan">
        {steps.map((s, i) => (
          <button
            key={s.key}
            type="button"
            className={`stage-btn ${activeIdx === i ? 'active' : ''}`}
            onClick={() => pick(i)}
          >
            {s.label}
          </button>
        ))}
        {manual && (
          <button type="button" className="stage-btn" onClick={() => setManual(false)}>
            自动演示
          </button>
        )}
      </div>
    </div>
  );
};

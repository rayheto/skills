import React, { useEffect, useState } from 'react';

interface Props {
  sourceLabel: string;
  targetLabel: string;
  primary: { label: string; activeNote: string; failedNote: string };
  fallback: { label: string; activeNote: string; standbyNote: string };
  normalBtn?: string;
  fallbackBtn?: string;
  intervalMs?: number;
  autoPlay: boolean;
}

export const FlowSwitchAnim: React.FC<Props> = ({
  sourceLabel,
  targetLabel,
  primary,
  fallback,
  normalBtn = '主路正常',
  fallbackBtn = '模拟切换备路',
  intervalMs = 3000,
  autoPlay,
}) => {
  const [useFallback, setUseFallback] = useState(false);
  const [manual, setManual] = useState(false);

  useEffect(() => {
    if (!autoPlay || manual) return;
    const timer = window.setInterval(() => setUseFallback((v) => !v), intervalMs);
    return () => window.clearInterval(timer);
  }, [autoPlay, manual, intervalMs]);

  const pick = (next: boolean) => {
    setManual(true);
    setUseFallback(next);
  };

  return (
    <div>
      <svg viewBox="0 0 288 114" width="100%" height="110" style={{ display: 'block' }}>
        <rect x="10" y="40" width="52" height="34" rx="8" fill="#1e293b" stroke="#64748b" />
        <text x="36" y="61" textAnchor="middle" fill="#e2e8f0" fontSize="10" fontWeight="700">
          {sourceLabel}
        </text>

        <rect x="226" y="40" width="52" height="34" rx="8" fill="#1e293b" stroke="#64748b" />
        <text x="252" y="61" textAnchor="middle" fill="#e2e8f0" fontSize="10" fontWeight="700">
          {targetLabel}
        </text>

        <path
          d="M 62 48 Q 144 14 226 48"
          fill="none"
          stroke={!useFallback ? '#4ade80' : '#ef4444'}
          strokeWidth={!useFallback ? '2.5' : '1.5'}
          strokeDasharray={!useFallback ? 'none' : '4 4'}
        />
        <text x="144" y="23" textAnchor="middle" fill={!useFallback ? '#4ade80' : '#f87171'} fontSize="9.5" fontWeight="700">
          {!useFallback ? primary.label : primary.failedNote}
        </text>

        <path
          d="M 62 66 Q 144 100 226 66"
          fill="none"
          stroke={useFallback ? '#a78bfa' : '#334155'}
          strokeWidth={useFallback ? '2.5' : '1.5'}
        />
        <text x="144" y="98" textAnchor="middle" fill={useFallback ? '#c4b5fd' : '#64748b'} fontSize="9.5" fontWeight="700">
          {useFallback ? fallback.label : fallback.standbyNote}
        </text>

        {!useFallback ? (
          <circle r="4.5" fill="#4ade80">
            <animateMotion dur="1.4s" repeatCount="indefinite" path="M 62 48 Q 144 14 226 48" />
          </circle>
        ) : (
          <circle r="4.5" fill="#c4b5fd">
            <animateMotion dur="1.6s" repeatCount="indefinite" path="M 62 66 Q 144 100 226 66" />
          </circle>
        )}
      </svg>

      <div className="stage-controls nodrag nopan">
        <button type="button" className={`stage-btn ${!useFallback ? 'active' : ''}`} onClick={() => pick(false)}>
          {normalBtn}
        </button>
        <button type="button" className={`stage-btn purple ${useFallback ? 'active' : ''}`} onClick={() => pick(true)}>
          {fallbackBtn}
        </button>
        {manual && (
          <button type="button" className="stage-btn" onClick={() => setManual(false)}>
            自动演示
          </button>
        )}
      </div>
      <div className="stage-caption">{!useFallback ? primary.activeNote : fallback.activeNote}</div>
    </div>
  );
};

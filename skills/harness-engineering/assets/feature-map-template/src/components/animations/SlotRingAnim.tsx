import React, { useEffect, useState } from 'react';

interface Props {
  title: string;
  capacity: number;
  initialFilled: number;
  normalNote: string;
  overflowNote: string;
  corruptNote: string;
  intervalMs?: number;
  autoPlay: boolean;
}

export const SlotRingAnim: React.FC<Props> = ({
  title,
  capacity,
  initialFilled,
  normalNote,
  overflowNote,
  corruptNote,
  intervalMs = 1900,
  autoPlay,
}) => {
  const safeCap = Math.max(4, Math.min(10, capacity));
  const [ring, setRing] = useState({ filled: Math.min(safeCap, initialFilled), overwrote: false });
  const [corruptSlot, setCorruptSlot] = useState<number | null>(null);
  const [scanStep, setScanStep] = useState<number | null>(null);

  useEffect(() => {
    if (!autoPlay || corruptSlot !== null) return;
    const timer = window.setInterval(() => {
      setRing((prev) =>
        prev.overwrote ? {filled: Math.min(initialFilled,safeCap), overwrote:false} : prev.filled >= safeCap ? { filled: safeCap, overwrote: true } : { filled: prev.filled + 1, overwrote: false },
      );
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [autoPlay, corruptSlot, safeCap, intervalMs]);

  useEffect(() => {
    if (!autoPlay || scanStep === null) return;
    if (scanStep >= safeCap) {
      const done = window.setTimeout(() => setScanStep(null), 900);
      return () => window.clearTimeout(done);
    }
    const next = window.setTimeout(() => setScanStep((s) => (s === null ? null : s + 1)), 240);
    return () => window.clearTimeout(next);
  }, [autoPlay, scanStep, safeCap]);

  const slotWidth = Math.floor(244 / safeCap) - 4;
  const startX = Math.round((288 - safeCap * (slotWidth + 4) + 4) / 2);

  const caption =
    corruptSlot !== null
      ? scanStep !== null && scanStep < safeCap
        ? `恢复扫描第 ${scanStep + 1} 槽（遇到损坏项跳过）…`
        : corruptNote
      : ring.overwrote
        ? overflowNote
        : normalNote;

  return (
    <div>
      <svg viewBox="0 0 288 86" width="100%" height="84" style={{ display: 'block' }}>
        <text x="144" y="20" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontWeight="700">
          {title}（{ring.filled}/{safeCap}）
        </text>

        {Array.from({ length: safeCap }).map((_, i) => {
          const x = startX + i * (slotWidth + 4);
          const isBad = corruptSlot === i;
          const isFilled = i < ring.filled;
          const isScanning = scanStep === i;
          let fill = '#1e293b';
          if (isBad) fill = '#dc2626';
          else if (isFilled) fill = ring.overwrote && i === 0 ? '#f59e0b' : '#2563eb';
          return (
            <g key={i}>
              <rect
                x={x}
                y="34"
                width={slotWidth}
                height="38"
                rx="6"
                fill={fill}
                stroke={isScanning ? '#4ade80' : '#475569'}
                strokeWidth={isScanning ? '2.4' : '1'}
                style={{ transition: 'fill 0.25s ease' }}
              />
              <text x={x + slotWidth / 2} y="57" textAnchor="middle" fill="#f8fafc" fontSize="9.5" fontWeight="700">
                {isBad ? '坏' : isFilled ? `#${i + 1}` : '空'}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="stage-controls nodrag nopan">
        <button
          type="button"
          className="stage-btn active"
          onClick={() => {
            setCorruptSlot(null);
            setScanStep(null);
            setRing((prev) =>
              prev.filled >= safeCap
                ? { filled: safeCap, overwrote: true }
                : { filled: prev.filled + 1, overwrote: false },
            );
          }}
        >
          写入新条目
        </button>
        <button
          type="button"
          className="stage-btn"
          onClick={() => {
            setRing({ filled: Math.max(3, safeCap - 2), overwrote: false });
            setCorruptSlot(2);
            setScanStep(0);
          }}
        >
          模拟损坏恢复
        </button>
        {corruptSlot !== null && (
          <button
            type="button"
            className="stage-btn"
            onClick={() => {
              setCorruptSlot(null);
              setScanStep(null);
            }}
          >
            恢复自动演示
          </button>
        )}
      </div>
      <div className="stage-caption">{caption}</div>
    </div>
  );
};

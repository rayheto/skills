import React, { useEffect, useState } from 'react';

export interface BehaviorFallbackContext {
  title?: string;
  trigger?: string;
  outcome?: string;
  fallback?: string;
}

interface Props {
  name: string;
  autoPlay: boolean;
  behavior?: BehaviorFallbackContext;
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

/**
 * 通用降级行为演示：当自定义动画名未注册时，基于行为契约提供可用交互动画，并显式标明示意。
 */
export const GenericBehaviorFallback: React.FC<Props> = ({ name, autoPlay, behavior }) => {
  const [phase, setPhase] = useState<'normal' | 'fallback'>('normal');
  const [manual, setManual] = useState(false);

  useEffect(() => {
    if (!autoPlay || manual) return;
    const timer = window.setInterval(
      () => setPhase((p) => (p === 'normal' ? 'fallback' : 'normal')),
      2600,
    );
    return () => window.clearInterval(timer);
  }, [autoPlay, manual]);

  const pick = (next: 'normal' | 'fallback') => {
    setManual(true);
    setPhase(next);
  };

  const ok = phase === 'normal';
  const trig = truncateText(behavior?.trigger || '输入事件 / 契约调用', 22);
  const out = truncateText(behavior?.outcome || '按契约产出预期结果', 24);
  const fb = truncateText(behavior?.fallback || '命中防护 / 显式报错拦截', 24);

  return (
    <div data-generic-fallback={name}>
      <svg viewBox="0 0 288 116" width="100%" height="112" style={{ display: 'block' }}>
        <rect x="6" y="4" width="276" height="18" rx="5" fill="#1e293b" stroke="#475569" />
        <text x="144" y="16" textAnchor="middle" fill="#fbbf24" fontSize="8.3" fontWeight="700">
          通用行为示意（未注册自定义动画：{truncateText(name, 20)}）
        </text>

        <rect x="10" y="34" width="72" height="44" rx="8" fill="#0f172a" stroke="#64748b" />
        <text x="46" y="51" textAnchor="middle" fill="#94a3b8" fontSize="8">
          触发入口
        </text>
        <text x="46" y="66" textAnchor="middle" fill="#e2e8f0" fontSize="8.5" fontWeight="700">
          {truncateText(behavior?.title || 'Feature', 10)}
        </text>

        <path
          d="M 82 48 Q 134 30 184 48"
          fill="none"
          stroke={ok ? '#34d399' : '#334155'}
          strokeWidth={ok ? '2.2' : '1.4'}
        />
        <path
          d="M 82 64 Q 134 86 184 64"
          fill="none"
          stroke={!ok ? '#f97316' : '#334155'}
          strokeWidth={!ok ? '2.2' : '1.4'}
          strokeDasharray={!ok ? 'none' : '4 3'}
        />

        {ok ? (
          <circle r="4" fill="#34d399">
            <animateMotion dur="1.4s" repeatCount="indefinite" path="M 82 48 Q 134 30 184 48" />
          </circle>
        ) : (
          <circle r="4" fill="#fb923c">
            <animateMotion dur="1.5s" repeatCount="indefinite" path="M 82 64 Q 134 86 184 64" />
          </circle>
        )}

        <rect
          x="184"
          y="30"
          width="94"
          height="52"
          rx="8"
          fill={ok ? '#064e3b' : '#431407'}
          stroke={ok ? '#34d399' : '#fb923c'}
          strokeWidth="1.6"
        />
        <text
          x="231"
          y="48"
          textAnchor="middle"
          fill={ok ? '#a7f3d0' : '#fed7aa'}
          fontSize="8.5"
          fontWeight="700"
        >
          {ok ? '预期路径 ✓' : '兜底边界 !'}
        </text>
        <text
          x="231"
          y="64"
          textAnchor="middle"
          fill={ok ? '#d1fae5' : '#ffedd5'}
          fontSize="7.8"
        >
          {ok ? truncateText(out, 14) : truncateText(fb, 14)}
        </text>

        <text x="144" y="103" textAnchor="middle" fill="#cbd5e1" fontSize="8.1">
          {ok ? `触发：${trig}` : `兜底：${fb}`}
        </text>
      </svg>

      <div className="stage-controls nodrag nopan">
        <button
          type="button"
          className={`stage-btn ${ok ? 'active' : ''}`}
          onClick={() => pick('normal')}
        >
          正常契约示意
        </button>
        <button
          type="button"
          className={`stage-btn ${!ok ? 'active' : ''}`}
          onClick={() => pick('fallback')}
        >
          异常兜底示意
        </button>
        {manual && (
          <button type="button" className="stage-btn" onClick={() => setManual(false)}>
            自动演示
          </button>
        )}
      </div>
      <div className="stage-caption">
        {ok ? `示意 · ${out}` : `示意 · ${fb}`}
      </div>
    </div>
  );
};

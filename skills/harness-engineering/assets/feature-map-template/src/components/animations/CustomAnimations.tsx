import React, { useEffect, useState } from 'react';

export interface CustomAnimProps {
  autoPlay: boolean;
}

/**
 * 通用公开示例自定义动画：演示只读干跑校验与原子落盘切换。
 * 真实项目请通过 src/extensions/*.tsx 挂载项目专属自定义动画，无需修改本模板源码。
 */
const SyncPipelineGuard: React.FC<CustomAnimProps> = ({ autoPlay }) => {
  const [safeMode, setSafeMode] = useState(true);
  const [manual, setManual] = useState(false);

  useEffect(() => {
    if (!autoPlay || manual) return;
    const timer = window.setInterval(() => setSafeMode((v) => !v), 2800);
    return () => window.clearInterval(timer);
  }, [autoPlay, manual]);

  const pick = (next: boolean) => {
    setManual(true);
    setSafeMode(next);
  };

  return (
    <div>
      <svg viewBox="0 0 288 114" width="100%" height="110" style={{ display: 'block' }}>
        <rect x="10" y="28" width="68" height="44" rx="8" fill="#0f172a" stroke="#64748b" />
        <text x="44" y="47" textAnchor="middle" fill="#e2e8f0" fontSize="8.8" fontWeight="700">
          源配置
        </text>
        <text x="44" y="61" textAnchor="middle" fill="#94a3b8" fontSize="7.8">
          SHA-256
        </text>

        <path d="M 78 50 L 102 50" stroke="#64748b" strokeWidth="1.6" />

        <rect
          x="104"
          y="22"
          width="84"
          height="56"
          rx="9"
          fill="#0f172a"
          stroke={safeMode ? '#38bdf8' : '#ef4444'}
          strokeWidth="1.8"
        />
        <text x="146" y="42" textAnchor="middle" fill="#e2e8f0" fontSize="9" fontWeight="700">
          Schema 门禁
        </text>
        <text
          x="146"
          y="60"
          textAnchor="middle"
          fill={safeMode ? '#7dd3fc' : '#fca5a5'}
          fontSize="8.2"
          fontWeight="700"
        >
          {safeMode ? '校验通过 ✓' : '字段冲突 ✗'}
        </text>

        <path d="M 188 50 L 210 50" stroke={safeMode ? '#34d399' : '#ef4444'} strokeWidth="1.6" />

        <rect
          x="212"
          y="28"
          width="66"
          height="44"
          rx="8"
          fill={safeMode ? '#064e3b' : '#450a0a'}
          stroke={safeMode ? '#34d399' : '#ef4444'}
        />
        <text
          x="245"
          y="47"
          textAnchor="middle"
          fill={safeMode ? '#a7f3d0' : '#fecaca'}
          fontSize="8.6"
          fontWeight="700"
        >
          {safeMode ? '原子替换' : '阻断写入'}
        </text>
        <text
          x="245"
          y="61"
          textAnchor="middle"
          fill={safeMode ? '#d1fae5' : '#fca5a5'}
          fontSize="7.6"
        >
          {safeMode ? '保留快照' : '旧版不变'}
        </text>

        <text x="144" y="100" textAnchor="middle" fill={safeMode ? '#7dd3fc' : '#fca5a5'} fontSize="8.3">
          {safeMode
            ? '示意：先校验后写临时文件，最后原子 rename'
            : '示意：非法配置在写入前被拒绝，目标目录保持原状'}
        </text>
      </svg>

      <div className="stage-controls nodrag nopan">
        <button type="button" className={`stage-btn ${safeMode ? 'active' : ''}`} onClick={() => pick(true)}>
          合法配置
        </button>
        <button type="button" className={`stage-btn ${!safeMode ? 'active' : ''}`} onClick={() => pick(false)}>
          模拟冲突拦截
        </button>
        {manual && (
          <button type="button" className="stage-btn" onClick={() => setManual(false)}>
            自动演示
          </button>
        )}
      </div>
    </div>
  );
};

export const CUSTOM_ANIMATION_REGISTRY: Record<string, React.FC<CustomAnimProps>> = {
  'sync-pipeline-guard': SyncPipelineGuard,
};

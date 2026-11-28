import React, { useEffect, useState } from 'react';

interface CustomAnimProps {
  autoPlay: boolean;
}

/**
 * 示例自定义微动画：展示“姿态倾斜触发自动点亮 / 放下熄屏”。
 * 在目标项目中，可在此文件新增专属物理/交互动画，并在 CUSTOM_ANIMATION_REGISTRY 中注册。
 */
const TiltWakeDemo: React.FC<CustomAnimProps> = ({ autoPlay }) => {
  const [triggered, setTriggered] = useState(true);
  const [manual, setManual] = useState(false);

  useEffect(() => {
    if (!autoPlay || manual) return;
    const timer = window.setInterval(() => setTriggered((v) => !v), 2600);
    return () => window.clearInterval(timer);
  }, [autoPlay, manual]);

  const setPose = (next: boolean) => {
    setManual(true);
    setTriggered(next);
  };

  return (
    <div>
      <svg viewBox="0 0 288 114" width="100%" height="110" style={{ display: 'block' }}>
        <path d="M 74 88 A 54 54 0 0 1 128 34" fill="none" stroke="#334155" strokeDasharray="3 3" strokeWidth="1.5" />
        <text x="16" y="26" fill={triggered ? '#c4b5fd' : '#64748b'} fontSize="10.5" fontWeight="700">
          {triggered ? '45° 触发姿态' : '0° 闲置姿态'}
        </text>
        <text x="16" y="42" fill="#94a3b8" fontSize="9">
          {triggered ? '自动调用亮屏' : '自动调用熄屏'}
        </text>

        <g
          style={{
            transform: triggered ? 'rotate(-34deg)' : 'rotate(12deg)',
            transformOrigin: '88px 88px',
            transition: 'transform 0.65s cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <rect x="74" y="78" width="126" height="20" rx="10" fill="#334155" stroke="#475569" strokeWidth="1.4" />
          <rect
            x="128"
            y="66"
            width="36"
            height="14"
            rx="4"
            fill="#1e293b"
            stroke={triggered ? '#a78bfa' : '#64748b'}
            strokeWidth="1.8"
          />
          <rect
            x="132"
            y="69"
            width="28"
            height="6"
            rx="2"
            fill={triggered ? '#38bdf8' : '#020617'}
            style={{ transition: 'fill 0.35s ease' }}
          />
        </g>

        <rect x="208" y="18" width="68" height="42" rx="8" fill="#1e293b" stroke="#475569" />
        <text x="242" y="33" textAnchor="middle" fill="#c4b5fd" fontSize="9.5" fontWeight="700">
          传感器信号
        </text>
        <path
          d={triggered ? 'M 216 49 L 226 49 L 234 39 L 242 53 L 250 41 L 268 41' : 'M 216 47 L 268 47'}
          fill="none"
          stroke={triggered ? '#38bdf8' : '#64748b'}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <text x="242" y="84" textAnchor="middle" fill={triggered ? '#4ade80' : '#94a3b8'} fontSize="10" fontWeight="600">
          {triggered ? '已自动亮屏' : '已自动熄屏'}
        </text>
      </svg>

      <div className="stage-controls nodrag nopan">
        <button type="button" className={`stage-btn purple ${triggered ? 'active' : ''}`} onClick={() => setPose(true)}>
          模拟触发态
        </button>
        <button type="button" className={`stage-btn purple ${!triggered ? 'active' : ''}`} onClick={() => setPose(false)}>
          模拟复位态
        </button>
        {manual && (
          <button type="button" className="stage-btn" onClick={() => setManual(false)}>
            自动演示
          </button>
        )}
      </div>
      <div className="stage-caption">自定义动画扩展槽示例：可在 CustomAnimations.tsx 替换为项目专属动效</div>
    </div>
  );
};

export const CUSTOM_ANIMATION_REGISTRY: Record<string, React.FC<CustomAnimProps>> = {
  'tilt-wake-demo': TiltWakeDemo,
};

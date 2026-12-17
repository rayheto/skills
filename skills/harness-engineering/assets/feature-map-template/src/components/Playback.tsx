import { useLayoutEffect, useRef, useState } from 'react';
import { FeatureVisual } from './animations';
import type { BehaviorFallbackContext } from './animations/GenericBehaviorFallback';
import type { FeatureVisualConfig } from '../types/feature-map';

interface Props {
  visual: FeatureVisualConfig;
  auto: boolean;
  card?: boolean;
  behaviorContext?: BehaviorFallbackContext;
  disclaimer?: string;
}

export function Playback({
  visual,
  auto,
  card = false,
  behaviorContext,
  disclaimer,
}: Props) {
  const [pause, setPause] = useState(false);
  const [epoch, restart] = useState(0);
  const [large, enlarge] = useState(false);
  const [manual, setManual] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const running = auto && !pause && !manual;

  useLayoutEffect(() => {
    stage.current?.querySelectorAll('svg').forEach((svg) => {
      if (running) svg.unpauseAnimations();
      else svg.pauseAnimations();
    });
  }, [running, epoch, manual]);

  const replay = () => {
    restart((n) => n + 1);
    setPause(false);
    setManual(false);
  };

  const noteText =
    visual.disclaimer ??
    disclaimer ??
    '脚本交互示意 · 数值与场景不直接等同于当前版本实测证据';

  return (
    <div
      className={large ? 'player large' : 'player'}
      data-kind={visual.kind === 'custom' ? visual.name : visual.kind}
    >
      {!card && (
        <div className="transport">
          <b>交互示意</b>
          <button
            type="button"
            data-play
            disabled={!auto}
            onClick={() => (manual ? replay() : setPause(!pause))}
          >
            {!auto ? '全局暂停' : manual ? '自动播放' : pause ? '播放' : '暂停'}
          </button>
          <button type="button" data-replay onClick={replay}>
            重播
          </button>
          <button type="button" data-enlarge onClick={() => enlarge(!large)}>
            {large ? '缩小' : '放大'}
          </button>
        </div>
      )}
      <div
        className="node-stage"
        ref={stage}
        data-running={running}
        onClickCapture={(e) => {
          const btn = (e.target as HTMLElement).closest('button');
          if (!btn) return;
          if (btn.textContent?.includes('自动演示')) {
            setManual(false);
            setPause(false);
          } else if (visual.kind !== 'slot-ring') {
            setManual(true);
          } else if (btn.textContent?.includes('损坏')) {
            setPause(false);
          }
        }}
      >
        <FeatureVisual
          key={epoch}
          visual={visual}
          autoPlay={running}
          size={card ? 'card' : 'detail'}
          behaviorContext={behaviorContext}
        />
      </div>
      {!card && <small>{noteText}</small>}
    </div>
  );
}

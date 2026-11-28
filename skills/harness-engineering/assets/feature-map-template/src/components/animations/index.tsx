import React from 'react';
import type { FeatureVisualConfig } from '../../types/feature-map';
import { StateFramesAnim } from './StateFramesAnim';
import { FlowSwitchAnim } from './FlowSwitchAnim';
import { SlotRingAnim } from './SlotRingAnim';
import { CUSTOM_ANIMATION_REGISTRY } from './CustomAnimations';

interface Props {
  visual: FeatureVisualConfig;
  autoPlay: boolean;
  size?: 'card' | 'detail';
}

export const FeatureVisual: React.FC<Props> = ({ visual, autoPlay, size = 'card' }) => {
  switch (visual.kind) {
    case 'state-frames':
      return (
        <StateFramesAnim
          frameStyle={visual.frameStyle}
          steps={visual.steps}
          intervalMs={visual.intervalMs}
          autoPlay={autoPlay}
          size={size}
        />
      );
    case 'flow-switch':
      return (
        <FlowSwitchAnim
          sourceLabel={visual.sourceLabel}
          targetLabel={visual.targetLabel}
          primary={visual.primary}
          fallback={visual.fallback}
          normalBtn={visual.normalBtn}
          fallbackBtn={visual.fallbackBtn}
          intervalMs={visual.intervalMs}
          autoPlay={autoPlay}
        />
      );
    case 'slot-ring':
      return (
        <SlotRingAnim
          title={visual.title}
          capacity={visual.capacity}
          initialFilled={visual.initialFilled}
          normalNote={visual.normalNote}
          overflowNote={visual.overflowNote}
          corruptNote={visual.corruptNote}
          intervalMs={visual.intervalMs}
          autoPlay={autoPlay}
        />
      );
    case 'custom': {
      const CustomComponent = CUSTOM_ANIMATION_REGISTRY[visual.name];
      if (!CustomComponent) {
        return <div className="stage-caption">未注册自定义动画：{visual.name}</div>;
      }
      return <CustomComponent autoPlay={autoPlay} />;
    }
  }
};

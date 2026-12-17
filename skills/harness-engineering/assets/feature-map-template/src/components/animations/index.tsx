import React from 'react';
import type { FeatureVisualConfig } from '../../types/feature-map';
import { StateFramesAnim } from './StateFramesAnim';
import { FlowSwitchAnim } from './FlowSwitchAnim';
import { SlotRingAnim } from './SlotRingAnim';
import { CUSTOM_ANIMATION_REGISTRY, type CustomAnimProps } from './CustomAnimations';
import {
  GenericBehaviorFallback,
  type BehaviorFallbackContext,
} from './GenericBehaviorFallback';

interface ExtensionModule {
  EXTENSION_ANIMATIONS?: Record<string, React.FC<CustomAnimProps>>;
  default?: Record<string, React.FC<CustomAnimProps>>;
}

const extensionModules = import.meta.glob<ExtensionModule>('../../extensions/*.tsx', {
  eager: true,
});

const MERGED_CUSTOM_REGISTRY: Record<string, React.FC<CustomAnimProps>> = {
  ...CUSTOM_ANIMATION_REGISTRY,
};

Object.values(extensionModules).forEach((mod) => {
  const entries = mod.EXTENSION_ANIMATIONS ?? mod.default;
  if (entries && typeof entries === 'object') {
    Object.assign(MERGED_CUSTOM_REGISTRY, entries);
  }
});

interface Props {
  visual: FeatureVisualConfig;
  autoPlay: boolean;
  size?: 'card' | 'detail';
  behaviorContext?: BehaviorFallbackContext;
}

export const FeatureVisual: React.FC<Props> = ({
  visual,
  autoPlay,
  size = 'card',
  behaviorContext,
}) => {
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
      const CustomComponent = MERGED_CUSTOM_REGISTRY[visual.name];
      if (!CustomComponent) {
        return (
          <GenericBehaviorFallback
            name={visual.name}
            autoPlay={autoPlay}
            behavior={behaviorContext}
          />
        );
      }
      return <CustomComponent autoPlay={autoPlay} />;
    }
  }
};

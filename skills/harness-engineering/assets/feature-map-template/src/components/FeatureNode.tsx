import React from 'react';
import { Playback } from './Playback';
import type { FeatureItem } from '../types/feature-map';

export interface CanvasNodeItem {
  id: string;
  position: { x: number; y: number };
  feature: FeatureItem;
  auto: boolean;
  selected: boolean;
  dimmed: boolean;
  isOnActivePath: boolean;
  isAssumptionMatched: boolean;
  assumptionHighlightActive: boolean;
  attentionText: string;
  attentionTone: 'neutral' | 'info' | 'warn' | 'danger';
  archLinkCount?: number;
  decisionLinkCount?: number;
}

interface FeatureNodeCardProps {
  node: CanvasNodeItem;
  onSelect: (id: string) => void;
  onPointerDownNode: (e: React.PointerEvent<HTMLDivElement>, id: string) => void;
}

export const NODE_WIDTH = 358;
export const NODE_HEIGHT = 354;

export const FeatureNodeCard: React.FC<FeatureNodeCardProps> = ({
  node,
  onSelect,
  onPointerDownNode,
}) => {
  const {
    feature,
    selected,
    dimmed,
    isOnActivePath,
    isAssumptionMatched,
    assumptionHighlightActive,
    attentionText,
    attentionTone,
    archLinkCount = 0,
    decisionLinkCount = 0,
  } = node;

  const codeLabel = `${feature.code ?? '00'}  ${feature.shortTag ?? feature.id.toUpperCase()}`;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      onSelect(feature.id);
    }
  };

  return (
    <div
      data-feature-node={feature.id}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`${codeLabel} ${feature.title}，${feature.shortNote ?? feature.summary}，状态：${attentionText}`}
      onKeyDown={handleKeyDown}
      onPointerDown={(e) => {
        if (!(e.target as HTMLElement).closest('button')) onPointerDownNode(e, feature.id);
      }}
      style={{
        transform: `translate3d(${node.position.x}px, ${node.position.y}px, 0)`,
        width: NODE_WIDTH,
      }}
      className={[
        'precision-node',
        selected ? 'is-selected' : '',
        dimmed ? 'is-dimmed' : '',
        isOnActivePath && !selected ? 'is-path-related' : '',
        assumptionHighlightActive && isAssumptionMatched ? 'is-assumption-hit' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span className="node-port port-left" aria-hidden="true" />
      <span className="node-port port-right" aria-hidden="true" />
      <span className="node-port port-top" aria-hidden="true" />
      <span className="node-port port-bottom" aria-hidden="true" />

      <div className="precision-node-top">
        <span className="precision-node-code">{codeLabel}</span>
        <span className="precision-node-meta-badges">
          {archLinkCount > 0 && (
            <span className="precision-node-tag" title={`关联 ${archLinkCount} 个架构视图/节点`}>
              架构 {archLinkCount}
            </span>
          )}
          {decisionLinkCount > 0 && (
            <span className="precision-node-tag" title={`关联 ${decisionLinkCount} 条设计决策`}>
              决策 {decisionLinkCount}
            </span>
          )}
          {assumptionHighlightActive && isAssumptionMatched && (
            <span className="precision-node-tag">共享假设</span>
          )}
        </span>
      </div>

      <h3 className="precision-node-title">{feature.title}</h3>
      <div className="tags">示意 · {feature.aliases.slice(0, 4).join(' · ')}</div>
      <Playback
        card
        visual={feature.visual}
        auto={node.auto}
        behaviorContext={{
          title: feature.shortLabel ?? feature.title,
          trigger: feature.behavior.trigger,
          outcome: feature.behavior.outcome,
          fallback: feature.behavior.fallback,
        }}
      />
      <p className="precision-node-note">{feature.shortNote ?? feature.summary}</p>

      <div className="precision-node-footer">
        <span className={`attention-pill tone-${attentionTone}`}>{attentionText}</span>
        <small title={feature.harness.detail}>{feature.harness.label} ↗</small>
      </div>
    </div>
  );
};

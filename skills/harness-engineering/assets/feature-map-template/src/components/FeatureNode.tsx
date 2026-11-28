import React from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { FeatureItem, HarnessTier } from '../types/feature-map';
import { FeatureVisual } from './animations';

export interface FeatureNodeData extends Record<string, unknown> {
  feature: FeatureItem;
  autoPlay: boolean;
  dimmed: boolean;
}

export type FeatureFlowNode = Node<FeatureNodeData, 'feature'>;

const STATUS_META = {
  shipped: { text: '已落地', cls: 'status-shipped' },
  evolving: { text: '演化中', cls: 'status-evolving' },
  planned: { text: '规划演化', cls: 'status-planned' },
} as const;

const TIER_EMOJI: Record<HarnessTier, string> = {
  green: '🟢',
  blue: '🔵',
  yellow: '🟡',
  orange: '🟠',
  red: '🔴',
  white: '⚪',
};

export const FeatureNodeCard: React.FC<NodeProps<FeatureFlowNode>> = ({ data, selected }) => {
  const { feature, autoPlay, dimmed } = data;
  const st = STATUS_META[feature.status] ?? STATUS_META.planned;
  const tierEmoji = TIER_EMOJI[feature.harness.tier] ?? '⚪';

  return (
    <div
      className={[
        'feature-node',
        feature.status === 'planned' ? 'is-planned' : '',
        selected ? 'is-selected' : '',
        dimmed ? 'is-dimmed' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <Handle type="target" position={Position.Left} />
      <Handle type="target" position={Position.Top} id="top-in" />

      <div className="node-header">
        <h3 className="node-title">{feature.title}</h3>
        <span className={`status-badge ${st.cls}`}>{st.text}</span>
      </div>

      <div className="node-aliases">
        {feature.aliases.slice(0, 4).map((alias) => (
          <span key={alias} className="alias-chip">
            “{alias}”
          </span>
        ))}
      </div>

      <div className="node-stage">
        <FeatureVisual visual={feature.visual} autoPlay={autoPlay} size="card" />
      </div>

      <p className="node-summary">{feature.summary}</p>

      <div className="node-footer">
        <span className="harness-dot" title={feature.harness.detail}>
          {tierEmoji} Harness：{feature.harness.label}
        </span>
        <span>点击查看详情 →</span>
      </div>

      <Handle type="source" position={Position.Right} />
      <Handle type="source" position={Position.Bottom} id="bottom-out" />
    </div>
  );
};

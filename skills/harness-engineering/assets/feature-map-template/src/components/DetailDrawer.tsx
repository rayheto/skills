import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Check, Code2, Copy, GitBranch, ShieldCheck, Sparkles, X } from 'lucide-react';
import type { FeatureEdge, FeatureItem, GlossaryEntry, HarnessTier } from '../types/feature-map';
import { FeatureVisual } from './animations';
import { copyText } from '../utils/copyText';

interface DetailProps {
  feature: FeatureItem;
  allFeatures: FeatureItem[];
  edges: FeatureEdge[];
  autoPlay: boolean;
  onClose: () => void;
  onSelectFeature: (id: string) => void;
}

const TIER_EMOJI: Record<HarnessTier, string> = {
  green: '🟢',
  blue: '🔵',
  yellow: '🟡',
  orange: '🟠',
  red: '🔴',
  white: '⚪',
};

const LAYER_LABEL = {
  pure: { text: '纯逻辑核心', cls: 'layer-pure' },
  glue: { text: '外部联动层', cls: 'layer-glue' },
  driver: { text: '底层适配驱动', cls: 'layer-driver' },
  ui: { text: '界面交互层', cls: 'layer-ui' },
} as const;

export const FeatureDetailDrawer: React.FC<DetailProps> = ({
  feature,
  allFeatures,
  edges,
  autoPlay,
  onClose,
  onSelectFeature,
}) => {
  const [copyState, setCopyState] = useState<'idle' | 'ok' | 'fail'>('idle');
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setCopyState('idle');
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, [feature.id]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const incoming = edges.filter((e) => e.target === feature.id);
  const outgoing = edges.filter((e) => e.source === feature.id);
  const findTitle = (id: string) => allFeatures.find((f) => f.id === id)?.title ?? id;

  const copyPrompt = async () => {
    const ok = await copyText(feature.promptExample);
    setCopyState(ok ? 'ok' : 'fail');
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopyState('idle'), 1600);
  };

  return (
    <aside className="drawer">
      <div className="drawer-header">
        <div>
          <div style={{ fontSize: 15, fontWeight: 700 }}>{feature.title}</div>
          <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>节点 ID：{feature.id}</div>
        </div>
        <button type="button" className="action-btn" onClick={onClose} title="关闭详情">
          <X size={14} />
        </button>
      </div>

      <div className="drawer-body">
        <div className="section-block">
          <div className="section-title">放大交互预览</div>
          <div className="node-stage" style={{ margin: 0 }}>
            <FeatureVisual key={feature.id} visual={feature.visual} autoPlay={autoPlay} size="detail" />
          </div>
        </div>

        <div className="section-block">
          <div className="section-title">
            <Sparkles size={13} /> 你可以这样跟 AI 提需求（共享人话）
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {feature.aliases.map((a) => (
              <span key={a} className="alias-chip">
                {a}
              </span>
            ))}
          </div>
          <div className="prompt-card">
            <div>“{feature.promptExample}”</div>
            <div style={{ marginTop: 8, display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="action-btn" onClick={copyPrompt}>
                {copyState === 'ok' ? <Check size={12} /> : <Copy size={12} />}
                {copyState === 'ok' ? '已复制话术' : copyState === 'fail' ? '复制受限' : '复制示例需求'}
              </button>
            </div>
          </div>
        </div>

        <div className="section-block">
          <div className="section-title">直白行为契约（触发 → 现象 → 兜底）</div>
          <div className="behavior-grid">
            <div>
              <strong>触发：</strong>
              {feature.behavior.trigger}
            </div>
            <div>
              <strong>现象：</strong>
              {feature.behavior.outcome}
            </div>
            <div>
              <strong>兜底：</strong>
              {feature.behavior.fallback}
            </div>
          </div>
        </div>

        {(incoming.length > 0 || outgoing.length > 0) && (
          <div className="section-block">
            <div className="section-title">
              <GitBranch size={13} /> 演化与上下游关系
            </div>
            {incoming.map((e) => (
              <button key={e.id} type="button" className="rel-chip" onClick={() => onSelectFeature(e.source)}>
                <span>
                  {e.kind === 'evolve' ? '演化自' : '上游输入'}：<strong>{findTitle(e.source)}</strong>
                </span>
                <ArrowRight size={13} />
              </button>
            ))}
            {outgoing.map((e) => (
              <button key={e.id} type="button" className="rel-chip" onClick={() => onSelectFeature(e.target)}>
                <span>
                  {e.kind === 'evolve' ? '演化出' : '流向下游'}：<strong>{findTitle(e.target)}</strong>
                </span>
                <ArrowRight size={13} />
              </button>
            ))}
          </div>
        )}

        <div className="section-block">
          <div className="section-title">
            <Code2 size={13} /> AI 定位的代码入口
          </div>
          {feature.codeRefs.map((ref) => {
            const layer = LAYER_LABEL[ref.layer] ?? LAYER_LABEL.glue;
            return (
              <div key={ref.path} className="code-card">
                <div className="code-path">{ref.path}</div>
                <div className="code-role">
                  <span>{ref.role}</span>
                  <span className={`layer-tag ${layer.cls}`}>{layer.text}</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="section-block">
          <div className="section-title">
            <ShieldCheck size={13} /> Harness 覆盖与验收方式
          </div>
          <div className="behavior-grid">
            <div>
              <strong>
                {TIER_EMOJI[feature.harness.tier] ?? '⚪'} {feature.harness.label}
              </strong>
              ：{feature.harness.detail}
            </div>
            {feature.verifyRefs.map((v) => (
              <div key={v} style={{ color: '#475569' }}>
                • {v}
              </div>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
};

interface GlossaryProps {
  entries: GlossaryEntry[];
  onClose: () => void;
}

export const GlossaryDrawer: React.FC<GlossaryProps> = ({ entries, onClose }) => (
  <aside className="drawer">
    <div className="drawer-header">
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 15, fontWeight: 700 }}>
        <BookOpen size={16} /> 人机共享白话词典
      </div>
      <button type="button" className="action-btn" onClick={onClose}>
        <X size={14} />
      </button>
    </div>
    <div className="drawer-body">
      <div style={{ fontSize: 12, color: '#475569', lineHeight: 1.55 }}>
        人可以直接用左侧日常说法提需求；AI 会按右侧技术词定位代码，并在汇报风险时回译成双方共用的业务语言。
      </div>
      {entries.map((item) => (
        <div key={item.humanTerm} className="code-card">
          <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>{item.humanTerm}</div>
          <div className="code-path" style={{ marginTop: 2, color: '#2563eb' }}>
            对应技术词：{item.techTerm}
          </div>
          <div style={{ marginTop: 5, fontSize: 12, color: '#475569', lineHeight: 1.5 }}>
            {item.plainMeaning}
          </div>
        </div>
      ))}
    </div>
  </aside>
);

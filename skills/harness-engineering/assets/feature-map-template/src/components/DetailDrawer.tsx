import React from 'react';
import { ArrowUpRight, Compass, Scale, ShieldCheck } from 'lucide-react';
import { DrawerResizeHandle } from './DrawerResizeHandle';
import { Playback } from './Playback';
import { Contract } from './Contract';
import {
  EPISTEMIC_META,
  type ArchitectureDocument,
  type DecisionsDocument,
  type DesignAssetsDocument,
  type FeatureEdge,
  type FeatureItem,
} from '../types/feature-map';
import { DEFAULT_DRAWER_WIDTH } from '../utils/storage';

interface DetailDrawerProps {
  feature: FeatureItem;
  allFeatures: FeatureItem[];
  edges: FeatureEdge[];
  mode: 'understand' | 'change';
  onModeChange: (mode: 'understand' | 'change') => void;
  autoPlay: boolean;
  narrow: boolean;
  reading: boolean;
  onToggleReading: () => void;
  width: number;
  bounds: { min: number; max: number };
  onPreviewWidth: (w: number) => void;
  onCommitWidth: (w: number) => void;
  onClose: () => void;
  onSelectFeature: (id: string, change?: boolean) => void;
  onJumpToArch: (viewId: string, nodeId?: string) => void;
  onJumpToDecision: (decisionId?: string) => void;
  onJumpToAudit: () => void;
  architecture: ArchitectureDocument | null;
  decisions: DecisionsDocument | null;
  designAssets: DesignAssetsDocument | null;
  projectRevision?: string;
  demoDisclaimer?: string;
}

export const DetailDrawer: React.FC<DetailDrawerProps> = ({
  feature,
  allFeatures,
  edges,
  mode,
  onModeChange,
  autoPlay,
  narrow,
  reading,
  onToggleReading,
  width,
  bounds,
  onPreviewWidth,
  onCommitWidth,
  onClose,
  onSelectFeature,
  onJumpToArch,
  onJumpToDecision,
  onJumpToAudit,
  architecture,
  decisions,
  designAssets,
  projectRevision,
  demoDisclaimer,
}) => {
  const linkedViews = (architecture?.views ?? [])
    .map((view) => {
      const matchedNodes =
        view.kind === 'graph'
          ? (view.nodes ?? []).filter((n) => n.featureIds.includes(feature.id))
          : (view.steps ?? []).filter((s) => s.featureIds.includes(feature.id));
      const directView = view.featureIds.includes(feature.id);
      if (!directView && matchedNodes.length === 0) return null;
      return {
        view,
        firstTargetId: matchedNodes[0]?.id,
        matchedCount: matchedNodes.length,
        matchedLabels: matchedNodes.slice(0, 3).map((x) => x.label),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const linkedDecisions = (decisions?.decisions ?? []).filter((d) =>
    d.featureIds.includes(feature.id),
  );

  const claims = (designAssets?.claims ?? []).filter((c) => c.featureId === feature.id);
  const claimIds = new Set(claims.map((c) => c.id));
  const claimTraces = (designAssets?.traces ?? []).filter((t) => claimIds.has(t.claimId));
  const claimEvidence = (designAssets?.evidence ?? []).filter((e) => claimIds.has(e.claimId));
  const claimAssumptionIds = new Set(claims.flatMap((c) => c.assumptionIds));
  const claimAssumptions = (designAssets?.assumptions ?? []).filter((a) =>
    claimAssumptionIds.has(a.id),
  );
  const claimRecovery = (designAssets?.recovery ?? []).filter((r) => claimIds.has(r.claimId));

  const changeChecklist =
    feature.currentBehavior?.changeChecklist ??
    `修改「${feature.title}」前，请核对上下游依赖、关联架构边界与对应测试入口。`;

  return (
    <aside
      className="sample-drawer"
      style={narrow ? { height: reading ? '100%' : '76%' } : { width }}
      aria-label="功能详情"
    >
      {!narrow && (
        <DrawerResizeHandle
          width={width}
          minWidth={bounds.min}
          maxWidth={bounds.max}
          onPreviewWidth={onPreviewWidth}
          onCommitWidth={onCommitWidth}
          onResetWidth={() => onCommitWidth(DEFAULT_DRAWER_WIDTH)}
        />
      )}

      <div className="drawer-head">
        <div>
          <small>FEATURE / {feature.id}</small>
          <h2>{feature.title}</h2>
        </div>
        <div>
          <button type="button" onClick={onToggleReading} aria-pressed={reading}>
            {reading ? '退出阅读' : '阅读模式'}
          </button>
          <button type="button" onClick={onClose} aria-label="关闭详情">
            ×
          </button>
        </div>
      </div>

      <nav className="sample-tabs">
        <button
          type="button"
          aria-pressed={mode === 'understand'}
          onClick={() => onModeChange('understand')}
        >
          理解行为
        </button>
        <button
          type="button"
          aria-pressed={mode === 'change'}
          onClick={() => onModeChange('change')}
        >
          准备变更
        </button>
      </nav>

      <div key={feature.id + mode} className="sample-content">
        <Playback
          visual={feature.visual}
          auto={autoPlay}
          disclaimer={demoDisclaimer}
          behaviorContext={{
            title: feature.shortLabel ?? feature.title,
            trigger: feature.behavior.trigger,
            outcome: feature.behavior.outcome,
            fallback: feature.behavior.fallback,
          }}
        />

        {mode === 'change' && (
          <div className="change-check-card">
            <h3>变更前核对 · 建议</h3>
            <p>{changeChecklist}</p>
          </div>
        )}

        {/* 架构预览与直达（侧栏只放精简预览与直达，大图在独立架构工作台） */}
        <section className="drawer-preview-box" data-arch-preview>
          <div className="drawer-preview-head">
            <h3>
              <Compass size={15} /> 关联架构设计
            </h3>
            {linkedViews[0] && (
              <button
                type="button"
                className="direct-jump-btn"
                onClick={() => onJumpToArch(linkedViews[0].view.id, linkedViews[0].firstTargetId)}
              >
                在架构大画布打开 <ArrowUpRight size={13} />
              </button>
            )}
          </div>
          {linkedViews.length > 0 ? (
            <div className="drawer-preview-list">
              {linkedViews.map(({ view, firstTargetId, matchedCount, matchedLabels }) => {
                const ep = EPISTEMIC_META[view.epistemicStatus];
                return (
                  <button
                    key={view.id}
                    type="button"
                    className="drawer-preview-item"
                    data-jump-arch-view={view.id}
                    onClick={() => onJumpToArch(view.id, firstTargetId)}
                  >
                    <div className="drawer-preview-item-top">
                      <strong>{view.title}</strong>
                      <span className={`epistemic-badge tone-${ep.tone}`}>{ep.shortLabel}</span>
                    </div>
                    <p>{view.summary}</p>
                    <small>
                      {view.layerLabel} ·{' '}
                      {matchedCount > 0
                        ? `关联组件：${matchedLabels.join(' / ')}`
                        : '视图级关联'}{' '}
                      · 点击直达画布 ↗
                    </small>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="drawer-empty-note">
              {architecture
                ? '当前功能暂未在架构视图中建立节点绑定。'
                : '尚未加载 architecture.json，架构大画布将以降级概览显示。'}
            </p>
          )}
        </section>

        {/* 关联设计决策直达 */}
        <section className="drawer-preview-box" data-decision-preview>
          <div className="drawer-preview-head">
            <h3>
              <Scale size={15} /> 关联设计决策
            </h3>
            {linkedDecisions.length > 0 && (
              <button
                type="button"
                className="direct-jump-btn"
                onClick={() => onJumpToDecision(linkedDecisions[0].id)}
              >
                打开决策页 <ArrowUpRight size={13} />
              </button>
            )}
          </div>
          {linkedDecisions.length > 0 ? (
            <div className="drawer-preview-list">
              {linkedDecisions.map((d) => {
                const ep = EPISTEMIC_META[d.epistemicStatus];
                return (
                  <button
                    key={d.id}
                    type="button"
                    className="drawer-preview-item"
                    data-jump-decision={d.id}
                    onClick={() => onJumpToDecision(d.id)}
                  >
                    <div className="drawer-preview-item-top">
                      <strong>{d.title}</strong>
                      <span className={`epistemic-badge tone-${ep.tone}`}>{ep.shortLabel}</span>
                    </div>
                    <p>{d.choice}</p>
                    {d.pendingConfirmations.length > 0 && (
                      <small>待确认：{d.pendingConfirmations[0]}</small>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="drawer-empty-note">
              {decisions ? '暂未关联显式设计决策。' : '尚未加载 decisions.json。'}
            </p>
          )}
        </section>

        <Contract
          f={feature}
          all={allFeatures}
          edges={edges}
          go={(id) => onSelectFeature(id, mode === 'change')}
          revision={projectRevision}
        />

        {/* 行为证据（支持 design-assets.json 缺失安全降级） */}
        {claims.length > 0 ? (
          <section className="drawer-evidence-box">
            {mode === 'understand' ? (
              <>
                <h3>关心的行为与证据边界</h3>
                {claims.map((c) => (
                  <div key={c.id} className="claim-item">
                    <p>{c.statement}</p>
                    {c.reason && <p className="notice">{c.reason}</p>}
                  </div>
                ))}
                {claimTraces.length > 0 && (
                  <>
                    <h3>示意顺序</h3>
                    <ol>
                      {claimTraces[0].events.map((e) => (
                        <li key={e.id}>
                          {e.label}
                          {e.sourceRef && (
                            <>
                              <br />
                              <code>{e.sourceRef}</code>
                            </>
                          )}
                        </li>
                      ))}
                    </ol>
                  </>
                )}
                {claimEvidence.length > 0 && (
                  <>
                    <h3>证据记录</h3>
                    {claimEvidence.map((e) => (
                      <p key={e.id}>
                        {e.result}（{e.environment}）
                        <br />
                        <code>{e.artifactRef}</code>
                      </p>
                    ))}
                  </>
                )}
                {claimAssumptions.length > 0 && (
                  <>
                    <h3>关键假设</h3>
                    {claimAssumptions.map((a) => (
                      <p key={a.id}>
                        {a.text}（{a.state}）
                      </p>
                    ))}
                  </>
                )}
              </>
            ) : (
              <>
                <h3>变更与恢复核对</h3>
                {claims.map((c) => (
                  <p key={c.id}>{c.statement}</p>
                ))}
                {claimEvidence.map((e) => (
                  <p key={e.id}>
                    核对点：<code>{e.artifactRef}</code> · {e.result}
                  </p>
                ))}
                {claimRecovery.length > 0 ? (
                  claimRecovery.map((r) => (
                    <p key={r.claimId + r.procedureRef} className="notice">
                      恢复入口：<code>{r.procedureRef}</code>
                      {r.verifiedAt ? `（已演练：${r.verifiedAt}）` : '（回退未验证）'}
                    </p>
                  ))
                ) : (
                  <p className="notice">回退未验证。重新验证时需记录版本与环境。</p>
                )}
              </>
            )}
          </section>
        ) : (
          <section className="drawer-evidence-box">
            <h3>尚未建立行为证据</h3>
            <p>未附独立验证记录，结果未知。</p>
          </section>
        )}

        <button type="button" className="drawer-audit-jump" onClick={onJumpToAudit}>
          <ShieldCheck size={14} /> 查看可信度工作台 ↗
        </button>
      </div>
    </aside>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Check, ChevronDown, ChevronUp, Copy } from 'lucide-react';
import type {
  AuditLayerReport,
  AuditScopeReport,
  HarnessAuditDocument,
  HarnessTier,
  PyramidLayerId,
} from '../types/feature-map';
import { copyText } from '../utils/copyText';

interface Props {
  audit: HarnessAuditDocument;
  onJumpToFeature: (featureId: string) => void;
}

const TIER_STYLE: Record<
  HarnessTier,
  { color: string; fill: string; fillActive: string; emoji: string }
> = {
  green: { color: '#34d399', fill: 'rgba(52, 211, 153, 0.08)', fillActive: 'rgba(52, 211, 153, 0.22)', emoji: '🟢' },
  blue: { color: '#38bdf8', fill: 'rgba(56, 189, 248, 0.08)', fillActive: 'rgba(56, 189, 248, 0.22)', emoji: '🔵' },
  yellow: { color: '#facc15', fill: 'rgba(250, 204, 21, 0.09)', fillActive: 'rgba(250, 204, 21, 0.22)', emoji: '🟡' },
  orange: { color: '#fb923c', fill: 'rgba(251, 146, 60, 0.10)', fillActive: 'rgba(251, 146, 60, 0.24)', emoji: '🟠' },
  red: { color: '#f87171', fill: 'rgba(248, 113, 113, 0.11)', fillActive: 'rgba(248, 113, 113, 0.26)', emoji: '🔴' },
  white: { color: '#94a3b8', fill: 'rgba(148, 163, 184, 0.07)', fillActive: 'rgba(148, 163, 184, 0.20)', emoji: '⚪' },
};

const PYRAMID_SLICES: Array<{
  id: PyramidLayerId;
  points: string;
  yCenter: number;
  edgeRightX: number;
}> = [
  { id: 'codebase', points: '68,16 422,16 388,78 102,78', yCenter: 47, edgeRightX: 405 },
  { id: 'static-analysis', points: '102,82 388,82 354,144 136,144', yCenter: 113, edgeRightX: 371 },
  { id: 'verification', points: '136,148 354,148 320,210 170,210', yCenter: 179, edgeRightX: 337 },
  { id: 'prose', points: '170,214 320,214 286,276 204,276', yCenter: 245, edgeRightX: 303 },
  { id: 'human-review', points: '204,280 286,280 264,346 226,346', yCenter: 313, edgeRightX: 275 },
];

function getTierStyle(tier: HarnessTier) {
  return TIER_STYLE[tier] ?? TIER_STYLE.white;
}

function scoreColor(pct: number): string {
  if (pct >= 90) return '#34d399';
  if (pct >= 70) return '#38bdf8';
  if (pct >= 40) return '#facc15';
  if (pct >= 15) return '#fb923c';
  return '#f87171';
}

function buildMarkdownReport(audit: HarnessAuditDocument, scope: AuditScopeReport): string {
  const byId = Object.fromEntries(scope.layers.map((l) => [l.id, l])) as Partial<
    Record<PyramidLayerId, AuditLayerReport>
  >;
  const tag = (id: PyramidLayerId) => {
    const layer = byId[id];
    if (!layer) return '⚪ 未知｜缺失该层记录';
    return `${getTierStyle(layer.tier).emoji} ${layer.tierLabel}｜${layer.headline}`;
  };

  const layerBlocks = scope.layers.flatMap((layer, index) => [
    `${index + 1}. **\`${layer.name}\`**`,
    `   - **分档与证据状态**：${getTierStyle(layer.tier).emoji} ${layer.tierLabel}（${layer.evidenceState}）`,
    `   - **已有机制与证据**：${layer.mechanisms.join('；') || '无'}`,
    `   - **盲区与风险**：${layer.blindSpots.join('；') || '无'}`,
    `   - **本层动作**：${layer.action}`,
  ]);

  const bannerPrefix = audit.meta.snapshotBanner ? `${audit.meta.snapshotBanner} · ` : '';

  return [
    `## ${bannerPrefix}Harness 审核结果（${audit.meta.projectName} · ${scope.title}）`,
    ``,
    `### 1. 评估范围（委托定义）`,
    `- **委托范围**：${scope.title}（${scope.subtitle}）`,
    `- **证据快照**：\`${audit.meta.commit}\` · ${audit.meta.auditedAt} · ${audit.meta.mode}`,
    ``,
    `### 2. 金字塔覆盖度总览`,
    '```text',
    '                    how do i trust my agents more?',
    '                          the poteto pyramid',
    '',
    '      __________________________________________________________',
    `  |   \\                        codebase                        /   ${tag('codebase')}`,
    '  |    \\     (good api design, architecture, refactoring)     /',
    '  |     \\____________________________________________________/',
    `  |      \\                 static analysis                  /      ${tag('static-analysis')}`,
    '  |       \\      (lints, types, compilers, tests, ci)      /',
    '  |        \\______________________________________________/',
    ` cost       \\                verification                /         ${tag('verification')}`,
    '  |          \\            (formal, runtime)             /',
    '  |           \\________________________________________/',
    `  |            \\                prose                 /            ${tag('prose')}`,
    '  |             \\     (rules, skills, AGENTS.md)     /',
    '  |              \\__________________________________/',
    `  |               \\             human              /               ${tag('human-review')}`,
    '  v                \\            review            /',
    '                    \\____________________________/',
    '                                                            @poteto',
    '```',
    ``,
    `### 3. 逐层展开分析`,
    ...layerBlocks,
    ``,
    `### 4. Harness 综合信任度与优先改进`,
    `- **综合信任度**：**${scope.trustPercent}%**${scope.capNote ? `（${scope.capNote}）` : ''}`,
    `- **边界结论**：${scope.boundarySummary}`,
    `- **主要扣分项**：`,
    ...scope.deductions.map((d) => `  - ${d.delta} ${d.title}：${d.detail}`),
    `- **最有价值的下一项改进**：${scope.nextImprovement.title}（预期 ${scope.nextImprovement.targetRange}；投入：${scope.nextImprovement.cost}）`,
    `- **验证实验**：${scope.nextImprovement.experiment}`,
    ``,
    `### 5. 未决问题与下一次复查触发条件`,
    ...(scope.openQuestions && scope.openQuestions.length > 0
      ? [`- **未决问题**：`, ...scope.openQuestions.map((q) => `  - ${q}`)]
      : []),
    `- **下一次复查触发条件**：`,
    ...scope.nextImprovement.triggers.map((t) => `  - ${t}`),
  ].join('\n');
}

export const AuditDashboard: React.FC<Props> = ({ audit, onJumpToFeature }) => {
  const [scopeId, setScopeId] = useState<string>(audit.scopes[0]?.id ?? '');
  const [selectedLayerId, setSelectedLayerId] = useState<PyramidLayerId>('verification');
  const [showEvidence, setShowEvidence] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'ok' | 'fail'>('idle');
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const scope = useMemo(
    () => audit.scopes.find((s) => s.id === scopeId) ?? audit.scopes[0],
    [audit.scopes, scopeId],
  );

  if (!scope || scope.layers.length === 0) return null;

  const layerMap = Object.fromEntries(scope.layers.map((l) => [l.id, l])) as Partial<
    Record<PyramidLayerId, AuditLayerReport>
  >;
  const activeLayer = layerMap[selectedLayerId] ?? scope.layers[0];
  const activeStyle = getTierStyle(activeLayer.tier);
  const trustCol = scoreColor(scope.trustPercent);

  const handleCopy = async () => {
    const ok = await copyText(buildMarkdownReport(audit, scope));
    setCopyState(ok ? 'ok' : 'fail');
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopyState('idle'), 1800);
  };

  const selectLayer = (id: PyramidLayerId) => {
    if (!layerMap[id]) return;
    setSelectedLayerId(id);
    setShowEvidence(false);
  };

  return (
    <div className="audit-page">
      <div className="audit-container">
        <header className="audit-hero">
          <div className="audit-hero-left">
            <div className="audit-scope-row">
              <div className="audit-seg">
                {audit.scopes.map((item) => (
                  <button
                    key={item.id}
                    aria-pressed={item.id === scope.id}
                    type="button"
                    className={`audit-seg-btn ${item.id === scope.id ? 'active' : ''}`}
                    onClick={() => {
                      setScopeId(item.id);
                      setShowEvidence(false);
                    }}
                  >
                    <span>{item.title}</span>
                    <span className="audit-seg-pct" style={{ color: scoreColor(item.trustPercent) }}>
                      {item.trustPercent}%
                    </span>
                  </button>
                ))}
              </div>
              <span className="audit-commit">{audit.meta.commit}</span>
            </div>

            <div className="audit-one-liner">
              <span>{scope.shortVerdict}</span>
              {scope.capNote && <span className="audit-cap-inline">{scope.capNote}</span>}
            </div>
          </div>

          <div className="audit-hero-right">
            <div className="audit-score-row">
              <span>{audit.meta.scoreLabel ?? '综合信任度'}</span>
              <span className="audit-score-num" style={{ color: trustCol }}>
                {scope.trustPercent}%
              </span>
              <button type="button" className="audit-copy-btn" onClick={handleCopy}>
                {copyState === 'ok' ? <Check size={13} /> : <Copy size={13} />}
                {copyState === 'ok' ? '已复制' : copyState === 'fail' ? '复制受限' : '复制报告'}
              </button>
            </div>
            <div className="audit-meter">
              <div
                className="audit-meter-fill"
                style={{ width: `${scope.trustPercent}%`, background: trustCol }}
              />
            </div>
            <div className="audit-meter-labels">
              <span>0% 无防护</span>
              <span>100% 信任上限</span>
            </div>
          </div>
        </header>

        <main className="audit-main">
          <section className="audit-card">
            <div className="audit-card-label">
              <span>信任倒金字塔 · POTETO</span>
              <span className="audit-hint">点选任意层</span>
            </div>

            <svg viewBox="0 0 545 362" width="100%" className="audit-pyramid-svg">
              <defs>
                <marker id="minArrow" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
                  <path d="M 1 1 L 7 4 L 1 7 Z" fill="#10b981" />
                </marker>
              </defs>

              <line
                x1="26"
                y1="24"
                x2="26"
                y2="334"
                stroke="rgba(16, 185, 129, 0.5)"
                strokeWidth="1.2"
                markerEnd="url(#minArrow)"
              />
              <text x="26" y="182" textAnchor="middle" fill="#6ee7b7" fontSize="10" className="audit-mono">
                cost
              </text>

              {PYRAMID_SLICES.map((slice) => {
                const layer = layerMap[slice.id];
                if (!layer) return null;
                const st = getTierStyle(layer.tier);
                const active = selectedLayerId === slice.id;

                return (
                  <g
                    key={slice.id}
                    role="button"
                    tabIndex={0}
                    aria-label={slice.id}
                    aria-pressed={selectedLayerId === slice.id}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        selectLayer(slice.id);
                      }
                    }}
                    onClick={() => selectLayer(slice.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    <polygon
                      points={slice.points}
                      fill={active ? st.fillActive : st.fill}
                      stroke={active ? st.color : 'rgba(148, 163, 184, 0.32)'}
                      strokeWidth={active ? '1.8' : '1'}
                      style={{ transition: 'all 0.16s ease' }}
                    />
                    {slice.id === 'human-review' ? (
                      <text
                        x="245"
                        y={slice.yCenter - 4}
                        textAnchor="middle"
                        fill={active ? '#f8fafc' : '#cbd5e1'}
                        fontSize="12"
                        fontWeight="600"
                        className="audit-mono"
                      >
                        <tspan x="245" dy="0">
                          human
                        </tspan>
                        <tspan x="245" dy="15">
                          review
                        </tspan>
                      </text>
                    ) : (
                      <>
                        <text
                          x="245"
                          y={layer.subtitle ? slice.yCenter - 2 : slice.yCenter + 4}
                          textAnchor="middle"
                          fill={active ? '#f8fafc' : '#cbd5e1'}
                          fontSize="14"
                          fontWeight="600"
                          className="audit-mono"
                        >
                          {layer.name}
                        </text>
                        {layer.subtitle && (
                          <text x="245" y={slice.yCenter + 14} textAnchor="middle" fill="#64748b" fontSize="9.5">
                            {layer.subtitle}
                          </text>
                        )}
                      </>
                    )}

                    <line
                      x1={slice.edgeRightX + 4}
                      y1={slice.yCenter}
                      x2="432"
                      y2={slice.yCenter}
                      stroke={active ? st.color : 'rgba(148, 163, 184, 0.22)'}
                      strokeWidth="1"
                    />
                    <circle cx="440" cy={slice.yCenter} r="3.5" fill={st.color} />
                    <text
                      x="450"
                      y={slice.yCenter + 4}
                      fill={active ? st.color : '#94a3b8'}
                      fontSize="11.5"
                      fontWeight={active ? '700' : '500'}
                    >
                      {layer.tierLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </section>

          <section className="audit-card audit-detail-card">
            <div className="audit-detail-head">
              <h2 className="audit-detail-title">{activeLayer.name}</h2>
              <div className="audit-detail-tags">
                <span
                  className="audit-tier-tag"
                  style={{ color: activeStyle.color, borderColor: `${activeStyle.color}55` }}
                >
                  {activeLayer.tierLabel}
                </span>
                <span className="audit-state-tag">{activeLayer.evidenceState}</span>
              </div>
            </div>

            <p style={{ color: '#b7c9c0', fontSize: 13 }}>{activeLayer.headline}</p>
            <div className="audit-kv-list">
              <div className="audit-kv-row">
                <span className="audit-kv-key">防住了</span>
                <span className="audit-kv-val">{activeLayer.shortOk}</span>
              </div>
              <div className="audit-kv-row">
                <span className="audit-kv-key is-warn">卡在哪</span>
                <span className="audit-kv-val is-warn">{activeLayer.shortGap}</span>
              </div>
              <div className="audit-kv-row">
                <span className="audit-kv-key is-ok">下一步</span>
                <span className="audit-kv-val is-ok">{activeLayer.shortAction}</span>
              </div>
            </div>

            <button
              type="button"
              className="audit-expand-btn"
              aria-expanded={showEvidence}
              onClick={() => setShowEvidence((v) => !v)}
            >
              <span>
                {showEvidence
                  ? '收起详细证据'
                  : `展开详细证据（${activeLayer.mechanisms.length + activeLayer.blindSpots.length} 条）`}
              </span>
              {showEvidence ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            {showEvidence && (
              <div className="audit-expanded-evidence">
                <strong>依据与机制</strong>
                <ul className="audit-ul">
                  {activeLayer.mechanisms.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
                <strong>盲区与风险</strong>
                <ul className="audit-ul is-warn" style={{ marginTop: 8 }}>
                  {activeLayer.blindSpots.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
                <div className="audit-expanded-action">动作建议：{activeLayer.action}</div>
              </div>
            )}
          </section>
        </main>

        <footer className="audit-strip">
          <div className="audit-strip-deducts">
            <span className="audit-strip-label">主要扣分</span>
            {scope.deductions.map((d) =>
              d.featureId ? (
                <button
                  key={d.id}
                  type="button"
                  className="audit-deduct-pill"
                  title={d.detail}
                  onClick={() => onJumpToFeature(d.featureId!)}
                >
                  <span className="audit-pill-delta">{d.delta}</span>
                  <span>{d.shortTitle}</span>
                  <ArrowUpRight size={12} color="#34d399" />
                </button>
              ) : (
                <span key={d.id} className="audit-deduct-pill is-static" title={d.detail}>
                  <span className="audit-pill-delta">{d.delta}</span>
                  <span>{d.shortTitle}</span>
                </span>
              ),
            )}
          </div>

          <div
            className="audit-strip-next"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.currentTarget.click();
              }
            }}
            onClick={() => {
              const plan = document.querySelector<HTMLDetailsElement>('.plan');
              if (plan) {
                plan.open = true;
                plan.scrollIntoView({ block: 'center' });
              }
            }}
            title={`预计投入：${scope.nextImprovement.cost}｜验证实验：${scope.nextImprovement.experiment}｜复查触发：${scope.nextImprovement.triggers.join('；')}`}
          >
            <span className="audit-strip-label">展开优先行动 ↘</span>
            <span className="audit-next-short">{scope.nextImprovement.shortTitle}</span>
            <span className="audit-boost-inline">{scope.nextImprovement.targetRange}</span>
            <span className="audit-commit">（{scope.nextImprovement.cost}）</span>
          </div>
        </footer>

        <section className="audit-card action-list" key={scope.id}>
          <h3>评估边界 · {scope.code}</h3>
          <p>
            {scope.subtitle} · {scope.verdictLevel}
          </p>
          <p>{scope.boundarySummary}</p>
          <p>
            {audit.meta.projectName} · {audit.meta.mode}
          </p>
          <h3>扣分依据与关联功能</h3>
          {scope.deductions.map((d) => (
            <details key={d.id}>
              <summary>
                {d.delta}　{d.title}
              </summary>
              <p>{d.detail}</p>
              {d.featureId && (
                <button
                  type="button"
                  className="audit-copy-btn"
                  onClick={() => onJumpToFeature(d.featureId!)}
                >
                  定位功能 ↗
                </button>
              )}
            </details>
          ))}
          <details className="plan">
            <summary>优先行动 · {scope.nextImprovement.title}</summary>
            <p>
              预期 {scope.nextImprovement.targetRange} · {scope.nextImprovement.cost}
            </p>
            <p>验证实验　{scope.nextImprovement.experiment}</p>
            <h4>复查触发条件</h4>
            {scope.nextImprovement.triggers.map((t) => (
              <p key={t}>{t}</p>
            ))}
            {scope.openQuestions?.length ? (
              <>
                <h4>未决问题</h4>
                {scope.openQuestions.map((q) => (
                  <p key={q}>{q}</p>
                ))}
              </>
            ) : null}
          </details>
        </section>
      </div>
    </div>
  );
};

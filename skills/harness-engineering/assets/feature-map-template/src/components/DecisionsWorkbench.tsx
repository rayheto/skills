import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Compass, Filter, Layers, Search } from 'lucide-react';
import {
  EPISTEMIC_META,
  ORIGIN_LABELS,
  type ArchitectureDocument,
  type DecisionsDocument,
  type EpistemicStatus,
  type FeatureMapDocument,
} from '../types/feature-map';

interface DecisionsWorkbenchProps {
  decisions: DecisionsDocument | null;
  featureMap: FeatureMapDocument;
  architecture: ArchitectureDocument | null;
  highlightedDecisionId: string | null;
  onJumpToFeature: (featureId: string, change?: boolean) => void;
  onJumpToArch: (viewId: string, nodeId?: string) => void;
}

const ALL_STATUSES: EpistemicStatus[] = ['extracted_fact', 'confirmed', 'inferred', 'unknown'];

export const DecisionsWorkbench: React.FC<DecisionsWorkbenchProps> = ({
  decisions,
  featureMap,
  architecture,
  highlightedDecisionId,
  onJumpToFeature,
  onJumpToArch,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | EpistemicStatus>('all');
  const [featureFilter, setFeatureFilter] = useState<string>('all');
  const [query, setQuery] = useState('');

  const featureMapById = useMemo(
    () => new Map(featureMap.features.map((f) => [f.id, f])),
    [featureMap.features],
  );

  const viewMapById = useMemo(
    () => new Map((architecture?.views ?? []).map((v) => [v.id, v])),
    [architecture?.views],
  );

  const items = decisions?.decisions ?? [];

  const counts = useMemo(() => {
    const out: Record<EpistemicStatus, number> = {
      extracted_fact: 0,
      inferred: 0,
      confirmed: 0,
      unknown: 0,
    };
    items.forEach((d) => {
      out[d.epistemicStatus] = (out[d.epistemicStatus] ?? 0) + 1;
    });
    return out;
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((d) => {
      if (statusFilter !== 'all' && d.epistemicStatus !== statusFilter) return false;
      if (featureFilter !== 'all' && !d.featureIds.includes(featureFilter)) return false;
      if (!q) return true;
      return [
        d.id,
        d.title,
        d.scope,
        d.choice,
        d.basis,
        ...d.tradeoffs,
        ...d.pendingConfirmations,
        ...d.sourceRefs,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [items, statusFilter, featureFilter, query]);

  if (!decisions) {
    return (
      <div className="decisions-page" data-decisions-workbench>
        <div className="decisions-container">
          <div className="decisions-empty-card">
            <h2>尚未提供设计决策清单</h2>
            <p>
              当前项目未包含 <code>src/data/decisions.json</code>。添加该文件后，此页面将自动展示各项架构与工程决策的依据、权衡、复审条件、待确认事项及认识论状态（提取事实 / 推断 / 已确认 / 未知）。
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="decisions-page" data-decisions-workbench>
      <div className="decisions-container">
        <header className="decisions-hero">
          <div>
            <h1>设计决策与认识论边界</h1>
            <p>
              基线 <code>{decisions.source.revision}</code>
              {decisions.source.updatedAt ? ` · 更新于 ${decisions.source.updatedAt}` : ''}
              {decisions.source.note ? ` · ${decisions.source.note}` : ''}
            </p>
          </div>

          <div className="decisions-counters">
            {ALL_STATUSES.map((st) => {
              const meta = EPISTEMIC_META[st];
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  data-decision-filter={st}
                  aria-pressed={active}
                  className={`epistemic-counter tone-${meta.tone} ${active ? 'active' : ''}`}
                  onClick={() => setStatusFilter((cur) => (cur === st ? 'all' : st))}
                >
                  <strong>{counts[st]}</strong>
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>
        </header>

        <div className="decisions-epistemic-bar">
          <span>
            认识论红线：<b>提取事实</b>仅代表源码/清单可见；<b>推断</b>与<b>未知</b>未经源码或人工实证前，严禁提升为<b>已确认</b>。
          </span>
        </div>

        <div className="decisions-toolbar">
          <label className="decisions-search">
            <Search size={14} />
            <input
              aria-label="搜索设计决策"
              placeholder="搜索决策标题、依据、权衡、源码路径..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>

          <label className="decisions-select-wrap">
            <Filter size={14} />
            <select
              aria-label="按功能筛选决策"
              value={featureFilter}
              onChange={(e) => setFeatureFilter(e.target.value)}
            >
              <option value="all">全部关联功能（{items.length}）</option>
              {featureMap.features.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.title}
                </option>
              ))}
            </select>
          </label>

          {(statusFilter !== 'all' || featureFilter !== 'all' || query) && (
            <button
              type="button"
              className="arch-bar-btn"
              onClick={() => {
                setStatusFilter('all');
                setFeatureFilter('all');
                setQuery('');
              }}
            >
              重置筛选
            </button>
          )}
        </div>

        <div className="decisions-grid">
          {filtered.length === 0 ? (
            <div className="decisions-empty-card">
              <p>没有匹配当前筛选条件的设计决策。</p>
            </div>
          ) : (
            filtered.map((d) => {
              const ep = EPISTEMIC_META[d.epistemicStatus];
              const isHighlighted = highlightedDecisionId === d.id;
              return (
                <article
                  key={d.id}
                  id={`decision-${d.id}`}
                  data-decision-card={d.id}
                  data-epistemic={d.epistemicStatus}
                  className={`decision-card ${isHighlighted ? 'is-highlighted' : ''}`}
                >
                  <div className="decision-card-head">
                    <div>
                      <small className="decision-id">
                        {d.id} · {d.scope} · 快照 {d.snapshot.slice(0, 12)}
                      </small>
                      <h2>{d.title}</h2>
                    </div>
                    <div className="decision-badges">
                      <span className={`epistemic-badge tone-${ep.tone}`} title={ep.hint}>
                        {ep.label}
                      </span>
                      <span className="decision-origin-pill">{ORIGIN_LABELS[d.origin]}</span>
                      {d.freshness === 'stale' && (
                        <span className="epistemic-badge tone-unknown">待复验</span>
                      )}
                    </div>
                  </div>

                  <div className="decision-choice">
                    <strong>当前选择</strong>
                    <p>{d.choice}</p>
                  </div>

                  <div className="decision-body-grid">
                    <div>
                      <h4>依据与来源</h4>
                      <p>{d.basis}</p>
                      {d.sourceRefs.length > 0 && (
                        <div className="decision-refs">
                          {d.sourceRefs.map((ref) => (
                            <code key={ref}>{ref}</code>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <h4>权衡与备选方案</h4>
                      {d.tradeoffs.length > 0 ? (
                        <ul>
                          {d.tradeoffs.map((t) => (
                            <li key={t}>{t}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="arch-muted">暂无记录的备选方案对比。</p>
                      )}
                    </div>
                  </div>

                  <div className="decision-body-grid">
                    <div>
                      <h4>复审触发条件</h4>
                      {d.revisitWhen.length > 0 ? (
                        <ul>
                          {d.revisitWhen.map((r) => (
                            <li key={r}>{r}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="arch-muted">未设定触发条件。</p>
                      )}
                    </div>

                    <div>
                      <h4>待确认内容</h4>
                      {d.pendingConfirmations.length > 0 ? (
                        <ul className="decision-pending-list">
                          {d.pendingConfirmations.map((p) => (
                            <li key={p}>{p}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="arch-muted">无未决确认项。</p>
                      )}
                    </div>
                  </div>

                  <div className="decision-links">
                    {d.featureIds.map((fid) => (
                      <button
                        key={fid}
                        type="button"
                        className="decision-jump-btn"
                        data-decision-jump-feature={fid}
                        onClick={() => onJumpToFeature(fid, false)}
                      >
                        <Layers size={12} /> {featureMapById.get(fid)?.shortLabel ?? featureMapById.get(fid)?.title ?? fid}{' '}
                        <ArrowUpRight size={12} />
                      </button>
                    ))}
                    {(d.archRefs ?? []).map((ar) => {
                      const v = viewMapById.get(ar.viewId);
                      return (
                        <button
                          key={`${ar.viewId}-${ar.nodeId ?? ''}`}
                          type="button"
                          className="decision-jump-btn is-arch"
                          data-decision-jump-arch={ar.viewId}
                          onClick={() => onJumpToArch(ar.viewId, ar.nodeId)}
                        >
                          <Compass size={12} /> {ar.label ?? v?.title ?? ar.viewId}{' '}
                          <ArrowUpRight size={12} />
                        </button>
                      );
                    })}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

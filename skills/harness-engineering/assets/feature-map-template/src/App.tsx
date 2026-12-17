import { useEffect, useMemo, useRef, useState } from 'react';
import {
  architectureData,
  decisionsData,
  designAssetsData,
  featureMapData,
  harnessAuditData,
} from './utils/dataLoader';
import { computeInitialPositions } from './utils/layout';
import {
  clampDrawerWidth,
  DEFAULT_DRAWER_WIDTH,
  getDrawerWidthBounds,
  getReadingDrawerWidth,
  loadSavedDrawerWidth,
  saveDrawerWidth,
} from './utils/storage';
import { PrecisionCanvas, type PrecisionCanvasHandle } from './components/PrecisionCanvas';
import type { CanvasNodeItem } from './components/FeatureNode';
import { DetailDrawer } from './components/DetailDrawer';
import { STATUS_LABELS } from './components/Contract';
import { AuditDashboard } from './components/AuditDashboard';
import { ArchitectureWorkbench } from './components/ArchitectureWorkbench';
import { DecisionsWorkbench } from './components/DecisionsWorkbench';

import { version, skillVersion } from '../package.json';

declare const __GENERATED_AT__: string;

type TopPage = 'map' | 'architecture' | 'audit' | 'decisions';

const NAV_ITEMS: Array<{ id: TopPage; label: string }> = [
  { id: 'map', label: '功能地图' },
  { id: 'architecture', label: '架构设计' },
  { id: 'audit', label: '可信度' },
  { id: 'decisions', label: '设计决策' },
];

export default function App() {
  const versionDialog = useRef<HTMLDialogElement>(null);
  const map = featureMapData;
  const audit = harnessAuditData;
  const architecture = architectureData;
  const decisions = decisionsData;
  const designAssets = designAssetsData;

  const initialPositions = useMemo(() => computeInitialPositions(map.features), [map.features]);
  const [page, setPage] = useState<TopPage>('map');
  const [sheet, setSheet] = useState<'' | '变更清单' | '共享词典'>('');
  const [selected, setSelected] = useState<string>(map.features[0]?.id ?? '');
  const [mode, setMode] = useState<'understand' | 'change'>('understand');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState(false);
  const [vw, setVw] = useState(window.innerWidth);
  const [width, setWidth] = useState(loadSavedDrawerWidth() ?? DEFAULT_DRAWER_WIDTH);
  const [positions, setPositions] = useState(initialPositions);
  const [filter, setFilter] = useState('all');
  const [auto, setAuto] = useState(true);

  // Architecture workbench navigation state (with drill-down history)
  const [archViewId, setArchViewId] = useState<string>(architecture?.views[0]?.id ?? 'fallback-system-overview');
  const [archNodeId, setArchNodeId] = useState<string | null>(null);
  const [archHistory, setArchHistory] = useState<Array<{ viewId: string; nodeId: string | null; label: string }>>([]);

  // Decisions highlight state
  const [highlightedDecisionId, setHighlightedDecisionId] = useState<string | null>(null);

  const canvasRef = useRef<PrecisionCanvasHandle>(null);

  useEffect(() => {
    const fn = () => setVw(window.innerWidth);
    window.addEventListener('resize', fn);
    return () => window.removeEventListener('resize', fn);
  }, []);

  useEffect(() => {
    document.title = `${map.project.shortName ?? map.project.name} · 架构与可信度工作台`;
  }, [map.project.name, map.project.shortName]);

  const narrow = vw < 760;
  const bounds = getDrawerWidthBounds(vw);
  const actualWidth = clampDrawerWidth(reading ? getReadingDrawerWidth(vw) : width, vw);
  const feature = map.features.find((f) => f.id === selected) ?? map.features[0];

  // Precompute architecture & decision link counts per feature
  const featureArchCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    (architecture?.views ?? []).forEach((v) => {
      const fids = new Set<string>(v.featureIds);
      (v.nodes ?? []).forEach((n) => n.featureIds.forEach((fid) => fids.add(fid)));
      (v.steps ?? []).forEach((s) => s.featureIds.forEach((fid) => fids.add(fid)));
      fids.forEach((fid) => {
        counts[fid] = (counts[fid] ?? 0) + 1;
      });
    });
    return counts;
  }, [architecture]);

  const featureDecisionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    (decisions?.decisions ?? []).forEach((d) => {
      d.featureIds.forEach((fid) => {
        counts[fid] = (counts[fid] ?? 0) + 1;
      });
    });
    return counts;
  }, [decisions]);

  const matching = useMemo(() => {
    const q = query.trim().toLowerCase();
    return map.features.filter((f) => {
      if (filter !== 'all' && f.status !== filter) return false;
      if (!q) return true;
      const haystack = [
        f.title,
        f.id,
        f.summary,
        f.shortNote ?? '',
        ...f.aliases,
        ...f.codeRefs.map((c) => c.path),
        ...(f.currentBehavior
          ? [
              f.currentBehavior.trigger,
              f.currentBehavior.outcome,
              f.currentBehavior.fallback,
              ...f.currentBehavior.refs,
              f.currentBehavior.changeChecklist ?? '',
            ]
          : []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [map.features, filter, query]);

  const statusPrefix = map.project.statusPrefix ?? '';

  const nodes: CanvasNodeItem[] = map.features.map((f, i) => ({
    id: f.id,
    feature: {
      ...f,
      code: String(i + 1).padStart(2, '0'),
      shortTag: f.id,
      shortNote: f.shortNote ?? f.currentBehavior?.outcome ?? f.summary,
    },
    position: positions[f.id] ?? initialPositions[f.id] ?? { x: 24 + i * 380, y: 40 },
    selected: page === 'map' && open && selected === f.id,
    auto: auto && page === 'map' && !sheet,
    dimmed: !matching.includes(f),
    isOnActivePath: false,
    isAssumptionMatched: false,
    assumptionHighlightActive: false,
    attentionText: `${statusPrefix}${STATUS_LABELS[f.status]}`,
    attentionTone: 'neutral',
    archLinkCount: featureArchCounts[f.id] ?? 0,
    decisionLinkCount: featureDecisionCounts[f.id] ?? 0,
  }));

  const edgeList = map.edges.map((e) => ({
    ...e,
    label: e.kind === 'feed' ? '供给' : '演化',
    emphasized: open && (e.source === selected || e.target === selected),
    tone: 'accent' as const,
    opacity: 1,
  }));

  const selectFeature = (id: string, change = false) => {
    setPage('map');
    setSheet('');
    setFilter('all');
    setReading(false);
    setMode(change ? 'change' : 'understand');
    setSelected(id);
    setOpen(true);
    setQuery('');
    requestAnimationFrame(() =>
      canvasRef.current?.centerOnNode(id, {
        verticalRatio: narrow ? 0.17 : 0.52,
        zoom: narrow ? 0.52 : 0.98,
      }),
    );
  };

  useEffect(() => {
    if (page === 'map' && !open) {
      requestAnimationFrame(() => canvasRef.current?.fitView());
    }
  }, [page, open, vw]);

  const closeDrawer = () => {
    canvasRef.current?.fitView();
    setSheet('');
    setFilter('all');
    setOpen(false);
    setQuery('');
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (sheet) setSheet('');
        else if (page === 'map' && open) closeDrawer();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [sheet, page, open]);

  const commitWidth = (v: number) => {
    setReading(false);
    setWidth(v);
    saveDrawerWidth(v);
  };

  const handleSelectArchView = (
    nextViewId: string,
    nextNodeId: string | null = null,
    pushHistory = false,
  ) => {
    if (pushHistory && archViewId && archViewId !== nextViewId) {
      const curView = architecture?.views.find((v) => v.id === archViewId);
      setArchHistory((prev) => [
        ...prev,
        { viewId: archViewId, nodeId: archNodeId, label: curView?.title ?? archViewId },
      ]);
    } else if (!pushHistory) {
      setArchHistory([]);
    }
    setArchViewId(nextViewId);
    setArchNodeId(nextNodeId);
  };

  const handleArchBack = () => {
    setArchHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setArchViewId(last.viewId);
      setArchNodeId(last.nodeId);
      return prev.slice(0, -1);
    });
  };

  const jumpToArch = (viewId: string, nodeId?: string) => {
    setSheet('');
    setPage('architecture');
    handleSelectArchView(viewId, nodeId ?? null, false);
  };

  const jumpToDecision = (decisionId?: string) => {
    setSheet('');
    setPage('decisions');
    setHighlightedDecisionId(decisionId ?? null);
    if (decisionId) {
      requestAnimationFrame(() => {
        document
          .getElementById(`decision-${decisionId}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  };

  const switchTopPage = (next: TopPage) => {
    setPage(next);
    setSheet('');
    setQuery('');
    if (next !== 'decisions') setHighlightedDecisionId(null);
  };

  const brandName = map.project.shortName ?? map.project.name;

  return (
    <div className="sample-shell">
      <header className="sample-top">
        <strong>{brandName}</strong>
        <nav aria-label="主导航">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              data-nav-page={item.id}
              aria-current={page === item.id ? 'page' : undefined}
              onClick={() => switchTopPage(item.id)}
            >
              {item.label}
            </button>
          ))}
          <button type="button" aria-haspopup="dialog" onClick={() => versionDialog.current?.showModal()}>版本</button>
        </nav>
        <dialog className="build-info" ref={versionDialog} aria-labelledby="build-info-title">
          <h3 id="build-info-title">工作台版本</h3>
          <p>Skill · harness-engineering {skillVersion}</p>
          <p>模板 · {version}</p>
          <p>项目源码 · {map.project.revision || '未提供'}</p>
          <p>生成时间 · {import.meta.env.VITE_WORKBENCH_BUILT_AT || __GENERATED_AT__}</p>
          <form method="dialog"><button type="submit">关闭</button></form>
        </dialog>

        {page === 'map' && (
          <>
            <div className="search-box">
              <input
                aria-label="搜索功能"
                placeholder="搜索名称、别名、代码路径"
                value={query}
                onChange={(e) => {
                  setSheet('');
                  setQuery(e.target.value);
                }}
              />
              {!!query && (
                <div className="search-results">
                  {matching.length ? (
                    matching.map((f) => (
                      <button key={f.id} type="button" onClick={() => selectFeature(f.id)}>
                        {f.title}
                      </button>
                    ))
                  ) : (
                    <p>没有匹配节点</p>
                  )}
                </div>
              )}
            </div>
            <button type="button" onClick={closeDrawer}>
              全图
            </button>
            {(['变更清单', '共享词典'] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={sheet === v}
                onClick={() => setSheet((cur) => (cur === v ? '' : v))}
              >
                {v}
              </button>
            ))}
          </>
        )}
      </header>

      {/* 1. 功能地图 */}
      {page === 'map' && (
        <>
          <div className="toolbar">
            <select
              aria-label="按功能状态筛选"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="all">{statusPrefix}全部</option>
              {Object.entries(STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <small>
              {matching.length}/{map.features.length}
            </small>
            <button type="button" data-global onClick={() => setAuto(!auto)}>
              {auto ? '暂停全部' : '播放全部'}
            </button>
            <button
              type="button"
              onClick={() => {
                setPositions(initialPositions);
                closeDrawer();
                setTimeout(() => canvasRef.current?.fitView(), 60);
              }}
            >
              自动整理
            </button>
            <span>
              {map.project.demoDisclaimer ??
                '卡片动画仅作行为示意 · 架构与证据边界请切至「架构设计」与「设计决策」核对'}
            </span>
          </div>

          {sheet && (
            <div className="sheet">
              <div className="banner">
                <span>{sheet}</span>
                <button type="button" onClick={() => setSheet('')}>
                  返回
                </button>
              </div>
              <article>
                {sheet === '共享词典' ? (
                  <>
                    <p>
                      {map.project.name} · 共享术语对照（{map.glossary.length} 条）
                    </p>
                    {map.glossary.map((g) => (
                      <div key={g.humanTerm}>
                        <h3>
                          {g.humanTerm} · {g.techTerm}
                        </h3>
                        <p>{g.plainMeaning}</p>
                      </div>
                    ))}
                    <p>
                      {map.project.subtitle} · {map.project.version}
                    </p>
                    <p>{map.project.note}</p>
                  </>
                ) : (
                  <>
                    <p>选择待改功能，直接进入「准备变更」视图核对上下游、架构与验证入口。</p>
                    {map.features.map((f) => (
                      <p key={f.id}>
                        <button type="button" onClick={() => selectFeature(f.id, true)}>
                          {f.title}
                        </button>
                        　{f.currentBehavior?.changeChecklist ?? f.summary}
                      </p>
                    ))}
                  </>
                )}
              </article>
            </div>
          )}

          <div className="sample-body">
            <main className="sample-canvas">
              <div className="sample-heading">
                <div>
                  <h1>{map.project.canvasTitle ?? map.project.name}</h1>
                  <p>
                    {map.features.length} 个功能 · {map.edges.length} 条关系
                    {map.project.revision ? ` · ${map.project.revision}` : ''}
                  </p>
                </div>
              </div>
              <PrecisionCanvas
                ref={canvasRef}
                onPaneClick={closeDrawer}
                nodes={nodes}
                edges={edgeList}
                selectedNodeId={open ? selected : null}
                onSelectNode={(id) => selectFeature(id, false)}
                onMoveNode={(id, position) => setPositions((v) => ({ ...v, [id]: position }))}
                isNarrow={narrow}
              />
              <div className="sample-legend">
                实线为供给，虚线为演化 · 点击卡片看详情，点击画面内按钮切换场景
              </div>
              {!open && narrow && (
                <div className="quick">
                  {map.features.map((f, i) => (
                    <button key={f.id} type="button" onClick={() => selectFeature(f.id)}>
                      {String(i + 1).padStart(2, '0')}　{f.shortLabel ?? f.title.slice(0, 8)}
                    </button>
                  ))}
                </div>
              )}
            </main>

            {open && feature && (
              <DetailDrawer
                feature={feature}
                allFeatures={map.features}
                edges={map.edges}
                mode={mode}
                onModeChange={setMode}
                autoPlay={auto && !sheet}
                narrow={narrow}
                reading={reading}
                onToggleReading={() => setReading(!reading)}
                width={actualWidth}
                bounds={bounds}
                onPreviewWidth={(v) => {
                  setReading(false);
                  setWidth(v);
                }}
                onCommitWidth={commitWidth}
                onClose={closeDrawer}
                onSelectFeature={selectFeature}
                onJumpToArch={jumpToArch}
                onJumpToDecision={jumpToDecision}
                onJumpToAudit={() => switchTopPage('audit')}
                architecture={architecture}
                decisions={decisions}
                designAssets={designAssets}
                projectRevision={map.project.revision}
                demoDisclaimer={map.project.demoDisclaimer}
              />
            )}
          </div>
        </>
      )}

      {/* 2. 架构设计（独立大画布） */}
      {page === 'architecture' && (
        <ArchitectureWorkbench
          architecture={architecture}
          featureMap={map}
          decisions={decisions}
          activeViewId={archViewId}
          activeNodeId={archNodeId}
          history={archHistory}
          onSelectView={handleSelectArchView}
          onSelectNode={setArchNodeId}
          onGoBack={handleArchBack}
          onJumpToFeature={selectFeature}
          onJumpToDecision={jumpToDecision}
          narrow={narrow}
          vw={vw}
        />
      )}

      {/* 3. 可信度（倒金字塔审核工作台） */}
      {page === 'audit' &&
        (audit ? (
          <>
            {(audit.meta.snapshotBanner || audit.meta.snapshotWarning) && (
              <div className="snapshot">
                <b>{audit.meta.snapshotBanner ?? `审计快照 · ${audit.meta.commit}　${audit.meta.auditedAt}`}</b>
                {audit.meta.snapshotWarning && <span>{audit.meta.snapshotWarning}</span>}
              </div>
            )}
            <AuditDashboard audit={audit} onJumpToFeature={(id) => selectFeature(id, true)} />
          </>
        ) : (
          <div className="decisions-page">
            <div className="decisions-container">
              <div className="decisions-empty-card">
                <h2>尚未提供可信度评估数据</h2>
                <p>
                  未检测到 <code>src/data/harness-audit.json</code>。补充后将展示五层信任倒金字塔与委托范围评分。
                </p>
              </div>
            </div>
          </div>
        ))}

      {/* 4. 设计决策 */}
      {page === 'decisions' && (
        <DecisionsWorkbench
          decisions={decisions}
          featureMap={map}
          architecture={architecture}
          highlightedDecisionId={highlightedDecisionId}
          onJumpToFeature={selectFeature}
          onJumpToArch={jumpToArch}
        />
      )}
    </div>
  );
}

import { useCallback, useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Edge,
} from '@xyflow/react';
import { BookOpen, Compass, LayoutGrid, Pause, Play, Search, ShieldCheck } from 'lucide-react';
import rawMap from './data/feature-map.json';
import rawAudit from './data/harness-audit.json';
import type { FeatureMapDocument, FeatureStatus, HarnessAuditDocument } from './types/feature-map';
import { FeatureNodeCard, type FeatureFlowNode } from './components/FeatureNode';
import { FeatureDetailDrawer, GlossaryDrawer } from './components/DetailDrawer';
import { AuditDashboard } from './components/AuditDashboard';
import { autoLayout } from './utils/layout';

const mapDoc = rawMap as FeatureMapDocument;
const auditDoc = rawAudit as HarnessAuditDocument;

const nodeTypes = {
  feature: FeatureNodeCard,
};

function buildInitialEdges(): Edge[] {
  return mapDoc.edges.map((e) => {
    const isEvolve = e.kind === 'evolve';
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label,
      animated: isEvolve,
      type: 'smoothstep',
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: isEvolve ? '#7c3aed' : '#64748b',
        width: 18,
        height: 18,
      },
      style: {
        stroke: isEvolve ? '#7c3aed' : '#64748b',
        strokeWidth: isEvolve ? 2.4 : 1.8,
        strokeDasharray: isEvolve ? '6 4' : undefined,
      },
      labelStyle: {
        fill: isEvolve ? '#6b21a8' : '#334155',
        fontWeight: 600,
        fontSize: 11,
      },
      labelBgStyle: {
        fill: isEvolve ? '#f5f3ff' : '#ffffff',
        fillOpacity: 0.94,
        stroke: isEvolve ? '#ddd6fe' : '#e2e8f0',
      },
      labelBgPadding: [6, 4],
      labelBgBorderRadius: 6,
    };
  });
}

function FeatureMapCanvas() {
  const { fitView, setCenter } = useReactFlow();
  const [activeTab, setActiveTab] = useState<'map' | 'audit'>('map');
  const [statusFilter, setStatusFilter] = useState<'all' | FeatureStatus>('all');
  const [query, setQuery] = useState('');
  const [autoPlay, setAutoPlay] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(mapDoc.features[0]?.id ?? null);
  const [pendingFocusId, setPendingFocusId] = useState<string | null>(null);
  const [showGlossary, setShowGlossary] = useState(false);

  const initialNodes: FeatureFlowNode[] = useMemo(
    () =>
      mapDoc.features.map((feature) => ({
        id: feature.id,
        type: 'feature',
        position: feature.position,
        data: { feature, autoPlay: true, dimmed: false },
      })),
    [],
  );

  const initialEdges: Edge[] = useMemo(() => buildInitialEdges(), []);

  const [nodes, setNodes, onNodesChange] = useNodesState<FeatureFlowNode>(initialNodes);
  const [edges, , onEdgesChange] = useEdgesState<Edge>(initialEdges);

  const matchesFeature = useCallback(
    (id: string) => {
      const f = mapDoc.features.find((item) => item.id === id);
      if (!f) return true;
      const statusOk = statusFilter === 'all' || f.status === statusFilter;
      const q = query.trim().toLowerCase();
      if (!q) return statusOk;
      const haystack = [f.title, f.summary, ...f.aliases, ...f.codeRefs.map((c) => c.path)]
        .join(' ')
        .toLowerCase();
      return statusOk && haystack.includes(q);
    },
    [statusFilter, query],
  );

  const displayNodes: FeatureFlowNode[] = useMemo(
    () =>
      nodes.map((node) => ({
        ...node,
        selected: node.id === selectedId,
        data: {
          ...node.data,
          autoPlay,
          dimmed: !matchesFeature(node.id),
        },
      })),
    [nodes, selectedId, autoPlay, matchesFeature],
  );

  const selectedFeature = useMemo(
    () => mapDoc.features.find((f) => f.id === selectedId) ?? null,
    [selectedId],
  );

  const handleAutoLayout = () => {
    setNodes((curr) => autoLayout(curr, edges));
    window.setTimeout(() => fitView({ padding: 0.16, duration: 350 }), 30);
  };

  const focusNode = (id: string) => {
    setStatusFilter('all');
    setQuery('');
    setShowGlossary(false);
    setSelectedId(id);
    if (activeTab !== 'map') {
      setPendingFocusId(id);
      setActiveTab('map');
      return;
    }
    const target = nodes.find((n) => n.id === id);
    if (target) {
      setCenter(target.position.x + 178, target.position.y + 180, { zoom: 0.92, duration: 350 });
    }
  };

  return (
    <div className="app-shell">
      <header className={`topbar ${activeTab === 'audit' ? 'topbar-matrix' : ''}`}>
        <div className="topbar-brand">
          <div className={`brand-mark ${activeTab === 'audit' ? 'brand-mark-matrix' : ''}`}>
            {activeTab === 'audit' ? <ShieldCheck size={17} /> : <Compass size={17} />}
          </div>
          <div>
            <div className="brand-title">{mapDoc.project.name} · Harness Workbench</div>
            <div className="brand-sub">
              {activeTab === 'audit' ? 'Harness 审核结果 · 全局可信度视图' : mapDoc.project.subtitle}
            </div>
          </div>

          <nav className={`view-switcher ${activeTab === 'audit' ? 'view-switcher-matrix' : ''}`}>
            <button
              type="button"
              className={`view-tab ${activeTab === 'map' ? 'active' : ''}`}
              onClick={() => setActiveTab('map')}
            >
              功能地图 Feature Map
            </button>
            <button
              type="button"
              className={`view-tab ${activeTab === 'audit' ? 'active' : ''}`}
              onClick={() => setActiveTab('audit')}
            >
              Harness 审核结果
            </button>
          </nav>
        </div>

        {activeTab === 'map' && (
          <div className="topbar-controls">
            <label className="search-box">
              <Search size={13} color="#64748b" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜人话别名、功能名或代码路径"
              />
            </label>

            <div className="filter-group">
              {(
                [
                  ['all', '全部'],
                  ['shipped', '已落地'],
                  ['evolving', '演化中'],
                  ['planned', '规划演化'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`pill-btn ${statusFilter === key ? 'active' : ''}`}
                  onClick={() => setStatusFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              className={`action-btn ${autoPlay ? 'active' : ''}`}
              onClick={() => setAutoPlay((v) => !v)}
            >
              {autoPlay ? <Pause size={13} /> : <Play size={13} />}
              {autoPlay ? '动画演示中' : '已暂停动画'}
            </button>

            <button type="button" className="action-btn" onClick={handleAutoLayout}>
              <LayoutGrid size={13} /> 自动整理布局
            </button>

            <button
              type="button"
              className={`action-btn ${showGlossary ? 'active' : ''}`}
              onClick={() => setShowGlossary((v) => !v)}
            >
              <BookOpen size={13} /> 共享词典 ({mapDoc.glossary.length})
            </button>
          </div>
        )}
      </header>

      {activeTab === 'audit' ? (
        <AuditDashboard audit={auditDoc} onJumpToFeature={focusNode} />
      ) : (
        <div className="workspace">
          <div className="canvas-wrap">
            <ReactFlow
              nodes={displayNodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              fitView={!pendingFocusId}
              fitViewOptions={{ padding: 0.14 }}
              onInit={(instance) => {
                if (pendingFocusId) {
                  const target = nodes.find((n) => n.id === pendingFocusId);
                  if (target) {
                    instance.setCenter(target.position.x + 178, target.position.y + 180, { zoom: 0.92, duration: 280 });
                  }
                  setPendingFocusId(null);
                }
              }}
              onNodeClick={(_, node) => {
                setShowGlossary(false);
                setSelectedId(node.id);
              }}
              onPaneClick={() => setSelectedId(null)}
              minZoom={0.35}
              maxZoom={1.5}
            >
              <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="#cbd5e1" />
              <Controls showInteractive={false} />
              <MiniMap
                pannable
                zoomable
                nodeColor={(n) => {
                  const f = (n.data as FeatureFlowNode['data']).feature;
                  if (f.status === 'planned') return '#a78bfa';
                  if (f.status === 'evolving') return '#60a5fa';
                  return '#4ade80';
                }}
              />
            </ReactFlow>

            <div className="legend-bar">
              <span className="legend-item">
                <span className="line-sample-feed" /> 数据流 / 上下游协作
              </span>
              <span className="legend-item">
                <span className="line-sample-evolve" /> 功能演化分支（已有功能 → 派生新功能）
              </span>
              <span className="legend-item">直接点击节点内的按钮可体验微动画</span>
            </div>
          </div>

          {showGlossary ? (
            <GlossaryDrawer entries={mapDoc.glossary} onClose={() => setShowGlossary(false)} />
          ) : (
            selectedFeature && (
              <FeatureDetailDrawer
                feature={selectedFeature}
                allFeatures={mapDoc.features}
                edges={mapDoc.edges}
                autoPlay={autoPlay}
                onClose={() => setSelectedId(null)}
                onSelectFeature={focusNode}
              />
            )
          )}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ReactFlowProvider>
      <FeatureMapCanvas />
    </ReactFlowProvider>
  );
}

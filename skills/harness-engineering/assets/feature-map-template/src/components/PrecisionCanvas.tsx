import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';
import type { FeatureEdge } from '../types/feature-map';
import {
  FeatureNodeCard,
  NODE_HEIGHT,
  NODE_WIDTH,
  type CanvasNodeItem,
} from './FeatureNode';

export interface CanvasViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface CanvasEdgeRender extends FeatureEdge {
  emphasized: boolean;
  tone: 'accent' | 'danger' | 'muted';
  opacity: number;
}

export interface PrecisionCanvasHandle {
  getViewport: () => CanvasViewport;
  setViewport: (vp: CanvasViewport) => void;
  fitView: (targetIds?: string[], paddingRatio?: number) => void;
  centerOnNode: (nodeId: string, opts?: { zoom?: number; verticalRatio?: number }) => void;
  ensureNodeVisible: (nodeId: string) => void;
}

interface PrecisionCanvasProps {
  nodes: CanvasNodeItem[];
  edges: CanvasEdgeRender[];
  selectedNodeId?: string | null;
  onSelectNode: (id: string) => void;
  onMoveNode: (id: string, position: { x: number; y: number }) => void;
  onPaneClick?: () => void;
  isNarrow?: boolean;
  sheetExpanded?: boolean;
}

const MIN_ZOOM = 0.08;
const MAX_ZOOM = 1.75;

function clampZoom(z: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(z.toFixed(4))));
}

function buildEdgeGeometry(
  sourcePos: { x: number; y: number },
  targetPos: { x: number; y: number },
) {
  const dx = targetPos.x - sourcePos.x;
  const dy = targetPos.y - sourcePos.y;

  if (Math.abs(dx) < 80 && Math.abs(dy) > 60) {
    const x1 = sourcePos.x + NODE_WIDTH / 2;
    const y1 = sourcePos.y + (dy > 0 ? NODE_HEIGHT : 0);
    const x2 = targetPos.x + NODE_WIDTH / 2;
    const y2 = targetPos.y + (dy > 0 ? 0 : NODE_HEIGHT);
    const midY = (y1 + y2) / 2;
    return {
      path: `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`,
      labelX: (x1 + x2) / 2,
      labelY: midY,
    };
  }

  if (Math.abs(dx) > 600) {
    const x = sourcePos.x + NODE_WIDTH / 2;
    const end = targetPos.x + NODE_WIDTH / 2;
    const below = dy === 0 && sourcePos.y > 300;
    const y = sourcePos.y + (below ? NODE_HEIGHT : 0);
    const last = targetPos.y + (below ? NODE_HEIGHT : 0);
    const lane = below ? Math.max(y, last) + 70 : Math.min(y, last) - 70;
    if (dy < 0) {
      return {
        path: `M ${x} ${y} v -78 H ${end} V ${targetPos.y + NODE_HEIGHT}`,
        labelX: (x + end) / 2,
        labelY: y - 78,
      };
    }
    return {
      path: `M ${x} ${y} V ${lane} H ${end} V ${last}`,
      labelX: (x + end) / 2,
      labelY: lane,
    };
  }

  const x1 = sourcePos.x + NODE_WIDTH;
  const y1 = sourcePos.y + NODE_HEIGHT / 2;
  const x2 = targetPos.x;
  const y2 = targetPos.y + NODE_HEIGHT / 2;
  const ctrlOffset = Math.max(46, Math.abs(x2 - x1) * 0.46);
  return {
    path: `M ${x1} ${y1} C ${x1 + ctrlOffset} ${y1}, ${x2 - ctrlOffset} ${y2}, ${x2} ${y2}`,
    labelX: (x1 + x2) / 2,
    labelY: (y1 + y2) / 2,
  };
}

export const PrecisionCanvas = forwardRef<PrecisionCanvasHandle, PrecisionCanvasProps>(
  (
    {
      nodes,
      edges,
      selectedNodeId = null,
      onSelectNode,
      onMoveNode,
      onPaneClick,
      isNarrow = false,
      sheetExpanded = false,
    },
    ref,
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const [viewport, setViewportState] = useState<CanvasViewport>({ x: 36, y: 74, zoom: 0.94 });
    const viewportRef = useRef<CanvasViewport>(viewport);
    const nodesRef = useRef<CanvasNodeItem[]>(nodes);
    const initializedRef = useRef(false);

    useEffect(() => {
      viewportRef.current = viewport;
    }, [viewport]);

    useEffect(() => {
      nodesRef.current = nodes;
    }, [nodes]);

    const applyViewport = useCallback((next: CanvasViewport) => {
      const clamped: CanvasViewport = {
        x: Math.round(next.x * 100) / 100,
        y: Math.round(next.y * 100) / 100,
        zoom: clampZoom(next.zoom),
      };
      viewportRef.current = clamped;
      setViewportState(clamped);
    }, []);

    const fitView = useCallback(
      (targetIds?: string[], paddingRatio = 0.16) => {
        const el = containerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        const list =
          targetIds && targetIds.length > 0
            ? nodesRef.current.filter((n) => targetIds.includes(n.id))
            : nodesRef.current;
        if (list.length === 0) return;

        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        list.forEach((n) => {
          minX = Math.min(minX, n.position.x);
          minY = Math.min(minY, n.position.y);
          maxX = Math.max(maxX, n.position.x + NODE_WIDTH);
          maxY = Math.max(maxY, n.position.y + NODE_HEIGHT);
        });

        const contentW = Math.max(1, maxX - minX);
        const contentH = Math.max(1, maxY - minY);
        const usableTop = isNarrow ? 58 : 82;
        const usableBottom = isNarrow ? (sheetExpanded ? rect.height * 0.56 : 132) : 75;
        const availW = Math.max(120, rect.width * (1 - paddingRatio * 0.65));
        const availH = Math.max(120, (rect.height - usableTop - usableBottom) * (1 - paddingRatio));

        const zoom = clampZoom(Math.min(1.06, availW / contentW, availH / contentH));
        const centerContentX = (minX + maxX) / 2;
        const centerContentY = (minY + maxY) / 2;
        const targetScreenX = rect.width / 2;
        const targetScreenY = usableTop + (rect.height - usableTop - usableBottom) / 2;

        applyViewport({
          x: targetScreenX - centerContentX * zoom,
          y: targetScreenY - centerContentY * zoom,
          zoom,
        });
      },
      [applyViewport, isNarrow, sheetExpanded],
    );

    const centerOnNode = useCallback(
      (nodeId: string, opts?: { zoom?: number; verticalRatio?: number }) => {
        const el = containerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const node = nodesRef.current.find((n) => n.id === nodeId);
        if (!node || rect.width <= 0 || rect.height <= 0) return;

        const nextZoom = clampZoom(opts?.zoom ?? Math.max(viewportRef.current.zoom, isNarrow ? 0.8 : 0.96));
        const vRatio = opts?.verticalRatio ?? (isNarrow ? (sheetExpanded ? 0.25 : 0.42) : 0.52);
        const nodeCenterX = node.position.x + NODE_WIDTH / 2;
        const nodeCenterY = node.position.y + NODE_HEIGHT / 2;

        applyViewport({
          x: rect.width / 2 - nodeCenterX * nextZoom,
          y: rect.height * vRatio - nodeCenterY * nextZoom,
          zoom: nextZoom,
        });
      },
      [applyViewport, isNarrow, sheetExpanded],
    );

    const ensureNodeVisible = useCallback(
      (nodeId: string) => {
        const el = containerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const node = nodesRef.current.find((n) => n.id === nodeId);
        if (!node || rect.width <= 0 || rect.height <= 0) return;

        const vp = viewportRef.current;
        const nodeLeft = vp.x + node.position.x * vp.zoom;
        const nodeRight = vp.x + (node.position.x + NODE_WIDTH) * vp.zoom;
        const nodeTop = vp.y + node.position.y * vp.zoom;
        const nodeBottom = vp.y + (node.position.y + NODE_HEIGHT) * vp.zoom;

        const padLeft = 24;
        const padRight = 28;
        const padTop = isNarrow ? 66 : 82;
        const padBottom = isNarrow ? (sheetExpanded ? rect.height * 0.58 : 156) : 68;

        let dx = 0;
        const availW = rect.width - padLeft - padRight;
        const nodeScreenW = nodeRight - nodeLeft;
        if (nodeScreenW > availW) {
          dx = rect.width / 2 - (nodeLeft + nodeRight) / 2;
        } else if (nodeRight > rect.width - padRight) {
          dx = rect.width - padRight - nodeRight;
        } else if (nodeLeft < padLeft) {
          dx = padLeft - nodeLeft;
        }

        let dy = 0;
        const availH = rect.height - padTop - padBottom;
        const nodeScreenH = nodeBottom - nodeTop;
        if (nodeScreenH > availH) {
          dy = padTop + availH / 2 - (nodeTop + nodeBottom) / 2;
        } else if (nodeBottom > rect.height - padBottom) {
          dy = rect.height - padBottom - nodeBottom;
        } else if (nodeTop < padTop) {
          dy = padTop - nodeTop;
        }

        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
          applyViewport({
            x: vp.x + dx,
            y: vp.y + dy,
            zoom: vp.zoom,
          });
        }
      },
      [applyViewport, isNarrow, sheetExpanded],
    );

    useImperativeHandle(
      ref,
      () => ({
        getViewport: () => ({ ...viewportRef.current }),
        setViewport: (vp: CanvasViewport) => applyViewport(vp),
        fitView,
        centerOnNode,
        ensureNodeVisible,
      }),
      [applyViewport, fitView, centerOnNode, ensureNodeVisible],
    );

    useEffect(() => {
      if (!initializedRef.current) {
        initializedRef.current = true;
        window.requestAnimationFrame(() =>
          selectedNodeId
            ? centerOnNode(selectedNodeId, {
                zoom: isNarrow ? 0.52 : 0.98,
                verticalRatio: isNarrow ? 0.17 : 0.52,
              })
            : fitView(),
        );
      }
    }, [fitView, centerOnNode, isNarrow, selectedNodeId]);

    const selectedNodeIdRef = useRef<string | null>(selectedNodeId);
    useEffect(() => {
      selectedNodeIdRef.current = selectedNodeId;
    }, [selectedNodeId]);

    useEffect(() => {
      const el = containerRef.current;
      if (!el || typeof ResizeObserver === 'undefined') return;
      let prevW = el.getBoundingClientRect().width;
      let prevH = el.getBoundingClientRect().height;
      const ro = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const { width, height } = entry.contentRect;
        if (Math.abs(width - prevW) > 1 || Math.abs(height - prevH) > 1) {
          prevW = width;
          prevH = height;
          if (selectedNodeIdRef.current) {
            ensureNodeVisible(selectedNodeIdRef.current);
          }
        }
      });
      ro.observe(el);
      return () => ro.disconnect();
    }, [ensureNodeVisible]);

    const dragRef = useRef<
      | { mode: 'pan'; startClientX: number; startClientY: number; startVpX: number; startVpY: number; moved: boolean }
      | { mode: 'node'; id: string; startClientX: number; startClientY: number; startPosX: number; startPosY: number; moved: boolean }
      | null
    >(null);

    const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      if ((e.target as HTMLElement).closest('.precision-node, .canvas-controls-stack')) return;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      dragRef.current = {
        mode: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startVpX: viewportRef.current.x,
        startVpY: viewportRef.current.y,
        moved: false,
      };
    };

    const handleNodePointerDown = (e: React.PointerEvent<HTMLDivElement>, id: string) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      const node = nodesRef.current.find((n) => n.id === id);
      if (!node) return;
      containerRef.current?.setPointerCapture(e.pointerId);
      dragRef.current = {
        mode: 'node',
        id,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPosX: node.position.x,
        startPosY: node.position.y,
        moved: false,
      };
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      if (!drag.moved && Math.hypot(dx, dy) > 4) {
        drag.moved = true;
      }
      if (!drag.moved) return;

      if (drag.mode === 'pan') {
        applyViewport({
          x: drag.startVpX + dx,
          y: drag.startVpY + dy,
          zoom: viewportRef.current.zoom,
        });
      } else {
        const z = viewportRef.current.zoom;
        onMoveNode(drag.id, {
          x: Math.round(drag.startPosX + dx / z),
          y: Math.round(drag.startPosY + dy / z),
        });
      }
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag) return;
      dragRef.current = null;
      if (containerRef.current?.hasPointerCapture(e.pointerId)) {
        containerRef.current.releasePointerCapture(e.pointerId);
      }
      if (!drag.moved) {
        if (drag.mode === 'node') {
          onSelectNode(drag.id);
        } else {
          onPaneClick?.();
        }
      }
    };

    const zoomBy = (factor: number, clientX?: number, clientY?: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const anchorX = clientX !== undefined ? clientX - rect.left : rect.width / 2;
      const anchorY = clientY !== undefined ? clientY - rect.top : rect.height / 2;
      const prev = viewportRef.current;
      const nextZoom = clampZoom(prev.zoom * factor);
      const scaleRatio = nextZoom / prev.zoom;
      applyViewport({
        x: anchorX - (anchorX - prev.x) * scaleRatio,
        y: anchorY - (anchorY - prev.y) * scaleRatio,
        zoom: nextZoom,
      });
    };

    const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.91;
      zoomBy(factor, e.clientX, e.clientY);
    };

    const miniBounds = useMemo(() => {
      if (nodes.length === 0) return { minX: -20, minY: -50, w: 1850, h: 1050 };
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      nodes.forEach((n) => {
        minX = Math.min(minX, n.position.x);
        minY = Math.min(minY, n.position.y);
        maxX = Math.max(maxX, n.position.x + NODE_WIDTH);
        maxY = Math.max(maxY, n.position.y + NODE_HEIGHT);
      });
      const padX = 90;
      const padY = 90;
      return {
        minX: minX - padX,
        minY: minY - padY,
        w: Math.max(900, maxX - minX + padX * 2),
        h: Math.max(600, maxY - minY + padY * 2),
      };
    }, [nodes]);

    function moveMini(e: React.PointerEvent<SVGSVGElement>) {
      const box = e.currentTarget.getBoundingClientRect();
      const el = containerRef.current;
      if (!el) return;
      const x = ((e.clientX - box.x) / box.width) * miniBounds.w + miniBounds.minX;
      const y = ((e.clientY - box.y) / box.height) * miniBounds.h + miniBounds.minY;
      applyViewport({
        zoom: viewport.zoom,
        x: el.clientWidth / 2 - x * viewport.zoom,
        y: el.clientHeight / 2 - y * viewport.zoom,
      });
    }

    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const gridGap = Math.max(15, 18 * viewport.zoom);

    return (
      <div
        ref={containerRef}
        className="precision-canvas-stage"
        data-viewport-x={viewport.x.toFixed(1)}
        data-viewport-y={viewport.y.toFixed(1)}
        data-viewport-zoom={viewport.zoom.toFixed(3)}
        style={{
          backgroundSize: `${gridGap}px ${gridGap}px`,
          backgroundPosition: `${viewport.x}px ${viewport.y}px`,
        }}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
      >
        <div
          className="precision-canvas-world"
          style={{
            transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.zoom})`,
          }}
        >
          <svg
            className="precision-edges-svg"
            width="2800"
            height="1800"
            viewBox="-400 -300 2800 1800"
            aria-hidden="true"
          >
            <defs>
              <marker id="edgeArrowAccent" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
                <path d="M 1 1.5 L 8.5 5 L 1 8.5 Z" fill="#2858e5" />
              </marker>
              <marker id="edgeArrowDanger" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
                <path d="M 1 1.5 L 8.5 5 L 1 8.5 Z" fill="#b9382c" />
              </marker>
              <marker id="edgeArrowMuted" markerWidth="9" markerHeight="9" refX="7.5" refY="4.5" orient="auto">
                <path d="M 1 1.5 L 7.5 4.5 L 1 7.5 Z" fill="#b9c8dc" />
              </marker>
            </defs>

            {edges.map((edge) => {
              const s = nodeMap.get(edge.source);
              const t = nodeMap.get(edge.target);
              if (!s || !t) return null;
              const geom = buildEdgeGeometry(s.position, t.position);
              const stroke =
                edge.tone === 'danger'
                  ? '#b9382c'
                  : edge.tone === 'accent'
                    ? '#2858e5'
                    : '#c5d2e3';
              const marker =
                edge.tone === 'danger'
                  ? 'url(#edgeArrowDanger)'
                  : edge.tone === 'accent'
                    ? 'url(#edgeArrowAccent)'
                    : 'url(#edgeArrowMuted)';

              return (
                <g data-edge={edge.id} key={edge.id} style={{ opacity: edge.opacity }}>
                  <path
                    d={geom.path}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={edge.emphasized ? 2.4 : 1.5}
                    strokeDasharray={
                      edge.kind === 'evolve' ? '8 5' : edge.tone === 'danger' ? '6 4' : undefined
                    }
                    markerEnd={marker}
                  />
                  {edge.label &&
                    (() => {
                      const estWidth = Math.max(
                        60,
                        Array.from(edge.label).reduce(
                          (sum, ch) => sum + (ch.charCodeAt(0) > 127 ? 12 : 6.8),
                          0,
                        ) + 16,
                      );
                      return (
                        <g transform={`translate(${geom.labelX}, ${geom.labelY})`}>
                          <rect
                            x={-estWidth / 2}
                            y={-11.5}
                            width={estWidth}
                            height={22}
                            rx={6}
                            fill={edge.emphasized ? '#ffffff' : '#f4f7fc'}
                            stroke={
                              edge.tone === 'danger'
                                ? '#f1c2be'
                                : edge.tone === 'accent'
                                  ? '#b7cdfb'
                                  : '#dce5f2'
                            }
                          />
                          <text
                            x={0}
                            y={3.2}
                            textAnchor="middle"
                            fontSize="11.5"
                            fontWeight={edge.emphasized ? 650 : 500}
                            fill={edge.emphasized ? '#142744' : '#7a8ea7'}
                          >
                            {edge.label}
                          </text>
                        </g>
                      );
                    })()}
                </g>
              );
            })}
          </svg>

          <div className="precision-nodes-layer">
            {nodes.map((node) => (
              <FeatureNodeCard
                key={node.id}
                node={node}
                onSelect={onSelectNode}
                onPointerDownNode={handleNodePointerDown}
              />
            ))}
          </div>
        </div>

        {!isNarrow && (
          <svg
            className="mini"
            viewBox={`${miniBounds.minX} ${miniBounds.minY} ${miniBounds.w} ${miniBounds.h}`}
            aria-label="缩略地图 · 点击或拖动定位，滚轮缩放"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              moveMini(e);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) moveMini(e);
            }}
          >
            {nodes.map((n) => (
              <rect
                key={n.id}
                x={n.position.x}
                y={n.position.y}
                width={NODE_WIDTH}
                height={NODE_HEIGHT}
                rx={28}
                fill={
                  n.selected ? '#174dd5' : n.feature.status === 'shipped' ? '#68c6ae' : '#a4bafa'
                }
              />
            ))}
            <rect
              x={-viewport.x / viewport.zoom}
              y={-viewport.y / viewport.zoom}
              width={(containerRef.current?.clientWidth || 0) / viewport.zoom}
              height={(containerRef.current?.clientHeight || 0) / viewport.zoom}
              fill="#3355fa12"
              stroke="#2858e5"
              strokeWidth={18}
            />
          </svg>
        )}

        <div className="canvas-controls-stack" role="group" aria-label="画布缩放控制">
          <button
            type="button"
            className="canvas-ctrl-btn"
            aria-label="放大画布"
            title="放大画布"
            onClick={() => zoomBy(1.18)}
          >
            <Plus size={15} />
          </button>
          <button
            type="button"
            className="canvas-ctrl-btn"
            aria-label="缩小画布"
            title="缩小画布"
            onClick={() => zoomBy(0.85)}
          >
            <Minus size={15} />
          </button>
          <button
            type="button"
            className="canvas-ctrl-btn"
            aria-label="适应画布视口"
            title="适应画布视口"
            onClick={() => fitView()}
          >
            <Maximize2 size={14} />
          </button>
          <span className="canvas-zoom-readout" aria-live="polite">
            {Math.round(viewport.zoom * 100)}%
          </span>
        </div>
      </div>
    );
  },
);

import type { ArchEdge, ArchGroup, ArchNode, ArchView } from '../types/feature-map';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface LayoutNode {
  minHeight?: number;
  node: ArchNode;
  x: number;
  y: number;
  w: number;
  h: number;
  row: number;
  col: number;
  groupId: string | null;
}

export interface LayoutGroup {
  group: ArchGroup;
  x: number;
  y: number;
  w: number;
  h: number;
  titleRect: Rect;
  titleLines: string[];
}

export interface LayoutEdge {
  edge: ArchEdge;
  path: string;
  points: Point[];
  labelLines: string[];
  labelRect: Rect;
}

export interface ComputedArchLayout {
  nodes: LayoutNode[];
  groups: LayoutGroup[];
  edges: LayoutEdge[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

export const DEFAULT_ARCH_NODE_W = 248;
const DEFAULT_ARCH_NODE_H_BASE = 104;
const GROUP_PAD_X = 28;
const GROUP_HEADER_H = 50;
const GROUP_PAD_BOTTOM = 28;
const GROUP_TITLE_MAX_W = 208;
const LABEL_FONT_CJK = 11.4;
const LABEL_FONT_ASCII = 6.7;
const LABEL_LINE_H = 15.5;
const LABEL_PAD_X = 10;
const LABEL_PAD_Y = 5;
const MAX_LABEL_LINE_PX = 148;
const BASE_H_GAP = 86;
const INTER_GROUP_MARGIN = 48;
const LANE_GAP_Y = 14;
const CORNER_R = 8;

export function measureTextPx(text: string, cjkPx = LABEL_FONT_CJK, asciiPx = LABEL_FONT_ASCII): number {
  let sum = 0;
  for (const ch of Array.from(text)) {
    sum += ch.charCodeAt(0) > 127 ? cjkPx : asciiPx;
  }
  return Math.ceil(sum);
}

function wrapSingleString(raw: string, maxPx: number): string[] {
  const s = raw.trim();
  if (!s) return [];
  if (measureTextPx(s) <= maxPx) return [s];

  const lines: string[] = [];
  let current = '';
  // Tokenize keeping separators so CJK and English both wrap cleanly
  const tokens = s.match(/([A-Za-z0-9_.\-+:/[\](),=]+|\s+|.)/g) ?? [s];
  for (const tok of tokens) {
    if (!current && /^\s+$/.test(tok)) continue;
    const candidate = current + tok;
    if (measureTextPx(candidate) <= maxPx || !current) {
      if (measureTextPx(tok) > maxPx && !current) {
        // Hard-break an overly long continuous token
        let chunk = '';
        for (const ch of Array.from(tok)) {
          if (chunk && measureTextPx(chunk + ch) > maxPx) {
            lines.push(chunk.trim());
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      } else {
        current = candidate;
      }
    } else {
      lines.push(current.trim());
      current = /^\s+$/.test(tok) ? '' : tok;
    }
  }
  if (current.trim()) lines.push(current.trim());
  return lines;
}

export function wrapEdgeLabel(label: string, payload?: string): { lines: string[]; w: number; h: number } {
  const lines: string[] = [];
  if (label && label.trim()) {
    lines.push(...wrapSingleString(label.trim(), MAX_LABEL_LINE_PX));
  }
  if (payload && payload.trim()) {
    lines.push(...wrapSingleString(payload.trim(), MAX_LABEL_LINE_PX + 12));
  }
  if (lines.length === 0) {
    return { lines: [], w: 0, h: 0 };
  }
  const maxLinePx = Math.max(...lines.map((l) => measureTextPx(l)));
  const w = Math.max(66, maxLinePx + LABEL_PAD_X * 2);
  const h = Math.ceil(lines.length * LABEL_LINE_H + LABEL_PAD_Y * 2);
  return { lines, w, h };
}

export function estimateNodeSize(
  node: ArchNode,
  measured?: { w: number; h: number },
): { w: number; h: number } {
  if (measured && measured.w > 40 && measured.h > 40) {
    return { w: Math.ceil(measured.w), h: Math.ceil(measured.h) };
  }
  const w = node.width ?? DEFAULT_ARCH_NODE_W;
  let h = DEFAULT_ARCH_NODE_H_BASE;
  if (node.label.length > 16) h += 18;
  if (node.subtitle) h += node.subtitle.length > 26 ? 32 : 18;
  if (node.specs?.length) {
    const specLines = node.specs.slice(0, 2).reduce((acc, s) => acc + (s.length > 24 ? 2 : 1), 0);
    h += specLines * 22 + 8;
  }
  if (node.subViewId) h += 28;
  return { w, h: Math.max(h, node.height ?? 120) };
}

function rectsOverlap(a: Rect, b: Rect, pad = 0): boolean {
  return !(
    a.x + a.w + pad <= b.x ||
    b.x + b.w + pad <= a.x ||
    a.y + a.h + pad <= b.y ||
    b.y + b.h + pad <= a.y
  );
}

function buildRoundedPath(points: Point[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  // Deduplicate consecutive identical points & collinear intermediate points
  const clean: Point[] = [];
  for (const pt of points) {
    const prev = clean[clean.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 0.5) {
      clean.push({ x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 });
    }
  }
  const simplified: Point[] = [];
  for (let i = 0; i < clean.length; i++) {
    const p = clean[i];
    if (i > 0 && i < clean.length - 1) {
      const a = simplified[simplified.length - 1];
      const b = clean[i + 1];
      const sameX = Math.abs(a.x - p.x) < 0.5 && Math.abs(p.x - b.x) < 0.5;
      const sameY = Math.abs(a.y - p.y) < 0.5 && Math.abs(p.y - b.y) < 0.5;
      if (sameX || sameY) continue;
    }
    simplified.push(p);
  }
  if (simplified.length <= 2) {
    return simplified.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  }

  let d = `M ${simplified[0].x} ${simplified[0].y}`;
  for (let i = 1; i < simplified.length - 1; i++) {
    const prev = simplified[i - 1];
    const curr = simplified[i];
    const next = simplified[i + 1];
    const d1 = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const d2 = Math.hypot(next.x - curr.x, next.y - curr.y);
    const r = Math.min(CORNER_R, d1 / 2.2, d2 / 2.2);
    if (r < 1) {
      d += ` L ${curr.x} ${curr.y}`;
      continue;
    }
    const ax = curr.x - ((curr.x - prev.x) / d1) * r;
    const ay = curr.y - ((curr.y - prev.y) / d1) * r;
    const bx = curr.x + ((next.x - curr.x) / d2) * r;
    const by = curr.y + ((next.y - curr.y) / d2) * r;
    d += ` L ${ax.toFixed(1)} ${ay.toFixed(1)} Q ${curr.x} ${curr.y} ${bx.toFixed(1)} ${by.toFixed(1)}`;
  }
  const last = simplified[simplified.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

interface BusEdgeSpec {
  edge: ArchEdge;
  corridorKey: string; // 'top' | 'between:0' | 'bottom'
  xMin: number;
  xMax: number;
  labelInfo: { lines: string[]; w: number; h: number };
  laneIndex: number;
  laneY: number;
  isSkipSameRow: boolean;
  direction: 'down' | 'up' | 'top-skip' | 'bottom-skip';
}

export function computeArchLayout(
  view: ArchView,
  measuredSizes: Record<string, { w: number; h: number }>,
): ComputedArchLayout {
  const rawNodes = view.nodes ?? [];
  const rawEdges = view.edges ?? [];
  const rawGroups = view.groups ?? [];

  if (rawNodes.length === 0) {
    return {
      nodes: [],
      groups: [],
      edges: [],
      bounds: { minX: 0, minY: 0, maxX: 800, maxY: 480 },
    };
  }

  // 1. Infer group membership from JSON coordinates
  const nodeGroupMap = new Map<string, string | null>();
  for (const n of rawNodes) {
    const cx = n.x + (n.width ?? 236) / 2;
    const cy = n.y + (n.height ?? 114) / 2;
    let found: string | null = null;
    for (const g of rawGroups) {
      if (cx >= g.x - 16 && cx <= g.x + g.width + 16 && cy >= g.y - 16 && cy <= g.y + g.height + 16) {
        found = g.id;
        break;
      }
    }
    nodeGroupMap.set(n.id, found);
  }

  // 2. Cluster nodes into logical rows based on original JSON y
  const sortedByY = [...rawNodes].sort((a, b) => a.y - b.y || a.x - b.x);
  const rowClusters: { anchorY: number; nodes: ArchNode[] }[] = [];
  for (const n of sortedByY) {
    const existing = rowClusters.find((rc) => Math.abs(rc.anchorY - n.y) <= 105);
    if (existing) {
      existing.nodes.push(n);
    } else {
      rowClusters.push({ anchorY: n.y, nodes: [n] });
    }
  }
  rowClusters.sort((a, b) => a.anchorY - b.anchorY);
  rowClusters.forEach((rc) => rc.nodes.sort((a, b) => a.x - b.x));

  const nodeRowMap = new Map<string, number>();
  const nodeColMap = new Map<string, number>();
  rowClusters.forEach((rc, rIdx) => {
    rc.nodes.forEach((n, cIdx) => {
      nodeRowMap.set(n.id, rIdx);
      nodeColMap.set(n.id, cIdx);
    });
  });

  // Pre-wrap all edge labels
  const edgeLabelMap = new Map<string, { lines: string[]; w: number; h: number }>();
  for (const e of rawEdges) {
    edgeLabelMap.set(e.id, wrapEdgeLabel(e.label, e.tensorOrPayload));
  }

  // Detect sizes of all nodes
  const sizeMap = new Map<string, { w: number; h: number }>();
  for (const n of rawNodes) {
    sizeMap.set(n.id, estimateNodeSize(n, measuredSizes[n.id]));
  }

  // 3. Identify groups that span multiple rows vertically (e.g. right-side deployment column)
  const groupRowsMap = new Map<string, Set<number>>();
  for (const n of rawNodes) {
    const gid = nodeGroupMap.get(n.id);
    if (!gid) continue;
    if (!groupRowsMap.has(gid)) groupRowsMap.set(gid, new Set());
    groupRowsMap.get(gid)!.add(nodeRowMap.get(n.id)!);
  }

  // 4. Compute horizontal positions per row using real widths + edge label widths + inter-group gaps
  const nodePosX = new Map<string, number>();
  const minHeights = new Map<string, number>();
  const rowDirectEdges = new Map<string, ArchEdge[]>();

  for (const e of rawEdges) {
    const rs = nodeRowMap.get(e.source);
    const rt = nodeRowMap.get(e.target);
    const cs = nodeColMap.get(e.source);
    const ct = nodeColMap.get(e.target);
    if (rs !== undefined && rs === rt && cs !== undefined && ct !== undefined && Math.abs(cs - ct) === 1) {
      const leftId = cs < ct ? e.source : e.target;
      const rightId = cs < ct ? e.target : e.source;
      const key = `${leftId}::${rightId}`;
      if (!rowDirectEdges.has(key)) rowDirectEdges.set(key, []);
      rowDirectEdges.get(key)!.push(e);
    }
  }

  // Compute raw x per row first
  const rowStartX = 48;
  rowClusters.forEach((rc) => {
    let cursorX = rowStartX;
    for (let i = 0; i < rc.nodes.length; i++) {
      const n = rc.nodes[i];
      if (i > 0) {
        const prev = rc.nodes[i - 1];
        const prevW = sizeMap.get(prev.id)!.w;
        const gPrev = nodeGroupMap.get(prev.id);
        const gCurr = nodeGroupMap.get(n.id);
        const crossGroup = gPrev !== gCurr;
        const direct = rowDirectEdges.get(`${prev.id}::${n.id}`) ?? [];
        // Parallel arrows share the vertical span of both card faces.
        if (direct.length) {
          const needed = direct.reduce((sum, edge) => sum + edgeLabelMap.get(edge.id)!.h + 14, 14);
          for (const id of [prev.id, n.id]) {
            minHeights.set(id, Math.max(minHeights.get(id) ?? 0, needed));
            const size = sizeMap.get(id)!;
            size.h = Math.max(size.h, needed);
          }
        }
        const maxLabelW = direct.reduce((mx, e) => Math.max(mx, edgeLabelMap.get(e.id)!.w), 0);
        const groupExtra = crossGroup ? GROUP_PAD_X * 2 + INTER_GROUP_MARGIN : 0;
        const labelNeed = maxLabelW > 0 ? maxLabelW + 52 + (crossGroup ? GROUP_PAD_X * 2 : 0) : 0;
        const gap = Math.max(BASE_H_GAP, groupExtra, labelNeed);
        cursorX = nodePosX.get(prev.id)! + prevW + gap;
      }
      nodePosX.set(n.id, cursorX);
    }
  });

  // Align columns across rows when original JSON x-coordinates were vertically aligned (tolerance 48px)
  // and nodes have consistent column ordering, while preserving required horizontal gaps!
  for (let pass = 0; pass < 2; pass++) {
    // Build column alignment groups by original x
    const colBuckets: ArchNode[][] = [];
    for (const n of [...rawNodes].sort((a, b) => a.x - b.x)) {
      const b = colBuckets.find((bucket) => Math.abs(bucket[0].x - n.x) <= 48);
      if (b) b.push(n);
      else colBuckets.push([n]);
    }
    for (const bucket of colBuckets) {
      if (bucket.length < 2) continue;
      const maxAlignedX = Math.max(...bucket.map((n) => nodePosX.get(n.id)!));
      for (const n of bucket) {
        const curX = nodePosX.get(n.id)!;
        const delta = maxAlignedX - curX;
        if (delta > 1) {
          // Shift this node and all nodes to its right in the same row
          const rIdx = nodeRowMap.get(n.id)!;
          const cIdx = nodeColMap.get(n.id)!;
          const rc = rowClusters[rIdx];
          for (let j = cIdx; j < rc.nodes.length; j++) {
            const target = rc.nodes[j];
            nodePosX.set(target.id, nodePosX.get(target.id)! + delta);
          }
        }
      }
    }
  }

  // Ensure any cross-row or multi-row group (like side column) does not overlap left groups horizontally
  for (const [gid, rows] of groupRowsMap.entries()) {
    if (rows.size < 2) continue;
    const members = rawNodes.filter((n) => nodeGroupMap.get(n.id) === gid);
    const minSideX = Math.min(...members.map((n) => nodePosX.get(n.id)!));
    // Find rightmost non-member node strictly to the left of minSideX
    let maxLeftRight = -Infinity;
    for (const n of rawNodes) {
      if (nodeGroupMap.get(n.id) === gid) continue;
      const nx = nodePosX.get(n.id)!;
      if (nx < minSideX) {
        maxLeftRight = Math.max(maxLeftRight, nx + sizeMap.get(n.id)!.w);
      }
    }
    if (Number.isFinite(maxLeftRight)) {
      // Check max label width of edges crossing into this side group horizontally
      let crossLabelW = 0;
      for (const e of rawEdges) {
        const gs = nodeGroupMap.get(e.source);
        const gt = nodeGroupMap.get(e.target);
        if ((gs === gid) !== (gt === gid) && nodeRowMap.get(e.source) === nodeRowMap.get(e.target)) {
          crossLabelW = Math.max(crossLabelW, edgeLabelMap.get(e.id)!.w);
        }
      }
      const requiredSideX =
        maxLeftRight + Math.max(GROUP_PAD_X * 2 + INTER_GROUP_MARGIN, crossLabelW + 52 + GROUP_PAD_X * 2);
      if (minSideX < requiredSideX) {
        const shift = requiredSideX - minSideX;
        for (const m of members) {
          nodePosX.set(m.id, nodePosX.get(m.id)! + shift);
        }
      }
    }
  }

  // 5. Classify edges into direct same-row, direct vertical, and corridor bus edges
  const busSpecs: BusEdgeSpec[] = [];
  const directSameRowIds = new Set<string>();
  const directVerticalIds = new Set<string>();

  for (const e of rawEdges) {
    const rs = nodeRowMap.get(e.source);
    const rt = nodeRowMap.get(e.target);
    const cs = nodeColMap.get(e.source);
    const ct = nodeColMap.get(e.target);
    if (rs === undefined || rt === undefined || cs === undefined || ct === undefined) continue;

    const sx = nodePosX.get(e.source)! + sizeMap.get(e.source)!.w / 2;
    const tx = nodePosX.get(e.target)! + sizeMap.get(e.target)!.w / 2;
    const labelInfo = edgeLabelMap.get(e.id)!;

    if (rs === rt && Math.abs(cs - ct) === 1) {
      directSameRowIds.add(e.id);
      continue;
    }

    if (Math.abs(rs - rt) === 1 && Math.abs(sx - tx) <= 36) {
      directVerticalIds.add(e.id);
      continue;
    }

    if (rs === rt) {
      // Same-row skip or reverse edge
      const useTop = rs === 0;
      busSpecs.push({
        edge: e,
        corridorKey: useTop ? 'top' : 'bottom',
        xMin: Math.min(sx, tx),
        xMax: Math.max(sx, tx),
        labelInfo,
        laneIndex: 0,
        laneY: 0,
        isSkipSameRow: true,
        direction: useTop ? 'top-skip' : 'bottom-skip',
      });
    } else {
      const topRow = Math.min(rs, rt);
      busSpecs.push({
        edge: e,
        corridorKey: `between:${topRow}`,
        xMin: Math.min(sx, tx),
        xMax: Math.max(sx, tx),
        labelInfo,
        laneIndex: 0,
        laneY: 0,
        isSkipSameRow: false,
        direction: rs < rt ? 'down' : 'up',
      });
    }
  }

  // 6. Assign non-overlapping horizontal bus lanes inside each corridor via interval coloring
  const corridorGroups = new Map<string, BusEdgeSpec[]>();
  for (const spec of busSpecs) {
    if (!corridorGroups.has(spec.corridorKey)) corridorGroups.set(spec.corridorKey, []);
    corridorGroups.get(spec.corridorKey)!.push(spec);
  }

  const corridorLaneHeights = new Map<string, number[]>();
  for (const [key, specs] of corridorGroups.entries()) {
    // Shorter spans get inner lanes first, longer spans get outer lanes to minimize crossings
    specs.sort((a, b) => a.xMax - a.xMin - (b.xMax - b.xMin) || a.xMin - b.xMin);
    const laneIntervals: Array<Array<{ l: number; r: number }>> = [];
    const laneH: number[] = [];

    for (const sp of specs) {
      const spanL = Math.min(sp.xMin, (sp.xMin + sp.xMax) / 2 - sp.labelInfo.w / 2) - 18;
      const spanR = Math.max(sp.xMax, (sp.xMin + sp.xMax) / 2 + sp.labelInfo.w / 2) + 18;
      let assigned = -1;
      for (let li = 0; li < laneIntervals.length; li++) {
        const conflict = laneIntervals[li].some((iv) => !(spanR <= iv.l || spanL >= iv.r));
        if (!conflict) {
          assigned = li;
          break;
        }
      }
      if (assigned === -1) {
        assigned = laneIntervals.length;
        laneIntervals.push([]);
        laneH.push(0);
      }
      laneIntervals[assigned].push({ l: spanL, r: spanR });
      laneH[assigned] = Math.max(laneH[assigned], Math.max(36, sp.labelInfo.h + 12));
      sp.laneIndex = assigned;
    }
    corridorLaneHeights.set(key, laneH);
  }

  const corridorTotalHeight = (key: string): number => {
    const heights = corridorLaneHeights.get(key);
    if (!heights || heights.length === 0) return 0;
    return heights.reduce((a, b) => a + b, 0) + (heights.length - 1) * LANE_GAP_Y;
  };

  // Precompute per-group header heights from wrapped title lines so corridors never collide with group headers
  const groupTitleMeta = new Map<string, { titleLines: string[]; titleW: number; titleH: number; headerH: number }>();
  for (const g of rawGroups) {
    const titleLines = wrapSingleString(g.label, GROUP_TITLE_MAX_W - 18);
    const titleMaxLinePx = titleLines.length
      ? Math.max(...titleLines.map((l) => measureTextPx(l, 12.2, 7.2)))
      : 80;
    const titleW = Math.min(GROUP_TITLE_MAX_W, titleMaxLinePx + 20);
    const titleH = Math.max(24, titleLines.length * 16 + 10);
    const headerH = Math.max(GROUP_HEADER_H, titleH + 20);
    groupTitleMeta.set(g.id, { titleLines, titleW, titleH, headerH });
  }

  const maxHeaderForRow = (rIdx: number): number => {
    let mx = GROUP_HEADER_H;
    for (const n of rowClusters[rIdx].nodes) {
      const gid = nodeGroupMap.get(n.id);
      if (!gid) continue;
      // Only count groups whose topmost member is in this row
      const gRows = groupRowsMap.get(gid);
      if (gRows && Math.min(...gRows) === rIdx) {
        mx = Math.max(mx, groupTitleMeta.get(gid)?.headerH ?? GROUP_HEADER_H);
      }
    }
    return mx;
  };

  // 7. Compute Y positions for each row & exact laneY for each corridor
  const rowHeights = rowClusters.map((rc) =>
    Math.max(...rc.nodes.map((n) => sizeMap.get(n.id)!.h)),
  );

  const hasGroups = rawGroups.length > 0;
  const topCorridorH = corridorTotalHeight('top');
  const row0HeaderH = hasGroups ? maxHeaderForRow(0) : 12;
  const topStartY = 36 + (topCorridorH > 0 ? topCorridorH + 34 : 0) + row0HeaderH;

  const rowTopY: number[] = [];
  const betweenCorridorTopY = new Map<number, number>();
  let cursorY = topStartY;

  for (let r = 0; r < rowClusters.length; r++) {
    rowTopY.push(cursorY);
    cursorY += rowHeights[r];
    if (r < rowClusters.length - 1) {
      const key = `between:${r}`;
      const busH = corridorTotalHeight(key);
      // Check total vertical label height for direct vertical edges (including bidirectional pairs!)
      const vertPairHeights = new Map<string, number>();
      for (const e of rawEdges) {
        if (!directVerticalIds.has(e.id)) continue;
        const topR = Math.min(nodeRowMap.get(e.source)!, nodeRowMap.get(e.target)!);
        if (topR === r) {
          const pk = [e.source, e.target].sort().join('::');
          const cur = vertPairHeights.get(pk) ?? 0;
          vertPairHeights.set(pk, cur + edgeLabelMap.get(e.id)!.h + (cur > 0 ? 14 : 0));
        }
      }
      const maxVertLabelH = vertPairHeights.size ? Math.max(...vertPairHeights.values()) : 0;
      const gapAboveCorridor = hasGroups ? GROUP_PAD_BOTTOM + 22 : 28;
      const gapBelowCorridor = hasGroups ? maxHeaderForRow(r + 1) + 24 : 28;
      const centerSpace = Math.max(busH, maxVertLabelH + 34, 48);
      betweenCorridorTopY.set(r, cursorY + gapAboveCorridor);
      cursorY += gapAboveCorridor + centerSpace + gapBelowCorridor;
    }
  }

  const lastRowBottomY =
    rowTopY[rowTopY.length - 1] + rowHeights[rowHeights.length - 1] + (hasGroups ? GROUP_PAD_BOTTOM : 16);
  const bottomCorridorTopY = lastRowBottomY + 26;

  // Assign concrete laneY coordinates
  for (const [key, specs] of corridorGroups.entries()) {
    const heights = corridorLaneHeights.get(key) ?? [];
    let baseY = 0;
    if (key === 'top') {
      // Lane 0 is closest to Row 0, higher indices go upward
      const bottomEdgeOfTopCorridor = topStartY - row0HeaderH - 24;
      let acc = bottomEdgeOfTopCorridor;
      const laneCenters: number[] = [];
      for (let i = 0; i < heights.length; i++) {
        laneCenters.push(acc - heights[i] / 2);
        acc -= heights[i] + LANE_GAP_Y;
      }
      specs.forEach((sp) => {
        sp.laneY = laneCenters[sp.laneIndex];
      });
      continue;
    } else if (key === 'bottom') {
      baseY = bottomCorridorTopY;
    } else {
      const rIdx = Number(key.split(':')[1]);
      baseY = betweenCorridorTopY.get(rIdx) ?? lastRowBottomY + 24;
    }
    let acc = baseY;
    const laneCenters: number[] = [];
    for (let i = 0; i < heights.length; i++) {
      laneCenters.push(acc + heights[i] / 2);
      acc += heights[i] + LANE_GAP_Y;
    }
    specs.forEach((sp) => {
      sp.laneY = laneCenters[sp.laneIndex];
    });
  }

  // 8. Finalize node rectangles (vertically aligned to row top, or vertically centered for isolated single-node row-spanning side groups)
  const layoutNodes: LayoutNode[] = [];
  const layoutNodeById = new Map<string, LayoutNode>();
  rowClusters.forEach((rc, rIdx) => {
    rc.nodes.forEach((n, cIdx) => {
      const sz = sizeMap.get(n.id)!;
      const ln: LayoutNode = {
        node: n,
        x: Math.round(nodePosX.get(n.id)!),
        y: Math.round(rowTopY[rIdx]),
        w: sz.w,
        h: sz.h, minHeight: minHeights.get(n.id),
        row: rIdx,
        col: cIdx,
        groupId: nodeGroupMap.get(n.id) ?? null,
      };
      layoutNodes.push(ln);
      layoutNodeById.set(n.id, ln);
    });
  });

  // 9. Recompute exact Group frames wrapping member nodes with generous padding & dedicated title rect
  const layoutGroups: LayoutGroup[] = [];
  const groupById = new Map<string, LayoutGroup>();
  for (const g of rawGroups) {
    const members = layoutNodes.filter((ln) => ln.groupId === g.id);
    if (members.length === 0) continue;
    const minX = Math.min(...members.map((m) => m.x));
    const minY = Math.min(...members.map((m) => m.y));
    const maxR = Math.max(...members.map((m) => m.x + m.w));
    const maxB = Math.max(...members.map((m) => m.y + m.h));
    const titleLines = wrapSingleString(g.label, GROUP_TITLE_MAX_W - 18);
    const titleMaxLinePx = titleLines.length
      ? Math.max(...titleLines.map((l) => measureTextPx(l, 12.2, 7.2)))
      : 80;
    const titleW = Math.min(GROUP_TITLE_MAX_W, titleMaxLinePx + 20);
    const titleH = Math.max(24, titleLines.length * 16 + 10);
    const headerH = Math.max(GROUP_HEADER_H, titleH + 20);
    const gx = minX - GROUP_PAD_X;
    const gy = minY - headerH;
    const gw = Math.max(maxR - minX + GROUP_PAD_X * 2, titleW + 32);
    const gh = maxB - minY + headerH + GROUP_PAD_BOTTOM;
    const lg: LayoutGroup = {
      group: g,
      x: gx,
      y: gy,
      w: gw,
      h: gh,
      titleRect: { x: gx + 12, y: gy + 8, w: Math.min(titleW, gw - 24), h: titleH },
      titleLines,
    };
    layoutGroups.push(lg);
    groupById.set(g.id, lg);
  }

  // 10. Port allocation per node side (prevents overlapping arrowheads & avoids group title collisions)
  type Side = 'top' | 'bottom' | 'left' | 'right';
  interface PortRequest {
    edgeId: string;
    isSource: boolean;
    otherCenter: number;
  }
  const portRequests = new Map<string, PortRequest[]>(); // key = `${nodeId}:${side}`
  const addPortReq = (nodeId: string, side: Side, edgeId: string, isSource: boolean, otherCenter: number) => {
    const k = `${nodeId}:${side}`;
    if (!portRequests.has(k)) portRequests.set(k, []);
    portRequests.get(k)!.push({ edgeId, isSource, otherCenter });
  };

  const busByEdgeId = new Map(busSpecs.map((b) => [b.edge.id, b]));
  const edgeSides = new Map<string, { srcSide: Side; dstSide: Side }>();

  for (const e of rawEdges) {
    const s = layoutNodeById.get(e.source);
    const t = layoutNodeById.get(e.target);
    if (!s || !t) continue;
    const scx = s.x + s.w / 2;
    const scy = s.y + s.h / 2;
    const tcx = t.x + t.w / 2;
    const tcy = t.y + t.h / 2;

    let srcSide: Side = 'right';
    let dstSide: Side = 'left';

    if (directSameRowIds.has(e.id)) {
      if (s.x < t.x) {
        srcSide = 'right';
        dstSide = 'left';
      } else {
        srcSide = 'left';
        dstSide = 'right';
      }
      addPortReq(s.node.id, srcSide, e.id, true, tcy);
      addPortReq(t.node.id, dstSide, e.id, false, scy);
    } else if (directVerticalIds.has(e.id)) {
      if (s.y < t.y) {
        srcSide = 'bottom';
        dstSide = 'top';
      } else {
        srcSide = 'top';
        dstSide = 'bottom';
      }
      addPortReq(s.node.id, srcSide, e.id, true, tcx);
      addPortReq(t.node.id, dstSide, e.id, false, scx);
    } else {
      const bus = busByEdgeId.get(e.id)!;
      if (bus.direction === 'top-skip') {
        srcSide = 'top';
        dstSide = 'top';
      } else if (bus.direction === 'bottom-skip') {
        srcSide = 'bottom';
        dstSide = 'bottom';
      } else if (bus.direction === 'down') {
        srcSide = 'bottom';
        dstSide = 'top';
      } else {
        srcSide = 'top';
        dstSide = 'bottom';
      }
      addPortReq(s.node.id, srcSide, e.id, true, tcx);
      addPortReq(t.node.id, dstSide, e.id, false, scx);
    }
    edgeSides.set(e.id, { srcSide, dstSide });
  }

  // Resolve exact pixel port coordinate for each edge endpoint
  const resolvedPorts = new Map<string, Point>(); // key = `${edgeId}:src` or `${edgeId}:dst`
  for (const [key, reqs] of portRequests.entries()) {
    const [nodeId, side] = key.split(':') as [string, Side];
    const ln = layoutNodeById.get(nodeId)!;
    reqs.sort((a, b) => {
      if (Math.abs(a.otherCenter - b.otherCenter) > 4) return a.otherCenter - b.otherCenter;
      return a.edgeId.localeCompare(b.edgeId);
    });
    const count = reqs.length;

    if (side === 'left' || side === 'right') {
      const px = side === 'left' ? ln.x : ln.x + ln.w;
      const span = Math.min(ln.h * 0.56, Math.max(40, (count - 1) * 34));
      const startY = ln.y + ln.h / 2 - span / 2;
      reqs.forEach((r, idx) => {
        const py = count === 1 ? ln.y + ln.h / 2 : startY + (span * idx) / (count - 1);
        resolvedPorts.set(`${r.edgeId}:${r.isSource ? 'src' : 'dst'}`, { x: px, y: py });
      });
    } else {
      const py = side === 'top' ? ln.y : ln.y + ln.h;
      let minX = ln.x + 26;
      const maxX = ln.x + ln.w - 26;
      // Avoid group title rectangle when connecting to top side of a node near group's top-left
      if (side === 'top' && ln.groupId) {
        const lg = groupById.get(ln.groupId);
        if (lg && ln.y - lg.y <= lg.titleRect.h + 40) {
          const titleEnd = lg.titleRect.x + lg.titleRect.w + 14;
          if (titleEnd < maxX - 10) {
            minX = Math.max(minX, titleEnd);
          }
        }
      }
      const avail = Math.max(16, maxX - minX);
      reqs.forEach((r, idx) => {
        const px = count === 1 ? minX + avail / 2 : minX + (avail * idx) / (count - 1);
        resolvedPorts.set(`${r.edgeId}:${r.isSource ? 'src' : 'dst'}`, { x: px, y: py });
      });
    }
  }

  // 11. Build orthogonal edge paths and collision-free label rectangles
  const nodeObstacleRects: Rect[] = layoutNodes.map((n) => ({ x: n.x, y: n.y, w: n.w, h: n.h }));
  const titleObstacleRects: Rect[] = layoutGroups.map((g) => g.titleRect);
  const placedLabelRects: Rect[] = [];
  const layoutEdges: LayoutEdge[] = [];

  const isRectFree = (cand: Rect, pad = 6): boolean => {
    if (nodeObstacleRects.some((r) => rectsOverlap(cand, r, pad))) return false;
    if (titleObstacleRects.some((r) => rectsOverlap(cand, r, pad))) return false;
    if (placedLabelRects.some((r) => rectsOverlap(cand, r, pad))) return false;
    return true;
  };

  // Place direct same-row edges first, then bus edges, then vertical edges
  const orderedEdges = [
    ...rawEdges.filter((e) => directSameRowIds.has(e.id)),
    ...rawEdges.filter((e) => !directSameRowIds.has(e.id) && !directVerticalIds.has(e.id)),
    ...rawEdges.filter((e) => directVerticalIds.has(e.id)),
  ];

  // Track bidirectional pairs on same-row adjacent edges for clean vertical separation


  for (const e of orderedEdges) {
    const s = layoutNodeById.get(e.source);
    const t = layoutNodeById.get(e.target);
    if (!s || !t) continue;
    const pSrc = resolvedPorts.get(`${e.id}:src`)!;
    const pDst = resolvedPorts.get(`${e.id}:dst`)!;
    const labelInfo = edgeLabelMap.get(e.id)!;

    let points: Point[] = [];
    let labelRect: Rect = { x: 0, y: 0, w: labelInfo.w, h: labelInfo.h };

    if (directSameRowIds.has(e.id)) {
      const siblings = rowDirectEdges.get(s.x < t.x ? e.source + '::' + e.target : e.target + '::' + e.source) ?? [e];
      const span = (edge: ArchEdge) => edgeLabelMap.get(edge.id)!.h + 14;
      const total = siblings.reduce((sum, edge) => sum + span(edge), 0);
      const prior = siblings.slice(0, siblings.indexOf(e)).reduce((sum, edge) => sum + span(edge), 0);
      const center = (Math.max(s.y,t.y) + Math.min(s.y+s.h,t.y+t.h)) / 2;
      const lineY = center - total/2 + prior + span(e)/2;
      points = [
        { x: pSrc.x, y: lineY },
        { x: pDst.x, y: lineY },
      ];
      const gapCenterX = (Math.min(s.x + s.w, t.x + t.w) + Math.max(s.x, t.x)) / 2;
      const cand: Rect = {
        x: gapCenterX - labelInfo.w / 2,
        y: lineY - labelInfo.h / 2,
        w: labelInfo.w,
        h: labelInfo.h,
      };
      labelRect = cand;
    } else if (directVerticalIds.has(e.id)) {
      const midX = (pSrc.x + pDst.x) / 2;
      const topY = Math.min(pSrc.y, pDst.y);
      const botY = Math.max(pSrc.y, pDst.y);
      const topRow = Math.min(s.row, t.row);
      const cTop = betweenCorridorTopY.get(topRow) ?? (topY + 24);
      const cBot = rowTopY[topRow + 1] - (hasGroups ? maxHeaderForRow(topRow + 1) + 12 : 16);
      const safeMinY = Math.max(topY + 14, cTop - 8);
      const safeMaxY = Math.min(botY - 14, Math.max(cBot, safeMinY + labelInfo.h + 12));
      const midY = (safeMinY + safeMaxY) / 2;
      points = [
        pSrc,
        { x: pSrc.x, y: midY },
        { x: pDst.x, y: midY },
        pDst,
      ];
      let chosen: Rect = {
        x: midX - labelInfo.w / 2,
        y: midY - labelInfo.h / 2,
        w: labelInfo.w,
        h: labelInfo.h,
      };
      if (labelInfo.w > 0 && !isRectFree(chosen, 6)) {
        const yOffsets = [0, -(labelInfo.h / 2 + 12), labelInfo.h / 2 + 12, -36, 36, -54, 54, -72, 72];
        const xOffsets = [0, -(labelInfo.w / 2 + 14), labelInfo.w / 2 + 14];
        let foundFree = false;
        for (const dy of yOffsets) {
          for (const dx of xOffsets) {
            const cy = midY + dy;
            if (cy - labelInfo.h / 2 < topY + 10 || cy + labelInfo.h / 2 > botY - 10) continue;
            const tryRect: Rect = {
              x: midX + dx - labelInfo.w / 2,
              y: cy - labelInfo.h / 2,
              w: labelInfo.w,
              h: labelInfo.h,
            };
            if (isRectFree(tryRect, 6)) {
              chosen = tryRect;
              foundFree = true;
              break;
            }
          }
          if (foundFree) break;
        }
      }
      labelRect = chosen;
    } else {
      const bus = busByEdgeId.get(e.id)!;
      const laneY = bus.laneY;
      points = [
        pSrc,
        { x: pSrc.x, y: laneY },
        { x: pDst.x, y: laneY },
        pDst,
      ];

      if (labelInfo.w > 0) {
        const spanMin = Math.min(pSrc.x, pDst.x);
        const spanMax = Math.max(pSrc.x, pDst.x);
        const midX = (spanMin + spanMax) / 2;

        // Build candidate X coordinates along the horizontal bus segment (plus fallback nearby clear corridor space)
        const candidates: Rect[] = [];
        const step = 36;
        const maxRange = Math.max(spanMax - spanMin, 280);
        candidates.push({
          x: midX - labelInfo.w / 2,
          y: laneY - labelInfo.h / 2,
          w: labelInfo.w,
          h: labelInfo.h,
        });
        for (let d = step; d <= maxRange; d += step) {
          if (midX - d >= spanMin - 20) {
            candidates.push({
              x: midX - d - labelInfo.w / 2,
              y: laneY - labelInfo.h / 2,
              w: labelInfo.w,
              h: labelInfo.h,
            });
          }
          if (midX + d <= spanMax + 20) {
            candidates.push({
              x: midX + d - labelInfo.w / 2,
              y: laneY - labelInfo.h / 2,
              w: labelInfo.w,
              h: labelInfo.h,
            });
          }
        }
        // Fallback: shift slightly above/below lane if ultra-long label collides horizontally
        for (const dy of [-(labelInfo.h + 10), labelInfo.h + 10]) {
          candidates.push({
            x: midX - labelInfo.w / 2,
            y: laneY + dy - labelInfo.h / 2,
            w: labelInfo.w,
            h: labelInfo.h,
          });
        }

        labelRect = candidates.find((c) => isRectFree(c, 6)) ?? candidates[0];
      }
    }

    if (labelInfo.w > 0) {
      placedLabelRects.push(labelRect);
    }

    layoutEdges.push({
      edge: e,
      path: buildRoundedPath(points),
      points,
      labelLines: labelInfo.lines,
      labelRect,
    });
  }

  // 12. Compute exact overall world bounds covering all nodes, groups, edges & labels
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const includeRect = (r: Rect) => {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.w);
    maxY = Math.max(maxY, r.y + r.h);
  };
  layoutNodes.forEach((n) => includeRect({ x: n.x, y: n.y, w: n.w, h: n.h }));
  layoutGroups.forEach((g) => includeRect({ x: g.x, y: g.y, w: g.w, h: g.h }));
  layoutEdges.forEach((e) => {
    e.points.forEach((p) => {
      minX = Math.min(minX, p.x - 10);
      minY = Math.min(minY, p.y - 10);
      maxX = Math.max(maxX, p.x + 10);
      maxY = Math.max(maxY, p.y + 10);
    });
    if (e.labelRect.w > 0) includeRect(e.labelRect);
  });

  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 900;
    maxY = 600;
  }

  return {
    nodes: layoutNodes,
    groups: layoutGroups,
    edges: layoutEdges,
    bounds: {
      minX: Math.floor(minX - 24),
      minY: Math.floor(minY - 24),
      maxX: Math.ceil(maxX + 24),
      maxY: Math.ceil(maxY + 24),
    },
  };
}

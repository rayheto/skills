import dagre from '@dagrejs/dagre';
import type { Edge } from '@xyflow/react';
import type { FeatureFlowNode } from '../components/FeatureNode';

const NODE_WIDTH = 362;
const NODE_HEIGHT = 385;

export function autoLayout(nodes: FeatureFlowNode[], edges: Edge[]): FeatureFlowNode[] {
  const graph = new dagre.graphlib.Graph().setDefaultEdgeLabel(() => ({}));
  graph.setGraph({ rankdir: 'LR', nodesep: 65, ranksep: 110, marginx: 40, marginy: 40 });

  nodes.forEach((node) => {
    graph.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  });
  edges.forEach((edge) => {
    graph.setEdge(edge.source, edge.target);
  });

  dagre.layout(graph);

  return nodes.map((node) => {
    const pos = graph.node(node.id);
    return {
      ...node,
      position: {
        x: Math.round(pos.x - NODE_WIDTH / 2),
        y: Math.round(pos.y - NODE_HEIGHT / 2),
      },
    };
  });
}

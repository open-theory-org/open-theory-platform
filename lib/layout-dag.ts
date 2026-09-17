import { Node, Edge } from '@xyflow/react';
import { THEOREM_NODES } from './graph-data';
import { TheoremNode } from './types';

export function getInitialGraphElements(): {
  nodes: Node<{ theorem: TheoremNode }>[];
  edges: Edge[];
} {
  // Topological Layer Map
  const layers: Record<string, number> = {
    'def-two-layer-net': 0,
    'def-mup-scaling': 0,

    'lem-lipschitz-gelu': 1,
    'lem-rademacher-bound': 1,
    'lem-gaussian-operator-norm': 1,

    'thm-linear-mode-connectivity': 2,
    'lem-spectral-bias-mup': 2,
    'lem-representation-contraction': 2,
    'lem-ntk-stationarity': 2,
    'lem-hessian-spectral-concentration': 2,

    'thm-ntk-ridge-equivalence': 3,
    'thm-mup-alignment-bound': 3,

    'conj-grand-feature-learning': 4,
  };

  // Group nodes by layer
  const grouped: Record<number, TheoremNode[]> = {};
  THEOREM_NODES.forEach((thm) => {
    const layer = layers[thm.id] ?? 0;
    if (!grouped[layer]) grouped[layer] = [];
    grouped[layer].push(thm);
  });

  const nodes: Node<{ theorem: TheoremNode }>[] = [];
  const edges: Edge[] = [];

  const NODE_WIDTH = 300;
  const NODE_HEIGHT = 150;
  const HORIZONTAL_GAP = 60;
  const VERTICAL_GAP = 110;

  // Layout from bottom (layer 0) to top (layer 4) or top to bottom.
  // Standard math blueprint graphs place definitions at top (y=0) and grand theorems downwards.
  Object.entries(grouped).forEach(([layerStr, layerNodes]) => {
    const layer = parseInt(layerStr, 10);
    const totalWidth = layerNodes.length * NODE_WIDTH + (layerNodes.length - 1) * HORIZONTAL_GAP;
    const startX = -totalWidth / 2;

    layerNodes.forEach((nodeData, index) => {
      const x = startX + index * (NODE_WIDTH + HORIZONTAL_GAP);
      const y = layer * (NODE_HEIGHT + VERTICAL_GAP);

      nodes.push({
        id: nodeData.id,
        type: 'mathNode',
        position: { x, y },
        data: { theorem: nodeData },
      });

      // Construct edges from dependencies
      nodeData.dependencies.forEach((parentId) => {
        edges.push({
          id: `edge-${parentId}->${nodeData.id}`,
          source: parentId,
          target: nodeData.id,
          animated: nodeData.status === 'has_sorry' || nodeData.status === 'conjecture',
          style: {
            stroke: nodeData.status === 'kernel_verified' ? '#10b981' : '#a1a1aa',
            strokeWidth: 1.5,
          },
        });
      });
    });
  });

  return { nodes, edges };
}

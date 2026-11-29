import { allResults } from './registry';
import type { Result } from './schema';

export type EdgeType = 'depends' | 'generalizes' | 'contradicts';

export interface DagEdge {
  /** Upstream: the prerequisite, the special case, or the refuted claim. */
  from: string;
  /** Downstream: the result that uses, extends or refutes it. */
  to: string;
  type: EdgeType;
}

/** Result-to-result edges of the knowledge graph. */
export function resultEdges(rs: Result[] = allResults()): DagEdge[] {
  const ids = new Set(rs.map((r) => r.id));
  const edges: DagEdge[] = [];
  rs.forEach((r) => {
    r.dependsOn?.forEach((d) => ids.has(d) && edges.push({ from: d, to: r.id, type: 'depends' }));
    r.generalizes?.forEach((g) => ids.has(g) && edges.push({ from: g, to: r.id, type: 'generalizes' }));
    r.contradicts?.forEach((c) => ids.has(c) && edges.push({ from: c, to: r.id, type: 'contradicts' }));
  });
  return edges;
}

import type { ArchEdge, ArchNode, Architecture } from '@/config/content';

/* ============================================================================
   GRAPH — what a hover lights up.

   A node traces everything that feeds it and everything it feeds, walked
   along the forward edges only: a feedback edge closes a loop, and walking
   through it would light the whole system every time. Feedback edges that
   touch the node itself still light, so a loop's two ends both show.

   Two tiers, so the eye finds the node's own wiring first:
   near = the node's direct neighbours and the edges touching it,
   far  = the rest of the chain upstream and downstream.
   ========================================================================= */

export type Focus = { kind: 'node'; id: string } | { kind: 'edge'; key: string };

export type Tier = 'self' | 'near' | 'far';

export type Trace = {
  nodes: Record<string, Tier>;
  edges: Record<string, Exclude<Tier, 'self'>>;
};

export const edgeKey = (edge: Pick<ArchEdge, 'from' | 'to'>) => `${edge.from}-${edge.to}`;

export function sameFocus(a: Focus | null, b: Focus | null) {
  if (!a || !b) return a === b;
  if (a.kind === 'node' && b.kind === 'node') return a.id === b.id;
  if (a.kind === 'edge' && b.kind === 'edge') return a.key === b.key;
  return false;
}

export function trace(arch: Architecture, focus: Focus | null): Trace | null {
  if (!focus) return null;
  const nodes: Trace['nodes'] = {};
  const edges: Trace['edges'] = {};

  if (focus.kind === 'edge') {
    const edge = arch.edges.find((e) => edgeKey(e) === focus.key);
    if (!edge) return null;
    edges[focus.key] = 'near';
    nodes[edge.from] = 'near';
    nodes[edge.to] = 'near';
    return { nodes, edges };
  }

  const forward = arch.edges.filter((e) => !e.feedback);

  // Downstream, then upstream, breadth first.
  const walk = (dir: 'down' | 'up') => {
    const seen = new Set([focus.id]);
    let frontier = [focus.id];
    let depth = 0;
    while (frontier.length) {
      const next: string[] = [];
      frontier.forEach((id) => {
        forward.forEach((e) => {
          const [here, there] = dir === 'down' ? [e.from, e.to] : [e.to, e.from];
          if (here !== id) return;
          const tier = depth === 0 ? 'near' : 'far';
          const key = edgeKey(e);
          if (edges[key] !== 'near') edges[key] = tier;
          if (!seen.has(there)) {
            seen.add(there);
            if (!nodes[there] || nodes[there] === 'far') nodes[there] = tier;
            next.push(there);
          }
        });
      });
      frontier = next;
      depth++;
    }
  };
  walk('down');
  walk('up');

  arch.edges
    .filter((e) => e.feedback && (e.from === focus.id || e.to === focus.id))
    .forEach((e) => {
      edges[edgeKey(e)] = 'near';
      const other = e.from === focus.id ? e.to : e.from;
      nodes[other] = 'near';
    });

  nodes[focus.id] = 'self';
  return { nodes, edges };
}

export type Link = { node: ArchNode; label?: string; feedback: boolean };

/** The node's direct inputs and outputs, for the inspector. */
export function neighbours(arch: Architecture, id: string) {
  const byId = new Map(arch.nodes.map((n) => [n.id, n]));
  const inputs: Link[] = [];
  const outputs: Link[] = [];
  arch.edges.forEach((e) => {
    if (e.to === id) {
      const node = byId.get(e.from);
      if (node) inputs.push({ node, label: e.label, feedback: !!e.feedback });
    }
    if (e.from === id) {
      const node = byId.get(e.to);
      if (node) outputs.push({ node, label: e.label, feedback: !!e.feedback });
    }
  });
  return { inputs, outputs };
}

/** Adds up a processor profile from Chrome, by function. */

interface Profile {
  nodes: { id: number; callFrame: { functionName: string; url: string; lineNumber: number }; children?: number[] }[];
  samples?: number[];
  timeDeltas?: number[];
}

export interface FunctionTime {
  name: string;
  /** Milliseconds per frame, without what it calls and with it. */
  own: number;
  total: number;
}

const SHOWN = 45;

function nameOf({ functionName, url, lineNumber }: Profile['nodes'][number]['callFrame']): string {
  const file = url.replace(/\?.*$/, '').split('/').slice(-2).join('/');
  return `${functionName || '(unnamed)'}${file ? ` ${file}:${String(lineNumber + 1)}` : ''}`;
}

export function readProfile({ nodes, samples = [], timeDeltas = [] }: Profile, frames: number): FunctionTime[] {
  const own = new Map<number, number>();
  samples.forEach((id, i) => own.set(id, (own.get(id) ?? 0) + (timeDeltas[i] ?? 0) / 1000));
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const sums = new Map<string, { own: number; total: number }>();
  /** `above` has the functions that are already running, so that recursion counts once. */
  const visit = (id: number, above: ReadonlySet<string>): number => {
    const node = byId.get(id);
    if (!node) return 0;
    const name = nameOf(node.callFrame);
    const inside = above.has(name) ? above : new Set([...above, name]);
    let total = own.get(id) ?? 0;
    const sum = sums.get(name) ?? { own: 0, total: 0 };
    sums.set(name, sum);
    sum.own += total;
    for (const child of node.children ?? []) total += visit(child, inside);
    if (!above.has(name)) sum.total += total;
    return total;
  };
  const root = nodes[0];
  if (root) visit(root.id, new Set());
  const per = (ms: number): number => Math.round((ms / Math.max(1, frames)) * 100) / 100;
  const all = [...sums].map(([name, sum]) => ({ name, own: per(sum.own), total: per(sum.total) }));
  const most = (key: 'own' | 'total'): FunctionTime[] => all.toSorted((a, b) => b[key] - a[key]).slice(0, SHOWN);
  return [...new Set([...most('own'), ...most('total')])];
}

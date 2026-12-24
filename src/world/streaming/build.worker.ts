import type { Kit } from '../buildings/kit.ts';
import { build, buffersOf, prepare, type Tools } from './build.ts';
import { solidBuffers, solidGroups } from './shapes.ts';
import type { Answer, Order } from './workers.ts';

// The page's types are in force here too, and its `postMessage` differs from a worker's.
const page = self as unknown as { onmessage: (event: MessageEvent<Order>) => void; postMessage(answer: Answer, transfer?: Transferable[]): void };

let kit: Kit | undefined;

page.onmessage = ({ data }) => {
  if ('tools' in data) {
    prepare(data.tools satisfies Tools);
    ({ kit } = data.tools);
    return;
  }
  try {
    if ('plots' in data) {
      const solids = solidGroups(data.plots);
      page.postMessage({ solids }, solidBuffers(solids));
      return;
    }
    if (!kit) throw new Error('The worker has no building parts');
    const result = build(data.request, kit);
    page.postMessage({ result }, buffersOf(result));
  } catch (error) {
    page.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};

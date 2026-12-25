import { buffersOf, type District, gatherDistrict, type Order } from './gather.ts';

export type Answer = { district: District } | { error: string };

// The page's types are in force here too, and its `postMessage` differs from a worker's.
const page = self as unknown as { onmessage: (event: MessageEvent<Order>) => void; postMessage(answer: Answer, transfer?: Transferable[]): void };

page.onmessage = ({ data }) => {
  gatherDistrict(data).then(
    (district) => { page.postMessage({ district }, buffersOf(district)); },
    (error: unknown) => { page.postMessage({ error: error instanceof Error ? error.message : String(error) }); },
  );
};

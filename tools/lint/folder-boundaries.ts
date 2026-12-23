import path from 'node:path';
import type { Rule } from 'eslint';

const SRC = path.resolve(import.meta.dirname, '../../src');

/** The folder directly under `src/` that holds a file. Undefined for `src/main.ts` or outside `src/`. */
function folderOf(file: string): string | undefined {
  const [folder, ...rest] = path.relative(SRC, file).split(path.sep);
  return folder === '..' || rest.length === 0 ? undefined : folder;
}

/**
 * Keeps the folders under `src/` independent of each other:
 * - a feature folder may import from itself and from `engine`;
 * - `engine` may import only from itself;
 * - `src/main.ts` and `src/dev/` put the game together, so they may import anything.
 */
export const folderBoundaries: Rule.RuleModule = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      crossed:
        'src/{{from}} must not import from src/{{to}}. Use src/engine/contracts.ts or src/engine/events.ts. See AGENTS.md.',
    },
  },
  create(context) {
    const from = folderOf(context.filename);
    if (from === undefined || from === 'dev') return {};

    const check = (node: Rule.Node, source: unknown): void => {
      if (typeof source !== 'string' || !source.startsWith('.')) return;
      const to = folderOf(path.resolve(path.dirname(context.filename), source));
      if (to === undefined || to === from || to === 'engine') return;
      context.report({ node, messageId: 'crossed', data: { from, to } });
    };

    return {
      // Covers `import`, `export … from`, `import()` and the type `import('…')`.
      ':matches(ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration, ImportExpression, TSImportType) > Literal.source'(
        node: Rule.Node & { value: unknown },
      ) {
        check(node, node.value);
      },
    };
  },
};

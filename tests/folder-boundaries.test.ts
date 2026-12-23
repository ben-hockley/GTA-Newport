import path from 'node:path';
import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, test } from 'vitest';
import { folderBoundaries } from '../tools/lint/folder-boundaries.ts';

RuleTester.describe = describe;
RuleTester.it = test;

const file = (name: string): string => path.resolve(import.meta.dirname, '../src', name);
const crossed = (from: string, to: string) => [{ messageId: 'crossed', data: { from, to } }];

new RuleTester({ languageOptions: { parser: tseslint.parser } }).run(
  'folder-boundaries',
  folderBoundaries,
  {
    valid: [
      { filename: file('ai/crowd/a.ts'), code: "import type { World } from '../../engine/contracts.ts';" },
      { filename: file('ai/crowd/a.ts'), code: "import { EventBus } from '../../engine/events.ts';" },
      { filename: file('ai/crowd/a.ts'), code: "import { see } from '../perception/see.ts';" },
      { filename: file('ai/crowd/a.ts'), code: "import { Vector3 } from 'three/webgpu';" },
      // A subfolder that shares its name with a feature folder.
      { filename: file('ai/crowd/a.ts'), code: "import { bark } from '../audio/bark.ts';" },
      { filename: file('main.ts'), code: "import './vehicles/a.ts';" },
      { filename: file('dev/track/a.ts'), code: "import '../../vehicles/a.ts';" },
    ],
    invalid: [
      { filename: file('ai/a.ts'), code: "import { Car } from '../vehicles/car.ts';", errors: crossed('ai', 'vehicles') },
      { filename: file('ai/police/a.ts'), code: "import type { Car } from '../../vehicles/car.ts';", errors: crossed('ai', 'vehicles') },
      { filename: file('ui/a.ts'), code: "export { map } from '../world/map.ts';", errors: crossed('ui', 'world') },
      { filename: file('ui/a.ts'), code: "export * from '../world/map.ts';", errors: crossed('ui', 'world') },
      { filename: file('ui/a.ts'), code: "void import('../world/map.ts');", errors: crossed('ui', 'world') },
      { filename: file('ui/a.ts'), code: "type Map = import('../world/map.ts').Map;", errors: crossed('ui', 'world') },
      { filename: file('ui/a.ts'), code: "import '..//engine/../world/map.ts';", errors: crossed('ui', 'world') },
      { filename: file('ui/a.ts'), code: "import '../dev/overlay.ts';", errors: crossed('ui', 'dev') },
      { filename: file('engine/a.ts'), code: "import '../render/sky.ts';", errors: crossed('engine', 'render') },
    ],
  },
);

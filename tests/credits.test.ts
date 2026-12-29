import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const read = (name: string): string => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

test('the README credits everyone in the asset manifest', () => {
  const { assets } = JSON.parse(read('assets/manifest.json')) as { assets: { id: string; author: string; licence: string }[] };
  const [, credits = ''] = read('README.md').split('\n## Credits\n');
  const missing = new Set<string>();
  for (const { author, licence } of assets) {
    if (licence === 'original') continue;
    // Such as "Rob Tuytel, Rico Cilliers" and "Voices from Google's recordings (OpenSLR 83). Spoken by Chatterbox".
    const names = author.replace(/\([^)]*\)/g, '').split(/, |;|\. | and /).map((name) => name.trim())
      .filter((name) => name && name !== 'GTA Newport' && !name.startsWith('assets/'));
    const known = names.filter((name) => credits.includes(name) || /^(Voices from|Spoken by|Welsh by)/.test(name));
    for (const name of names) if (!known.includes(name)) missing.add(name);
  }
  expect([...missing]).toEqual([]);
  for (const word of ['OpenStreetMap contributors', 'OpenSLR 83', 'Chatterbox', 'bu_tts', 'CC BY-SA 4.0', 'CC BY 4.0', 'CREDITS.md']) expect(credits).toContain(word);
});

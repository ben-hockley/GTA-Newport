import { expect, test } from 'vitest';
import { Notices } from '../../../src/gameplay/activities/notices.ts';
import { Finds } from '../../../src/gameplay/activities/book.ts';

const notice = (title: string) => ({ about: 'Test', title, seconds: 1 });
const after = (notices: Notices, seconds: number): string | undefined => {
  for (let i = 0; i < seconds * 10; i++) notices.step(0.1);
  return notices.now?.title;
};

test('one notice follows the other', () => {
  const notices = new Notices();
  notices.say(notice('one'));
  notices.say(notice('two'));
  expect(after(notices, 0.5)).toBe('one');
  expect(after(notices, 1.3)).toBe('two');
  expect(after(notices, 2)).toBeUndefined();
});

test('a notice can take the place of another, and all can go', () => {
  const notices = new Notices();
  notices.say(notice('one'));
  notices.say(notice('two'));
  after(notices, 0.3);
  notices.replace(notice('three'));
  expect(after(notices, 0.1)).toBe('three');
  notices.clear();
  expect(after(notices, 1)).toBeUndefined();
});

test('finds are saved, and only those that exist come back', () => {
  const finds = new Finds(['a', 'b', 'c']);
  expect([finds.add('b'), finds.add('b')]).toEqual([true, false]);
  const copy = new Finds(['a', 'b', 'c']);
  copy.restore([...finds.saved, 'x', 4, null]);
  expect([copy.found, copy.has('b'), copy.has('a')]).toEqual([1, true, false]);
  copy.restore({ b: true });
  expect(copy.found).toBe(0);
});

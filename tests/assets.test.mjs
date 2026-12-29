// The site is built from what is in git: a file that only exists on this computer would be missing online.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';

test('git ignores no file that the site serves', () => {
  const ignored = execFileSync('git', ['ls-files', '--others', '--ignored', '--exclude-standard', 'public'], { encoding: 'utf8' });
  assert.equal(ignored.trim(), '', `ignored by git, so missing online:\n${ignored}`);
});

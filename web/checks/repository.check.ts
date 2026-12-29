import assert from 'node:assert/strict'
import test from 'node:test'
import { repositoryName, sourceForFilm } from '../src/repository.ts'
test('repository links can have GitHub query strings and README anchors', () => {
  for (const input of [
    'owner/app',
    'https://github.com/owner/app#readme',
    'https://github.com/owner/app/?tab=readme-ov-file',
    'https://github.com/owner/app.git',
  ]) {
    assert.equal(repositoryName(input), 'owner/app')
  }
  for (const input of [
    'https://other.example.com/owner/app',
    'https://github.com/owner/app/issues',
    'user/..',
    'file:///owner/app',
    'https://example.org:5000/owner/app',
  ]) {
    assert.equal(repositoryName(input), '')
  }
})

test('metadata painted directly in the film drops contacts and preserves ordinary product labels', () => {
  const source = {
    fullName: 'owner/app', description: '', language: 'TypeScript', stars: 1,
    topics: ['email', '415-555-0199', 'address-book'], readme: '', revision: 'abcdef1',
    files: ['src/Phone.tsx', '555-0186.txt', 'src/sam@example.org/card.ts', 'src/2026-04-15.ts'],
    ui: { title: 'Contact us at 212.555.0199', actions: ['Add contact', 'Call 2025550186'] },
  }
  const filtered = sourceForFilm(source)
  assert.deepEqual(filtered.files, ['src/Phone.tsx', 'src/2026-04-15.ts'])
  assert.deepEqual(filtered.topics, ['email', 'address-book'])
  assert.equal(filtered.ui?.title, undefined)
  assert.deepEqual(filtered.ui?.actions, ['Add contact'])
  assert.equal(source.files.length, 4)
  assert.equal(sourceForFilm({ ...source, fullName: '212-555-0100/app' }).fullName, 'The project')
})

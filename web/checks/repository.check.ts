import assert from 'node:assert/strict'
import test from 'node:test'
import { repositoryName } from '../src/repository.ts'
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

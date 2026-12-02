import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDevMode } from '../js/lib.js';

test('isDevMode : serveur local ou ?debug seulement', () => {
  assert.equal(isDevMode('localhost', ''), true);
  assert.equal(isDevMode('127.0.0.1', ''), true);
  assert.equal(isDevMode('[::1]', ''), true);
  assert.equal(isDevMode('cave.localhost', ''), true);
  assert.equal(isDevMode('rebeccajaubert.github.io', ''), false);
  assert.equal(isDevMode('rebeccajaubert.github.io', '?debug'), true);
  assert.equal(isDevMode('rebeccajaubert.github.io', '?maj=123'), false);
  assert.equal(isDevMode('rebeccajaubert.github.io', '?nodebug=1'), false);
  assert.equal(isDevMode('192.168.1.20', ''), false);
});

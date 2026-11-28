import assert from 'node:assert/strict';
import { test } from 'node:test';
import { initialLocale } from '../web/locale.js';

test('uses the first supported browser language and matches regional variants', () => {
  assert.equal(initialLocale(['de-DE', 'pl-PL', 'en-US'], null), 'pl');
  assert.equal(initialLocale(['en-GB', 'pl'], null), 'en');
});

test('falls back to English and ignores invalid stored preferences', () => {
  assert.equal(initialLocale(['fr-FR'], null), 'en');
  assert.equal(initialLocale([], null), 'en');
  assert.equal(initialLocale(['pl-PL'], 'fr'), 'pl');
});

test('an explicit saved preference overrides browser languages', () => {
  assert.equal(initialLocale(['pl-PL'], 'en'), 'en');
  assert.equal(initialLocale(['en-US'], 'pl'), 'pl');
});

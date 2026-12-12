import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAT_THEME_LIST,
  getChatThemeConfig,
  isValidChatTheme,
  isValidThemeMode,
} from './themeUtils';

test('isValidThemeMode accepts only light and dark', () => {
  assert.equal(isValidThemeMode('light'), true);
  assert.equal(isValidThemeMode('dark'), true);
  assert.equal(isValidThemeMode('system'), false);
  assert.equal(isValidThemeMode(null), false);
});

test('isValidChatTheme validates supported chat theme ids', () => {
  assert.equal(isValidChatTheme('frost'), true);
  assert.equal(isValidChatTheme('sky'), true);
  assert.equal(isValidChatTheme('emerald'), true);
  assert.equal(isValidChatTheme('amber'), true);
  assert.equal(isValidChatTheme('violet'), true);
  assert.equal(isValidChatTheme('unknown'), false);
});

test('getChatThemeConfig falls back cleanly to frost', () => {
  assert.equal(getChatThemeConfig('emerald').name, 'Emerald Slate');
  assert.equal(getChatThemeConfig('invalid-id').id, 'frost');
  assert.equal(CHAT_THEME_LIST.length, 5);
});

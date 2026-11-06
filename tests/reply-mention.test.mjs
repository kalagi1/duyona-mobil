import test from 'node:test';
import assert from 'node:assert/strict';
import { withReplyMention } from '../app/src/lib/replyMention.js';

test('repeated reply taps leave one mention, including before the target state updates', () => {
  let draft = '';
  for (let i = 0; i < 5; i++) draft = withReplyMention(draft, '@deniz ');
  assert.equal(draft, '@deniz ');
  assert.equal(withReplyMention('@deniz', '@deniz ', '@deniz '), '@deniz');
});

test('repeated taps preserve the complete message, whitespace and other mentions', () => {
  for (const draft of ['@deniz Merhaba @ayse', '@deniz  Yazdığım mesaj\nİkinci satır  ', '@deniz\nMesaj']) {
    assert.equal(withReplyMention(draft, '@deniz ', '@deniz '), draft);
    assert.equal(withReplyMention(draft, '@deniz '), draft); // Cancel, then reply again.
  }
});

test('switching reply targets replaces only the previous leading mention', () => {
  assert.equal(withReplyMention('@deniz Merhaba @deniz', '@ayse ', '@deniz '), '@ayse Merhaba @deniz');
  assert.equal(withReplyMention('@deniz', '@ayse ', '@deniz '), '@ayse ');
  assert.equal(withReplyMention('@deniz ', '@ayse ', '@deniz '), '@ayse ');
});

test('first reply preserves existing message text and checks complete username boundaries', () => {
  assert.equal(withReplyMention('  Mesaj\n', '@deniz '), '@deniz   Mesaj\n');
  assert.equal(withReplyMention('@denizhan Merhaba', '@deniz '), '@deniz @denizhan Merhaba');
  assert.equal(withReplyMention('@denizhan Merhaba', '@ayse ', '@deniz '), '@ayse @denizhan Merhaba');
  assert.equal(withReplyMention('Mesaj @deniz', '@deniz '), '@deniz Mesaj @deniz');
  assert.equal(withReplyMention('Mesaj', ''), 'Mesaj');
});

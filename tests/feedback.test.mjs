import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../app/src/lib/feedback/store.js', import.meta.url), 'utf8');
const { createFeedbackStore } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
function setup() {
  const scheduled = [];
  const store = createFeedbackStore(fn => scheduled.push(fn));
  return { store, flush: () => { while (scheduled.length) scheduled.shift()(); } };
}

test('short messages are non-blocking, while long messages and callback acknowledgements remain sheets', () => {
  for (const [buttons, message, expected] of [
    [undefined, 'Gönderi silindi.', 'toast'],
    [[{ text: 'Tamam' }], 'Kaydedildi.', 'toast'],
    [[{ text: 'Tamam', onPress() {} }], 'Sonraki ekrana geç', 'sheet'],
    [undefined, 'x'.repeat(241), 'sheet'],
    [[{ text: 'Sil', style: 'destructive' }], 'Silinsin mi?', 'sheet'],
  ]) {
    const { store } = setup();
    store.alert('Bilgi', message, buttons);
    assert.equal(store.getSnapshot().current.kind, expected);
  }
});

test('backdrop never confirms deletion and cancellation runs exactly once', () => {
  const { store, flush } = setup();
  let deleted = 0, cancelled = 0, dismissed = 0;
  const id = store.alert('Sil?', '', [{ text: 'Vazgeç', style: 'cancel', onPress: () => cancelled++ }, { text: 'Sil', style: 'destructive', onPress: () => deleted++ }], { onDismiss: () => dismissed++ });
  store.dismiss(id); store.dismiss(id); flush();
  assert.equal(deleted, 0); assert.equal(cancelled, 1); assert.equal(dismissed, 1);
});

test('noncancelable actions and acknowledgement-only callbacks wait for an explicit button', () => {
  for (const options of [{ cancelable: false }, {}]) {
    const { store, flush } = setup();
    let calls = 0;
    const id = store.alert('Devam', '', [{ text: 'Tamam', onPress: () => calls++ }], options);
    store.dismiss(id); flush();
    assert.equal(calls, 0); assert.equal(store.getSnapshot().current.id, id);
    store.finish(id, store.getSnapshot().current.buttons[0]);
    store.finish(id, { onPress: () => calls++ }); flush();
    assert.equal(calls, 1);
  }
});

test('a confirmation completes before its callback result notification is presented', () => {
  const { store, flush } = setup();
  const id = store.alert('Sil?', '', [{ text: 'Sil', onPress: () => store.alert('Tamam', 'Gönderi silindi.') }]);
  store.finish(id, store.getSnapshot().current.buttons[0]);
  assert.equal(store.getSnapshot().current, null);
  flush();
  assert.equal(store.getSnapshot().current.message, 'Gönderi silindi.');
  assert.equal(store.getSnapshot().current.kind, 'toast');
});

test('nested modal hosts take priority and closing them restores the same notification to its parent', () => {
  const { store } = setup();
  const closeFirst = store.registerHost('first', 1);
  store.registerHost('root', 0);
  const closeNested = store.registerHost('nested', 2);
  const id = store.alert('Tamam', 'Kaydedildi');
  assert.equal(store.getSnapshot().host, 'nested');
  closeNested(); assert.equal(store.getSnapshot().host, 'first');
  closeFirst(); assert.equal(store.getSnapshot().host, 'root');
  assert.equal(store.getSnapshot().current.id, id);
});

test('queued declarative alerts can be withdrawn on unmount without running stale callbacks', () => {
  const { store, flush } = setup();
  let closed = 0;
  const first = store.alert('Bir', 'Mesaj');
  const second = store.notify('İki', 'Mesaj', () => closed++);
  store.remove(second); store.dismiss(first); flush();
  assert.equal(closed, 0); assert.equal(store.getSnapshot().current, null);
});

test('a failing action releases the queue and surfaces an error instead of leaving an open modal', () => {
  const { store, flush } = setup();
  const id = store.alert('İşlem', '', [{ text: 'Tamam', onPress: () => { throw Error('failed'); } }]);
  store.finish(id, store.getSnapshot().current.buttons[0]); flush();
  assert.equal(store.getSnapshot().current.title, 'İşlem tamamlanamadı');
});

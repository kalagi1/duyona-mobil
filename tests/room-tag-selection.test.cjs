const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');

const load = (file) => {
  const { code } = babel.transformSync(fs.readFileSync(file, 'utf8'), {
    babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'],
  });
  const module = { exports: {} };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(require, module, module.exports);
  return module.exports;
};
const {
  ROOM_TAG_GROUPS, isSameTagSelection, resolveEditedRoomTags, resolveRoomCategoryId, resolveRoomTags, selectionFromTagTitles, toggleRoomTag,
} = load('app/src/lib/roomTagSelection.js');

const categories = [
  { id: 9, title: 'Konu Kategorileri' },
  { id: 4, title: 'Duygu Kategorileri' },
  { id: 6, title: 'Ruh Hali Etiketleri' },
];
const categoryIds = { emotion: 4, topic: 9, mood: 6 };
const roomTags = ROOM_TAG_GROUPS.flatMap((group) =>
  group.items.map((title, index) => ({ id: categoryIds[group.key] * 100 + index, title, category_id: categoryIds[group.key] })));
const pick = (...choices) => choices.reduce((selection, [group, label]) => toggleRoomTag(selection, group, label), {});

test('choosing in one tag group keeps the choices made in the other groups', () => {
  const selection = pick(['emotion', 'Depresyon'], ['topic', 'Aile'], ['mood', 'Dinlemek istiyorum']);
  assert.deepEqual(resolveRoomTags(selection, categories, roomTags), [
    { id: 401, title: 'Depresyon' }, { id: 901, title: 'Aile' }, { id: 600, title: 'Dinlemek istiyorum' },
  ]);
  const withoutTopic = toggleRoomTag(selection, 'topic', 'Aile');
  assert.deepEqual(resolveRoomTags(withoutTopic, categories, roomTags).map((tag) => tag.title), ['Depresyon', 'Dinlemek istiyorum']);
});

test('the first tags cover every chosen group because room cards show only a few', () => {
  const selection = pick(['emotion', 'Yalnızlık'], ['emotion', 'Depresyon'], ['emotion', 'Kaygı & Panik'], ['mood', 'Sadece buradayım'], ['topic', 'Travma']);
  assert.deepEqual(resolveRoomTags(selection, categories, roomTags).map((tag) => tag.title),
    ['Kaygı & Panik', 'Travma', 'Sadece buradayım', 'Depresyon', 'Yalnızlık']);
});

test('the room category follows the first chosen group and falls back to the first group', () => {
  assert.equal(resolveRoomCategoryId({}, categories), 4);
  assert.equal(resolveRoomCategoryId(pick(['mood', 'Sadece buradayım'], ['topic', 'Aile']), categories), 9);
  assert.equal(resolveRoomCategoryId(toggleRoomTag(pick(['topic', 'Aile']), 'topic', 'Aile'), categories), 4);
  assert.equal(resolveRoomCategoryId(pick(['topic', 'Aile']), []), null);
});

test('an exact tag title wins over a longer one and a missing tag has no id', () => {
  const extra = [{ id: 1, title: 'Aile içi iletişim', category_id: 9 }, ...roomTags];
  assert.equal(resolveRoomTags(pick(['topic', 'Aile']), categories, extra)[0].id, 901);
  assert.deepEqual(resolveRoomTags(pick(['topic', 'Aile']), categories, []), [{ id: null, title: 'Aile' }]);
});

test('the tags of a planned room come back as the edit selection', () => {
  const selection = selectionFromTagTitles(['Dinlemek istiyorum', 'Kaygı & Panik', 'Aile']);
  assert.deepEqual(selection, { emotion: ['Kaygı & Panik'], topic: ['Aile'], mood: ['Dinlemek istiyorum'] });
  assert.equal(isSameTagSelection(selection, pick(['mood', 'Dinlemek istiyorum'], ['topic', 'Aile'], ['emotion', 'Kaygı & Panik'])), true);
  assert.equal(isSameTagSelection(selection, toggleRoomTag(selection, 'topic', 'Travma')), false);
  assert.equal(isSameTagSelection(selectionFromTagTitles(undefined), {}), true);
});

test('editing tags keeps the room category while its own group still has a tag', () => {
  const room = { category_id: 9, tags: ['Aile'] };
  const both = pick(['topic', 'Aile'], ['emotion', 'Depresyon']);
  assert.deepEqual(resolveEditedRoomTags(room, both, categories, roomTags), { tags: [401, 901] });
  assert.deepEqual(resolveEditedRoomTags(room, toggleRoomTag(both, 'topic', 'Aile'), categories, roomTags), { tags: [401], category_id: 4 });
  assert.deepEqual(resolveEditedRoomTags(room, {}, categories, roomTags), { tags: [] });
});

test('editing keeps tags that have no option on the screen and refuses to save an incomplete list', () => {
  const room = { category_id: 4, tags: ['Yalnızlık', 'Sınav dönemi', 'Listede olmayan'] };
  const selection = toggleRoomTag(selectionFromTagTitles(room.tags), 'emotion', 'Depresyon');
  const withExtra = [...roomTags, { id: 77, title: 'Sınav dönemi', category_id: 9 }];
  assert.deepEqual(resolveEditedRoomTags(room, selection, categories, withExtra), { tags: [401, 402, 77, 'Listede olmayan'] });
  assert.equal(resolveEditedRoomTags(room, selection, categories, []), null);
  assert.equal(resolveEditedRoomTags(room, selection, [], roomTags), null);
});

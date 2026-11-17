const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

test('the comment menu offers deletion to the post or comment owner and preserves other actions', () => {
  const source = ts.createSourceFile('CommentsSheet.jsx',
    fs.readFileSync('app/components/comments/CommentsSheet.jsx', 'utf8'),
    ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  let handler;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'handleOpenActions') {
      handler = node.initializer.getText(source);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(handler);
  const deletions = [];
  let actions;
  const open = vm.runInNewContext(handler, {
    useCallback: callback => callback,
    commentMenuActions: { deleteComment: { mutate: input => deletions.push(input.commentId) } },
    setActionSheet: sheet => { actions = sheet.actions; },
    inline: true,
    onClose() {},
    openFeedbackAlert() {},
  });
  open({ id: 42, can_delete: true }, false);
  assert.equal(Array.from(actions, action => action.key).join(','), 'delete,report,block');
  actions[0].onPress();
  assert.deepEqual(deletions, [42]);
  open({ id: 42, can_delete: false }, false);
  assert.equal(Array.from(actions, action => action.key).join(','), 'report,block');
  open({ id: 42 }, true);
  assert.equal(Array.from(actions, action => action.key).join(','), 'edit,delete');
});

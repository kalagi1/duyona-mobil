const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const source = ts.createSourceFile('CommentsSheet.jsx',
  fs.readFileSync('app/components/comments/CommentsSheet.jsx', 'utf8'),
  ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
let gestureSetup;
function visit(node) {
  if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name)
    && node.name.elements.some(element => element.name.getText(source) === 'headerGesture')) {
    gestureSetup = node.initializer.getText(source);
  }
  ts.forEachChild(node, visit);
}
visit(source);

function setup(resizable = false) {
  const events = [];
  const scrollOffsetRef = { current: 0 };
  const handlers = vm.runInNewContext(gestureSetup, {
    useMemo: create => create(),
    PanResponder: { create: config => config },
    Animated: { timing: (_, { toValue }) => ({ start: () => events.push(['reset', toValue]) }) },
    Keyboard: { dismiss: () => events.push(['keyboard']) },
    dragOffset: { stopAnimation() {}, setValue: value => events.push(['drag', value]) },
    listDragStartedAtTop: { current: false },
    scrollOffsetRef,
    onClose: () => events.push(['close']),
    setSheetExpanded: expanded => events.push(['expand', expanded]),
    resizable,
  });
  return { ...handlers, events, scrollOffsetRef };
}

test('a fixed-height comments sheet follows a downward header drag and closes on release', () => {
  const { headerGesture, events } = setup();
  const drag = { dx: 4, dy: 75, vy: 0.1 };
  assert.equal(headerGesture.onMoveShouldSetPanResponderCapture(null, drag), true);
  headerGesture.onPanResponderMove(null, drag);
  headerGesture.onPanResponderRelease(null, drag);
  assert.deepEqual(events, [['drag', 75], ['keyboard'], ['close']]);
});

test('a short or diagonal swipe keeps the sheet open and a quick downward flick closes it', () => {
  const { headerGesture, events } = setup();
  assert.equal(headerGesture.onMoveShouldSetPanResponderCapture(null, { dx: 50, dy: 20 }), false);
  headerGesture.onPanResponderRelease(null, { dx: 0, dy: 25, vy: 0.1 });
  headerGesture.onPanResponderTerminate();
  headerGesture.onPanResponderRelease(null, { dx: 0, dy: 27, vy: 0.7 });
  assert.deepEqual(events, [['reset', 0], ['reset', 0], ['keyboard'], ['close']]);
});

test('comment list only lets go of a downward swipe that began at the top', () => {
  const { listGesture, events, scrollOffsetRef } = setup();
  const drag = { dx: 0, dy: 70, vy: 0.2 };
  scrollOffsetRef.current = 130;
  listGesture.onStartShouldSetPanResponderCapture();
  scrollOffsetRef.current = 0;
  assert.equal(listGesture.onMoveShouldSetPanResponderCapture(null, drag), false);
  listGesture.onStartShouldSetPanResponderCapture();
  assert.equal(listGesture.onMoveShouldSetPanResponderCapture(null, { dx: 0, dy: -70 }), false);
  assert.equal(listGesture.onMoveShouldSetPanResponderCapture(null, drag), true);
  listGesture.onPanResponderRelease(null, drag);
  assert.deepEqual(events, [['keyboard'], ['close']]);
});

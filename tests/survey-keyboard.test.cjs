const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

test('the survey sheet moves with the keyboard and scrolls a covered option into view', () => {
  const file = 'app/components/SurveyBuilder.jsx';
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file,
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS },
  });
  const frames = new Map();
  const scrolls = [];
  const content = {};
  let nextFrame = 0;
  let focusedInput;
  let unmount;
  const native = Object.fromEntries(
    ['View', 'Text', 'ScrollView', 'KeyboardAvoidingView', 'TouchableOpacity'].map(type => [type, type]),
  );
  Object.assign(native, {
    TextInput: Object.assign(() => null, { State: { currentlyFocusedInput: () => focusedInput } }),
    StyleSheet: { create: styles => styles },
    useWindowDimensions: () => ({ height: 844 }),
  });
  const mocks = {
    react: {
      useState: initial => [initial, () => {}],
      useRef: current => ({ current }),
      useMemo: fn => fn(),
      useCallback: fn => fn,
      useEffect: fn => { unmount = fn(); },
    },
    'react-native': native,
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 24, bottom: 20 }) },
    '@expo/vector-icons': { MaterialIcons: 'Icon' },
    '../src/theme/roomAppearance': { ROOM_COLORS: {}, ROOM_SHEET: {} },
    '../src/theme/formInput': { formFieldStyle: value => value },
    '../src/lib/feedback/store': {},
    '../src/services/ablyClient': {},
    './RoomSheetControls': { RoomSheetHeader: 'RoomSheetHeader' },
  };
  const module = { exports: {} };
  vm.runInNewContext(outputText, {
    require: name => Object.hasOwn(mocks, name) ? mocks[name] : require(name),
    module, exports: module.exports,
    requestAnimationFrame: callback => { frames.set(++nextFrame, callback); return nextFrame; },
    cancelAnimationFrame: id => frames.delete(id),
  });

  const sheet = module.exports.default({});
  assert.equal(sheet.type, 'KeyboardAvoidingView');
  assert.equal(sheet.props.behavior, 'padding');
  const surface = sheet.props.children[1].props.children;
  assert.equal(surface.props.style[0].minHeight, undefined);
  const [, scroll, footer] = surface.props.children;
  assert.ok(scroll.props.style.flexShrink);
  assert.equal(footer.props.children.props.children[1].props.children, 'Anketi Yayınla');
  const options = scroll.props.children.find(Array.isArray);
  const lastOption = options[1].props.children[1];

  scroll.props.ref.current = {
    getInnerViewRef: () => content,
    scrollTo: ({ y }) => scrolls.push(y),
  };
  const resize = height => scroll.props.onLayout({ nativeEvent: { layout: { height } } });
  const flush = () => {
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach(callback => callback());
  };
  focusedInput = {
    measureLayout(ancestor, measure) {
      assert.equal(ancestor, content);
      measure(0, 248, 280, 44);
    },
  };
  resize(360);
  lastOption.props.onFocus();
  flush();
  assert.deepEqual(scrolls, []);

  resize(180);
  flush();
  assert.deepEqual(scrolls, [120]);
  scroll.props.onScroll({ nativeEvent: { contentOffset: { y: 120 } } });
  resize(150);
  flush();
  assert.deepEqual(scrolls, [120, 150]);
  lastOption.props.onFocus();
  unmount();
  assert.equal(frames.size, 0);
});

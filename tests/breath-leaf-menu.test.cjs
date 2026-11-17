const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const React = require('react');
const ts = require('typescript');

const file = 'app/components/games/BreathLeaf.tsx';
const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
});

function setup({ granted = false } = {}) {
  const states = [], refs = [], effects = [], timers = [];
  let stateIndex = 0, refIndex = 0, requests = 0, recordings = 0;
  const noop = () => {};
  const animation = { start: noop, stop: noop };
  const easing = { in: noop, out: noop, inOut: noop, bezier: noop };
  const native = {
    View: 'View', Text: 'Text', TouchableOpacity: 'Button', ScrollView: 'ScrollView',
    StyleSheet: { create: styles => styles, absoluteFill: {} },
    Dimensions: { get: () => ({ width: 390, height: 844 }) },
    StatusBar: { setBackgroundColor: noop, setBarStyle: noop },
    Animated: {
      View: 'AnimatedView', Text: 'AnimatedText', timing: () => animation, parallel: () => animation, sequence: () => animation,
      Value: class { setValue() {} interpolate() { return 0; } },
    },
    Easing: easing,
  };
  const mocks = {
    react: {
      ...React,
      useState(initial) {
        const key = stateIndex++;
        if (!(key in states)) states[key] = initial;
        return [states[key], value => { states[key] = typeof value === 'function' ? value(states[key]) : value; }];
      },
      useRef: value => refs[refIndex++] ??= { current: value },
      useCallback: fn => fn,
      useEffect: fn => effects.push(fn),
    },
    'react-native': native,
    'react-native-safe-area-context': { SafeAreaView: 'SafeArea' },
    'expo-linear-gradient': { LinearGradient: 'Gradient' },
    '@expo/vector-icons': { MaterialIcons: 'Icon' },
    'expo-sensors': { Accelerometer: {} },
    'expo-audio': {
      RecordingPresets: { LOW_QUALITY: {} },
      useAudioRecorder: () => ({ prepareToRecordAsync: async () => {}, record: () => { recordings++; } }),
      requestRecordingPermissionsAsync: async () => { requests++; return { granted }; },
      setAudioModeAsync: async () => {},
    },
    '@react-native-async-storage/async-storage': { getItem: async () => null },
    '../TurkishUppercaseText': 'UppercaseText',
    '../AppModal': 'Modal',
    '../../src/lib/audioCompat': {},
  };
  const module = { exports: {} };
  const load = vm.runInNewContext('(function(require,module,exports){' + outputText + '\n})', {
    setTimeout: (_, delay) => timers.push(delay),
    setInterval: () => 1,
  });
  load(name => Object.hasOwn(mocks, name) ? mocks[name] : name.endsWith('.wav') ? name : require(name), module, module.exports);

  function render() {
    stateIndex = 0;
    refIndex = 0;
    effects.length = 0;
    return module.exports.default({ onBack: noop });
  }

  function find(node, predicate) {
    if (Array.isArray(node)) return node.map(child => find(child, predicate)).find(Boolean);
    if (!React.isValidElement(node)) return undefined;
    return predicate(node) ? node : find(node.props.children, predicate);
  }

  render();
  effects.forEach(fn => fn());
  return {
    timers,
    get requests() { return requests; },
    get recordings() { return recordings; },
    startButton: () => find(render(), node => node.props.accessibilityLabel === 'Son Yaprak başla'),
    permissionDialog: () => find(render(), node => node.props.visible && node.props.onClose),
    async start() {
      this.startButton().props.onPress();
      const leaf = find(render(), node => typeof node.props.onFallDone === 'function');
      assert.equal(leaf.props.falling, true);
      assert.equal(this.startButton().props.disabled, true);
      await leaf.props.onFallDone();
    },
    selectPermissionAction(label) {
      const button = find(this.permissionDialog(), node => node.type === 'Button' && node.props.children.props.children === label);
      button.props.onPress();
    },
  };
}

test('the classic Son Yaprak entry starts by dropping the leaf, then records and begins the countdown', async () => {
  const game = setup({ granted: true });
  assert.equal(game.startButton().props.style.backgroundColor, '#22c55e');
  assert.equal(game.requests, 0);
  await game.start();
  assert.equal(game.requests, 1);
  assert.equal(game.recordings, 1);
  assert.equal(game.startButton(), undefined);
  assert.deepEqual(game.timers, [800, 1600, 2400]);
});

test('a denied permission can return to the menu or start touch play from the entry screen', async () => {
  const game = setup();
  await game.start();
  assert.ok(game.permissionDialog());
  assert.equal(game.recordings, 0);
  game.selectPermissionAction('Vazgeç');
  assert.equal(game.permissionDialog(), undefined);
  assert.equal(game.startButton().props.disabled, false);

  await game.start();
  game.selectPermissionAction('İzinsiz Oyna');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(game.requests, 2);
  assert.equal(game.recordings, 0);
  assert.equal(game.startButton(), undefined);
  assert.deepEqual(game.timers, [800, 1600, 2400]);
});

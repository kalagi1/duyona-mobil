const test = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { createRenderer } = require('./helpers/feed-render.cjs');

for (const platform of ['ios', 'android']) {
  test(`the report description scrolls above the ${platform} keyboard when focused`, () => {
    let scrollProps, inputProps, keyboardWrapper;
    const r = createRenderer(390, 'Açık', {
      'expo-router': { useLocalSearchParams: () => ({ type: 'post', id: '42' }), router: {} },
      'react-native': {
        ...require('react-native-web'),
        Platform: { OS: platform },
        KeyboardAvoidingView: props => { keyboardWrapper = props; return props.children; },
        ScrollView: props => { scrollProps = props; return props.children; },
        TextInput: props => { inputProps = props; return null; },
      },
      'react-native-safe-area-context': {
        SafeAreaView: ({ children }) => children,
        useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
      },
      './src/services/contentReports': { submitContentReport: () => assert.fail('The form must not submit while typing') },
    });
    const Report = r.load('app/report.jsx').default;
    renderToStaticMarkup(r.React.createElement(Report));

    assert.equal(scrollProps.automaticallyAdjustKeyboardInsets, platform === 'ios');
    assert.equal(scrollProps.keyboardShouldPersistTaps, 'handled');
    assert.equal(keyboardWrapper.enabled, platform === 'android');
    assert.equal(keyboardWrapper.behavior, 'height');

    let focused = true;
    const input = { isFocused: () => focused };
    const measurements = [];
    const scrolls = [];
    inputProps.ref.current = input;
    scrollProps.ref.current = {
      getNativeScrollRef: () => ({ measureInWindow: callback => measurements.push(callback) }),
      scrollResponderScrollNativeHandleToKeyboard: (...args) => scrolls.push(args),
    };

    inputProps.onFocus();
    measurements.shift()(0, 80);
    assert.deepEqual(scrolls.at(-1), [input, 104, true]);

    scrollProps.onKeyboardDidShow();
    measurements.shift()(0, 80);
    assert.equal(scrolls.length, 2);
    assert.deepEqual(scrolls.at(-1), [input, 104, true]);

    scrollProps.onKeyboardDidShow();
    focused = false;
    measurements.shift()(0, 80);
    scrollProps.onKeyboardDidShow();
    assert.equal(scrolls.length, 2);
    assert.equal(measurements.length, 0);
  });
}

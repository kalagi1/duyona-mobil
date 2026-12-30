// Native boundaries are mocked; actual post JSX and React Native Web styles render.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const React = require('react');
const RN = require('react-native-web');
const babel = require('@babel/core');
const root = path.resolve(__dirname, '../..');
function createRenderer(width = 390, mode = 'Açık', mocks = {}) {
  const cache = new Map();
  const calls = [];
  const interactions = [];
  const styleSheets = [];
  const nativeStyleSheet = { ...RN.StyleSheet, absoluteFillObject: undefined, create: value => { styleSheets.push(value); return RN.StyleSheet.create(value); } };
  const Touchable = React.forwardRef((props, ref) => { interactions.push(props); return React.createElement(RN.TouchableOpacity, { ...props, ref }); });
  const icon = ({ name, size, color }) => React.createElement('span', { 'aria-hidden': true, style: { fontSize: size, color } }, ({'heart-outline':'♡',heart:'♥','chatbubble-outline':'♧','bookmark-outline':'♧','repeat-outline':'⇄','ellipsis-horizontal':'···','star':'★','star-half':'◐','star-border':'☆','play':'▶','pause':'Ⅱ'})[name] || '◦');
  function load(file) {
    if (!path.extname(file)) file = ['.js','.jsx'].map(ext => file + ext).find(fs.existsSync);
    if (cache.has(file)) return cache.get(file).exports;
    const mod = { exports: {} }; cache.set(file, mod);
    const source = fs.readFileSync(file, 'utf8');
    const { code } = babel.transformSync(source, { filename: file, babelrc: false, configFile: false, plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'] });
    const req = name => {
      if (Object.hasOwn(mocks, name)) return mocks[name];
      if (/\.(png|jpg|webp)$/.test(name)) return { uri: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="20" height="20"%3E%3Ctext y="18"%3E%E2%80%9C%3C/text%3E%3C/svg%3E' };
      if (name === 'react') return { ...React, useSyncExternalStore: (subscribe, snapshot) => React.useSyncExternalStore(subscribe, snapshot, () => mode) };
      if (name === 'react-native') return { ...RN, StyleSheet: nativeStyleSheet, TouchableOpacity: Touchable, useWindowDimensions: () => ({ width, height: 844, scale: 1, fontScale: 1 }) };
      if (name === '@expo/vector-icons') return { Ionicons: icon, MaterialIcons: icon };
      if (name === 'expo-router') return { router: { push: value => calls.push(value) }, usePathname: () => '/home' };
      if (name === 'expo-audio') return { createAudioPlayer: () => { throw Error('Playback is not available in render tests'); } };
      if (name === 'expo-file-system') return { Directory: class {}, File: class {}, Paths: {} };
      if (name === 'react-native-gesture-handler') return { State: {}, PinchGestureHandler: ({ children }) => children, PanGestureHandler: ({ children }) => children, GestureHandlerRootView: RN.View };
      if (name === 'react-native-safe-area-context') return { useSafeAreaInsets: () => ({top:0,bottom:0,left:0,right:0}) };
      if (name === '@react-native-async-storage/async-storage') return { getItem: async () => null, setItem: async () => {} };
      if (name.includes('comments/CommentsSheet')) return { default: () => null, __esModule: true };
      if (name === '@react-native-community/netinfo') return { fetch: async () => ({ isConnected: false }) };
      if (name === 'expo-linear-gradient') return { LinearGradient: RN.View };
      if (name === 'react-native-svg') { const None = () => null; return { default: None, Defs: None, LinearGradient: None, Path: None, Stop: None }; }
      if (name.includes('AvatarQuickActionsModal')) return { default: () => null, __esModule: true };
      if (name.includes('PremiumBadge')) return { default: () => null, __esModule: true };
      if (name.includes('/config/api')) return { API_CONFIG: { FRONT_URL: 'https://example.test/' } };
      if (name.includes('/services/directMessages')) return { toAbsoluteMedia: x => x };
      if (name.includes('/hooks/useQuotedPostPreview')) return { default: post => ({ post, pending: false, failed: false }), __esModule: true };
      if (name.includes('/services/reposts')) return { isRepostPending: () => false, subscribeReposts: () => () => {}, setReposted: async () => {} };
      if (name.includes('/lib/safeNavigation')) return { useIsFocused: () => false };
      if (name.includes('/lib/visiblePostVideo')) return { registerPostVideo: () => () => {}, selectPostVideo: () => {}, suspendPostVideos: () => () => {} };
      if (name.endsWith('/GameHowTo')) return { __esModule: true, default: () => null, HowToButton: () => null, useGameHowTo: () => ({ visible: false, open() {}, close() {} }) };
      if (name.endsWith('/ZoomableMedia')) return { default: ({ children }) => children, __esModule: true };
      if (name === 'expo-haptics') return { impactAsync: async () => {}, notificationAsync: async () => {}, ImpactFeedbackStyle: { Light: 'light' }, NotificationFeedbackType: { Error: 'error' } };
      if (name === 'expo-image') return { Image: ({ contentFit, cachePolicy, recyclingKey, transition, ...props }) => React.createElement(RN.Image, { ...props, resizeMode: contentFit }) };
      if (name === 'expo-video') return { VideoView: RN.View, useVideoPlayer: () => ({}) };
      if (name === 'expo') return { useEvent: (player, type, initial) => initial };
      return name.startsWith('.') ? load(path.resolve(path.dirname(file), name)) : require(name);
    };
    vm.runInThisContext('(function(require,module,exports){'+code+'\n})', { filename: file })(req, mod, mod.exports);
    return mod.exports;
  }
  return { load: relative => load(path.join(root, relative)), calls, interactions, styleSheets, React, RN };
}
module.exports = { createRenderer };

// Expo varsayilan Metro config + SADECE web platformu icin native-only
// modullerin stub'lanmasi. Boylece uygulama tarayicida (expo start --web)
// onizlenebiliyor. iOS/Android build'leri bu resolver'dan ETKILENMEZ.
const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const config = getDefaultConfig(__dirname);

const NATIVE_EMPTY = path.resolve(__dirname, "web-stubs/native-empty.js");
const WEB_STUBBED_MODULES = new Set([
  "@livekit/react-native",
  "@livekit/react-native-webrtc",
  "livekit-client",
  "react-native-webrtc",
  "expo-media-library",
]);

const baseResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === "web" && WEB_STUBBED_MODULES.has(moduleName)) {
    return { type: "sourceFile", filePath: NATIVE_EMPTY };
  }
  return (baseResolveRequest || context.resolveRequest)(
    context,
    moduleName,
    platform,
  );
};

module.exports = config;

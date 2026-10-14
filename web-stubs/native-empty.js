// Web onizlemesi icin native-only modul stub'u (metro.config.js -> sadece platform "web").
// Her isim erisimi / cagri no-op. Native (iOS/Android) build'leri ETKILENMEZ.
const noop = () => {};
const handler = {
  get: (target, prop) => {
    if (prop === "__esModule") return true;
    if (prop in target) return target[prop];
    return noop;
  },
};
module.exports = new Proxy({ default: noop }, handler);

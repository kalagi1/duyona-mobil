const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');

for (const [input, expected] of [['  DenizTest  ', 'DenizTest'], ['  DENIZ@EXAMPLE.TEST  ', 'deniz@example.test']]) {
  test(`login accepts ${expected.includes('@') ? 'email' : 'username'} and retains the session`, async () => {
    const calls = [], saved = [];
    const user = { id: 12, username: 'DenizTest' };
    const mocks = {
      '@react-native-async-storage/async-storage': { multiSet: async entries => saved.push(...entries) },
      '../lib/apiClient': { post: async (endpoint, body) => { calls.push({ endpoint, body }); return { data: { access_token: 'test-only-token', user } }; } },
      '../lib/queryClient': { queryClient: { setQueryData() {} } },
      './pushNotifications': { registerForPushNotifications: async () => null },
      './queryOptions': { queryKeys: { profile: () => ['profile'] } },
    };
    const { code } = babel.transformSync(fs.readFileSync('app/src/services/authService.js', 'utf8'), { babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'] });
    const mod = { exports: {} };
    vm.runInNewContext('(function(require,module,exports){' + code + '\n})')(name => mocks[name], mod, mod.exports);
    assert.equal(await mod.exports.login(input, ' test password '), user);
    assert.equal(calls[0].endpoint, '/login');
    assert.equal(calls[0].body.identifier, expected);
    assert.equal(calls[0].body.password, ' test password ');
    assert.equal(new Map(saved).get('access_token'), 'test-only-token');
    assert.equal(JSON.parse(new Map(saved).get('user')).id, 12);
  });
}

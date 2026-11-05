/* global __dirname */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
function compileGraph(entry) {
  const modules = {};
  function visit(file) {
    const id = path.relative(root, file).replaceAll(path.sep, '/');
    if (modules[id]) return id;
    const source = fs.readFileSync(file, 'utf8');
    let code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
    modules[id] = 'pending';
    code = code.replace(/require\("([^"]+)"\)/g, (_, name) => {
      if (!name.startsWith('.')) throw new Error(`Foundation must not import external runtime: ${name}`);
      const target = path.resolve(path.dirname(file), name + '.ts');
      if (!target.startsWith(root + path.sep)) throw new Error('Foundation import escaped module.');
      return `require(${JSON.stringify(visit(target))})`;
    });
    modules[id] = code;
    return id;
  }
  const entryId = visit(path.join(root, entry));
  const definitions = Object.entries(modules).map(([id, code]) => `${JSON.stringify(id)}:function(require,module,exports){${code}\n}`).join(',');
  return `(function(){const modules={${definitions}},cache={};function load(id){if(cache[id])return cache[id].exports;const m={exports:{}};cache[id]=m;modules[id](load,m,m.exports);return m.exports;}return load(${JSON.stringify(entryId)});})()`;
}
function load(entry = 'index.ts') { return vm.runInThisContext(compileGraph(entry)); }
module.exports = { load, compileGraph };

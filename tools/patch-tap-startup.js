const fs = require('fs');
const path = require('path');

const gameDir = process.argv[2];
if (!gameDir) {
    console.error('usage: node patch-tap-startup.js <converted-game-dir>');
    process.exit(2);
}
const gameJs = path.join(gameDir, 'game.js');
let src = fs.readFileSync(gameJs, 'utf8');
if (src.includes('__zfMark')) {
    console.log('ALREADY_PATCHED');
    process.exit(0);
}

const header = `/* ZeroFrontier startup timing - added by patch-tap-startup.js */
var __ZF_G = (typeof globalThis !== 'undefined') ? globalThis : this;
var __ZF = __ZF_G.__ZF_STARTUP;
if (!__ZF) {
  __ZF = __ZF_G.__ZF_STARTUP = {
    t0: (__ZF_G.performance && __ZF_G.performance.now) ? __ZF_G.performance.now() : Date.now(),
    marks: {}
  };
}
function __zfMark(name) {
  var now = (__ZF_G.performance && __ZF_G.performance.now) ? __ZF_G.performance.now() : Date.now();
  __ZF.marks[name] = now - __ZF.t0;
  try { console.info('[ZF_BOOT] ' + name + ' @' + __ZF.marks[name].toFixed(1) + 'ms'); } catch (e) {}
}
__zfMark('gamejs_eval');
`;

src = src.replace('/* Unity Converter Injection */', '/* Unity Converter Injection */\n' + header);

const initAppNeedle = "function __initApp() {\n  // init app";
if (!src.includes(initAppNeedle)) throw new Error('__initApp anchor not found');
src = src.replace(initAppNeedle,
`function __initApp() {
  __zfMark('gamejs_init');
  // init app`);

const firstScreenNeedle = "  firstScreen.start('default', 'default', 'false').then(function () {";
if (!src.includes(firstScreenNeedle)) throw new Error('firstScreen.start anchor not found');
src = src.replace(firstScreenNeedle,
`  __zfMark('first_screen_start');
  firstScreen.start('default', 'default', 'false').then(function () {
    __zfMark('first_screen_ready');`);

const appImportNeedle = "  }).then(function (module) {\n    return firstScreen.setProgress(0.2).then(function () {";
if (!src.includes(appImportNeedle)) throw new Error('application import anchor not found');
src = src.replace(appImportNeedle,
`  }).then(function (module) {
    __zfMark('application_imported');
    return firstScreen.setProgress(0.2).then(function () {`);

const newAppNeedle = "    return new Application();";
if (!src.includes(newAppNeedle)) throw new Error('new Application anchor not found');
src = src.replace(newAppNeedle, `    __zfMark('application_constructed');
    return new Application();`);

const ccImportNeedle = "    return System[\"import\"]('cc').then(function (module) {";
if (!src.includes(ccImportNeedle)) throw new Error('cc import anchor not found');
src = src.replace(ccImportNeedle,
`    __zfMark('cc_import_start');
    return System["import"]('cc').then(function (module) {
      __zfMark('cc_imported');`);

const initNeedle = "      require('./engine-adapter');\n      return application.init(cc);";
if (!src.includes(initNeedle)) throw new Error('application.init anchor not found');
src = src.replace(initNeedle,
`      require('./engine-adapter');
      __zfMark('engine_adapter_loaded');
      __zfMark('application_init_start');
      var initResult = application.init(cc);
      if (initResult && typeof initResult.then === 'function') {
        return initResult.then(function (value) {
          __zfMark('application_init_end');
          return value;
        });
      }
      __zfMark('application_init_end');
      return initResult;`);

const startNeedle = "      return firstScreen.end().then(function () {\n        return application.start();";
if (!src.includes(startNeedle)) throw new Error('application.start anchor not found');
src = src.replace(startNeedle,
`      return firstScreen.end().then(function () {
        __zfMark('first_screen_end');
        __zfMark('application_start');
        var startResult = application.start();
        __zfMark('application_start_returned');
        return startResult;`);

fs.writeFileSync(gameJs, src);
console.log('PATCHED ' + gameJs);

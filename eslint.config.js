'use strict';
const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  { ignores: ['node_modules/**', 'dist/**', 'test-results/**', 'docs/**', 'assets/**', 'build/**'] },
  js.configs.recommended,
  { // Electron main process, scripts and tests run on Node (CommonJS)
    files: ['main.js', 'preload.js', 'eslint.config.js', 'scripts/**/*.js', 'test/**/*.js', 'test/fixtures/bin/*'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
  },
  { // the renderer is one classic browser script; kube comes from preload.js, Terminal / FitAddon from xterm
    files: ['renderer/app.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.browser, kube: 'readonly', Terminal: 'readonly', FitAddon: 'readonly' } },
  },
  {
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-console': 'off',
    },
  },
];

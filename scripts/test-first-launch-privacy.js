const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('index.html', 'utf8');
const js = html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(js);
const start = js.indexOf("const KEY = 'cantoria-v1-local';");
const end = js.indexOf('async function exportJSON', start);
assert.ok(start >= 0 && end > start);
const existing = { songs: [{id: 'my-song', title: 'Canto originale'}],
  masses: [{id: 'my-mass', items: [{songId: 'my-song'}]}], created: '2026-01-01' };
let raw = null;
const env = { localStorage: {getItem: () => raw, setItem: () => assert.fail('Unexpected write')},
  refreshDetectedKey: () => false };
vm.createContext(env);
vm.runInContext(js.slice(start, end), env);
const load = () => JSON.parse(vm.runInContext('JSON.stringify(loadStore())', env));
const fresh = load();
assert.deepEqual(fresh.songs, []);
assert.deepEqual(fresh.masses, []);
raw = JSON.stringify(existing);
assert.deepEqual(load(), existing);
assert.doesNotMatch(html, /Benedetto sei Signore|messa-demo|DEMO_SONGS/);
const settings = js.slice(js.indexOf('function settingsHTML()'), js.indexOf('function appHTML()'));
assert.match(settings, /<a href="https:\/\/gulinodesign-maker\.github\.io\/CANTORIA\/privacy\.html"[^>]*>Informativa sulla privacy<\/a>/);
console.log('PASS: empty first launch, preserved local data, accessible privacy link.');

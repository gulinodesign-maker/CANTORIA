#!/usr/bin/env bash
set -euo pipefail
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
javac -d "$work" android/app/src/main/java/it/gulinodesign/cantoria/MidiDecoder.java tests/MidiDecoderTest.java
java -cp "$work" it.gulinodesign.cantoria.MidiDecoderTest
node --check web/midi-follow.js
node - <<'NODE'
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('web/index.html','utf8');
const js = html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(js);
const release = require('./web/release.json');
assert.ok(js.includes(`const releaseInfo={version:'${release.version}',build:${release.build}};`));
assert.match(js,/function seed\(\) \{ return \{ songs: \[\], masses: \[\]/);
assert.match(js,/\.\/privacy-android\.html/);
assert.doesNotMatch(html,/Benedetto sei Signore|messa-demo/);
console.log('PASS: Android release metadata, empty Library and privacy link.');
NODE

node - <<'NODE'
const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('web/index.html','utf8');
assert.match(html,/data-action="android-check-update"/);
assert.match(html,/data-action="android-install-update"/);
assert.match(html,/plugin\.check\(\)/);
assert.match(html,/plugin\.install\(\)/);
NODE
printf 'test-apk' > "$work/test.apk"
python3 scripts/release_manifest.py web/release.json "$work/test.apk" "$work/update.json"
python3 - "$work/update.json" <<'PYTHON'
import hashlib, json, sys
m=json.load(open(sys.argv[1]))
assert m["package"] == "it.gulinodesign.cantoria"
assert m["sha256"] == hashlib.sha256(b"test-apk").hexdigest()
assert m["url"].endswith(f"android-v{m['version']}-b{m['build']}/Cantoria.apk")
print("PASS: update manifest, checksum and versioned URL.")
PYTHON

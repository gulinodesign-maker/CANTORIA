// Build a verified data-only package from local classifier JSON files.
// Usage: node scripts/package-cantoria-ai.cjs VERSION GLYPH.json CHORD.json OUTPUT.cantoriaai.json [PARAMETERS.json]
const fs=require('node:fs'),path=require('node:path');const base=path.join(__dirname,'..');require(path.join(base,'cantoria-ai-runtime.js'));require(path.join(base,'cantoria-ai-weights.js'));const format=require(path.join(base,'cantoria-ai-models.js'));
const [version,glyph,chord,out,params]=process.argv.slice(2);if(!version||!glyph||!chord||!out)throw Error('Usage: VERSION GLYPH.json CHORD.json OUTPUT.cantoriaai.json [PARAMETERS.json]');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));const pkg=format.seal(version,{glyph:read(glyph),chord:read(chord)},params?read(params):format.PARAMS);const json=JSON.stringify(pkg);format.parse(json);fs.writeFileSync(out,json+'\n');console.log(`Verified ${out}: ${pkg.sha256} (${Buffer.byteLength(json)} bytes)`);

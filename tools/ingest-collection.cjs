// Offline local CLI to scan a user's private mod/asset folder and generate
// private-catalog.json + voice-manifest.json matching all 168 collection entries.
// Never commit generated private manifests or third-party assets to Git.
//
// Usage:
//   node tools/ingest-collection.cjs <local-assets-dir> <output-manifest.json>
const fs = require("node:fs");
const path = require("node:path");
const catalog = require("../living/variant-catalog.js");

const MODEL_EXT = new Set([".glb", ".gltf", ".pskx", ".psk", ".fbx", ".pak"]);
const AUDIO_EXT = new Set([".wav", ".ogg", ".mp3", ".wem", ".bnk"]);
const ANIM_EXT = new Set([".psa", ".bvh", ".vmd", ".json"]);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if(entry.isFile())out.push(full);
  }
  return out;
}

function scanDirectory(rootDir) {
  const files = walk(rootDir);
  const matched = [];
  const unmatched = [];
  const byHero = {};

  for (const full of files) {
    const ext = path.extname(full).toLowerCase();
    if (!MODEL_EXT.has(ext) && !AUDIO_EXT.has(ext) && !ANIM_EXT.has(ext)) continue;
    const rel = path.relative(rootDir, full).replace(/\\/g, "/");
    const exact=rel.match(/(?:^|\/)mod-(\d{1,3})(?:[._/ -]|$)/i);
    const entry=exact&&catalog.ENTRIES.find(e=>e.id===Number(exact[1]));
    const hit=entry?{entry,score:1}:catalog.matchLocalFile(rel);
    if (!hit) {
      unmatched.push(rel);
      continue;
    }
    const rec = {
      id: hit.entry.id,
      hero: hit.entry.hero,
      kind: hit.entry.kind,
      stage: hit.entry.stage,
      title: hit.entry.title,
      file: rel,
      ext,
      score: hit.score
    };
    matched.push(rec);
    (byHero[rec.hero] ||= []).push(rec);
  }

  return {
    collection: catalog.COLLECTION_NAME,
    catalogCount: catalog.ENTRIES.length,
    matchedCount: matched.length,
    unmatchedCount: unmatched.length,
    byHero,
    matched,
    unmatched
  };
}

module.exports = { scanDirectory };

if (require.main === module) {
  const [srcDir, outFile] = process.argv.slice(2);
  if (!srcDir || !outFile) {
    console.error("Usage: node tools/ingest-collection.cjs <local-assets-dir> <output-manifest.json>");
    process.exit(1);
  }
  const report = scanDirectory(srcDir);
  fs.writeFileSync(outFile, JSON.stringify(report, null, 2));
  console.log(`Matched ${report.matchedCount} local files across ${Object.keys(report.byHero).length} heroes (${report.unmatchedCount} unmatched).`);
}

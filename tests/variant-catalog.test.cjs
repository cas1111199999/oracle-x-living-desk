const { test } = require("node:test");
const assert = require("node:assert/strict");
const Catalog = require("../living/variant-catalog.js");

test("catalog indexes all 168 collection entries with unique sequential IDs", () => {
  assert.equal(Catalog.ENTRIES.length, 168);
  const ids = Catalog.ENTRIES.map((e) => e.id);
  for (let i = 0; i < 168; i++) {
    assert.equal(ids[i], i + 1);
  }
  const s = Catalog.summary();
  assert.equal(s.total, 168);
  assert.ok(s.character > 100);
  assert.ok(s.audio >= 15);
  assert.ok(s.physics >= 2);
});

test("matchLocalFile binds local model, audio, and physics filenames to catalog entries", () => {
  const emma = Catalog.matchLocalFile("Nude_Emma_Frost_with_jiggle_physics.glb");
  assert.ok(emma);
  assert.equal(emma.entry.id, 28);
  assert.equal(emma.entry.hero, "emma_frost");
  assert.equal(emma.entry.stage, "nude");

  const psylockeAudio = Catalog.matchLocalFile("Nympho_Psylocke_VoiceLines.wav");
  assert.ok(psylockeAudio);
  assert.equal(psylockeAudio.entry.id, 70);
  assert.equal(psylockeAudio.entry.kind, "audio");

  const jiggle = Catalog.matchLocalFile("Universal_Jiggle_Physics.pak");
  assert.ok(jiggle);
  assert.equal(jiggle.entry.id, 150);
  assert.equal(jiggle.entry.kind, "physics");

  assert.equal(Catalog.matchLocalFile("random_cube_mesh.glb"), null);
});

test("buildHeroStages maps local bindings into staged progression", () => {
  const stages = Catalog.buildHeroStages("emma_frost", {
    26: "local/emma_marauder.glb",
    75: "local/emma_bikini.glb",
    28: "local/emma_nude_jiggle.glb"
  });
  assert.equal(stages.skimpy, "local/emma_marauder.glb");
  assert.equal(stages.lingerie, "local/emma_bikini.glb");
  assert.equal(stages.nude, "local/emma_nude_jiggle.glb");
});

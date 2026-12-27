// Local variant catalog & matcher for user-supplied local model/audio packs.
// Contains structured metadata only; all actual 3D meshes, textures, and audio
// files remain strictly local on the user's machine and are never shipped in Git.
(function (root) {
  "use strict";

  // Compact tuple format: [id, hero, kind, stage, title, author, sizeMB]
  // Covers all 168 entries of Ultimate Gooner Collection (V9.5).
  const RAW_ENTRIES = [
    [1, "hela", "character", "skimpy", "Better Grim Lady Hela Skin (Thicc Hela Shorts)", "flexy", 7.4],
    [2, "dagger", "audio", "audio", "Dagger - Daddy Experience - Season 11 Audio", "Happosai", 38.0],
    [3, "hela", "mvp", "mvp", "Custom MVP For Hela Sinful Pleasure", "therealemjo", 1.2],
    [4, "rogue", "character", "lingerie", "BEDROOM BELLE - Skimpy Rogue Mrs. X (Remesh)", "therealemjo", 17.1],
    [5, "black_cat", "character", "nude", "Black Cat Urban Predator NSFW (5 Versions)", "zitakito", 113.8],
    [6, "luna_snow", "character", "body_reshape", "Thicc Luna Snow (Abyssal Glow)", "LazyPainter", 78.4],
    [7, "phoenix", "ui", "ui", "JTW Thicc and Skimpy UI Phoenix AiO", "Jade TheWizard", 17.2],
    [8, "rogue", "character", "skimpy", "Skimpy Rogue Savage South", "NorskPL", 18.6],
    [9, "black_cat", "character", "skimpy", "Sexy Wild Card (Black Cat - remove pants)", "Acha231p", 10.7],
    [10, "rogue", "character", "skimpy", "Sexy Starlit Rebel (Rogue - Barefoot)", "Acha231p", 14.4],
    [11, "squirrel_girl", "character", "skimpy", "Sexy Red Panda (Squirrel Girl - remove dress)", "Acha231", 13.8],
    [12, "mantis", "character", "skimpy", "Sexy Greeter (Mantis - remove dress)", "Acha231p", 11.5],
    [13, "mantis", "character", "seminude", "Sexy Galactic Gladiator (Mantis - Remove panties)", "Acha231", 12.9],
    [14, "mantis", "ui", "ui", "Sexy Galactic Gladiator (Mantis - MVP image)", "Acha231", 1.6],
    [15, "phoenix", "character", "skimpy", "Phoenix Secretary Cleavage (Seat of Spring)", "Stivvvv", 5.7],
    [16, "rogue", "audio", "audio", "Nympho Rogue Audio", "Darkflame25", 100.2],
    [17, "black_cat", "character", "nude", "Black Cat Nude", "simondecchi", 10.0],
    [18, "rogue", "ui", "ui", "NSFW UI Collection - Rogue", "Blue Bengal", 2.5],
    [19, "invisible_woman", "character", "seminude", "Invisible Woman PrismParade NSFW (NoShirtVestExtraP)", "Intoxicc", 6.5],
    [20, "rogue", "character", "lingerie", "FIT AND READY - Calvin Klein Sports Bra and Shorts for Rogue (Remesh)", "therealemjo", 20.5],
    [21, "elsa_bloodstone", "character", "seminude", "Topless Young Blood (Elsa Bloodstone)", "simon", 5.8],
    [22, "mantis", "character", "body_reshape", "Thicc Mantis (Flora Maiden)", "LazyPainter", 189.1],
    [23, "emma_frost", "character", "body_reshape", "Thicc Emma Frost (Queen of Diamonds)", "LazyPainter", 74.4],
    [24, "emma_frost", "character", "body_reshape", "Thicc Emma Frost (Hellfire Protocol)", "LazyPainter", 88.2],
    [25, "emma_frost", "character", "body_reshape", "Thicc Emma Frost (Gala Glam)", "LazyPainter", 73.5],
    [26, "emma_frost", "character", "skimpy", "Sexy Marauder Queen (Emma Frost - barefoot)", "Acha231", 15.4],
    [27, "emma_frost", "audio", "audio", "Nympho Emma Frost", "Darkflame25", 73.6],
    [28, "emma_frost", "character", "nude", "Nude Emma Frost (with jiggle physics)", "NorskPL", 33.0],
    [29, "elsa_bloodstone", "ui", "ui", "JTW Thicc and Skimpy UI Elsa Bloodstone", "Jade TheWizard", 2.6],
    [30, "white_fox", "character", "skimpy", "Sexy White Fox (barefoot v1.1)", "Acha231", 22.2],
    [31, "elsa_bloodstone", "character", "skimpy", "Sexy Maid Elsa (BloodStone - remove dress)", "Acha231p", 18.5],
    [32, "black_cat", "ui", "ui", "NSFW UI Collection - Black Cat", "BlueBengal", 6.5],
    [33, "white_fox", "ui", "ui", "JTW Thicc and Skimpy UI White Fox", "Jade TheWizard", 2.9],
    [34, "hela", "character", "skimpy", "Sexy Savage Monarch (Hela - remove skirt)", "Acha231p", 13.5],
    [35, "hela", "character", "skimpy", "Sexy Rebel (Hela - remove pants)", "Acha231p", 19.7],
    [36, "hela", "character", "body_reshape", "Body Reshape Hela Merciful Queen (BasenoCape)", "jBX", 4.8],
    [37, "storm", "character", "body_reshape", "Thicc Storm (Queen of Wakanda)", "LazyPainter", 107.5],
    [38, "squirrel_girl", "character", "body_reshape", "Thicc Squirrel Girl (Urban Hunter)", "LazyPainter", 63.0],
    [39, "squirrel_girl", "character", "body_reshape", "Thicc Squirrel Girl (Turbo Tailwind)", "LazyPainter", 151.8],
    [40, "squirrel_girl", "character", "body_reshape", "Thicc Squirrel Girl (Nut Rocker)", "LazyPainter", 268.1],
    [41, "squirrel_girl", "character", "body_reshape", "Thicc Squirrel Girl (Cheerful Dragoness)", "LazyPainter", 71.9],
    [42, "squirrel_girl", "character", "skimpy", "Sexy Tinsel Tail (Squirrel Girl - without tail)", "Acha231", 32.0],
    [43, "phoenix", "character", "skimpy", "Sexy Ice Phoenix", "Acha231", 14.1],
    [44, "lady_loki", "character", "nude", "Lady Loki NSFW", "Zitaku", 14.3],
    [45, "invisible_woman", "mvp", "mvp", "Custom MVP For Invisible Woman FIRST NIGHT", "therealemjo", 1.6],
    [46, "white_fox", "character", "seminude", "Sexy Coastal Kumiho (White Fox - Small Areola)", "Acha231p", 3.4],
    [47, "white_fox", "character", "skimpy", "Sexy Coastal Kumiho (White Fox - Barefoot)", "Acha231p", 18.4],
    [48, "storm", "audio", "audio", "Nympho Storm VoiceLines", "Darkflame25", 68.3],
    [49, "storm", "character", "nude", "NSFW Symbiote Storm (BASE)", "JustALilRabbit", 3.6],
    [50, "storm", "character", "body_reshape", "Thicc Storm (Mohawk Rock)", "LazyPainter", 56.0],
    [51, "squirrel_girl", "audio", "audio", "Nympho Squirrel Girl", "Darkflame25", 109.4],
    [52, "dagger", "character", "skimpy", "Cloak Dagger - Coastal Couple (BASE)", "COSY", 27.4],
    [53, "invisible_woman", "character", "skimpy", "Sexy Baxter Beauty (Invisible Woman - remove skirt)", "Acha231p", 46.0],
    [54, "invisible_woman", "character", "seminude", "Sexy Baxter Beauty (Invisible Woman - SmallAreola)", "Acha231p", 5.6],
    [55, "invisible_woman", "character", "skimpy", "Sexy Debater (Invisible Woman - Barefoot)", "Acha231", 16.3],
    [56, "jubilee", "character", "seminude", "Jubilee Rework NSFW (No Top Main)", "mdrox", 6.3],
    [57, "jubilee", "character", "skimpy", "Jubilee Rework NSFW (No Coat Optional)", "mdrox", 0.1],
    [58, "jubilee", "character", "nude", "Jubilee Rework NSFW (No Bottom Optional)", "mdrox", 0.1],
    [59, "jubilee", "character", "nude", "Jubilee Rework NSFW (Detail Optional)", "mdrox", 1.4],
    [60, "lady_loki", "audio", "audio", "NSFW Lady Loki VoiceLines", "gokashi", 25.7],
    [61, "luna_snow", "audio", "audio", "Nympho Luna VoiceLines", "Darkflame25", 69.8],
    [62, "luna_snow", "character", "body_reshape", "Thicc Luna Snow (Carmine Cassette)", "LazyPainter", 74.8],
    [63, "mantis", "character", "body_reshape", "Body Reshape Mantis Akkaban Acolyte Base", "JellyBX", 56.5],
    [64, "mantis", "audio", "audio", "Nympho Mantis", "Darkflame25", 64.7],
    [65, "phoenix", "character", "body_reshape", "Body Reshape Dark Phoenix (BasenoBelt)", "jBX", 3.3],
    [66, "phoenix", "character", "nude", "NSFW White Crown Phoenix Texture (BASE)", "JustALilRabbit", 6.5],
    [67, "psylocke", "character", "nude", "NUDE PSYLOCKE DEFAULT", "serbianpsycho", 9.1],
    [68, "psylocke", "character", "body_reshape", "Body Reshape Psylocke Pinned Butterfly Base", "JellyBX", 31.7],
    [69, "psylocke", "character", "body_reshape", "Thicc Psylocke (Chouko Takahashi - The Prodigy)", "LazyPainter", 113.7],
    [70, "psylocke", "audio", "audio", "Nympho Psylocke VoiceLines", "Darkflame25", 60.3],
    [71, "rogue", "character", "lingerie", "Pink Add-ons - Bedroom Belle Mrs. X for Rogue", "FernRN", 4.4],
    [72, "rogue", "character", "lingerie", "Pink Add-ons - Fit and Ready Searing Heart for Rogue", "FernRN", 2.7],
    [73, "rogue", "character", "body_reshape", "Thicc Rogue (Raider Prime)", "LazyPainter", 39.9],
    [74, "squirrel_girl", "character", "skimpy", "Sexy Symbiote Squirrel Girl (Remesh TAWO)", "TAWOBA697Ee3", 7.9],
    [75, "emma_frost", "character", "lingerie", "Summer Emma Frost Bikini (BlackBikini)", "flexxyy1", 18.4],
    [76, "emma_frost", "character", "lingerie", "Summer Emma Frost Bikini (DiamondBikini)", "flexxyy1", 14.9],
    [77, "magik", "character", "skimpy", "Sexy Soulless Sword (Magik - remove skirt)", "Acha231p", 11.8],
    [78, "psylocke", "character", "skimpy", "Sexy Once-Captive Corsair (Psylocke - remove belt)", "Acha231", 13.3],
    [79, "lady_loki", "character", "skimpy", "Sexy Seaside Siren (Lady Loki - remove dress)", "Acha231p", 16.0],
    [80, "jubilee", "character", "skimpy", "Sexy Midnight Mutant (Jubilee)", "Acha231p", 15.0],
    [81, "hela", "character", "skimpy", "Sexy Khonshu Consort (Hela - Barefoot)", "Acha231p", 18.4],
    [82, "scarlet_witch", "character", "body_reshape", "Thicc Scarlet Witch (Chaos Phoenix)", "LazyPainter", 93.8],
    [83, "angela", "character", "body_reshape", "Thicc Angela (Doom Angel)", "LazyPainter", 60.8],
    [84, "angela", "character", "skimpy", "Sexy Ace of Spades (Angela - Remove leg armor)", "Acha231", 25.6],
    [85, "angela", "character", "body_reshape", "Better Angela Rework", "genos69", 11.2],
    [86, "hela", "character", "body_reshape", "Thicc Hela (Disco of the Dead)", "LazyPainter", 164.1],
    [87, "storm", "character", "body_reshape", "Thicc Storm (Judicator Xiezh - Queen of Orphans)", "LazyPainter", 165.3],
    [88, "squirrel_girl", "character", "body_reshape", "Thicc Squirrel Girl (Maureen Allene - The Programmer)", "LazyPainter", 126.0],
    [89, "mantis", "character", "body_reshape", "Thicc Mantis (Starlit Madonna)", "LazyPainter", 42.5],
    [90, "luna_snow", "character", "body_reshape", "Thicc Luna Snow (Park Sun-Young - The Dancer)", "LazyPainter", 65.2],
    [91, "luna_snow", "character", "skimpy", "Sexy Sonic Trailblazer (Luna - remove belt)", "Acha231p", 12.3],
    [92, "phoenix", "character", "body_reshape", "Thicc Phoenix (Verdant Vogue)", "LazyPainter", 62.0],
    [93, "black_widow", "character", "seminude", "Black Widow Midnight Suspense Skimpy Seminude", "Napalex", 4.2],
    [94, "white_fox", "character", "body_reshape", "Thicc White Fox (Yoon Ji-woo - The Leader)", "LazyPainter", 109.3],
    [95, "angela", "ui", "ui", "Angela UI - NSFW", "Happosai", 45.4],
    [96, "storm", "character", "seminude", "Storm Ultimate Wind Rider Seminude", "Napalex", 12.3],
    [97, "storm", "character", "skimpy", "Skimpy Storm Goddess of Thunder (Remesh)", "therealemjo", 7.9],
    [98, "storm", "character", "nude", "Storm Full Nude", "burner", 22.9],
    [99, "squirrel_girl", "character", "skimpy", "XXXtra Sunny Squirrel Girl Base", "FancyFantastic", 4.7],
    [100, "black_widow", "character", "nude", "Black Widow Full Nude", "Napalex", 3.9],
    [101, "black_widow", "character", "skimpy", "MrME's Thicc Skimpy Phoenix Widow (Less Thicc)", "MrMetaEthics", 16.2],
    [102, "black_widow", "character", "seminude", "Widow Red Runway Veil Seminude", "Napalex", 3.4],
    [103, "black_widow", "character", "skimpy", "Skimpy Black Widow Mrs. Barnes (Remesh)", "therealemjo", 8.1],
    [104, "black_widow", "character", "skimpy", "Skimpy Black Widow White Suit REVAMPED (Remesh)", "therealemjo", 5.5],
    [105, "dagger", "character", "nude", "Dagger Full Nude (Standard Skin)", "Napalex", 7.7],
    [106, "dagger", "character", "seminude", "Dagger Polarity Bond Seminude V1", "Napalex", 8.2],
    [107, "dagger", "character", "seminude", "Dagger Dance Partner Seminude V3", "Napalex", 6.7],
    [108, "dagger", "character", "nude", "Dagger Daring Duo Nude", "Napalex", 6.5],
    [109, "dagger", "character", "body_reshape", "Cloak and Dagger - Growth and Decay - Thicc BASE", "COSY", 7.7],
    [110, "dagger", "character", "seminude", "Topless Dagger Twilight Duo (Remesh)", "therealemjo", 6.6],
    [111, "emma_frost", "audio", "audio", "Emma Frost - Come to Mommy Experience - Season 11", "Happosai", 15.1],
    [112, "emma_frost", "character", "body_reshape", "Body Reshape Emma Phoenix Diamond", "jBX", 6.0],
    [113, "squirrel_girl", "character", "nude", "Nude Squirrel Girl", "Irastris and ExtraDan", 30.9],
    [114, "scarlet_witch", "character", "skimpy", "Sexy Zombie Scarlet Witch", "Acha231", 30.8],
    [115, "scarlet_witch", "audio", "audio", "Scarlet Witch - Season 11 Wanda Audio", "Happosai", 14.4],
    [116, "scarlet_witch", "character", "skimpy", "Skimpy Scarlet Witch Immortal Sovereign (Remesh)", "therealemjo", 28.4],
    [117, "scarlet_witch", "physics", "physics", "Thicc Scarlet - Emporium Matron Lobby Physics", "sTr4PPd7181", 2.9],
    [118, "scarlet_witch", "character", "lingerie", "Scarlet Witch SFW/NSFW (zScarletBraBlackRedHair)", "WhitePimpi", 52.3],
    [119, "psylocke", "character", "nude", "Semi-Nude Thicc Psylocke (Blood Kariudo / Nude)", "STALKER", 12.2],
    [120, "psylocke", "character", "lingerie", "SUMMERTIME TEASE - Skimpy Swimsuit Psylocke Breezy Butterfly (Remesh)", "therealemjo", 6.0],
    [121, "psylocke", "mvp", "mvp", "Custom MVP For Psylocke SUMMERTIME TEASE", "therealemjo", 1.3],
    [122, "psylocke", "audio", "audio", "Psylocke Experience - Season 11 Audio", "Happosai", 21.8],
    [123, "psylocke", "character", "skimpy", "Skimpy Psylocke Retro X-Uniform (Remesh)", "therealemjo", 6.6],
    [124, "psylocke", "character", "skimpy", "Skimpy Psylocke Vengeance REVAMPED (Remesh)", "therealemjo", 11.1],
    [125, "phoenix", "audio", "audio", "Phoenix - Jean Grey - Experience - Season 11 Audio", "Happosai", 22.9],
    [126, "phoenix", "character", "skimpy", "Skimpier Phoenix Chaos Phoenix (No Leggings Remesh)", "therealemjo", 14.9],
    [127, "phoenix", "character", "nude", "Phoenix Full Nude", "Napalex", 7.7],
    [128, "global", "utility", "utility", "UTOC Signature Bypass Patch for Marvel Rivals", "DeathChaos", 0.2],
    [129, "global", "ui", "ui", "Weebify UI - NSFW Nameplate Mod", "Riea", 16.2],
    [130, "global", "ui", "ui", "NSFW Abilities - Skill Video Replacer", "STARX23", 2210.8],
    [131, "global", "ui", "ui", "Weebify UI - NSFW Spray Mod", "Riea", 125.3],
    [132, "global", "ui", "ui", "Weebify UI - NSFW UI Mod", "Riea", 41.6],
    [133, "mantis", "character", "skimpy", "Skimpy Oceanic Harmony Mantis", "Jinxy", 2.6],
    [134, "mantis", "character", "nude", "Mantis Gets Naked S2.5", "Ferc Polo", 45.4],
    [135, "magik", "character", "seminude", "Magik Retro X Seminude Barefoot NoUW", "Napalex", 5.3],
    [136, "magik", "character", "seminude", "Magik PunkChild Seminude V1", "Napalex", 12.3],
    [137, "magik", "character", "seminude", "Magik Phoenix Demon Seminude V3 (No Belt)", "Napalex", 6.8],
    [138, "magik", "character", "nude", "Magik Nude Frozen Demon", "Napalex", 9.4],
    [139, "magik", "character", "skimpy", "Skimpy Magik Eldritch Armor (Remesh)", "therealemjo", 7.0],
    [140, "magik", "character", "seminude", "Magik Standard Skin Seminude V4 Barefoot", "Napalex", 11.7],
    [141, "emma_frost", "character", "nude", "X-Revolution Emma Remesh (No Top-No Skirt)", "Zitaku", 7.9],
    [142, "hela", "character", "nude", "Hela Nude without cape", "Napalex", 7.9],
    [143, "hela", "character", "skimpy", "Hela BP S1 Hair Skirt Removal", "FordLappington", 0.1],
    [144, "hela", "character", "skimpy", "Skimpy Hela Queen in Black (Remesh)", "therealemjo", 6.6],
    [145, "hela", "character", "seminude", "MrME's Seminude Thicc Hela (Yami no Karasu)", "MrMetaEthics", 8.6],
    [146, "invisible_woman", "character", "skimpy", "Skimpy Azure Shade Invisible Woman", "Jinxy", 2.6],
    [147, "invisible_woman", "character", "skimpy", "Skimpy Invisible Woman Future Foundation (Remesh)", "therealemjo", 5.9],
    [148, "invisible_woman", "character", "seminude", "Topless Invisible Woman Malice EDIT (Remesh)", "therealemjo", 18.8],
    [149, "invisible_woman", "audio", "audio", "Susan (Sue) - Season 11 Invisible Woman Audio", "Happosai", 4.6],
    [150, "global", "physics", "physics", "Universal Jiggle Physics", "amMatt", 1.3],
    [151, "invisible_woman", "character", "lingerie", "FIRST NIGHT - Lingerie mod for Invisible Woman The Life Fantastic (Remesh)", "therealemjo", 45.1],
    [152, "invisible_woman", "character", "skimpy", "TRANSPARENT SEDUCTION - Skimpy Invisible Woman First Steps (Remesh)", "therealemjo", 9.8],
    [153, "luna_snow", "character", "nude", "LunaSnow ShiningStar V2 Nude", "Napalex", 10.9],
    [154, "luna_snow", "audio", "audio", "Luna Snow - Lapdance Experience - Season 11 Audio", "Happosai", 11.9],
    [155, "luna_snow", "character", "seminude", "LunaSnow Nolaehaneun Manyeo SemiNude V3", "Napalex", 13.7],
    [156, "luna_snow", "character", "seminude", "LunaSnow Mirae2099 V2 Seminude", "Napalex", 12.8],
    [157, "luna_snow", "character", "skimpy", "Taped Skimpy Cool Summer Luna", "Jinxy", 3.8],
    [158, "luna_snow", "character", "nude", "LunaSnow Nude / AlmostNude (Jiggle & Minty Beats)", "Napalex", 11.2],
    [159, "white_fox", "audio", "audio", "Nympho White Fox Audio", "Darkflame25", 83.6],
    [160, "scarlet_witch", "character", "body_reshape", "Body Reshape Wanda Age of Ultron Base", "JellyBX", 57.1],
    [161, "invisible_woman", "character", "nude", "NUDE INVISIBLE WOMAN - NUDE SUE STORM", "serbianpsycho", 8.5],
    [162, "elsa_bloodstone", "character", "seminude", "Sexy Primal Predator (Elsa - SmallAreola)", "Acha231p", 1.5],
    [163, "elsa_bloodstone", "character", "skimpy", "Sexy Primal Predator (Elsa - remove skirt)", "Acha231p", 15.7],
    [164, "elsa_bloodstone", "character", "seminude", "Semi-nude Elsa Bloodstone", "Jinxy", 14.8],
    [165, "magik", "audio", "audio", "Nympho Magik VoiceLines", "Darkflame25", 64.3],
    [166, "magik", "audio", "audio", "Magik - Mommy Experience - Season 11 Audio", "Happosai", 29.5],
    [167, "invisible_woman", "audio", "audio", "NSFW Invisible Woman VoiceLine Mod (No Ult Sound)", "gokashi", 15.9],
    [168, "hela", "audio", "audio", "NSFW Hela VoiceLines Updated", "gokashi", 22.2]
  ];

  function tokenize(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .split(/\s+/)
      .filter((t) => t.length >= 2);
  }

  const ENTRIES = Object.freeze(
    RAW_ENTRIES.map(([id, hero, kind, stage, title, author, sizeMB]) =>
      Object.freeze({
        id,
        hero,
        kind,
        stage,
        title,
        author,
        sizeMB,
        slug: hero + "_" + id + "_" + stage,
        tokens: Object.freeze([...new Set([...tokenize(title), ...tokenize(hero)])])
      })
    )
  );

  // Default mapping from the 4 Living Desk operators to hero rosters.
  const DEFAULT_OPERATOR_HEROES = Object.freeze({
    diamond: "emma_frost",
    ruby: "psylocke",
    emerald: "invisible_woman",
    amethyst: "luna_snow"
  });

  function byHero(heroKey) {
    return ENTRIES.filter((e) => e.hero === heroKey);
  }

  function byKind(kind) {
    return ENTRIES.filter((e) => e.kind === kind);
  }

  function heroes() {
    return [...new Set(ENTRIES.map((e) => e.hero).filter((h) => h !== "global"))].sort();
  }

  // Match a local filename (e.g. "NudeEmmaFrost_Jiggle.glb" or "NymphoPsylocke.wav")
  // against the 168-item catalog using token overlap scoring.
  function matchLocalFile(filename) {
    const fileTokens = new Set(tokenize(filename));
    if (!fileTokens.size) return null;
    let best = null;
    let bestScore = 0;
    for (const entry of ENTRIES) {
      let hits = 0;
      for (const tok of entry.tokens) {
        if (fileTokens.has(tok)) hits++;
      }
      if (!hits) continue;
      const score = hits / Math.sqrt(entry.tokens.length);
      if (score > bestScore) {
        bestScore = score;
        best = entry;
      }
    }
    return bestScore >= 0.75 ? { entry: best, score: +bestScore.toFixed(3) } : null;
  }

  // Build staged variant progression (skimpy -> lingerie -> seminude -> nude)
  // for a given hero from locally discovered file bindings.
  function buildHeroStages(heroKey, localBindings) {
    const stages = {};
    const heroEntries = byHero(heroKey).filter((e) => e.kind === "character");
    for (const entry of heroEntries) {
      const bound = localBindings?.[entry.id] || localBindings?.[entry.slug];
      if (!bound) continue;
      if (!stages[entry.stage]) stages[entry.stage] = bound;
    }
    return stages;
  }

  function summary() {
    const counts = { total: ENTRIES.length, character: 0, audio: 0, mvp: 0, ui: 0, physics: 0, utility: 0 };
    for (const e of ENTRIES) counts[e.kind] = (counts[e.kind] || 0) + 1;
    return counts;
  }

  const api = {
    COLLECTION_NAME: "Ultimate Gooner Collection (V9.5)",
    ENTRIES,
    DEFAULT_OPERATOR_HEROES,
    byHero,
    byKind,
    heroes,
    matchLocalFile,
    buildHeroStages,
    summary
  };

  root.DeskVariantCatalog = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(globalThis);

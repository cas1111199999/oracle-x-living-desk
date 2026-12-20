# Operator Personalities

Dependency-free behavioral offset module under `behaviors/` that gives Living Desk's four operators (`diamond`, `ruby`, `emerald`, `amethyst`) distinct, smoothly eased idle variation and one-frame event reactions without touching root position, feet, right arm, or station signals.

## Personalities

- **Diamond (`diamond`)** — Composed room-scanning sweeps (`scan-room`, `horizon-glance`, `steady-check`, `composed-shift`).
- **Ruby (`ruby`)** — Quick, energetic glances, upbeat nods, and lively left-arm shifts (`quick-glance`, `energetic-nod`, `ready-bounce`, `snap-check`).
- **Emerald (`emerald`)** — Measured, cautious, low-amplitude checks and steady defensive reactions (`cautious-check`, `steady-watch`, `deliberate-glance`, `measured-settle`).
- **Amethyst (`amethyst`)** — Curious upward/sideways peeks and thoughtful study poses (`curious-peek`, `ponder-study`, `inquisitive-nod`, `inspect-high`).

## API & Bounds

Exports `create(id, seed)` in both Node (`require("./behaviors/operator-personalities.js")`) and browsers (`window.OperatorPersonalities`).

- `instance.update(dt, context)`
  - `dt`: frame delta in seconds.
  - `context`: `{ state, event, reducedMotion }`
    - `state`: `"idle"` | `"navigate"` | `"orient"` | `"reach"` | `"depart"`
    - `event`: one-frame pulse of `"momentum"` | `"risk"` | `"docked"` | `null`
    - `reducedMotion`: boolean
- Returns `{ lookYaw, lookPitch, leftArmPitch, leftElbowPitch, breathOffset, gesture }`:
  - `lookYaw`, `lookPitch`: additive head offsets bounded to `±0.3` rad.
  - `leftArmPitch`, `leftElbowPitch`: additive left-arm offsets bounded to `±0.45` rad.
  - `breathOffset`: additive vertical breathing offset bounded to `±0.004` m.
  - `gesture`: short active gesture name (`"neutral"`, `"idle"`, `"ease-out"`, or personality/reaction gesture).
- **Neutral states:** Returns exact zeros (`"neutral"`) immediately during `"reach"`, `"orient"`, or `reducedMotion: true`.
- **Walk ease-out:** Smoothly eases active offsets to zero over `0.30s` when entering `"navigate"` or `"depart"`.
- **Frame-rate consistency:** Uses continuous-time scheduling and closed-form smoothstep/exponential envelopes so trajectories match across `20`, `30`, and `60 Hz`.

## Usage Example

```js
// Browser: <script src="./behaviors/operator-personalities.js"></script>
// Node:
const OperatorPersonalities = require("./behaviors/operator-personalities.js");

const diamond = OperatorPersonalities.create("diamond", 42);

// Per frame inside agent update:
const offsets = diamond.update(dt, {
  state: agent.state,          // "idle" | "navigate" | "orient" | "reach" | "depart"
  event: pendingPulse || null, // one-frame "momentum" | "risk" | "docked" | null
  reducedMotion: prefersReducedMotion
});

// Apply strictly as additive offsets (never move root, feet, right arm, or signals):
headYaw += offsets.lookYaw;
headPitch += offsets.lookPitch;
leftArmPitch += offsets.leftArmPitch;
leftElbowPitch += offsets.leftElbowPitch;
pelvisY += offsets.breathOffset;
```

## Tests

Run the dependency-free Node test suite from the repository root:

```bash
node --test behaviors/tests/operator-personalities.test.cjs
```

Tests verify:
1. Node + `window.OperatorPersonalities` exports and output schema (only the 5 numeric offsets + `gesture`).
2. Determinism for identical `(id, seed)`, divergence across seeds, and explicit `seed = 0` handling.
3. Frame-rate consistency across `20`, `30`, and `60 Hz` through idle, event pulses, and walk ease-out.
4. Strict output bounds across long simulations, state transitions, and invalid/extreme `dt` values.
5. Distinct idle profiles and distinct `"momentum"`, `"risk"`, and `"docked"` reactions across all four operators.
6. Immediate exact neutral output during `"reach"`, `"orient"`, and `reducedMotion: true`.
7. Smooth, monotonic ease-out when transitioning into `"navigate"` and `"depart"`.
8. Full instance isolation across concurrent agents.

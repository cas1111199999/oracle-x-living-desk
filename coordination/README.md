# Relay coordinator (simulation only)

A dependency-free, renderer-independent JavaScript reservation and relay layer for the existing Living Desk handoff work. It does not replace the dashboard scheduler or the single-transfer engine in PR #6. No AI, network, model assets, financial decisions, or execution API. Separate branch from main; no edits to behaviors/, rig-lab/, handoffs/, or index.html.

## Integration contract

- Use one coordinator for the scene; time is monotonic milliseconds (e.g. performance.now()). enqueue({id,mode:'simulation',kind,agents,stations,expiresAt}, now) accepts market.signal, risk.alert, scenario.update only. agents is an ordered list of 2–5 distinct operator IDs, stations has equal length, with the first source then one dock per receiver. A single original event ID remains stable throughout. Route selection is a presentation decision, not an investment recommendation.
- claim(now,{agents:busyAgentIds,stations:busyStationIds}) returns one lease, or null. Repeat until no lease remains. Claims reserve both agents and both stations, with risk-first queued priority and FIFO tie-breaks. A busy high-priority job does not prevent independent work. The existing dashboard scheduler must honor active leases and provide its own reservations as blocked resources. This is not wired into it yet.
- Navigate both agents and confirm the sender physically retrieved the original event from its source. Only then call confirmPickup(lease.token,{eventId:lease.eventId,source:lease.source,owner:lease.from,confirmed:true},now). Use the unique lease token as the single-transfer core's id and keep eventId as the original event reference. Never use desired coordinates as evidence of a measured pickup/catch. If the source object is not available, cancel and reconcile without duplicating it.
- Run the existing handoff core using calibrated world anchors, measured receiver palm position, and dt in seconds. When it emits a docked/recovered event, the scene must first reconcile actual object placement/ownership and then call settle(token,{...coreEvent,eventId:lease.eventId,station:actualStationId,reconciled:true},now). On recovery before pickup, report status recovered, owner station, station source. After pickup, recovery permits the sender or the original source station. The adapter must not attest to contact it did not observe.
- Successful intermediate docks become the next source; a subsequent confirmed pickup is required before the next leg. No duplication or invisible station-to-hand transfer. Stations must manage event-specific docked evidence and expose busy/occupied state to claim; coordinator reserves stations only while a lease is active, not while docked evidence waits for the next leg. Route collisions and physical navigation remain the parent's responsibility.
- Poll cancellations(now) before dispatch. Timeouts and explicit cancel requests mark leases but **do not release resources** until the renderer confirms safe recovery or an already completed dock. Never force-unlock a stuck rig without reconciling custody. A late dock after cancellation terminates the chain at the actual dock instead of replaying. Queue expiry does not discard the safely docked evidence. Urgent risk presentation never waits for this queue: actual risk system remains independent.
- snapshot() exposes defensive copies of queued/active/history. Defaults: 32 unfinished jobs, 2 simultaneous leases, 15s lease limit and 512 terminal history IDs. Deduplication is session-local and bounded; upstream authoritative event IDs, reconnect replay and durable audit remain the parent's responsibility. No automatic retry after a miss (review and resubmit under a distinct presentation ID only if appropriate). No preemption of active movement without explicit reconciliation.

Example:
```js
const c = OracleRelayCoordinator.create();
c.enqueue({id:'signal-42',mode:'simulation',kind:'market.signal',
 agents:['ruby','diamond','emerald','amethyst'],
 stations:['momentum','market','risk','scenario'],expiresAt:20000},0);
const lease = c.claim(0,{agents:[],stations:[]});
// Scene navigates and verifies pickup, then starts PR #6 core with id: lease.token.
```

## Tests

`node --test coordination/tests/relay-coordinator.test.cjs`

The exact suite function was executed against the implementation in a JS runtime before writing these files. Node runner and actual browser/3D integration not independently tested by this author. No device, asset, animation, real trade, or performance validation claimed. Next: wire a scene adapter after PR #6 review, verify both reservation systems, add real-rig integration tests including cancellation at catch/dock and high-volume bursts, and measure mobile performance.

Rollback: remove/revert the isolated coordination/ directory; no existing runtime imports it.

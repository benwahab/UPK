# UPK road routing

## Current production provider

HeiGIT / openrouteservice remains the active production provider. Its secret is `ORS_API_KEY`. The current public quota and terms must be rechecked before scaling. Directions requests explicitly use `preference: "shortest"` for all three supported profiles (car, walking and cycling), to reduce unnecessary detours rather than defaulting to the recommended/time-oriented route. This still respects the routable road graph and profile restrictions; it cannot identify temporary real-world obstacles that are absent from OpenStreetMap. During navigation, the existing GPS off-route detector triggers automatic recalculation from the user's current position after three accurate fixes beyond 80 m, with a 15-second cooldown.

## Valhalla integration status

The Worker now has a private Durable Object binding named `VALHALLA`. The `ValhallaContainer` class starts a pinned Valhalla container image, waits for the Valhalla `/status` endpoint to become healthy, and forwards only server-side route requests to port 8002. A three-name Durable Object pool is selected randomly; each instance rejects excess concurrent requests instead of building an unbounded queue.

The initial test size is `standard-4` (4 vCPU, 12 GiB RAM, 20 GB disk), with four Valhalla server threads and a per-instance cap of three simultaneous routes. This is the largest standard Cloudflare Container size, selected to leave more headroom for graph loading and routing; it is not yet certified by a measured Niger graph build or load test. The image still downloads and builds the Niger OSM graph at startup. This is test bootstrap only: the graph must be built reproducibly and packaged or restored from a versioned snapshot/artifact before production. Cloudflare snapshots are beta, image-bound and expire after 30 days unless restored. Do not point production traffic at Valhalla yet.

- `ROUTING_PROVIDER` is unset or `heigit` by default; this preserves current production behavior.
- `ROUTING_PROVIDER=valhalla` selects the private Durable Object adapter.
- The `VALHALLA` binding is private to the Worker; the browser never receives a container URL.
- An unknown provider or missing binding fails closed; it does not silently switch providers.
- HeiGIT remains available as the explicit configuration rollback.

The adapter maps driving, walking and cycling to `auto`, `pedestrian` and `bicycle`; decodes Valhalla polyline6 geometry; converts kilometers to meters; and normalizes maneuver instructions through UPK's French/English/Arabic instruction builder.

## Niger graph distribution design

The current startup download/build is only a bootstrap and must not be used by normal route requests in production. The intended distribution flow is:

1. A controlled warm/build operation starts one designated builder instance (initially the named pool member `niger-0`) using the pinned container image and the dated Geofabrik Niger PBF source.
2. The builder creates the Valhalla graph and its indexed `valhalla_tiles.tar` package once. The build record must include the source PBF timestamp/checksum, image digest, Valhalla version, build settings and graph version.
3. Only after `/status` succeeds and a small set of known test routes passes, the builder calls Cloudflare `snapshotContainer()` and stores the returned snapshot handle in its Durable Object storage.
4. The other pool members retrieve that handle from the builder and start with `containerSnapshot` (not `image`). The snapshot already contains the graph filesystem; the container entrypoint starts again after restore, so runtime settings must use the existing tile archive (`use_tiles_ignore_pbf=True`, `force_rebuild=False`) and must not download the PBF or rebuild the graph.
5. All pool members must use the exact image version that created the snapshot. An image upgrade or graph-data update requires a new build, validation and snapshot before any pool member is moved to it.
6. A failed, missing, expired or incompatible snapshot must never trigger a long graph build in a visitor's route request. Return a fast temporary-unavailable response and leave the builder/warm operation to recover the pool.

The snapshot is a filesystem checkpoint, not a running server: it does not preserve memory or processes, and the image entrypoint runs again after restoration. Snapshot handles are immutable, tied to the source image, limited to 20 GB and have a 30-day TTL that is refreshed by restoration. The graph archive and full filesystem snapshot must be measured against that limit. A scheduled renewal/rebuild procedure is still required for long idle periods; it must be tested before relying on snapshots as the only graph copy. Cloudflare's snapshot feature remains beta, so a versioned graph artifact in durable storage should remain the recovery path if snapshot behavior or limits prove unsuitable.

This design deliberately uses one builder rather than having all three instances download and build the same Niger graph concurrently. It also keeps graph preparation outside the visitor's critical path.

### Implemented builder workflow (not yet deployed)

- A Super Admin-only, same-origin `POST /internal/valhalla/warm` on `superadmin.universpk.com` starts the named builder. It returns `202 Accepted`; it does not keep the HTTP request open while the graph is built.
- The builder Durable Object schedules an alarm, checks the Valhalla health endpoint, then runs a known Niamey-to-Niamey route before publishing a snapshot. An unverified graph is never shared.
- `GET /internal/valhalla/status` on the same Super Admin host reports builder health, build progress and whether a snapshot is published.
- Pool members other than the builder fetch the snapshot handle from `niger-0` and restore it with outbound Internet disabled. A route request cannot trigger a graph build; if no published snapshot is available, it fails quickly.
- The builder schedules a snapshot restore and health check every 20 days, ahead of Cloudflare's 30-day implicit TTL. A successful check creates a fresh immutable snapshot and schedules the next renewal.
- If graph creation or restoration fails, the system does not publish an invalid snapshot or silently switch providers. Recovery requires an explicit administrative retry.

This workflow is implemented in the repository but has not yet been deployed or exercised against a live Cloudflare Container. The Niamey sample route, graph build duration, snapshot size, snapshot restoration and renewal alarms still require live validation.

## Privacy and operational invariants

- Route coordinates are validated against Niger's D1 ADM0 boundary before either provider is called.
- GPS coordinates are sent only after the visitor explicitly requests an itinerary.
- The browser never calls either routing provider directly.
- Existing rate limiting and no-store behavior remain in place.
- No straight-line or fabricated route is used as a fallback.
- HeiGIT must remain configured until Valhalla has passed coverage, correctness, performance, failure and cost tests and the user explicitly authorizes the migration.

## Cold-start behaviour (19/12/2026)

Cause of slow itineraries: the Valhalla containers sleep after 10 minutes without traffic, and a cold request used to wait up to ~12 s (7 s readiness wait per pool member) before HeiGIT answered. Now `requestValhallaRoute` checks pool health first: if no instance is awake it fails immediately (`VALHALLA_UNAVAILABLE`, so HeiGIT answers at once) and wakes **one** instance (`niger-0`, via the private `/_wake` endpoint, from the published snapshot, in the background through `waitUntil`). Only awake instances are tried; awake-but-saturated pools return `VALHALLA_BUSY` (HeiGIT answers) and wake one more sleeping instance in the background (scale-out, never more than one per request). Each request logs `{event:"routing", provider, outcome, valhallaMs, totalMs, profile}` (no coordinates) to measure real latencies in Workers observability.
Open decision: keep one instance warm during the day (costs more than the included container allowance for a `standard-4`) or use a smaller instance size.

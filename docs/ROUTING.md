# UPK road routing

## Current production provider

HeiGIT / openrouteservice remains the active production provider. Its secret is `ORS_API_KEY`. The current public quota and terms must be rechecked before scaling.

## Valhalla integration status

The Worker now has a private Durable Object binding named `VALHALLA`. The `ValhallaContainer` class starts a pinned Valhalla container image, waits for the Valhalla `/status` endpoint to become healthy, and forwards only server-side route requests to port 8002. A three-name Durable Object pool is selected randomly; each instance rejects excess concurrent requests instead of building an unbounded queue.

The initial test size is `standard-4` (4 vCPU, 12 GiB RAM, 20 GB disk), with four Valhalla server threads and a per-instance cap of three simultaneous routes. This is the largest standard Cloudflare Container size, selected to leave more headroom for graph loading and routing; it is not yet certified by a measured Niger graph build or load test. The image still downloads and builds the Niger OSM graph at startup. This is test bootstrap only: the graph must be built reproducibly and packaged or restored from a versioned snapshot/artifact before production. Cloudflare snapshots are beta, image-bound and expire after 30 days unless restored. Do not point production traffic at Valhalla yet.

- `ROUTING_PROVIDER` is unset or `heigit` by default; this preserves current production behavior.
- `ROUTING_PROVIDER=valhalla` selects the private Durable Object adapter.
- The `VALHALLA` binding is private to the Worker; the browser never receives a container URL.
- An unknown provider or missing binding fails closed; it does not silently switch providers.
- HeiGIT remains available as the explicit configuration rollback.

The adapter maps driving, walking and cycling to `auto`, `pedestrian` and `bicycle`; decodes Valhalla polyline6 geometry; converts kilometers to meters; and normalizes maneuver instructions through UPK's French/English/Arabic instruction builder.

## Privacy and operational invariants

- Route coordinates are validated against Niger's D1 ADM0 boundary before either provider is called.
- GPS coordinates are sent only after the visitor explicitly requests an itinerary.
- The browser never calls either routing provider directly.
- Existing rate limiting and no-store behavior remain in place.
- No straight-line or fabricated route is used as a fallback.
- HeiGIT must remain configured until Valhalla has passed coverage, correctness, performance, failure and cost tests and the user explicitly authorizes the migration.

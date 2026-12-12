# UPK road routing

## Current production provider

HeiGIT / openrouteservice remains the active production provider. Its secret is `ORS_API_KEY`. The current public quota and terms must be rechecked before scaling.

## Valhalla integration status

The Worker now has a private Durable Object binding named `VALHALLA`. The `ValhallaContainer` class starts a pinned Valhalla container image, waits for the Valhalla `/status` endpoint to become healthy, and forwards only server-side route requests to port 8002. A three-name Durable Object pool is selected randomly; each instance rejects excess concurrent requests instead of building an unbounded queue.

The Container image currently downloads and builds the Niger OSM graph when it starts. This is an integration/test bootstrap, not a production-ready graph distribution strategy: a cold start may take several minutes and the container filesystem is ephemeral. Before production use, the graph must be built reproducibly and packaged or restored from durable, versioned storage, then the pool must be pre-warmed and load-tested. Do not point production traffic at Valhalla yet.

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

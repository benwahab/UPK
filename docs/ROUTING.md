# UPK road routing

## Current production provider

HeiGIT / openrouteservice remains the active production provider. Its secret is `ORS_API_KEY`. The current public quota and terms must be rechecked before scaling.

## Provider adapter preparation

The server-side routing contract is implemented in `apps/web/src/lib/routing.server.ts`. Provider selection is controlled only by Worker environment configuration:

- `ROUTING_PROVIDER` is unset or `heigit` by default; this preserves the current production behavior.
- `ROUTING_PROVIDER=valhalla` selects the Valhalla adapter.
- `VALHALLA_URL` is the private server-side base URL of the Valhalla service. It is never exposed to the browser.
- An unknown provider or a missing Valhalla URL fails closed; it does not silently switch providers.

The Valhalla adapter maps UPK's driving, walking and cycling profiles to `auto`, `pedestrian` and `bicycle`. It decodes Valhalla's encoded polyline6 geometry, converts kilometers to meters, normalizes maneuver instructions to the UPK French/English/Arabic instruction builder, and rejects malformed or missing routes.

**This adapter is not yet connected to a deployed Cloudflare Container.** No container binding, container, secret, hostname, database migration or paid resource has been created. Do not set `ROUTING_PROVIDER=valhalla` until a private Valhalla service is deployed and the route tests have passed.

## Privacy and operational invariants

- Route coordinates are validated against Niger's D1 ADM0 boundary before either provider is called.
- GPS coordinates are sent only after the visitor explicitly requests an itinerary.
- The browser never calls either routing provider directly.
- Existing rate limiting and no-store behavior remain in place.
- No straight-line or fabricated route is used as a fallback.
- HeiGIT must remain configured until Valhalla has passed coverage, correctness, performance, failure and cost tests and the user explicitly authorizes the migration.

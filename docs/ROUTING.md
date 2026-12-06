# UPK road routing

## Provider

UPK uses OpenRouteService (HeiGIT) for on-demand road routing over OpenStreetMap data. The public OSRM and Valhalla demo servers are not production dependencies: their operators explicitly describe them as best-effort demo services with rate limits and no uptime guarantees.

OpenRouteService was selected for the first production integration because it supports driving, walking and cycling profiles, route geometry, distance, duration and turn-by-turn steps. Its standard API currently publishes a quota of 2,000 directions requests per day and 40 per minute; quotas and terms must be rechecked before scaling. API documentation: https://giscience.github.io/openrouteservice/api-reference/endpoints/directions/requests-and-return-types

The current public API host is `api.heigit.org`. Do not use the deprecated `api.openrouteservice.org` host.

## Configuration

Create an API key in the HeiGIT account and configure it only as a Cloudflare Worker secret named `ORS_API_KEY`. Never add the key to source code, `wrangler.toml`, browser bundles, query strings, logs, or GitHub Actions output.

The application exposes the `routing.calculate` mutation through the existing `/api/trpc` endpoint. It:
- accepts origin and destination coordinates only when a visitor explicitly asks for an itinerary;
- accepts only driving, walking or cycling profiles;
- checks that both endpoints are inside Niger using the local ADM0 boundary;
- applies a per-IP rate limit;
- calls HeiGIT server-side, keeping the API key out of the browser;
- returns route distance, estimated duration, geometry and turn instructions;
- uses `no-store` because requests contain precise GPS coordinates.

The route page displays the route map on phones, tablets and desktop. After the visitor explicitly starts navigation, the browser watches the GPS position while UPK remains open and active, moves the current-position marker, keeps the map centered on the visitor, highlights the estimated current instruction, and estimates remaining distance and time from route progress. If the visitor moves more than 80 m from the route geometry, UPK offers a manual route recalculation. Arrival is indicated when the GPS position is within approximately 35 m of the destination. These thresholds are approximate and depend on GPS accuracy. The estimate does not include live traffic.

## Privacy and attribution

The browser's precise GPS coordinates are sent to UPK only after the visitor presses the route button. UPK then sends the origin and destination coordinates to HeiGIT to calculate the route. Do not prefetch routes or calculate them automatically.

Display `© OpenStreetMap contributors` attribution with route results and map tiles. Route data and road coverage depend on OpenStreetMap and the routing provider's graph updates. GPS guidance is foreground-only: browser/PWA background execution and screen-lock tracking are not guaranteed. This is visual GPS guidance with step instructions, not voice-guided turn-by-turn navigation.

## Operations

The public API quota is not a reliability guarantee. Monitor upstream 429/5xx responses and route consumption. If UPK outgrows the free quota or needs a service-level guarantee, compare a paid hosted plan with self-hosting a Niger-only extract. Do not fall back silently to straight-line distance or demo routing.

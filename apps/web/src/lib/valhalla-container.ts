import { DurableObject } from "cloudflare:workers";

const PORT = 8002;
const MAX_CONCURRENT_ROUTES = 2;
const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000;
const STARTUP_ATTEMPTS = 600;

export class ValhallaContainer extends DurableObject<Env> {
  private ready = false;
  private starting: Promise<void> | undefined;
  private activeRoutes = 0;

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/_warm" && request.method === "POST") {
      try {
        await this.ensureReady();
        return Response.json({ ready: true });
      } catch {
        return Response.json({ ready: false }, { status: 503 });
      }
    }

    if (url.pathname !== "/route" || request.method !== "POST") {
      return new Response("Not found", { status: 404 });
    }
    if (!(request.headers.get("content-type") ?? "").includes("application/json")) {
      return Response.json({ error: "JSON required" }, { status: 415 });
    }
    const contentLength = Number(request.headers.get("content-length") ?? "0");
    if (Number.isFinite(contentLength) && contentLength > 16_384) {
      return Response.json({ error: "Request too large" }, { status: 413 });
    }
    if (this.activeRoutes >= MAX_CONCURRENT_ROUTES) {
      return Response.json({ error: "Valhalla instance is busy" }, {
        status: 429,
        headers: { "retry-after": "5", "cache-control": "no-store" },
      });
    }

    try {
      await this.startIfNeeded();
      if (!this.ready && !(await this.probeReadiness())) {
        return Response.json({ error: "Valhalla instance is starting" }, {
          status: 503,
          headers: { "retry-after": "15", "cache-control": "no-store" },
        });
      }
    } catch {
      return Response.json({ error: "Valhalla instance unavailable" }, {
        status: 503,
        headers: { "retry-after": "15", "cache-control": "no-store" },
      });
    }

    this.activeRoutes += 1;
    try {
      const forwardedUrl = new URL(request.url);
      forwardedUrl.protocol = "http:";
      forwardedUrl.host = "container";
      const forwarded = new Request(forwardedUrl, request);
      forwarded.headers.delete("host");
      const response = await this.ctx.container!.getTcpPort(PORT).fetch(forwarded, {
        signal: AbortSignal.timeout(12_000),
      });
      if (response.status >= 500) this.ready = false;
      return response;
    } catch {
      this.ready = false;
      return Response.json({ error: "Valhalla instance unavailable" }, {
        status: 503,
        headers: { "retry-after": "15", "cache-control": "no-store" },
      });
    } finally {
      this.activeRoutes -= 1;
    }
  }

  private async startIfNeeded(): Promise<void> {
    const container = this.ctx.container!;
    await container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS);
    if (container.running) return;
    this.ready = false;
    container.start({
      image: container.images.base,
      instance: "standard-2",
      enableInternet: true,
      env: {
        tile_urls: "https://download.geofabrik.de/africa/niger-latest.osm.pbf",
        server_threads: "2",
        build_elevation: "False",
        build_admins: "False",
        build_time_zones: "False",
        build_transit: "False",
        build_tar: "True",
        use_tiles_ignore_pbf: "False",
        force_rebuild: "False",
      },
    });
  }

  private async probeReadiness(): Promise<boolean> {
    try {
      const response = await this.ctx.container!.getTcpPort(PORT).fetch("http://container/status", {
        signal: AbortSignal.timeout(1_000),
      });
      await response.body?.cancel();
      this.ready = response.ok;
    } catch {
      this.ready = false;
    }
    return this.ready;
  }

  private async ensureReady(): Promise<void> {
    if (this.ready) return;
    this.starting ??= this.startAndWaitForHealth().finally(() => {
      this.starting = undefined;
    });
    await this.starting;
  }

  private async startAndWaitForHealth(): Promise<void> {
    await this.startIfNeeded();
    let lastError: unknown;
    for (let attempt = 0; attempt < STARTUP_ATTEMPTS; attempt += 1) {
      if (await this.probeReadiness()) return;
      lastError = new Error("Valhalla health endpoint is not ready yet");
      await scheduler.wait(1_000);
    }
    throw new Error("Valhalla did not become ready within ten minutes", { cause: lastError });
  }
}

import { DurableObject } from "cloudflare:workers";

const PORT = 8002;
const MAX_CONCURRENT_ROUTES = 3;
const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000;
const BUILDER_NAME = "niger-0";

type ContainerSnapshotHandle = {
  id: string;
  size: number;
  name?: string;
};

type ValhallaNamespace = {
  getByName(id: string): {
    fetch(request: RequestInfo | URL, init?: RequestInit): Promise<Response>;
  };
  idFromName(id: string): { toString(): string };
};

export class ValhallaContainer extends DurableObject<Env> {
  private ready = false;
  private activeRoutes = 0;

  private get namespace(): ValhallaNamespace {
    return this.env.VALHALLA as unknown as ValhallaNamespace;
  }

  private get isBuilder(): boolean {
    return this.ctx.id.toString() === this.namespace.idFromName(BUILDER_NAME).toString();
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/_warm" && request.method === "POST") {
      if (!this.isBuilder) return new Response("Not found", { status: 404 });
      try {
        const existing = await this.ctx.storage.get<ContainerSnapshotHandle>("valhalla-snapshot");
        if (existing) {
          await this.startIfNeeded(false);
          if (await this.probeReadiness()) {
            return Response.json({
              ready: true,
              snapshotId: existing.id,
              snapshotSize: existing.size,
            }, { headers: { "cache-control": "no-store" } });
          }
          const renewalStartedAt = await this.ctx.storage.get<number>("valhalla-snapshot-renewal-started-at");
          if (typeof renewalStartedAt !== "number") {
            await this.ctx.storage.put("valhalla-snapshot-renewal-started-at", Date.now());
          }
          await this.ctx.storage.setAlarm(Date.now() + 5_000);
          return Response.json({ accepted: true, status: "restoring" }, {
            status: 202,
            headers: { "cache-control": "no-store", "retry-after": "10" },
          });
        }
        await this.startIfNeeded(true);
        const startedAt = await this.ctx.storage.get<number>("valhalla-build-started-at");
        if (!startedAt) {
          await this.ctx.storage.put("valhalla-build-started-at", Date.now());
        }
        await this.ctx.storage.setAlarm(Date.now() + 5_000);
        return Response.json({ accepted: true, status: "building" }, {
          status: 202,
          headers: { "cache-control": "no-store", "retry-after": "10" },
        });
      } catch (error) {
        console.error("UPK Valhalla builder start failed inside Durable Object.", error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : { error: String(error) });
        return Response.json({ ready: false, error: "Valhalla builder could not start" }, {
          status: 503,
          headers: { "cache-control": "no-store" },
        });
      }
    }

    if (url.pathname === "/_status" && request.method === "GET") {
      if (!this.isBuilder) return new Response("Not found", { status: 404 });
      const snapshot = await this.ctx.storage.get<ContainerSnapshotHandle>("valhalla-snapshot");
      const startedAt = await this.ctx.storage.get<number>("valhalla-build-started-at");
      const healthy = await this.probeReadiness();
      return Response.json({
        healthy,
        graphPublished: Boolean(snapshot),
        snapshotId: snapshot?.id ?? null,
        snapshotSize: snapshot?.size ?? null,
        building: typeof startedAt === "number",
        buildStartedAt: startedAt ?? null,
      }, { headers: { "cache-control": "no-store" } });
    }

    if (url.pathname === "/_wake" && request.method === "POST") {
      // Réveil en arrière-plan depuis un snapshot publié ; jamais de construction du graphe ici.
      try {
        await this.startIfNeeded(false);
        return Response.json({ waking: true }, { status: 202, headers: { "cache-control": "no-store" } });
      } catch {
        return Response.json({ waking: false }, { status: 503, headers: { "cache-control": "no-store" } });
      }
    }

    if (url.pathname === "/_health" && request.method === "GET") {
      const running = this.ctx.container!.running;
      const healthy = running ? await this.probeReadiness() : false;
      return Response.json({
        ready: healthy,
        running,
        activeRoutes: this.activeRoutes,
        capacity: MAX_CONCURRENT_ROUTES,
      }, {
        status: healthy ? 200 : 503,
        headers: { "cache-control": "no-store" },
      });
    }

    if (url.pathname === "/_snapshot" && request.method === "GET") {
      if (!this.isBuilder) return new Response("Not found", { status: 404 });
      const snapshot = await this.ctx.storage.get<ContainerSnapshotHandle>("valhalla-snapshot");
      if (!snapshot) {
        return Response.json({ ready: false }, {
          status: 503,
          headers: { "cache-control": "no-store", "retry-after": "30" },
        });
      }
      return Response.json(snapshot, { headers: { "cache-control": "no-store" } });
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

    this.activeRoutes += 1;
    try {
      // Route requests may restore a published graph snapshot, but must never
      // trigger the long Niger PBF download/build reserved for /_warm.
      await this.startIfNeeded(false);
      if (!this.ready && !(await this.waitForReadiness(7_000))) {
        return Response.json({ error: "Valhalla instance is starting" }, {
          status: 503,
          headers: { "retry-after": "5", "cache-control": "no-store" },
        });
      }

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

  private async getPublishedSnapshot(): Promise<ContainerSnapshotHandle | undefined> {
    if (this.isBuilder) {
      return this.ctx.storage.get<ContainerSnapshotHandle>("valhalla-snapshot");
    }
    try {
      const builder = this.namespace.getByName(BUILDER_NAME);
      const response = await builder.fetch("https://valhalla.internal/_snapshot", {
        signal: AbortSignal.timeout(1_000),
      });
      if (!response.ok) return undefined;
      const snapshot = await response.json() as ContainerSnapshotHandle;
      return typeof snapshot.id === "string" && typeof snapshot.size === "number"
        ? snapshot
        : undefined;
    } catch {
      return undefined;
    }
  }

  private async startIfNeeded(allowGraphBuild: boolean): Promise<void> {
    const container = this.ctx.container!;
    if (container.running) {
      await container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS);
      return;
    }

    const snapshot = await this.getPublishedSnapshot();
    this.ready = false;
    if (snapshot) {
      container.start({
        containerSnapshot: snapshot,
        instance: "standard-4",
        enableInternet: false,
        env: {
          server_threads: "4",
          build_elevation: "False",
          build_admins: "False",
          build_time_zones: "False",
          build_transit: "False",
          build_tar: "False",
          use_tiles_ignore_pbf: "True",
          force_rebuild: "False",
        },
      });
      await container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS);
      return;
    }

    if (!allowGraphBuild || !this.isBuilder) {
      throw new Error("A validated Niger Valhalla graph snapshot is not available");
    }

    // Only the explicit builder warm-up may download OSM and construct the graph.
    container.start({
      image: container.images.base,
      instance: "standard-4",
      enableInternet: true,
      env: {
        tile_urls: "https://download.geofabrik.de/africa/niger-latest.osm.pbf",
        server_threads: "4",
        build_elevation: "False",
        build_admins: "False",
        build_time_zones: "False",
        build_transit: "False",
        build_tar: "True",
        use_tiles_ignore_pbf: "False",
        force_rebuild: "False",
      },
    });
    await container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS);
  }

  private async waitForReadiness(timeoutMs: number): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (await this.probeReadiness()) return true;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    return false;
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

  override async alarm(): Promise<void> {
    if (!this.isBuilder) return;

    const startedAt = await this.ctx.storage.get<number>("valhalla-build-started-at");
    if (typeof startedAt === "number") {
      if (await this.probeReadiness()) {
        try {
          await this.verifySampleRoute();
          const snapshot = await this.ctx.container!.snapshotContainer({ name: "upk-niger-valhalla-v1" });
          await this.ctx.storage.put("valhalla-snapshot", snapshot);
          await this.ctx.storage.delete("valhalla-build-started-at");
          await this.ctx.storage.setAlarm(Date.now() + 20 * 24 * 60 * 60 * 1000);
        } catch {
          // Retry transient validation/snapshot failures, but never keep a paid
          // builder warm indefinitely when snapshot publication is broken.
          if (Date.now() - startedAt >= 10 * 60 * 1000) {
            await this.ctx.storage.delete("valhalla-build-started-at");
            return;
          }
          await this.ctx.storage.setAlarm(Date.now() + 60_000);
        }
        return;
      }
      if (Date.now() - startedAt >= 10 * 60 * 1000) {
        await this.ctx.storage.delete("valhalla-build-started-at");
        return;
      }
      await this.ctx.storage.setAlarm(Date.now() + 10_000);
      return;
    }

    const renewalStartedAt = await this.ctx.storage.get<number>("valhalla-snapshot-renewal-started-at");
    if (typeof renewalStartedAt === "number") {
      if (await this.probeReadiness()) {
        try {
          await this.verifySampleRoute();
          const refreshed = await this.ctx.container!.snapshotContainer({ name: "upk-niger-valhalla-v1" });
          await this.ctx.storage.put("valhalla-snapshot", refreshed);
          await this.ctx.storage.delete("valhalla-snapshot-renewal-started-at");
          await this.ctx.storage.setAlarm(Date.now() + 20 * 24 * 60 * 60 * 1000);
        } catch {
          await this.ctx.storage.delete("valhalla-snapshot-renewal-started-at");
          await this.ctx.storage.setAlarm(Date.now() + 24 * 60 * 60 * 1000);
        }
        return;
      }
      if (Date.now() - renewalStartedAt >= 10 * 60 * 1000) {
        await this.ctx.storage.delete("valhalla-snapshot-renewal-started-at");
        await this.ctx.storage.setAlarm(Date.now() + 24 * 60 * 60 * 1000);
        return;
      }
      await this.ctx.storage.setAlarm(Date.now() + 10_000);
      return;
    }

    const snapshot = await this.ctx.storage.get<ContainerSnapshotHandle>("valhalla-snapshot");
    if (!snapshot) return;
    try {
      await this.startIfNeeded(false);
      await this.ctx.storage.put("valhalla-snapshot-renewal-started-at", Date.now());
      await this.ctx.storage.setAlarm(Date.now() + 10_000);
    } catch {
      await this.ctx.storage.setAlarm(Date.now() + 24 * 60 * 60 * 1000);
    }
  }

  private async verifySampleRoute(): Promise<void> {
    const response = await this.ctx.container!.getTcpPort(PORT).fetch("http://container/route", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        locations: [
          { lat: 13.5115, lon: 2.1250 },
          { lat: 13.5140, lon: 2.1200 },
        ],
        costing: "auto",
        units: "kilometers",
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) throw new Error("Valhalla sample route failed");
    const payload = await response.json() as {
      trip?: { summary?: { length?: number; time?: number } };
    };
    if (!Number.isFinite(payload.trip?.summary?.length) ||
        !Number.isFinite(payload.trip?.summary?.time)) {
      throw new Error("Valhalla sample route returned no valid trip");
    }
  }
}

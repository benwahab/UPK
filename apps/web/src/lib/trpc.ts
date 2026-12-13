import { createTRPCClient, httpBatchLink } from "@trpc/client";
import type { AppRouter } from "@upk/api";
import { resilientFetch } from "./resilient-fetch";

let client: ReturnType<typeof createTRPCClient<AppRouter>> | null = null;

export function getTrpcClient() {
  client ??= createTRPCClient<AppRouter>({
    links: [httpBatchLink({ url: "/api/trpc", fetch: (url, options) => resilientFetch(url, options as RequestInit) })],
  });
  return client;
}

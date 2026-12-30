import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { backoffDelayMs } from "@upk/domain";
import { RouteError } from "./components/route-error";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        // Réseau faible : on réessaie, sauf pour une erreur définitive du client (4xx).
        retry: (failureCount, error) => {
          const status = (error as { data?: { httpStatus?: number } } | null)?.data?.httpStatus;
          if (typeof status === "number" && status >= 400 && status < 500) return false;
          return failureCount < 3;
        },
        retryDelay: (attempt) => backoffDelayMs(attempt),
        refetchOnReconnect: true,
      },
    },
  });
  return createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreload: "intent",
    // Les données préchargées au survol ou au toucher sont réutilisées au clic (30 s) ;
    // avec 0, elles étaient jetées aussitôt et la page se rechargeait à chaque navigation.
    defaultPreloadStaleTime: 30_000,
    defaultStaleTime: 30_000,
    defaultPendingMs: 0,
    defaultErrorComponent: ({ error }) => <RouteError error={error} />,
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}

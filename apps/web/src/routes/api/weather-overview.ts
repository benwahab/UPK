import { createFileRoute } from "@tanstack/react-router";
import { handleWeatherOverview } from "./weather-handler";

export const Route = createFileRoute("/api/weather-overview")({
  server: {
    handlers: {
      GET: ({ request }) => handleWeatherOverview(request),
    },
  },
});

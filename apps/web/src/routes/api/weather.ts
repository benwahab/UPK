import { createFileRoute } from "@tanstack/react-router";
import { handleWeatherGet } from "./weather-handler";

export const Route = createFileRoute("/api/weather")({
  server: {
    handlers: {
      GET: ({ request }) => handleWeatherGet(request),
    },
  },
});

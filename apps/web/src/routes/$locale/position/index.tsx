import { createFileRoute } from "@tanstack/react-router";
import { localeSchema } from "@upk/domain";
import { StaticPositionPage } from "../../../components/position-viewer";

function coordinate(value: unknown, min: number, max: number): number | undefined {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(number) && number >= min && number <= max ? number : undefined;
}

export const Route = createFileRoute("/$locale/position/")({
  validateSearch: (search: Record<string, unknown>) => {
    const lat = coordinate(search.lat, -90, 90);
    const lng = coordinate(search.lng, -180, 180);
    return { ...(lat !== undefined ? { lat } : {}), ...(lng !== undefined ? { lng } : {}) };
  },
  head: () => ({ meta: [{ title: "UPK" }, { name: "robots", content: "noindex" }] }),
  component: PositionRoute,
});

function PositionRoute() {
  const { locale } = Route.useParams();
  const { lat, lng } = Route.useSearch();
  return <StaticPositionPage locale={localeSchema.parse(locale)} lat={lat} lng={lng} />;
}

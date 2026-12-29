import { createFileRoute } from "@tanstack/react-router";
import { localeSchema } from "@upk/domain";
import { absoluteUrl } from "../../../lib/site";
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
  head: ({ params }) => {
    const locale = params.locale === "en" || params.locale === "ar" ? params.locale : "fr";
    const title = { fr: "Position partagée — UPK", en: "Shared location — UPK", ar: "موقع مشارَك — UPK" }[locale];
    const description = { fr: "Ouvrez cette position sur la carte UPK.", en: "Open this location on the UPK map.", ar: "افتح هذا الموقع على خريطة UPK." }[locale];
    return {
      meta: [
        { title },
        { name: "robots", content: "noindex" },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:image", content: absoluteUrl("/og-position.png") },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        { name: "twitter:image", content: absoluteUrl("/og-position.png") },
      ],
    };
  },
  component: PositionRoute,
});

function PositionRoute() {
  const { locale } = Route.useParams();
  const { lat, lng } = Route.useSearch();
  return <StaticPositionPage locale={localeSchema.parse(locale)} lat={lat} lng={lng} />;
}

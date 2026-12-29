import { createFileRoute } from "@tanstack/react-router";
import { localeSchema } from "@upk/domain";
import { absoluteUrl } from "../../../lib/site";
import { LivePositionPage } from "../../../components/position-viewer";

export const Route = createFileRoute("/$locale/position/$id")({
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
  component: LivePositionRoute,
});

function LivePositionRoute() {
  const { locale, id } = Route.useParams();
  return <LivePositionPage locale={localeSchema.parse(locale)} id={id} />;
}

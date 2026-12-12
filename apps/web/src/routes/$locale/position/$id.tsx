import { createFileRoute } from "@tanstack/react-router";
import { localeSchema } from "@upk/domain";
import { LivePositionPage } from "../../../components/position-viewer";

export const Route = createFileRoute("/$locale/position/$id")({
  head: () => ({ meta: [{ title: "UPK" }, { name: "robots", content: "noindex" }] }),
  component: LivePositionRoute,
});

function LivePositionRoute() {
  const { locale, id } = Route.useParams();
  return <LivePositionPage locale={localeSchema.parse(locale)} id={id} />;
}

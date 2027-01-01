import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { localeSchema } from "@upk/domain";
import { t } from "@upk/i18n";
import { useDocumentTitle } from "../../../lib/use-document-title";
import { AdminShell } from "../../../components/admin-sidebar";
import { Alert, Button, EmptyState, PageHeader } from "../../../components/dashboard/ui";

type LibraryVideo = {
  id: string; uid: string; title: string; href: string; active: boolean; expired?: boolean; source: "upk_advertising" | "professional";
  status?: string; createdAt?: string; expiresOn?: string; durationSeconds?: number | null; createdById?: string; createdByRole?: string;
  establishmentId?: string; storeName?: string; publisherId?: string; publisherName?: string; publisherEmail?: string; ownerId?: string; ownerName?: string; ownerEmail?: string;
};
type LibraryResponse = { advertising: LibraryVideo[]; professional: LibraryVideo[]; message?: string };

export const Route = createFileRoute("/$locale/admin/bibliotheque-video")({
  head: ({ params }) => { const locale = localeSchema.parse(params.locale); return { meta: [{ title: `Bibliothèque vidéo — ${t(locale, "app.name")}` }, { name: "robots", content: "noindex,nofollow" }] }; },
  component: VideoLibraryPage,
});

function VideoLibraryPage() {
  const { locale: rawLocale } = Route.useParams();
  const locale = localeSchema.parse(rawLocale);
  useDocumentTitle("Bibliothèque vidéo — UPK");
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "upk_advertising" | "professional" | "review">("all");
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["admin", "video-library"],
    queryFn: async () => {
      const response = await fetch("/api/admin-video-library", { credentials: "include", cache: "no-store" });
      const data = await response.json() as LibraryResponse;
      if (!response.ok) throw new Error(data.message ?? "Chargement impossible.");
      return data;
    },
    retry: false,
  });
  const remove = useMutation({
    mutationFn: async (video: LibraryVideo) => {
      const response = await fetch("/api/admin-video-library", {
        method: "DELETE", credentials: "include", headers: { "content-type": "application/json" },
        body: JSON.stringify({ source: video.source, id: video.id, uid: video.uid }),
      });
      const data = await response.json() as { message?: string };
      if (!response.ok) throw new Error(data.message ?? "Suppression impossible.");
    },
    onSuccess: async () => { setNotice("Vidéo supprimée de Cloudflare Stream et de la bibliothèque."); await queryClient.invalidateQueries({ queryKey: ["admin", "video-library"] }); },
  });
  const videos = [...(query.data?.professional ?? []), ...(query.data?.advertising ?? [])]
    .filter((video) => filter === "all" || (filter === "review" ? video.source === "professional" : video.source === filter))
    .filter((video) => {
      const term = search.trim().toLocaleLowerCase();
      if (!term) return true;
      return [video.title, video.uid, video.storeName, video.publisherName, video.publisherEmail,
        video.publisherId, video.ownerName, video.ownerEmail, video.ownerId, video.establishmentId, video.createdById]
        .some((value) => typeof value === "string" && value.toLocaleLowerCase().includes(term));
    });
  return <AdminShell locale={locale} active="videoLibrary">
    <div className="space-y-6">
      <PageHeader title="Bibliothèque vidéo" description="Retrouvez toutes les vidéos publicitaires UPK et celles publiées par les boutiques, avec leurs références d’origine." />
      {notice && <Alert>{notice}</Alert>}
      {query.isError && <Alert tone="danger">{query.error.message}</Alert>}
      {remove.isError && <Alert tone="danger">{remove.error.message}</Alert>}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant={filter === "all" ? "primary" : "secondary"} onClick={() => setFilter("all")}>Toutes ({(query.data?.advertising.length ?? 0) + (query.data?.professional.length ?? 0)})</Button>
        <Button variant={filter === "upk_advertising" ? "primary" : "secondary"} onClick={() => setFilter("upk_advertising")}>Publicités UPK ({query.data?.advertising.length ?? 0})</Button>
        <Button variant={filter === "professional" ? "primary" : "secondary"} onClick={() => setFilter("professional")}>Comptes professionnels ({query.data?.professional.length ?? 0})</Button>
        <Button variant={filter === "review" ? "primary" : "secondary"} onClick={() => setFilter("review")}>À contrôler ({query.data?.professional.length ?? 0})</Button>
        <Button variant="secondary" onClick={() => void query.refetch()} disabled={query.isFetching}>Actualiser</Button>
      </div>
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Rechercher une vidéo, une boutique ou une référence de compte</span>
        <input value={search} onChange={(event) => setSearch(event.target.value)}
          placeholder="Titre, boutique, e-mail, référence, Stream UID…"
          className="min-h-11 w-full rounded-xl border border-[var(--upk-border)] bg-[var(--upk-card)] px-3 text-sm" />
      </label>
      {query.isLoading ? <p className="text-sm text-[var(--upk-muted-fg)]">Chargement de la bibliothèque…</p> :
        videos.length === 0 ? <EmptyState title="Aucune vidéo" description="Les vidéos ajoutées depuis l’espace publicitaire et les comptes professionnels apparaîtront ici." /> :
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {videos.map((video) => <article key={video.source + ":" + video.id} className="overflow-hidden rounded-2xl border border-[var(--upk-border)] bg-[var(--upk-card)]">
            <div className="aspect-[9/16] max-h-[360px] bg-black">
              <iframe title={video.title} src={`https://iframe.videodelivery.net/${encodeURIComponent(video.uid)}`} className="h-full w-full" allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;" allowFullScreen loading="lazy" />
            </div>
            <div className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${video.source === "professional" ? "bg-blue-500/10 text-blue-700" : "bg-amber-500/10 text-amber-700"}`}>{video.source === "professional" ? "Compte professionnel" : "Publicité UPK"}</span>
                {video.source === "professional" && <span className="rounded-full bg-orange-500/10 px-2.5 py-1 text-xs font-semibold text-orange-700">À contrôler : lien avec la boutique</span>}
                {video.expired ? <span className="rounded-full bg-red-500/10 px-2.5 py-1 text-xs font-semibold text-red-700">Expirée · suppression à vérifier</span> : <span className="text-xs text-[var(--upk-muted-fg)]">{video.active ? "Active" : "En pause"}{video.status ? " · " + video.status : ""}</span>}
              </div>
              <h2 className="font-semibold">{video.title}</h2>
              {video.source === "professional" ? <div className="space-y-1 text-xs text-[var(--upk-muted-fg)]">
                <p><strong>Boutique :</strong> {video.storeName || "—"}</p>
                <p className="text-orange-700">Vérifiez que le contenu présente réellement les produits, services ou activités de cette boutique.</p>
                <p><strong>Compte éditeur :</strong> {video.publisherName || "Non identifié"}</p>
                <p><strong>E-mail éditeur :</strong> {video.publisherEmail || "—"}</p>
                <p><strong>Réf. compte éditeur :</strong> <code>{video.publisherId || "Non disponible (ancienne vidéo)"}</code></p>
                <p><strong>Compte propriétaire :</strong> {video.ownerName || "—"}</p>
                <p><strong>E-mail :</strong> {video.ownerEmail || "—"}</p>
                <p><strong>Réf. compte :</strong> <code>{video.ownerId || "—"}</code></p>
                <p><strong>Réf. boutique :</strong> <code>{video.establishmentId || "—"}</code></p>
              </div> : <div className="space-y-1 text-xs text-[var(--upk-muted-fg)]"><p>Source : espace publicitaire central UPK</p><p><strong>Compte ayant publié :</strong> {video.createdByRole === "super_admin" ? "Super Admin" : video.createdByRole === "delegated_manager" ? "Administrateur délégué" : video.createdByRole === "content_manager" ? "Gestionnaire de contenu" : "Compte non identifié"}</p><p><strong>Réf. compte :</strong> <code>{video.createdById || "Non disponible (ancienne vidéo)"}</code></p></div>}
              <p className="break-all text-[11px] text-[var(--upk-muted-fg)]">Stream UID : {video.uid}</p>
              {video.expiresOn && <p className="text-xs text-[var(--upk-muted-fg)]">Suppression prévue : {video.expiresOn}</p>}
              <Button variant="danger" className="w-full" disabled={remove.isPending} onClick={() => {
                if (window.confirm("Supprimer définitivement cette vidéo de Cloudflare Stream et de UPK ? Cette action est irréversible.")) remove.mutate(video);
              }}>Supprimer la vidéo</Button>
            </div>
          </article>)}
        </div>}
    </div>
  </AdminShell>;
}

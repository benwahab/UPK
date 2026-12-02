import { createFileRoute } from "@tanstack/react-router";
import { AccountSettings } from "../../components/account-settings";

export const Route = createFileRoute("/$locale/mon-compte")({
  component: MyAccountPage,
});

function MyAccountPage() {
  const { locale } = Route.useParams();
  return <AccountSettings locale={locale as "fr" | "en" | "ar"} />;
}

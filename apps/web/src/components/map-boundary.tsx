import { t } from "@upk/i18n";
import { Component, type ReactNode } from "react";

type Props = { locale: "fr" | "en" | "ar"; onRetry: () => void; children: ReactNode; className?: string };
type State = { failed: boolean };

/**
 * Entoure une carte chargée à la demande. Si son fichier ne se charge pas
 * (connexion faible), seule la carte est remplacée par un message avec un
 * bouton : le reste de la page (itinéraire, étapes, boutons) reste utilisable.
 */
export class MapBoundary extends Component<Props, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    const { locale, onRetry, className } = this.props;
    return (
      <div
        role="alert"
        data-testid="map-load-failed"
        className={`flex h-full w-full flex-col items-center justify-center gap-3 bg-[var(--upk-muted)] px-6 text-center ${className ?? ""}`}
      >
        <p className="text-sm font-semibold text-[var(--upk-fg)]">{t(locale, "map.loadFailed")}</p>
        <button
          type="button"
          onClick={() => {
            this.setState({ failed: false });
            onRetry();
          }}
          className="inline-flex h-11 items-center rounded-full bg-[var(--upk-primary)] px-6 text-sm font-semibold text-[var(--upk-primary-fg)]"
        >
          {t(locale, "common.retry")}
        </button>
      </div>
    );
  }
}

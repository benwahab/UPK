export type HeiGitFallbackOptions<T> = {
  primary: () => Promise<T>;
  backup: () => Promise<T>;
  noRouteMessage: string;
  unavailableMessage: string;
  warn?: (message: string) => void;
};

/**
 * Uses HeiGIT only when Valhalla is temporarily unavailable.
 * A genuine no-route result is preserved instead of being hidden by the backup.
 */
export async function runWithHeiGitFallback<T>(
  options: HeiGitFallbackOptions<T>,
): Promise<T> {
  try {
    return await options.primary();
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "VALHALLA_NO_ROUTE") {
      throw new Error(options.noRouteMessage);
    }

    if (
      code === "VALHALLA_BUSY" ||
      code === "VALHALLA_UNAVAILABLE" ||
      code === "VALHALLA_INVALID_GEOMETRY"
    ) {
      options.warn?.("UPK Valhalla failed; using HeiGT backup for this request (" + code + ").");
      return options.backup();
    }

    throw new Error(options.unavailableMessage);
  }
}

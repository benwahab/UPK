export const GPS_ATTEMPT_MS = 30_000;

export type FreshPositionResult =
  | { position: GeolocationPosition }
  | { error: GeolocationPositionError };

/**
 * Position GPS fraîche et précise (règle du propriétaire : jamais de position ancienne ni approximative,
 * donc `maximumAge: 0` et haute précision). Un GPS « à froid » met souvent plus de 15 s : chaque essai
 * dure 30 s, avec un second essai automatique après un délai dépassé ou une position indisponible,
 * jamais après un refus de permission.
 */
export function readFreshPosition(
  geolocation: Pick<Geolocation, "getCurrentPosition">,
  timeoutMs = GPS_ATTEMPT_MS,
): Promise<FreshPositionResult> {
  const attempt = () =>
    new Promise<FreshPositionResult>((resolve) => {
      geolocation.getCurrentPosition(
        (position) => resolve({ position }),
        (error) => resolve({ error }),
        { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 0 },
      );
    });
  return attempt().then((first) =>
    "error" in first && first.error.code !== first.error.PERMISSION_DENIED ? attempt() : first,
  );
}

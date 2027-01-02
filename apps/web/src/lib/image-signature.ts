export type DetectedImage = { type: "image/jpeg" | "image/png" | "image/webp"; extension: "jpg" | "png" | "webp" };

/**
 * Reconnaît une image JPEG, PNG ou WebP d'après ses premiers octets, jamais d'après le type
 * déclaré par le navigateur, qui est librement falsifiable.
 */
export function detectImage(bytes: Uint8Array): DetectedImage | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { type: "image/jpeg", extension: "jpg" };
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return { type: "image/png", extension: "png" };
  const text = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return { type: "image/webp", extension: "webp" };
  return null;
}

/** Vrai seulement si le contenu est bien une image ET du type annoncé. */
export function matchesDeclaredType(bytes: Uint8Array, declaredType: string): DetectedImage | null {
  const detected = detectImage(bytes);
  return detected && detected.type === declaredType ? detected : null;
}

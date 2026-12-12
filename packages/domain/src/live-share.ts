import { z } from "zod";

/** Durée de vie d'un lien de position en direct (1 heure). */
export const LIVE_SHARE_DURATION_SECONDS = 3600;

const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
const accuracy = z.number().min(0).max(100_000).optional();
const shareId = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/);

export const liveShareStartSchema = z.object({ lat: latitude, lng: longitude, accuracy });
export const liveShareUpdateSchema = z.object({
  id: shareId,
  key: shareId,
  lat: latitude,
  lng: longitude,
  accuracy,
});
export const liveShareStopSchema = z.object({ id: shareId, key: shareId });
export const liveShareGetSchema = z.object({ id: shareId });

export type LiveShareView = {
  lat: number;
  lng: number;
  accuracy: number | null;
  updatedAt: number;
  expiresAt: number;
  status: "active" | "stopped" | "expired";
};

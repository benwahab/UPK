export const PROFESSIONAL_STORE_PERMISSIONS = [
  "catalog.read",
  "catalog.write",
  "photos.read",
  "photos.write",
  "reports.read",
  "reports.write",
  "establishment.read",
  "establishment.write",
] as const;

export type ProfessionalStorePermission = typeof PROFESSIONAL_STORE_PERMISSIONS[number];

export type ProfessionalStoreAccess = {
  establishmentId: string;
  ownerId: string;
  role: "owner" | "employee";
  permissions: string[];
};

/** Sous-ensemble de D1 utilisé ici : permet de tester sur une vraie base hors du Worker. */
export type StoreAccessDb = {
  prepare(query: string): {
    bind(...values: unknown[]): {
      first<T = unknown>(): Promise<T | null>;
      all<T = unknown>(): Promise<{ results?: T[] }>;
    };
  };
};

type StoreRow = { id: string; owner_id: string };
type MemberRow = { establishment_id: string; permissions_json: string };

export function sanitizeProfessionalStorePermissions(value: string): ProfessionalStorePermission[] {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    const allowed = new Set<string>(PROFESSIONAL_STORE_PERMISSIONS);
    return [...new Set(parsed.filter((item): item is ProfessionalStorePermission =>
      typeof item === "string" && allowed.has(item),
    ))];
  } catch {
    return [];
  }
}

/** Liste uniquement les boutiques possédées ou explicitement attribuées à l'utilisateur. */
export async function listAccessibleProfessionalStores(
  db: StoreAccessDb,
  userId: string,
): Promise<StoreRow[]> {
  const result = await db.prepare(`
    SELECT id, owner_id
    FROM professional_establishments
    WHERE owner_id = ?
    UNION
    SELECT e.id, e.owner_id
    FROM professional_establishments e
    INNER JOIN professional_establishment_members m
      ON m.establishment_id = e.id
    WHERE m.user_id = ? AND m.active = 1
    ORDER BY id
  `).bind(userId, userId).all<StoreRow>();
  return result.results ?? [];
}

/**
 * Autorise une boutique explicitement sélectionnée.
 * L'identifiant transmis par le client n'est jamais considéré comme une preuve d'accès.
 * Une permission absente, inconnue ou mal formée est refusée par défaut.
 */
export async function authorizeProfessionalStore(
  db: StoreAccessDb,
  userId: string,
  establishmentId: string,
  requiredPermission?: ProfessionalStorePermission,
): Promise<ProfessionalStoreAccess | null> {
  if (!userId || !establishmentId) return null;

  const store = await db.prepare(
    "SELECT id, owner_id FROM professional_establishments WHERE id = ? LIMIT 1",
  ).bind(establishmentId).first<StoreRow>();
  if (!store) return null;

  if (store.owner_id === userId) {
    return {
      establishmentId: store.id,
      ownerId: store.owner_id,
      role: "owner",
      permissions: ["*"],
    };
  }

  const member = await db.prepare(`
    SELECT establishment_id, permissions_json
    FROM professional_establishment_members
    WHERE establishment_id = ? AND user_id = ? AND active = 1
    LIMIT 1
  `).bind(establishmentId, userId).first<MemberRow>();
  if (!member) return null;

  // Un collaborateur n'agit que pour un propriétaire dont le compte professionnel est actif :
  // suspendu, en attente ou supprimé, tous les accès de ses collaborateurs sont coupés.
  const owner = await db.prepare(
    "SELECT status FROM account_applications WHERE user_id = ? AND account_type = 'professional' LIMIT 1",
  ).bind(store.owner_id).first<{ status: string }>();
  if (!owner || owner.status !== "approved") return null;

  const permissions = sanitizeProfessionalStorePermissions(member.permissions_json);
  if (requiredPermission && !permissions.includes(requiredPermission)) return null;

  return {
    establishmentId: store.id,
    ownerId: store.owner_id,
    role: "employee",
    permissions,
  };
}

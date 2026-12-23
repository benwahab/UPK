import type {
  ContributionData,
  LiveShareView,
  LocalitySearchInput,
  LocalitySearchResult,
  Locale,
  MapPlace,
  MapPlacesInput,
  PlacePhoto,
  PlaceSuggestion,
  PlaceSummary,
  ReportData,
  SearchInput,
  SearchResult,
  SuggestInput,
} from "@upk/domain";

export type AppUser = {
  id: string;
  email?: string;
  roles: string[];
  permissions: string[];
};

export type SitemapGroup = {
  countryCode: string;
  villeSlug: string | null;
  count: number;
};

export type PlaceRepository = {
  search(input: SearchInput): Promise<SearchResult>;
  searchLocalities(input: LocalitySearchInput): Promise<LocalitySearchResult[]>;
  suggest(input: SuggestInput): Promise<PlaceSuggestion[]>;
  mapPlaces(input: MapPlacesInput): Promise<MapPlace[]>;
  byId(id: string, locale?: Locale): Promise<PlaceSummary | null>;
  observeAliasCandidate(input: { placeId: string; variant: string; locale: Locale }): Promise<boolean>;
  integrateEligibleAliasCandidates(): Promise<number>;
  listPublishedIds(): Promise<string[]>;
  listSitemapGroups(): Promise<SitemapGroup[]>;
  listPublishedIdsForSitemap(
    countryCode: string,
    villeSlug: string | null,
  ): Promise<string[]>;
};

export type Category = {
  id: string;
  slug: string;
  nom: string;
  ordre: number;
  parentId: string | null;
};

export type CategoryRepository = {
  list(locale: Locale): Promise<Category[]>;
};

export type Photo = PlacePhoto;

export type AdminAreaSummary = {
  code: string | null;
  name: string;
};

export type ModerationAdmin = {
  country: AdminAreaSummary;
  adm1: AdminAreaSummary | null;
  adm2: AdminAreaSummary | null;
  adm3: AdminAreaSummary | null;
};

export type ModerationPlace = {
  id: string;
  nom: string;
  categorieSlug: string;
  categorieNom: string;
  description: string | null;
  quartier: string | null;
  adresse: string | null;
  ville: string | null;
  latitude: number;
  longitude: number;
  telephone: string | null;
  whatsapp: string | null;
  siteWeb: string | null;
  horaires: string | null;
  contactEmail: string | null;
  gpsPrecisionM: number | null;
  statutPublication: string;
  createdAt: string;
  ownerId: string | null;
  admin: ModerationAdmin | null;
  photos: Photo[];
  /** Note du superviseur quand il a renvoyé le lieu au modérateur. */
  supervisorNote?: string | null;
};

/** Portée de la file de modération selon le rôle de la personne. */
export type ModerationScope =
  | { kind: "all" }
  | { kind: "moderator"; userId: string }
  | { kind: "supervisor"; userId: string };

export type PlaceReview = {
  place: ModerationPlace;
  moderatorId: string;
  moderatorName: string;
  supervisorId: string;
  forceGps: boolean;
  submittedAt: string;
};

export type ReportRow = {
  id: string;
  placeId: string;
  placeNom: string;
  typeProbleme: string;
  description: string | null;
  email: string | null;
  statut: string;
  motif: string | null;
  createdAt: string;
  traiteLe: string | null;
};

export type ContributionRepository = {
  create(
    data: ContributionData,
    meta: { userId: string | null; contactEmail?: string; gpsPrecisionM?: number },
  ): Promise<{ id: string; submissionToken: string }>;
  addPhoto(placeId: string, key: string, alt: string | null): Promise<void>;
  verifySubmission(placeId: string, token: string): Promise<boolean>;
};

export type ReportRepository = {
  create(
    data: ReportData,
    meta: { userId: string | null; email?: string },
  ): Promise<{ id: string }>;
};

export type ModerationRepository = {
  listPending(scope?: ModerationScope): Promise<ModerationPlace[]>;
  listPendingPage(input: { page: number; pageSize: number; source?: "all" | "openstreetmap" | "soumission_utilisateur" | "professional" }, scope?: ModerationScope): Promise<{ items: ModerationPlace[]; total: number; page: number; pageSize: number }>;
  findPending(id: string, scope?: ModerationScope): Promise<ModerationPlace | null>;
  approve(id: string, actorId: string): Promise<void>;
  /** Superviseur actif d'un modérateur d'équipe, sinon null. */
  supervisorOf(moderatorId: string): Promise<string | null>;
  submitReview(input: { placeId: string; moderatorId: string; supervisorId: string; forceGps: boolean }): Promise<void>;
  listReviews(scope: { kind: "all" } | { kind: "supervisor"; userId: string }): Promise<PlaceReview[]>;
  findReview(placeId: string): Promise<{ supervisorId: string; moderatorId: string } | null>;
  decideReview(placeId: string, actorId: string, decision: "approve" | "reject", note: string | null): Promise<void>;
  reject(id: string, actorId: string, motif: string): Promise<void>;
  listReports(): Promise<ReportRow[]>;
  resolveReport(
    id: string,
    statut: "traite" | "refuse",
    motif: string | null,
    actorId: string,
  ): Promise<void>;
};

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  resetAt: number;
};

export type RateLimitRepository = {
  consume(
    scope: string,
    identifier: string,
    limit: number,
    windowSeconds: number,
  ): Promise<RateLimitResult>;
};

export type LiveShareRepository = {
  create(input: {
    id: string;
    keyHash: string;
    lat: number;
    lng: number;
    accuracy: number | null;
    now: number;
    expiresAt: number;
  }): Promise<void>;
  /** Met à jour la position ; faux si la clé est mauvaise, le partage arrêté ou expiré. */
  update(input: {
    id: string;
    keyHash: string;
    lat: number;
    lng: number;
    accuracy: number | null;
    now: number;
  }): Promise<boolean>;
  stop(input: { id: string; keyHash: string }): Promise<boolean>;
  get(id: string, now: number): Promise<LiveShareView | null>;
};

export type AuditEntry = {
  actorId: string | null;
  actorRole: string | null;
  action: string;
  section: string;
  targetType?: string;
  targetId?: string;
  result?: string;
  before?: unknown;
  after?: unknown;
};

export type AuditRepository = {
  append(entry: AuditEntry): Promise<void>;
};

export type TurnstileVerifier = {
  verify(token: string | undefined, ip: string): Promise<boolean>;
};

export type ClientInfo = {
  ip: string;
  ipHash: string;
  userAgent: string | null;
};

export type AssistantMessage = { role: "user" | "assistant"; content: string };

export type AssistantPageContext = {
  area: "public" | "professional" | "moderation" | "admin" | "supervision" | "delegation" | "account";
  page: string;
  path: string;
  guidance: string;
};

export type AssistantService = {
  chat(input: { locale: "fr" | "en" | "ar"; messages: AssistantMessage[]; context: AssistantPageContext }): Promise<string>;
};

export type Context = {
  user: AppUser | null;
  client: ClientInfo;
  places: PlaceRepository;
  categories: CategoryRepository;
  contributions: ContributionRepository;
  reports: ReportRepository;
  moderation: ModerationRepository;
  rateLimits: RateLimitRepository;
  liveShares: LiveShareRepository;
  audit: AuditRepository;
  turnstile: TurnstileVerifier;
  routing?: RoutingService;
  assistant?: AssistantService;
};

export type RoadRouteProfile = "driving-car" | "foot-walking" | "cycling-regular";
export type RoadRouteInput = {
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
  profile: RoadRouteProfile;
  locale: Locale;
};
export type RoadRouteResult = {
  distanceM: number;
  durationS: number;
  geometry: { type: "LineString"; coordinates: [number, number][] };
  steps: { instruction: string; distanceM: number; durationS: number }[];
  attribution: string;
};
export type RoutingService = {
  calculate(input: RoadRouteInput): Promise<RoadRouteResult>;
};

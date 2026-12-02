export type RankInput = {
  textScore: number;
  verified: boolean;
  hasPhone: boolean;
  distanceM: number | null;
};

export function rankScore(input: RankInput): number {
  // La pertinence textuelle reste le premier critère. La distance ne sert
  // qu'à départager des résultats de pertinence comparable ; les données
  // de vérification et de contact ne doivent pas faire remonter un résultat
  // textuellement moins pertinent au-dessus du meilleur match.
  const distance = input.distanceM === null ? 0 : Math.min(input.distanceM, 50_000) * 0.001;
  const verification = input.verified ? 0.0001 : 0;
  const phone = input.hasPhone ? 0.00001 : 0;
  return input.textScore * 1_000_000 - distance + verification + phone;
}

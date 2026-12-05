import { describe, expect, it } from "vitest";
import { rankScore } from "./score";

describe("search ranking", () => {
  it("keeps a more relevant text match ahead of a nearer but weaker match", () => {
    const strongFar = rankScore({
      textScore: 0.2,
      verified: false,
      hasPhone: false,
      distanceM: 45_000,
    });
    const weakNear = rankScore({
      textScore: 0.1,
      verified: true,
      hasPhone: true,
      distanceM: 500,
    });
    expect(strongFar).toBeGreaterThan(weakNear);
  });

  it("uses distance to break ties between equally relevant results", () => {
    const near = rankScore({
      textScore: 0.2,
      verified: false,
      hasPhone: false,
      distanceM: 500,
    });
    const far = rankScore({
      textScore: 0.2,
      verified: false,
      hasPhone: false,
      distanceM: 10_000,
    });
    expect(near).toBeGreaterThan(far);
  });
});

import { describe, expect, it, vi } from "vitest";
import { runWithHeiGitFallback } from "./routing-fallback";

const messages = {
  noRouteMessage: "Aucun itinéraire routier exploitable n’a été trouvé.",
  unavailableMessage: "Le service d’itinéraire est momentanément indisponible.",
};

describe("runWithHeiGitFallback", () => {
  it.each([
    "VALHALLA_BUSY",
    "VALHALLA_UNAVAILABLE",
    "VALHALLA_INVALID_GEOMETRY",
  ])("uses HeiGT when Valhalla returns %s", async (code) => {
    const backup = vi.fn().mockResolvedValue("route-heigit");
    const warn = vi.fn();

    await expect(runWithHeiGitFallback({
      ...messages,
      primary: async () => { throw new Error(code); },
      backup,
      warn,
    })).resolves.toBe("route-heigit");

    expect(backup).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(code));
  });

  it("does not use HeiGT when Valhalla confirms that no route exists", async () => {
    const backup = vi.fn().mockResolvedValue("route-heigit");

    await expect(runWithHeiGitFallback({
      ...messages,
      primary: async () => { throw new Error("VALHALLA_NO_ROUTE"); },
      backup,
    })).rejects.toThrow(messages.noRouteMessage);

    expect(backup).not.toHaveBeenCalled();
  });

  it("fails closed for an unexpected Valhalla error", async () => {
    const backup = vi.fn().mockResolvedValue("route-heigit");

    await expect(runWithHeiGitFallback({
      ...messages,
      primary: async () => { throw new Error("UNEXPECTED_ERROR"); },
      backup,
    })).rejects.toThrow(messages.unavailableMessage);

    expect(backup).not.toHaveBeenCalled();
  });

  it("preserves an error returned by HeiGT", async () => {
    const backupError = new Error("HeiGT indisponible");

    await expect(runWithHeiGitFallback({
      ...messages,
      primary: async () => { throw new Error("VALHALLA_UNAVAILABLE"); },
      backup: async () => { throw backupError; },
    })).rejects.toBe(backupError);
  });
});

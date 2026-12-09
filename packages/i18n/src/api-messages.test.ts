import { describe, expect, it } from "vitest";
import { apiMessageCount, localeFromReferer, translateApiMessage } from "./api-messages";

describe("translateApiMessage", () => {
  it("traduit un message français en anglais et en arabe", () => {
    expect(translateApiMessage("en", "Connexion requise.")).toBe("Sign-in required.");
    expect(translateApiMessage("ar", "Connexion requise.")).toBe("تسجيل الدخول مطلوب.");
  });
  it("laisse le français et les messages inconnus intacts", () => {
    expect(translateApiMessage("fr", "Connexion requise.")).toBe("Connexion requise.");
    expect(translateApiMessage("en", "Message inconnu")).toBe("Message inconnu");
    expect(translateApiMessage("en", "constructor")).toBe("constructor");
  });
  it("traduit les messages admin anglais en arabe seulement", () => {
    expect(translateApiMessage("ar", "Request not found.")).toBe("لم يتم العثور على الطلب.");
    expect(translateApiMessage("en", "Request not found.")).toBe("Request not found.");
  });
  it("couvre tous les messages français connus", () => {
    expect(apiMessageCount.french).toBeGreaterThanOrEqual(55);
  });
});

describe("localeFromReferer", () => {
  it("lit la langue dans le chemin", () => {
    expect(localeFromReferer("https://universpk.com/ar/connexion")).toBe("ar");
    expect(localeFromReferer("https://universpk.com/en")).toBe("en");
    expect(localeFromReferer("https://universpk.com/fr")).toBe("fr");
    expect(localeFromReferer(null)).toBe("fr");
    expect(localeFromReferer("pas une url")).toBe("fr");
  });
});

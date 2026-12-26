import assert from "node:assert/strict";
import { test } from "node:test";
import { isCanonicalHost, robotsHeader, robotsTxt } from "./crawl-policy.ts";

test("seuls universpk.com et www.universpk.com sont indexables", () => {
  assert.ok(isCanonicalHost("universpk.com") && isCanonicalHost("WWW.universpk.com"));
  for (const host of ["superadmin.universpk.com", "upk.benwahab111.workers.dev", "evil.example", "universpk.com.evil.example"]) {
    assert.ok(!isCanonicalHost(host), host);
  }
});

test("les autres noms de domaine n'annoncent aucun plan du site", () => {
  for (const host of ["superadmin.universpk.com", "upk.benwahab111.workers.dev"]) {
    assert.equal(robotsTxt(host, `https://${host}`), "User-agent: *\nAllow: /\n");
  }
});

test("le site public reste explorable (photos comprises), hors adresses techniques, et annonce son plan", () => {
  const text = robotsTxt("universpk.com", "https://universpk.com");
  assert.match(text, /^User-agent: \*\nAllow: \/\n/);
  for (const path of ["/_serverFn/", "/internal/"]) assert.ok(text.includes(`Disallow: ${path}\n`), path);
  assert.ok(!text.includes("Disallow: /api/"), "les photos des lieux (/api/photos) doivent rester explorables");
  // Les pages de compte portent `noindex` : elles ne doivent pas être bloquées, sinon Google ne le voit pas.
  assert.ok(!/Disallow: \/(\*\/)?(admin|connexion|espace-pro|mon-compte)/.test(text));
  assert.match(text, /Sitemap: https:\/\/universpk\.com\/sitemap\.xml\n$/);
  assert.ok(!/^Disallow: \/$/m.test(text));
});

test("X-Robots-Tag : jamais d'indexation hors domaine officiel ni des API", () => {
  assert.equal(robotsHeader("universpk.com", "/fr"), null);
  assert.equal(robotsHeader("universpk.com", "/fr/places/abc"), null);
  assert.equal(robotsHeader("universpk.com", "/api/trpc/search.places"), "noindex, nofollow");
  assert.equal(robotsHeader("universpk.com", "/_serverFn/x"), "noindex, nofollow");
  assert.equal(robotsHeader("superadmin.universpk.com", "/fr"), "noindex, nofollow");
});

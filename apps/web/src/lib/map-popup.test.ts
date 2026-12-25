import assert from "node:assert/strict";
import { test } from "node:test";
import { popupHtml } from "./map-popup.ts";

test("la bulle minimale a le nom et les deux boutons, sans pastille vide", () => {
  const html = popupHtml({ id: "abc", nom: "Univers Pk" }, "fr");
  assert.match(html, /Univers Pk/);
  assert.match(html, /href="\/fr\/places\/abc#itineraire"[^>]*>Itinéraire</);
  assert.match(html, /href="\/fr\/places\/abc"[^>]*>Voir la fiche/);
  assert.ok(!html.includes("upk-map-pills") && !html.includes("upk-map-meta"));
});

test("la bulle complète affiche catégorie, quartier, vérification et distance", () => {
  const html = popupHtml({ id: "a", nom: "Pharmacie", categorieNom: "Santé", quartier: "Plateau", ville: "Niamey", region: null, statutVerification: "verifie", distanceM: 150 }, "en");
  assert.match(html, /Santé/);
  assert.match(html, /Plateau/);
  assert.match(html, /upk-map-pill-verified">Verified</);
  assert.match(html, /150 m · straight-line/);
  assert.match(html, /View details/);
});

test("toute valeur venant des données est échappée", () => {
  const html = popupHtml({ id: 'x"><img src=1>', nom: "<script>alert(1)</script>", categorieNom: "<b>" }, "ar");
  assert.ok(!html.includes("<script>") && !html.includes("<img") && !html.includes("<b>"));
  assert.match(html, /encodeURIComponent|x%22%3E%3Cimg/);
});

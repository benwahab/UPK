import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// La vue itinéraire de RoutePlanner est `position: fixed`. Un ancêtre avec transform ou
// animation (même terminée avec `fill-mode: both/forwards`) la coince dans la page.
const place = readFileSync(new URL("../routes/$locale/places/$id.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

test("RoutePlanner n'est pas dans un conteneur animé", () => {
  const index = place.indexOf("<RoutePlanner");
  assert.ok(index > 0);
  const wrapper = place.slice(place.lastIndexOf("<div", index), index);
  assert.ok(!/upk-place-rise|animate-|transform|will-change/.test(wrapper), wrapper);
});

test("les animations d'apparition ne gardent pas leur état final", () => {
  const rules = css.split("\n").filter((line) => /^\.upk-place-rise/.test(line));
  assert.ok(rules.length >= 3);
  for (const rule of rules) assert.ok(!/\b(both|forwards)\b/.test(rule), rule);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { detectImage, matchesDeclaredType } from "./image-signature.ts";

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]);
const html = new TextEncoder().encode("<script>alert(1)</script>");

test("reconnaît JPEG, PNG et WebP par leur contenu", () => {
  assert.equal(detectImage(jpeg)?.type, "image/jpeg");
  assert.equal(detectImage(png)?.type, "image/png");
  assert.equal(detectImage(webp)?.type, "image/webp");
});

test("refuse un fichier qui n'est pas une image", () => {
  assert.equal(detectImage(html), null);
  assert.equal(detectImage(new Uint8Array([])), null);
});

test("refuse une image dont le type annoncé est faux", () => {
  assert.equal(matchesDeclaredType(png, "image/jpeg"), null);
  assert.equal(matchesDeclaredType(html, "image/png"), null);
  assert.equal(matchesDeclaredType(png, "image/png")?.extension, "png");
});

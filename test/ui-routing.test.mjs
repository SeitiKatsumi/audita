import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { resolveUiRoute, resolveVideoRange } from "../services/ui-routing.service.mjs";

const dockerfile = readFileSync(new URL("../Dockerfile", import.meta.url), "utf8");

test("video seeking supports open, bounded and suffix ranges without reading past the file", () => {
  assert.deepEqual(resolveVideoRange(undefined, 100), { status: 200, start: 0, end: 99 });
  assert.deepEqual(resolveVideoRange("bytes=0-1", 100), { status: 206, start: 0, end: 1 });
  assert.deepEqual(resolveVideoRange("bytes=42-", 100), { status: 206, start: 42, end: 99 });
  assert.deepEqual(resolveVideoRange("bytes=-8", 100), { status: 206, start: 92, end: 99 });
  assert.deepEqual(resolveVideoRange("bytes=90-110", 100), { status: 206, start: 90, end: 99 });
  for (const range of ["bytes=100-", "bytes=6-3", "bytes=-0"]) {
    assert.equal(resolveVideoRange(range, 100).status, 416);
  }
});

test("serves the home entry point without redirecting to chat", () => {
  for (const pathname of ["/", "/index.html"]) {
    assert.deepEqual(resolveUiRoute(pathname), {
      type: "file",
      path: "/index.html",
    });
  }
});

test("normalizes the chat trailing slash route", () => {
  assert.deepEqual(resolveUiRoute("/chat/"), {
    type: "redirect",
    location: "/chat",
  });
});

test("serves the shared application document from the chat route", () => {
  assert.deepEqual(resolveUiRoute("/chat"), {
    type: "file",
    path: "/index.html",
  });
});

test("serves the commercial plans page from a stable route", () => {
  assert.deepEqual(resolveUiRoute("/planos/"), {
    type: "redirect",
    location: "/planos",
  });
  assert.deepEqual(resolveUiRoute("/planos"), {
    type: "file",
    path: "/plans.html",
  });
});

test("serves the dedicated super admin page from a stable route", () => {
  assert.deepEqual(resolveUiRoute("/super-admin/"), {
    type: "redirect",
    location: "/super-admin",
  });
  assert.deepEqual(resolveUiRoute("/super-admin"), {
    type: "file",
    path: "/super-admin.html",
  });
});

test("preserves API-independent static asset routes", () => {
  assert.deepEqual(resolveUiRoute("/app.js"), {
    type: "file",
    path: "/app.js",
  });
});

test("production image includes every root-level UI asset", () => {
  for (const file of [
    "index.html",
    "styles.css",
    "app.js",
    "billing-admin.js",
    "charge-analysis.js",
    "plans.html",
    "plans.css",
    "plans.js",
    "advogados.html",
    "advogados.js",
    "ir-exemption.css",
    "ir-exemption.js",
    "audita-chat-motion.js",
    "pis-pasep.js",
    "pis-pasep-panel.js",
    "super-admin.html",
    "super-admin.css",
    "super-admin.js",
  ]) {
    assert.match(dockerfile, new RegExp(`\\b${file.replace(".", "\\.")}\\b`));
  }
});

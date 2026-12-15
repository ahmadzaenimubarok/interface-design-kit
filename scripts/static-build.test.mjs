import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("the app can be hosted from a static HTML entry without a server framework", () => {
  const { dependencies, devDependencies } = JSON.parse(read("package.json"));
  for (const name of ["@tanstack/react-start", "nitro", "@lovable.dev/vite-tanstack-config"]) {
    assert.ok(!(name in { ...dependencies, ...devDependencies }), `${name} should not be needed`);
  }
  const html = read("index.html");
  assert.match(html, /<html lang="id">/);
  assert.match(html, /<div id="root"><\/div>/);
  assert.match(html, /type="module" src="\/src\/main\.tsx"/);
});

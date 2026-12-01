import { test } from "node:test";
import assert from "node:assert/strict";
import { productVersion } from "./product-version.mjs";

test("初回版と訂正版の第4成分を保持する", () => {
  assert.equal(productVersion("0.1.3"), "0.1.3");
  assert.equal(productVersion("0.1.3+1"), "0.1.3.1");
  assert.equal(productVersion("0.1.3+12"), "0.1.3.12");
});
test("曖昧な番号とWindowsの範囲外を拒否する", () => {
  for (const v of ["0.1.3.1", "0.1.3+0", "0.1.3+01", "0.1.3-beta", "0.1.3+65536", "65536.1.3", "0.1.3+1+2", "0.1.3+abc"]) assert.throws(() => productVersion(v));
});

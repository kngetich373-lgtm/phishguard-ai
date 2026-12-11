import test from "node:test";
import assert from "node:assert/strict";
import { inspectUrlInput } from "../src/utils/urlInput.js";

test("empty input requests a URL", () => {
  assert.equal(inspectUrlInput(" ").kind, "empty");
});

test("accepts HTTP and HTTPS URLs and bare hostnames for preflight", () => {
  assert.equal(inspectUrlInput("https://example.com/path").hostname, "example.com");
  assert.equal(inspectUrlInput("http://example.com").kind, "valid");
  assert.equal(inspectUrlInput("example.com/login").kind, "valid");
});

test("warns on whitespace and malformed URLs", () => {
  assert.equal(inspectUrlInput("https://example.com/a b").kind, "warning");
  assert.equal(inspectUrlInput("https://").kind, "warning");
});

test("rejects non-web schemes and embedded credentials", () => {
  assert.equal(inspectUrlInput("javascript:alert(1)").kind, "warning");
  assert.equal(inspectUrlInput("ftp://example.com/file").kind, "warning");
  assert.equal(inspectUrlInput("https://user:pass@example.com").kind, "warning");
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as utils from "arweave/node/lib/utils.js";
// Expected values generated with node's Buffer, independent of the implementation under test.
import vectors from "../../fixtures/base64-vectors.json" with { type: "json" };

const nonStrings = [
  false,
  undefined,
  null,
  true,
  {},
  { test: "hello" },
  [],
  ["1"],
];

describe("Common Utils", function () {
  it("b64UrlDecode() should throw on non-strings", () => {
    for (const value of nonStrings) {
      // @ts-ignore Ignoring to test non-strings
      assert.throws(() => utils.b64UrlDecode(value), {
        message: /Failed to decode string/,
      });
    }
  });

  it("b64UrlEncode() should throw on non-strings", () => {
    for (const value of nonStrings) {
      // @ts-ignore Ignoring to test non-strings
      assert.throws(() => utils.b64UrlEncode(value), {
        message: /Failed to encode string/,
      });
    }
  });

  it("bufferTob64() should encode to standard base64", () => {
    assert.deepEqual(
      vectors.map((v) => utils.bufferTob64(new Uint8Array(v.bytes))),
      vectors.map((v) => v.b64)
    );
  });

  it("bufferTob64Url() should encode to url-safe base64", () => {
    assert.deepEqual(
      vectors.map((v) => utils.bufferTob64Url(new Uint8Array(v.bytes))),
      vectors.map((v) => v.b64Url)
    );
  });

  it("b64UrlToBuffer() should decode url-safe base64", () => {
    assert.deepEqual(
      vectors.map((v) => Array.from(utils.b64UrlToBuffer(v.b64Url))),
      vectors.map((v) => v.bytes)
    );
  });

  it("b64UrlToBuffer() should round trip a transaction id", () => {
    const txId = "Sgmyo7nUqPpVQWUfK72p5yIpd85QQbhGaWAF-I8L6yE";

    assert.equal(utils.b64UrlToBuffer(txId).length, 32);
    assert.equal(utils.bufferTob64Url(utils.b64UrlToBuffer(txId)), txId);
  });

  it("b64UrlToBuffer() should throw on malformed base64", () => {
    assert.throws(() => utils.b64UrlToBuffer("aGVsb!8"));
  });

  it("should round trip a utf-8 string", () => {
    assert.equal(
      utils.b64UrlToString(utils.stringToB64Url("hello world")),
      "hello world"
    );
  });

  it("should round trip a buffer larger than the encoding chunk size", () => {
    const buffer = new Uint8Array(200_000);

    for (let i = 0; i < buffer.length; i++) {
      buffer[i] = (i * 7) % 256;
    }

    const decoded = utils.b64UrlToBuffer(utils.bufferTob64Url(buffer));

    assert.deepEqual(Array.from(decoded), Array.from(buffer));
  });
});

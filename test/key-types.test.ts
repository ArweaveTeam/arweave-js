import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  keyTypeOf,
  keyTypeOfTransaction,
} from "arweave/node/lib/crypto/key-types/index.js";
import Arweave from "arweave";
import rsaJwk from "./fixtures/arweave-keyfile-fOVzBRTBnyt4VrUUYadBH8yras_-jhgpmNgg-5b3vEw.json" with { type: "json" };

describe("Key type dispatch", function () {
  it("should pick RSA for an RSA JWK", function () {
    const keyType = keyTypeOf(rsaJwk, Arweave.crypto);

    assert.equal(keyType.matches(rsaJwk), true);
    assert.equal(keyType.owner(rsaJwk), rsaJwk.n);
    assert.equal(keyType.publicKey(rsaJwk), rsaJwk.n);
  });

  // sign() then hands the tx to an external wallet, if there is one, as before
  it("should fall back to RSA, which rejects other JWKs", function () {
    for (const jwk of [
      { kty: "EC", crv: "secp256k1", x: "x", y: "y", d: "d" },
      { kty: "RSA", n: rsaJwk.n, e: rsaJwk.e },
    ]) {
      assert.equal(keyTypeOf(jwk, Arweave.crypto).matches(jwk), false);
    }
  });

  it("should give no key type for signed format 2 txs without an owner, as secp256k1", function () {
    assert.equal(
      keyTypeOfTransaction(
        { format: 2, owner: "", signature: "sig" },
        Arweave.crypto
      ),
      undefined
    );
  });

  it("should pick RSA for every other tx", function () {
    for (const [format, owner, signature] of [
      [2, rsaJwk.n, "sig"],
      [2, "", ""],
      [1, "", "sig"],
      [1, rsaJwk.n, "sig"],
    ] as const) {
      const keyType = keyTypeOfTransaction(
        { format, owner, signature },
        Arweave.crypto
      );

      assert.equal(keyType?.matches(rsaJwk), true);
    }
  });
});

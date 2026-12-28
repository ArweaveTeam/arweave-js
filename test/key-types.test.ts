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

  it("should refuse EC keys", function () {
    for (const crv of ["secp256k1", "P-256"]) {
      assert.throws(
        () => keyTypeOf({ kty: "EC", crv, x: "x", y: "y" }, Arweave.crypto),
        /secp256k1 and other EC keys aren't supported/
      );
    }
  });

  it("should fall back to RSA, which rejects other JWKs", function () {
    const partial = { kty: "RSA", n: rsaJwk.n, e: rsaJwk.e };

    assert.equal(keyTypeOf(partial, Arweave.crypto).matches(partial), false);
  });

  it("should refuse signed format 2 txs without an owner, as secp256k1", function () {
    assert.throws(
      () =>
        keyTypeOfTransaction(
          { format: 2, owner: "", signature: "sig" },
          Arweave.crypto
        ),
      /secp256k1 transactions aren't supported/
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

      assert.equal(keyType.matches(rsaJwk), true);
    }
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createPrivateKey, createPublicKey, generateKeyPairSync } from "crypto";
import { jwkTopem } from "arweave/node/lib/crypto/pem.js";
import { NodeCryptoDriver } from "arweave/node/lib/crypto/node-driver.js";
import jwk from "./fixtures/arweave-keyfile-fOVzBRTBnyt4VrUUYadBH8yras_-jhgpmNgg-5b3vEw.json" with { type: "json" };


// Node's own PKCS#1 encoder is the reference.
const nodePrivatePem = (k: any) =>
  createPrivateKey({ key: k, format: "jwk" }).export({
    type: "pkcs1",
    format: "pem",
  });
const nodePublicPem = (k: any) =>
  createPublicKey({
    key: { kty: "RSA", n: k.n, e: k.e },
    format: "jwk",
  }).export({ type: "pkcs1", format: "pem" });

describe("jwkTopem (deprecated)", function () {
  it("should encode a private JWK as Node does", function () {
    assert.equal(jwkTopem(jwk), nodePrivatePem(jwk));
  });

  it("should encode a public JWK as Node does", function () {
    assert.equal(
      jwkTopem({ kty: "RSA", n: jwk.n, e: jwk.e }),
      nodePublicPem(jwk)
    );
  });

  it("should match Node for freshly generated keys", function () {
    for (let i = 0; i < 10; i++) {
      const fresh = generateKeyPairSync("rsa", {
        modulusLength: 1024,
      }).privateKey.export({ format: "jwk" });
      assert.equal(jwkTopem(fresh), nodePrivatePem(fresh));
      assert.equal(jwkTopem({ n: fresh.n, e: fresh.e }), nodePublicPem(fresh));
    }
  });

  it("should be reachable as NodeCryptoDriver.jwkToPem", function () {
    assert.equal(new NodeCryptoDriver().jwkToPem(jwk), jwkTopem(jwk));
  });

  it("should throw on a private JWK with a missing field", function () {
    const { qi, ...partial } = jwk;
    assert.throws(() => jwkTopem(partial), { message: /"qi" is missing/ });
  });
});

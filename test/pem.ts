import chai from "chai";
import { describe, it } from "node:test";
import { createPrivateKey, createPublicKey, generateKeyPairSync } from "crypto";
import { jwkTopem } from "arweave/node/lib/crypto/pem.js";
import { NodeCryptoDriver } from "arweave/node/lib/crypto/node-driver.js";
import jwk from "./fixtures/arweave-keyfile-fOVzBRTBnyt4VrUUYadBH8yras_-jhgpmNgg-5b3vEw.json" with { type: "json" };

const { expect } = chai;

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
    expect(jwkTopem(jwk)).to.equal(nodePrivatePem(jwk));
  });

  it("should encode a public JWK as Node does", function () {
    expect(jwkTopem({ kty: "RSA", n: jwk.n, e: jwk.e })).to.equal(
      nodePublicPem(jwk)
    );
  });

  it("should match Node for freshly generated keys", function () {
    for (let i = 0; i < 10; i++) {
      const fresh = generateKeyPairSync("rsa", {
        modulusLength: 1024,
      }).privateKey.export({ format: "jwk" });
      expect(jwkTopem(fresh)).to.equal(nodePrivatePem(fresh));
      expect(jwkTopem({ n: fresh.n, e: fresh.e })).to.equal(
        nodePublicPem(fresh)
      );
    }
  });

  it("should be reachable as NodeCryptoDriver.jwkToPem", function () {
    expect(new NodeCryptoDriver().jwkToPem(jwk)).to.equal(jwkTopem(jwk));
  });

  it("should throw on a private JWK with a missing field", function () {
    const { qi, ...partial } = jwk;
    expect(() => jwkTopem(partial)).to.throw(/"qi" is missing/);
  });
});

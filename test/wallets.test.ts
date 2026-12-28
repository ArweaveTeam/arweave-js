import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Arweave from "arweave";
import { arweaveInstance, initInstance } from "./_instance.ts";
import jwk from "./fixtures/arweave-keyfile-fOVzBRTBnyt4VrUUYadBH8yras_-jhgpmNgg-5b3vEw.json" with { type: "json" };
import fixture from "./fixtures/node_driver_crypto.json" with { type: "json" };

const arweave = arweaveInstance();

const digestRegex = /^[a-z0-9-_]{43}$/i;
const liveAddressBalance = "498557055636";
const liveAddress = "9_666Wkk2GzL0LGd3xhb0jY7HqNy71BaV4sULQlJsBQ";
const liveTxid = "CE-1SFiXqWUEu0aSTebE6LC0-5JBAc3IAehYGwdF5iI";

describe("Wallets and keys", function () {
  const timeout = 20000;
  it("should generate valid JWKs", { timeout }, async function () {
    const walletA = await arweave.wallets.generate();
    const walletB = await arweave.wallets.generate();

    assert.ok(
      typeof walletA === "object" &&
        walletA !== null &&
        !Array.isArray(walletA),
      "New wallet is not an object"
    );

    assert.deepEqual(
      Object.keys(walletA).sort(),
      ["kty", "n", "e", "d", "p", "q", "dp", "dq", "qi"].sort()
    );

    assert.equal(walletA.kty, "RSA");

    assert.equal(walletA.e, "AQAB");

    /** extra tests that private matches public */
    const sigA = await Arweave.crypto.sign(
      walletA,
      new Uint8Array([1, 2, 3, 4])
    );
    const verifyA = await Arweave.crypto.verify(
      walletA.n,
      new Uint8Array([1, 2, 3, 4]),
      sigA
    );
    assert.equal(verifyA, true);
    const sigB = await Arweave.crypto.sign(
      walletB,
      new Uint8Array([1, 2, 3, 4])
    );
    const verifyB = await Arweave.crypto.verify(
      walletB.n,
      new Uint8Array([1, 2, 3, 4]),
      sigB
    );
    assert.equal(verifyB, true);

    const addressA = await arweave.wallets.jwkToAddress(walletA);
    const addressB = await arweave.wallets.jwkToAddress(walletB);

    assert.equal(typeof addressA, "string");
    assert.match(addressA, digestRegex);
    assert.match(addressB, digestRegex);
    assert.notEqual(addressA, addressB);

    assert.equal(Arweave.utils.b64UrlToBuffer(walletA.n).byteLength, 4096 / 8);
    assert.equal(Arweave.utils.b64UrlToBuffer(walletB.n).byteLength, 4096 / 8);
  });

  it("should get wallet info", { timeout }, async function () {
    const wallet = await arweave.wallets.generate();

    const address = await arweave.wallets.jwkToAddress(wallet);

    const balance = await arweave.wallets.getBalance(address);

    const lastTx = await arweave.wallets.getLastTransactionID(address);

    assert.equal(typeof balance, "string");

    assert.equal(balance, "0");

    assert.equal(typeof lastTx, "string");

    assert.equal(lastTx, "");

    const balanceB = await arweave.wallets.getBalance(liveAddress);

    const lastTxB = await arweave.wallets.getLastTransactionID(liveAddress);

    assert.equal(typeof balanceB, "string");

    assert.equal(balanceB, liveAddressBalance);

    assert.equal(typeof lastTxB, "string");

    assert.equal(lastTxB, liveTxid);
  });

  it("Should resolve JWK to address", { timeout }, async function () {
    const address = await arweave.wallets.jwkToAddress(jwk);

    assert.equal(typeof address, "string");
    assert.equal(address, "fOVzBRTBnyt4VrUUYadBH8yras_-jhgpmNgg-5b3vEw");
  });

  it("Should resolve public key to address", { timeout }, async function () {
    const address = await arweave.wallets.ownerToAddress(jwk.n);

    assert.equal(typeof address, "string");
    assert.equal(address, "fOVzBRTBnyt4VrUUYadBH8yras_-jhgpmNgg-5b3vEw");
  });

  // secp256k1 transactions leave owner empty; its SHA-256 is no one's address
  it("should refuse an empty owner", async function () {
    await assert.rejects(
      arweave.wallets.ownerToAddress(""),
      /Empty owner: secp256k1 transactions leave it empty/
    );
  });

  it("should refuse to generate an unknown key type", async function () {
    await assert.rejects(
      arweave.wallets.generate({ type: "secp256k1" } as any),
      /Unknown key type: secp256k1/
    );
  });

  it("should refuse to resolve an EC key to an address", async function () {
    const ec = { kty: "EC", crv: "secp256k1", x: "x", y: "y" } as any;

    await assert.rejects(
      arweave.wallets.jwkToAddress(ec),
      /secp256k1 and other EC keys aren't supported/
    );
  });
});

describe("Signature verification", function () {
  const timeout = 20000;
  const data = Arweave.utils.stringToBuffer(fixture.signedData);

  it(
    "should verify a signature made by the node:crypto driver",
    { timeout },
    async function () {
      const signature = Arweave.utils.b64UrlToBuffer(fixture.signatureMaxSalt);

      assert.equal(await Arweave.crypto.verify(jwk.n, data, signature), true);
    }
  );

  // Before salt length recovery, only 0, 32 and the maximum (478) verified
  for (const saltLength of [0, 20, 32, 64, 478]) {
    it(
      `should verify a signature with salt length ${saltLength}`,
      { timeout },
      async function () {
        const signature = await Arweave.crypto.sign(jwk, data, { saltLength });

        assert.equal(await Arweave.crypto.verify(jwk.n, data, signature), true);
      }
    );
  }

  it(
    "should reject a tampered signature or tampered data",
    { timeout },
    async function () {
      const signature = await Arweave.crypto.sign(jwk, data, {
        saltLength: 20,
      });

      const badSignature = Uint8Array.from(signature);
      badSignature[10] ^= 1;
      assert.equal(
        await Arweave.crypto.verify(jwk.n, data, badSignature),
        false
      );

      const badData = Uint8Array.from(data);
      badData[0] ^= 1;
      assert.equal(
        await Arweave.crypto.verify(jwk.n, badData, signature),
        false
      );
    }
  );
});

describe("HTTP errors", function () {
  it("should throw on HTTP errors instead of returning the error body", async function () {
    const offline = initInstance({});
    (offline.api as any).get = async () => ({
      ok: false,
      status: 400,
      statusText: "Bad Request",
      data: "Invalid address.",
    });
    for (const call of [
      () => offline.wallets.getBalance("bad"),
      () => offline.wallets.getLastTransactionID("bad"),
      () => offline.network.getInfo(),
      () => offline.network.getPeers(),
    ]) {
      const err = await call().catch((e) => e);
      assert.ok(err instanceof Error);
      assert.ok(err.message.includes("Status: 400"));
    }
  });
});

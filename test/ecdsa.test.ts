import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  secp256k1,
  signSecp256k1,
} from "arweave/node/lib/crypto/key-types/secp256k1.js";
import {
  keyTypeOf,
  keyTypeOfTransaction,
} from "arweave/node/lib/crypto/key-types/index.js";
import type { Secp256k1JWKInterface } from "arweave/node/lib/wallet.js";
import { arweaveInstance } from "./_instance.ts";
import rsaJwk from "./fixtures/arweave-keyfile-fOVzBRTBnyt4VrUUYadBH8yras_-jhgpmNgg-5b3vEw.json" with { type: "json" };
import nodeTxs from "./fixtures/denomination_ecdsa_txs.json" with { type: "json" };
import pkFixture from "./fixtures/ecdsa/pk.json" with { type: "json" };
import skFixture from "./fixtures/ecdsa/sk.json" with { type: "json" };

const arweave = arweaveInstance();

// signed by the node's secp256k1 NIF: sig.bin is sk.json's signature of msg.bin
const fixture = (name: string) =>
  new Uint8Array(readFileSync(new URL(`./fixtures/ecdsa/${name}`, import.meta.url)));
const msg = fixture("msg.bin");
const sig = fixture("sig.bin");
const pk = pkFixture as Secp256k1JWKInterface;
const sk = skFixture as Secp256k1JWKInterface;

const curveOrder =
  0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;

describe("secp256k1 key type", function () {
  it("should recover the node's public key from its signature", async function () {
    assert.equal(await secp256k1.signer("", msg, sig), secp256k1.publicKey(pk));
  });

  it("should sign exactly as the node does when not hedged", function () {
    assert.deepEqual(signSecp256k1(sk, msg, { extraEntropy: false }), sig);
  });

  it("should give the node's owner and address for its key", async function () {
    const { owner, owner_address } = nodeTxs[0];

    assert.equal(secp256k1.publicKey(pk), owner);
    assert.equal(await arweave.wallets.ownerToAddress(owner), owner_address);
  });

  it("should hedge signatures by default", async function () {
    const a = await secp256k1.sign(sk, msg);
    const b = await secp256k1.sign(sk, msg);

    assert.notDeepEqual(a, b);
    assert.notDeepEqual(a, sig);
    assert.equal(await secp256k1.signer("", msg, a), secp256k1.publicKey(pk));
    assert.equal(await secp256k1.signer("", msg, b), secp256k1.publicKey(pk));
  });

  it("should sign and verify with a generated key", async function () {
    const key = await secp256k1.generate();
    const signature = await secp256k1.sign(key, msg);

    assert.equal(key.kty, "EC");
    assert.equal(key.crv, "secp256k1");
    assert.equal(signature.byteLength, 65);
    assert.equal(
      await secp256k1.signer("", msg, signature),
      secp256k1.publicKey(key)
    );
    assert.equal(secp256k1.owner(key), "");
  });

  it("should reject bad keys and options", async function () {
    const other = await secp256k1.generate();
    const { d: _, ...publicOnly } = sk;

    await assert.rejects(secp256k1.sign(publicOnly, msg), /no d/);
    await assert.rejects(
      secp256k1.sign({ ...sk, d: other.d }, msg),
      /does not match/
    );
    await assert.rejects(
      secp256k1.sign({ ...sk, x: other.x }, msg),
      /does not match/
    );
    await assert.rejects(
      secp256k1.sign({ ...sk, x: sk.x.slice(0, 40) }, msg),
      /x must be 32 bytes/
    );
    await assert.rejects(
      secp256k1.sign(sk, msg, { saltLength: 32 }),
      /saltLength/
    );
    // y of another point: not on the curve
    assert.throws(() => secp256k1.publicKey({ ...pk, y: other.y }));
  });

  it("should reject bad signatures", async function () {
    const s = BigInt("0x" + Buffer.from(sig.subarray(32, 64)).toString("hex"));
    const highS = new Uint8Array(sig);
    highS.set(
      Buffer.from((curveOrder - s).toString(16).padStart(64, "0"), "hex"),
      32
    );
    highS[64] ^= 1; // the same key recovers from (r, n - s) with the other recid

    const badRecid = new Uint8Array(sig);
    badRecid[64] = 4;

    const tampered = new Uint8Array(msg);
    tampered[0] ^= 1;

    assert.equal(await secp256k1.signer("", msg, sig.subarray(0, 64)), undefined);
    assert.equal(await secp256k1.signer("", msg, badRecid), undefined);
    assert.equal(await secp256k1.signer("", msg, highS), undefined);
    assert.equal(await secp256k1.signer("", msg, new Uint8Array(65)), undefined);
    assert.notEqual(
      await secp256k1.signer("", tampered, sig),
      secp256k1.publicKey(pk)
    );
  });
});

describe("Key type dispatch", function () {
  it("should pick the key type from the JWK", function () {
    assert.equal(keyTypeOf(sk, arweave.crypto), secp256k1);
    assert.notEqual(keyTypeOf(rsaJwk, arweave.crypto), secp256k1);
    assert.equal(keyTypeOf(rsaJwk, arweave.crypto).owner(rsaJwk), rsaJwk.n);
    assert.notEqual(keyTypeOf({ kty: "EC", crv: "P-256" }, arweave.crypto), secp256k1);
  });

  it("should pick secp256k1 only for signed format 2 txs without an owner", function () {
    const tx = (format: number, owner: string, signature: string) =>
      keyTypeOfTransaction({ format, owner, signature }, arweave.crypto);

    assert.equal(tx(2, "", "sig"), secp256k1);
    assert.notEqual(tx(2, "", ""), secp256k1);
    assert.notEqual(tx(2, rsaJwk.n, "sig"), secp256k1);
    assert.notEqual(tx(1, "", "sig"), secp256k1);
  });
});

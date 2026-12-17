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
import type { Transaction } from "arweave/node/lib/transaction.js";
import Arweave from "arweave";
import { arweaveInstance } from "./_instance.ts";
import rsaJwk from "./fixtures/arweave-keyfile-fOVzBRTBnyt4VrUUYadBH8yras_-jhgpmNgg-5b3vEw.json" with { type: "json" };
import nodeTxs from "./fixtures/denomination_ecdsa_txs.json" with { type: "json" };
import mainnetTx from "./fixtures/signed_ecdsa_tx.json" with { type: "json" };
import pkFixture from "./fixtures/ecdsa/pk.json" with { type: "json" };
import skFixture from "./fixtures/ecdsa/sk.json" with { type: "json" };

const arweave = arweaveInstance();

// signed by the node's secp256k1 NIF: sig.bin is sk.json's signature of msg.bin
const fixture = (name: string) =>
  new Uint8Array(
    readFileSync(new URL(`./fixtures/ecdsa/${name}`, import.meta.url))
  );
const msg = fixture("msg.bin");
const sig = fixture("sig.bin");
const pk = pkFixture as Secp256k1JWKInterface;
const sk = skFixture as Secp256k1JWKInterface;

const curveOrder =
  0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;

/** The same signature with s replaced by n - s: valid ECDSA, but the node only accepts low-S. */
function highS(signature: Uint8Array) {
  const s = BigInt(
    "0x" + Buffer.from(signature.subarray(32, 64)).toString("hex")
  );
  const flipped = new Uint8Array(signature);
  flipped.set(
    Buffer.from((curveOrder - s).toString(16).padStart(64, "0"), "hex"),
    32
  );
  flipped[64] ^= 1; // the same key recovers from (r, n - s) with the other recid
  return flipped;
}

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
    const badRecid = new Uint8Array(sig);
    badRecid[64] = 4;

    const tampered = new Uint8Array(msg);
    tampered[0] ^= 1;

    assert.equal(
      await secp256k1.signer("", msg, sig.subarray(0, 64)),
      undefined
    );
    assert.equal(await secp256k1.signer("", msg, badRecid), undefined);
    assert.equal(await secp256k1.signer("", msg, highS(sig)), undefined);
    assert.equal(
      await secp256k1.signer("", msg, new Uint8Array(65)),
      undefined
    );
    assert.notEqual(
      await secp256k1.signer("", tampered, sig),
      secp256k1.publicKey(pk)
    );
  });
});

describe("Key type dispatch", function () {
  it("should pick the key type from the JWK", function () {
    assert.equal(keyTypeOf(sk, Arweave.crypto), secp256k1);
    assert.notEqual(keyTypeOf(rsaJwk, Arweave.crypto), secp256k1);
    assert.equal(keyTypeOf(rsaJwk, Arweave.crypto).owner(rsaJwk), rsaJwk.n);
    assert.notEqual(
      keyTypeOf({ kty: "EC", crv: "P-256" }, Arweave.crypto),
      secp256k1
    );
  });

  it("should pick secp256k1 only for signed format 2 txs without an owner", function () {
    const tx = (format: number, owner: string, signature: string) =>
      keyTypeOfTransaction({ format, owner, signature }, Arweave.crypto);

    assert.equal(tx(2, "", "sig"), secp256k1);
    assert.notEqual(tx(2, "", ""), secp256k1);
    assert.notEqual(tx(2, rsaJwk.n, "sig"), secp256k1);
    assert.notEqual(tx(1, "", "sig"), secp256k1);
  });
});

describe("secp256k1 transactions", function () {
  const timeout = 30000;
  const mainnetTxId = "CODy9eol1Y70rm42BPucVxvacAXqfgm-Ktn6t-KqfTo";
  const mainnetOwnerAddress = "RymI02hes920xGugzRJ3L54eGg-jVU-_R2uCI057_nU";
  const { last_tx, target, quantity, reward } = nodeTxs[0].tx;

  const ownerAddress = async (tx: Transaction) =>
    arweave.wallets.ownerToAddress(await arweave.transactions.getOwner(tx));

  async function withSignature(tx: Transaction, signature: Uint8Array) {
    return arweave.transactions.fromRaw({
      ...tx.toJSON(),
      signature: Arweave.utils.bufferTob64Url(signature),
      id: Arweave.utils.bufferTob64Url(await Arweave.crypto.hash(signature)),
    });
  }

  it("should verify a mainnet transaction and recover its owner", async function () {
    const tx = arweave.transactions.fromRaw(mainnetTx);

    assert.equal(tx.owner, "");
    assert.equal(await arweave.transactions.verify(tx), true);
    assert.equal(await ownerAddress(tx), mainnetOwnerAddress);
  });

  for (const { name, owner, owner_address, tx: raw } of nodeTxs) {
    it(`should verify the node's ${name}`, async function () {
      const tx = arweave.transactions.fromRaw(raw);

      assert.equal(await arweave.transactions.verify(tx), true);
      assert.equal(await arweave.transactions.getOwner(tx), owner);
      assert.equal(await arweave.wallets.ownerToAddress(owner), owner_address);
    });

    it(`should sign the node's ${name} byte for byte`, async function () {
      const tx = arweave.transactions.fromRaw(raw);
      const signature = signSecp256k1(sk, await tx.getSignatureData(), {
        extraEntropy: false,
      });

      assert.equal(Arweave.utils.bufferTob64Url(signature), raw.signature);
      assert.equal(
        Arweave.utils.bufferTob64Url(await Arweave.crypto.hash(signature)),
        raw.id
      );
    });
  }

  it("should create, sign and verify with a generated key", async function () {
    const key = await arweave.wallets.generate({ type: "secp256k1" });
    const address = await arweave.wallets.jwkToAddress(key);

    const tx = await arweave.createTransaction(
      { data: "hello", last_tx, reward },
      key
    );
    tx.addTag("Content-Type", "text/plain");
    assert.equal(tx.owner, "");

    await arweave.transactions.sign(tx, key);
    assert.equal(tx.owner, "");
    assert.equal(await arweave.transactions.verify(tx), true);
    assert.equal(await ownerAddress(tx), address);
    assert.equal(await arweave.wallets.getAddress(key), address);

    const json = JSON.parse(JSON.stringify(tx));
    const parsed = arweave.transactions.fromRaw(json);
    assert.equal(json.owner, "");
    assert.equal(await arweave.transactions.verify(parsed), true);
    assert.equal(await ownerAddress(parsed), address);

    // altered data recovers some other key, so check who signed, not only verify
    const tampered = arweave.transactions.fromRaw({
      ...json,
      tags: [
        { ...json.tags[0], value: Arweave.utils.stringToB64Url("text/html") },
      ],
    });
    assert.notEqual(await ownerAddress(tampered), address);
  });

  it("should sign a transfer with a denomination", async function () {
    const tx = await arweave.createTransaction(
      { target, quantity, last_tx, reward, denomination: "2" },
      sk
    );
    await arweave.transactions.sign(tx, sk);

    const parsed = arweave.transactions.fromRaw(JSON.parse(JSON.stringify(tx)));
    assert.equal(parsed.denomination, "2");
    assert.equal(await arweave.transactions.verify(parsed), true);
    assert.equal(await ownerAddress(parsed), nodeTxs[0].owner_address);
  });

  it("should give the same transaction a new id each time it's signed", async function () {
    const tx = await arweave.createTransaction(
      { target, quantity, last_tx, reward },
      sk
    );
    await arweave.transactions.sign(tx, sk);
    const first = tx.id;
    await arweave.transactions.sign(tx, sk);

    assert.notEqual(tx.id, first);
    assert.equal(await arweave.transactions.verify(tx), true);
  });

  it("should reject bad keys and empty owners", async function () {
    const tx = await arweave.createTransaction(
      { target, quantity, last_tx, reward },
      sk
    );
    const { d: _, ...publicOnly } = sk;

    await assert.rejects(
      arweave.transactions.sign(tx, sk, { saltLength: 32 }),
      /saltLength/
    );
    await assert.rejects(arweave.transactions.sign(tx, publicOnly), /no d/);
    await assert.rejects(arweave.transactions.getOwner(tx), /no owner/);
    await assert.rejects(arweave.wallets.ownerToAddress(""), /getOwner/);
  });

  it("should not verify malformed signatures", async function () {
    const tx = arweave.transactions.fromRaw(nodeTxs[0].tx);
    const signature = tx.get("signature", { decode: true, string: false });
    const badRecid = new Uint8Array(signature);
    badRecid[64] = 4;

    for (const bad of [signature.subarray(0, 64), badRecid, highS(signature)]) {
      const badTx = await withSignature(tx, bad);
      assert.equal(await arweave.transactions.verify(badTx), false);
      await assert.rejects(
        arweave.transactions.getOwner(badTx),
        /Invalid transaction signature/
      );
    }
  });

  it(
    "should verify a secp256k1 transaction from the network",
    { timeout },
    async function () {
      const tx = await arweave.transactions.get(mainnetTxId);

      assert.equal(await arweave.transactions.verify(tx), true);
      assert.equal(await ownerAddress(tx), mainnetOwnerAddress);
    }
  );
});

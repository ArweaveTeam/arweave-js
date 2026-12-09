import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as crypto from "crypto";
import { arweaveInstance } from "./_instance.ts";
import fixture from "./fixtures/node_driver_crypto.json" with { type: "json" };

const arweave = arweaveInstance();
describe("Encryption", function () {
  const timeout = 10000;
  it(
    "should encrypt and decrypt using key round trip",
    { timeout },
    async function () {
      const text = "some data to encrypt";

      const data = Buffer.from(text);

      const key = crypto.randomBytes(32);

      const encrypted = await arweave.crypto.encrypt(data, key);

      assert.equal(encrypted.length, 48);

      const decrypted = await arweave.crypto.decrypt(encrypted, key);

      assert.equal(arweave.utils.bufferToString(decrypted), text);
    }
  );

  it(
    "should encrypt and decrypt using passphrase round trip",
    { timeout },
    async function () {
      const text = "some data to encrypt";

      const data = Buffer.from(text);

      const key = "super-secret-password";

      const encrypted = await arweave.crypto.encrypt(data, key);

      assert.equal(encrypted.length, 48);

      const decrypted = await arweave.crypto.decrypt(encrypted, key);

      assert.equal(arweave.utils.bufferToString(decrypted), text);
    }
  );

  it(
    "should encrypt and decrypt using passphrase round trip and a salt",
    { timeout },
    async function () {
      const text = "some data to encrypt";

      const data = Buffer.from(text);

      const key = "super-secret-password";

      const encrypted = await arweave.crypto.encrypt(
        data,
        key,
        "hello arweave"
      );

      assert.equal(encrypted.length, 48);

      const decrypted = await arweave.crypto.decrypt(
        encrypted,
        key,
        "hello arweave"
      );

      assert.equal(arweave.utils.bufferToString(decrypted), text);
    }
  );

  it(
    "should decrypt data encrypted by the node:crypto driver",
    { timeout },
    async function () {
      const keyBytes = new Uint8Array(32).map((_, i) => i);
      const cases: [string, string | Uint8Array, string?][] = [
        [fixture.encrypted.passphrase, fixture.passphrase],
        [fixture.encrypted.passphraseSalt, fixture.passphrase, fixture.salt],
        [fixture.encrypted.keyBytes, keyBytes],
      ];

      for (const [encrypted, key, salt] of cases) {
        const decrypted = await arweave.crypto.decrypt(
          arweave.utils.b64UrlToBuffer(encrypted),
          key,
          salt
        );
        assert.equal(
          arweave.utils.bufferToString(decrypted),
          fixture.plaintext
        );
      }
    }
  );

  it(
    "should decrypt node:crypto data with a non-ASCII passphrase and salt",
    { timeout },
    async function () {
      const { unicode } = fixture;

      const decrypted = await arweave.crypto.decrypt(
        arweave.utils.b64UrlToBuffer(unicode.encrypted),
        unicode.passphrase,
        unicode.salt
      );

      assert.equal(
        arweave.utils.bufferToString(decrypted),
        "some data to encrypt"
      );
    }
  );

  it(
    "should handle empty and block-aligned data like node:crypto",
    { timeout },
    async function () {
      for (const { plaintext, encrypted } of fixture.sizes) {
        const data = arweave.utils.stringToBuffer(plaintext);
        // 16-byte IV, then PKCS#7 always adds 1–16 bytes of padding
        const expectedLength = 16 + (Math.floor(data.byteLength / 16) + 1) * 16;

        const fromOld = await arweave.crypto.decrypt(
          arweave.utils.b64UrlToBuffer(encrypted),
          fixture.passphrase
        );
        assert.equal(arweave.utils.bufferToString(fromOld), plaintext);

        const reencrypted = await arweave.crypto.encrypt(
          data,
          fixture.passphrase
        );
        assert.equal(reencrypted.length, expectedLength);
        const roundTrip = await arweave.crypto.decrypt(
          reencrypted,
          fixture.passphrase
        );
        assert.equal(arweave.utils.bufferToString(roundTrip), plaintext);
      }
    }
  );

  it(
    "should encrypt string data as UTF-8, like the node:crypto driver",
    { timeout },
    async function () {
      const text = "some data to encrypt ✓";

      // Not allowed by the types, but plain JS callers relied on it
      const encrypted = await arweave.crypto.encrypt(text as any, "pass");
      const decrypted = await arweave.crypto.decrypt(encrypted, "pass");

      assert.equal(arweave.utils.bufferToString(decrypted), text);
    }
  );

  it(
    "should use a random IV for every encryption",
    { timeout },
    async function () {
      const data = arweave.utils.stringToBuffer("some data to encrypt");

      const a = await arweave.crypto.encrypt(data, "super-secret-password");
      const b = await arweave.crypto.encrypt(data, "super-secret-password");

      assert.notEqual(
        arweave.utils.bufferTob64(a.slice(0, 16)),
        arweave.utils.bufferTob64(b.slice(0, 16))
      );
      assert.notEqual(
        arweave.utils.bufferTob64(a),
        arweave.utils.bufferTob64(b)
      );
    }
  );

  // AES-CBC has no integrity check: a wrong key only fails when the padding
  // comes out invalid. About 1 in 400 wrong keys decrypt to garbage instead of
  // throwing. This fixed passphrase is one that throws.
  it("should throw for a wrong passphrase", { timeout }, async function () {
    const encrypted = arweave.utils.b64UrlToBuffer(
      fixture.encrypted.passphrase
    );

    await assert.rejects(
      arweave.crypto.decrypt(encrypted, "wrong passphrase"),
      Error
    );
  });
});

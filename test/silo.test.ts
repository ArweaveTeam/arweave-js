import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SiloResource } from "arweave/node/silo.js";
import { arweaveInstance } from "./_instance.ts";

const arweave = arweaveInstance();

describe("Silo", function () {
  const timeout = 10000;
  it("should resolve Silo URIs", { timeout }, async function () {
    const siloResource = await arweave.silo.parseUri("someref.1");

    assert.ok(siloResource instanceof SiloResource);

    assert.equal(siloResource.getAccessKey(), "UOJXTuMn08uUlwg3zSnB");

    const expectedKey =
      "97e938237d70eda6e88aa0dc3ec14c704505f744c51fbf608e5be1db33c00fb3";

    const actualKey = Buffer.from(siloResource.getEncryptionKey()).toString(
      "hex"
    );

    assert.equal(actualKey, expectedKey);
  });

  it("should read and write encrypted data", { timeout }, async function () {
    const siloURI = "some-secret.1";

    const wallet = await arweave.wallets.generate();

    const siloTransaction = await arweave.createSiloTransaction(
      {
        data: "something",
      },
      wallet,
      siloURI
    );

    assert.equal(
      siloTransaction.data_size,
      siloTransaction.data.byteLength.toString()
    );
    assert.notEqual(siloTransaction.data_size, "0");

    await arweave.transactions.sign(siloTransaction, wallet);

    assert.notEqual(siloTransaction.data_root, "");

    const verified = await arweave.transactions.verify(siloTransaction);

    assert.equal(typeof verified, "boolean");
    assert.equal(verified, true);

    assert.notEqual(siloTransaction.data, "something");

    const decrypted = Buffer.from(
      await arweave.silo.readTransactionData(siloTransaction, siloURI)
    );

    assert.equal(decrypted.toString(), "something");

    const misdecrypted = await (() => {
      return new Promise((resolve) => {
        arweave.silo
          .readTransactionData(siloTransaction, "wronguri.1")
          .catch((error) => {
            resolve(error);
          });
      });
    })();

    assert.ok(misdecrypted instanceof Error);
  });

  it(
    "should get Silo data from the network",
    { timeout: 20000 },
    async function () {
      const decrypted = Buffer.from(await arweave.silo.get("thing.1"));

      assert.ok(decrypted.toString().includes("<title>Hello world!</title>"));
    }
  );

  it(
    "should throw when no Silo transaction exists",
    { timeout: 20000 },
    async function () {
      await assert.rejects(arweave.silo.get("missing.1"), {
        message: /No data could be found for the Silo URI/,
      });
    }
  );
});

import chai from "chai";
import { describe, it } from "node:test";
import { SiloResource } from "arweave/node/silo.js";
import { arweaveInstance } from "./_instance.ts";

const { expect } = chai;

const arweave = arweaveInstance();

describe("Silo", function () {
  const timeout = 10000;
  it("should resolve Silo URIs", { timeout }, async function () {
    const siloResource = await arweave.silo.parseUri("someref.1");

    expect(siloResource).to.be.an.instanceOf(SiloResource);

    expect(siloResource.getAccessKey()).to.equal("UOJXTuMn08uUlwg3zSnB");

    const expectedKey =
      "97e938237d70eda6e88aa0dc3ec14c704505f744c51fbf608e5be1db33c00fb3";

    const actualKey = Buffer.from(siloResource.getEncryptionKey()).toString(
      "hex"
    );

    expect(actualKey).to.equal(expectedKey);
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

    expect(siloTransaction.data_size).to.equal(
      siloTransaction.data.byteLength.toString()
    );
    expect(siloTransaction.data_size).to.not.equal("0");

    await arweave.transactions.sign(siloTransaction, wallet);

    expect(siloTransaction.data_root).to.not.equal("");

    const verified = await arweave.transactions.verify(siloTransaction);

    expect(verified).to.be.a("boolean").and.to.be.true;

    expect(siloTransaction.data).to.not.equal("something");

    const decrypted = Buffer.from(
      await arweave.silo.readTransactionData(siloTransaction, siloURI)
    );

    expect(decrypted.toString()).to.equal("something");

    const misdecrypted = await (() => {
      return new Promise((resolve) => {
        arweave.silo
          .readTransactionData(siloTransaction, "wronguri.1")
          .catch((error) => {
            resolve(error);
          });
      });
    })();

    expect(misdecrypted).to.be.an.instanceOf(Error);
  });

  it("should get Silo data from the network", { timeout: 20000 }, async function () {
    const decrypted = Buffer.from(await arweave.silo.get("thing.1"));

    expect(decrypted.toString()).to.contain("<title>Hello world!</title>");
  });

  it("should throw when no Silo transaction exists", { timeout: 20000 }, async function () {
    try {
      await arweave.silo.get("missing.1");
      expect.fail("should have thrown");
    } catch (error: any) {
      expect(error)
        .to.be.an.instanceOf(Error)
        .with.property("message")
        .and.match(/No data could be found for the Silo URI/);
    }
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as crypto from "crypto";
import Arweave from "arweave";
import { Transaction } from "arweave/node/lib/transaction.js";
import { arweaveInstance, initInstance } from "./_instance.ts";
import jwk from "./fixtures/arweave-keyfile-fOVzBRTBnyt4VrUUYadBH8yras_-jhgpmNgg-5b3vEw.json" with { type: "json" };
import unsignedV2TxFixture from "./fixtures/unsigned_v2_tx.json" with { type: "json" };
import signedV2TxFixture from "./fixtures/signed_v2_tx.json" with { type: "json" };
import signedV1TxFixture from "./fixtures/signed_v1_tx.json" with { type: "json" };
import signedEcdsaTxFixture from "./fixtures/signed_ecdsa_tx.json" with { type: "json" };
import denominationFixture from "./fixtures/denomination_rsa_tx.json" with { type: "json" };

const arweave = arweaveInstance();
// const arweaveDirectNode = arweaveInstanceDirectNode();

const digestRegex = /^[a-z0-9-_]{43}$/i;
const liveDataTxid = "s8saLXgvtZ9QO6GJAtVUFS1ROGMlx7IWeOcwGJfqAeo";

// These are all identical data (test.mp4)
// const liveDataTxidLarge = "8S0uH6EtRkJOG0b0Q2XsEBSZmbMLnxAwIlNAe_P7ZHg";
// const liveDataTxidLarge = "P4l6aCN97rt4GoyrpG1oKq3A20B2Y24GqmMLWNZlNIk"
// const liveDataTxidLarge = "KDKSOaecDl_IM4E0_0XiApwdrElvb9TnwOzeHt65Sno";
const liveDataTxidLarge = "fvImVd2Lk5lWe0h__qHqMa0iOOsZ9ebzMQy5uQI3HM8";

describe("Transactions", function () {
  const timeout = 30000;

  it(
    "should create and sign data transactions",
    { timeout },
    async function () {
      const wallet = await arweave.wallets.generate();

      const transaction = await arweave.createTransaction(
        { data: "test" },
        wallet
      );

      transaction.addTag("test-tag-1", "test-value-1");
      transaction.addTag("test-tag-2", "test-value-2");
      transaction.addTag("test-tag-3", "test-value-3");

      assert.ok(transaction instanceof Transaction);

      assert.equal(transaction.get("data"), "dGVzdA");

      assert.match(transaction.last_tx, /^[a-z0-9-_]{64}$/i);

      assert.match(transaction.reward, /^[0-9]+$/);

      await arweave.transactions.sign(transaction, wallet);

      assert.match(transaction.signature, /^[a-z0-9-_]+$/i);

      assert.match(transaction.id, digestRegex);

      const verified = await arweave.transactions.verify(transaction);

      assert.equal(typeof verified, "boolean");

      assert.equal(verified, true);

      //@ts-ignore
      // Needs ts-ignoring as tags are readonly so chaning the tag like this isn't
      // normally an allowed operation, but it's a test, so...
      transaction.tags[1].value = "dGVzdDI";

      const verifiedWithModififedTags =
        await arweave.transactions.verify(transaction);

      assert.equal(typeof verifiedWithModififedTags, "boolean");

      assert.equal(verifiedWithModififedTags, false);
    }
  );

  it("should use JWK.n as transaction owner", { timeout }, async function () {
    const wallet = await arweave.wallets.generate();

    const transaction = await arweave.createTransaction(
      {
        data: "test",
      },
      wallet
    );

    assert.equal(transaction.get("owner"), wallet.n);
  });

  it(
    "should use the provided transaction owner attribute",
    { timeout },
    async function () {
      const transaction = await arweave.createTransaction({
        data: "test",
        owner: "owner-test-abc",
      });

      assert.equal(transaction.get("owner"), "owner-test-abc");
    }
  );

  it(
    "should create and sign valid transactions when no owner or JWK provided",
    { timeout },
    async function () {
      const wallet = await arweave.wallets.generate();

      const transaction = await arweave.createTransaction({
        data: "test",
      });

      await arweave.transactions.sign(transaction, wallet);

      assert.equal(transaction.get("owner"), wallet.n);

      const verified = await arweave.transactions.verify(transaction);

      assert.equal(typeof verified, "boolean");
      assert.equal(verified, true);
    }
  );

  it("should create and sign ar transactions", { timeout }, async function () {
    const wallet = await arweave.wallets.generate();

    const transaction = await arweave.createTransaction(
      {
        target: "GRQ7swQO1AMyFgnuAPI7AvGQlW3lzuQuwlJbIpWV7xk",
        quantity: arweave.ar.arToWinston("1.5"),
      },
      wallet
    );

    assert.ok(transaction instanceof Transaction);

    assert.equal(typeof transaction.quantity, "string");
    assert.equal(transaction.quantity, "1500000000000");

    assert.equal(typeof transaction.target, "string");
    assert.equal(
      transaction.target,
      "GRQ7swQO1AMyFgnuAPI7AvGQlW3lzuQuwlJbIpWV7xk"
    );
  });

  it("should work with buffers", { timeout }, async function () {
    const wallet = await arweave.wallets.generate();

    let data = crypto.randomBytes(100);

    const transaction = await arweave.createTransaction({ data: data }, wallet);

    transaction.addTag("test-tag-1", "test-value-1");
    transaction.addTag("test-tag-2", "test-value-2");
    transaction.addTag("test-tag-3", "test-value-3");

    assert.ok(transaction instanceof Transaction);

    assert.deepEqual(
      Buffer.from(transaction.get("data", { decode: true, string: false })),
      data
    );

    assert.match(transaction.last_tx, /^[a-z0-9-_]{64}$/i);

    assert.match(transaction.reward, /^[0-9]+$/);

    await arweave.transactions.sign(transaction, wallet);

    assert.match(transaction.signature, /^[a-z0-9-_]+$/i);

    assert.match(transaction.id, digestRegex);

    const verified = await arweave.transactions.verify(transaction);

    assert.equal(typeof verified, "boolean");

    assert.equal(verified, true);

    //@ts-ignore
    // Needs ts-ignoring as tags are readonly so chaning the tag like this isn't
    // normally an allowed operation, but it's a test, so...
    transaction.tags[1].value = "dGVzdDI";

    const verifiedWithModififedTags =
      await arweave.transactions.verify(transaction);

    assert.equal(typeof verifiedWithModififedTags, "boolean");

    assert.equal(verifiedWithModififedTags, false);
  });

  it("should get transaction info", { timeout }, async function () {
    const transactionStatus =
      await arweave.transactions.getStatus(liveDataTxid);
    const transaction = await arweave.transactions.get(
      "erO78Ram7nOEYKdSMfsSho1QWC_iko407AryZdJ2Z3k"
    );

    assert.ok(
      typeof transactionStatus === "object" &&
        transactionStatus !== null &&
        !Array.isArray(transactionStatus)
    );
    assert.ok(
      typeof transactionStatus.confirmed === "object" &&
        transactionStatus.confirmed !== null &&
        !Array.isArray(transactionStatus.confirmed)
    );

    assert.ok(
      ["block_indep_hash", "block_height", "number_of_confirmations"].every(
        (key) => Object.keys(transactionStatus.confirmed!).includes(key)
      )
    );

    assert.equal(
      typeof transactionStatus.confirmed!.block_indep_hash,
      "string"
    );
    assert.equal(typeof transactionStatus.confirmed!.block_height, "number");
    assert.equal(
      typeof transactionStatus.confirmed!.number_of_confirmations,
      "number"
    );

    assert.equal(await arweave.transactions.verify(transaction), true);

    transaction.signature = "xxx";

    const verifyResult = await (() => {
      return new Promise((resolve) => {
        arweave.transactions.verify(transaction).catch((error) => {
          resolve(error);
        });
      });
    })();

    assert.ok(verifyResult instanceof Error);
    assert.match(verifyResult.message, /^.*invalid transaction signature.*$/i);
  });

  it("should get transaction data", { timeout }, async function () {
    const txRawData = await arweave.transactions.getData(liveDataTxid);
    assert.ok(typeof txRawData === "string");
    assert.ok(txRawData.includes("eyJtZXNzYWdlIjoiSGVsbG8gV29ybGQifQ"));

    const txDecodeData = await arweave.transactions.getData(liveDataTxid, {
      decode: true,
    });
    assert.ok(txDecodeData instanceof Uint8Array);
    assert.deepEqual([...txDecodeData.subarray(0, 4)], [123, 34, 109, 101]);

    const txDecodeStringData = await arweave.transactions.getData(
      liveDataTxid,
      { decode: true, string: true }
    );
    assert.ok(typeof txDecodeStringData === "string");
    assert.ok(txDecodeStringData.includes('{"message":"Hello World"}'));
  });

  it(
    "should get transaction data > 12MiB from chunks or gateway",
    { timeout: 300_000 },
    async function () {
      const data = (await arweave.transactions.getData(liveDataTxidLarge, {
        decode: true,
      })) as Uint8Array;
      assert.equal(data.byteLength, 14166765);
    }
  );

  // it("should get transaction data > 12MiB from a node", async function () {
  //   this.timeout(150000);
  //   const data = (await arweaveDirectNode.transactions.getData(
  //     liveDataTxidLarge,
  //     { decode: true }
  //   )) as Uint8Array;
  //   expect(data.byteLength).to.equal(14166765);
  // });

  it("should find transactions", { timeout }, async function () {
    const results = await arweave.transactions.search(
      "Silo-Name",
      "BmjRGIsemI77+eQb4zX8"
    );

    assert.ok(Array.isArray(results));
    assert.ok(results.includes("Sgmyo7nUqPpVQWUfK72p5yIpd85QQbhGaWAF-I8L6yE"));
  });

  it(
    "should support format=2 transaction signing",
    { timeout },
    async function () {
      const data = Arweave.utils.b64UrlToBuffer(unsignedV2TxFixture.data);
      const expectedSignature = signedV2TxFixture.signature;
      const expectedDataRoot = signedV2TxFixture.data_root;

      const tx = await arweave.createTransaction(
        {
          format: 2,
          last_tx: "",
          data,
          reward: arweave.ar.arToWinston("100"),
        },
        jwk
      );

      // Pass an explicit saltLength = 0 to get a deterministic signature
      // that matches the test fixture
      await arweave.transactions.sign(tx, jwk, { saltLength: 0 });

      let dataRoot = Arweave.utils.bufferTob64Url(
        tx.get("data_root", { decode: true, string: false })
      );
      assert.equal(dataRoot, expectedDataRoot);
      assert.equal(tx.signature, expectedSignature);
    }
  );

  it(
    "should still verify existing format=1 transactions",
    { timeout },
    async function () {
      const tx = arweave.transactions.fromRaw(signedV1TxFixture);

      assert.equal(tx.format, 1);

      const verified = await arweave.transactions.verify(tx);

      assert.equal(typeof verified, "boolean");
      assert.equal(verified, true);
    }
  );

  it("should refuse to verify a secp256k1 transaction", async function () {
    const tx = arweave.transactions.fromRaw(signedEcdsaTxFixture);

    await assert.rejects(
      arweave.transactions.verify(tx),
      /secp256k1 transactions aren't supported/
    );
    // its signature doesn't cover the empty owner these bytes would include
    await assert.rejects(
      tx.getSignatureData(),
      /secp256k1 transactions aren't supported/
    );
  });

  it("should refuse EC keys rather than fall back to an external wallet", async function () {
    const ec = { kty: "EC", crv: "secp256k1", x: "x", y: "y", d: "d" } as any;
    const attributes = { data: "test", last_tx: "", reward: "0" };

    await assert.rejects(
      arweave.createTransaction(attributes, ec),
      /secp256k1 and other EC keys aren't supported/
    );

    const tx = await arweave.createTransaction(attributes);
    await assert.rejects(
      arweave.transactions.sign(tx, ec),
      /secp256k1 and other EC keys aren't supported/
    );
  });

  it(
    "should refuse to create a format=1 transaction",
    { timeout },
    async function () {
      await assert.rejects(
        arweave.createTransaction({
          format: 1,
          last_tx: "",
          data: "test data",
          reward: arweave.ar.arToWinston("1"),
        }),
        { message: /Only format 2 transactions can be created/ }
      );
    }
  );

  it(
    "should refuse to sign a format=1 transaction",
    { timeout },
    async function () {
      const tx = arweave.transactions.fromRaw(signedV1TxFixture);

      await assert.rejects(arweave.transactions.sign(tx, jwk), {
        message: /Only format 2 transactions can be signed/,
      });
    }
  );

  it(
    "should refuse to upload a format=1 transaction",
    { timeout },
    async function () {
      const tx = arweave.transactions.fromRaw(signedV1TxFixture);
      await tx.prepareChunks(tx.data);

      await assert.rejects(arweave.transactions.getUploader(tx), {
        message: /Only format 2 transactions can be uploaded/,
      });
    }
  );

  it(
    "should complete an upload of a transaction with no data",
    { timeout },
    async function () {
      const offline = initInstance({ host: "localhost", port: 1984 });
      const posts: string[] = [];
      (offline.api as any).post = async (endpoint: string) => {
        posts.push(endpoint);
        return { status: 200, ok: true, data: "OK" };
      };

      const tx = await offline.createTransaction(
        {
          target: "G8LChDFXDERMeF_j37vCIxGRq6xStTW6sOOVOA0Dwjs",
          quantity: "1",
          last_tx: "",
          reward: "0",
        },
        jwk
      );
      await offline.transactions.sign(tx, jwk);

      const uploader = await offline.transactions.getUploader(tx);
      assert.equal(uploader.pctComplete, 0);

      await uploader.uploadChunk();

      assert.equal(uploader.isComplete, true);
      assert.equal(uploader.pctComplete, 100);
      assert.equal(uploader.uploadedChunks, 0);
      assert.equal(uploader.totalChunks, 0);
      assert.deepEqual(posts, ["tx"]);
    }
  );

  it(
    "should stop at once when a node answers 303 to POST /chunk",
    { timeout },
    async function () {
      const offline = initInstance({ host: "localhost", port: 1984 });
      const posts: string[] = [];
      (offline.api as any).post = async (endpoint: string) => {
        posts.push(endpoint);
        return endpoint === "chunk"
          ? { status: 303, statusText: "See Other", ok: false, data: "" }
          : { status: 200, ok: true, data: "OK" };
      };

      const tx = await offline.createTransaction(
        { data: new Uint8Array(300 * 1024), last_tx: "", reward: "0" },
        jwk
      );
      await offline.transactions.sign(tx, jwk);

      const uploader = await offline.transactions.getUploader(tx);
      assert.equal(uploader.totalChunks, 2);
      await uploader.uploadChunk();
      await assert.rejects(uploader.uploadChunk(), { message: /chunk 0: 303/ });
      assert.equal(uploader.lastResponseStatus, 303);
      assert.equal(uploader.uploadedChunks, 0);
      assert.deepEqual(posts, ["tx", "chunk"]);

      // post() reports the status instead of throwing.
      const resp = await offline.transactions.post(tx);
      assert.equal(resp.status, 303);
    }
  );

  it(
    "should post a transaction given as JSON bytes, Uint8Array or Buffer",
    { timeout },
    async function () {
      const offline = initInstance({ host: "localhost", port: 1984 });
      const posted: any[] = [];
      (offline.api as any).post = async (endpoint: string, body: any) => {
        posted.push(body);
        return { status: 200, ok: true, data: "OK" };
      };

      const tx = await offline.createTransaction(
        { data: "hello", last_tx: "", reward: "0" },
        jwk
      );
      await offline.transactions.sign(tx, jwk);

      const json = JSON.stringify(tx);

      for (const bytes of [new TextEncoder().encode(json), Buffer.from(json)]) {
        posted.length = 0;
        const resp = await offline.transactions.post(bytes);

        assert.equal(resp.status, 200);
        assert.equal(posted[0].id, tx.id);
        assert.equal(posted[0].owner, jwk.n);
      }
    }
  );

  it(
    "should keep refusing once the uploader has given up",
    { timeout },
    async function () {
      const offline = initInstance({ host: "localhost", port: 1984 });
      const tx = await offline.createTransaction(
        { data: new Uint8Array(300 * 1024), last_tx: "", reward: "0" },
        jwk
      );
      await offline.transactions.sign(tx, jwk);
      const uploader = await offline.transactions.getUploader(tx);

      // State after the 100th failure has thrown and the caller tries again.
      (uploader as any).totalErrors = 100;
      uploader.lastResponseError = "timeout";
      await assert.rejects(uploader.uploadChunk(), {
        message: /Unable to complete upload/,
      });
    }
  );
});

describe("Transaction denomination", function () {
  const timeout = 30000;

  // Signed by the Arweave node (Erlang) with the key from test/fixtures.
  const fixture = denominationFixture;
  const rsaKey = jwk;
  const { denomination: _, ...undenominated } = fixture.tx;

  it(
    "should verify a node-signed transaction with a denomination",
    { timeout },
    async function () {
      const tx = arweave.transactions.fromRaw(fixture.tx);
      assert.equal(await arweave.transactions.verify(tx), true);
      assert.equal(
        await arweave.wallets.ownerToAddress(tx.owner),
        fixture.owner_address
      );
    }
  );

  it("should keep the denomination in the JSON", { timeout }, function () {
    const json = arweave.transactions.fromRaw(fixture.tx).toJSON();
    assert.equal(json.denomination, "1");
  });

  // The node rejects an explicit "0" denomination in the JSON.
  it(
    `should treat denomination "0" as omitted`,
    { timeout },
    async function () {
      const omitted = arweave.transactions.fromRaw(undenominated);
      const explicit = arweave.transactions.fromRaw({
        ...undenominated,
        denomination: "0",
      });
      assert.deepEqual(
        await explicit.getSignatureData(),
        await omitted.getSignatureData()
      );
      assert.ok(!("denomination" in explicit.toJSON()));
      assert.ok(!("denomination" in omitted.toJSON()));
    }
  );

  for (const denomination of ["1", "2"]) {
    it(
      `should round-trip a signed transaction with denomination ${denomination}`,
      { timeout },
      async function () {
        const tx = await arweave.createTransaction(
          {
            target: fixture.tx.target,
            quantity: fixture.tx.quantity,
            last_tx: fixture.tx.last_tx,
            reward: fixture.tx.reward,
            denomination,
          },
          rsaKey
        );
        await arweave.transactions.sign(tx, rsaKey);

        const json = JSON.parse(JSON.stringify(tx));
        assert.equal(json.denomination, denomination);

        const parsed = arweave.transactions.fromRaw(json);
        assert.equal(await arweave.transactions.verify(parsed), true);
        assert.equal(parsed.owner, rsaKey.n);

        const altered = arweave.transactions.fromRaw({
          ...json,
          denomination: "3",
        });
        assert.equal(await arweave.transactions.verify(altered), false);
      }
    );
  }
});

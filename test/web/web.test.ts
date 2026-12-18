import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import type { Arweave as ArweaveClass } from "arweave/web/index.js";
import vectors from "../fixtures/base64-vectors.json" with { type: "json" };
import signedV1TxFixture from "../fixtures/signed_v1_tx.json" with { type: "json" };
import signedEcdsaTxFixture from "../fixtures/signed_ecdsa_tx.json" with { type: "json" };
import { openPage } from "./_browser.ts";
import { approveConnect, setUpWallet, WALLET_ADDRESS } from "./_wallet.ts";

// page globals, set up by index.html
declare const Arweave: typeof ArweaveClass;
declare const arweave: ArweaveClass;

const { page, open, close, browser, extensionId } = await openPage();
after(close);

const digestRegex = /^[a-z0-9-_]{43}$/i;
const liveAddressBalance = "498557055636";
const liveAddress = "9_666Wkk2GzL0LGd3xhb0jY7HqNy71BaV4sULQlJsBQ";
const liveTxid = "CE-1SFiXqWUEu0aSTebE6LC0-5JBAc3IAehYGwdF5iI";

const liveDataTxid = "H53lxlOS3ZZ6_yHiTEYIoEkw-aBWjJ-koXssCKCU3z4";

// test/common/lib/utils.test.ts, run in the page as the old web.ts did by importing it
describe("Common Utils", function () {
  // Messages thrown for each non-string. The values are built in the page
  // because undefined does not survive the trip into evaluate.
  const throwsOnNonStrings = (name: "b64UrlDecode" | "b64UrlEncode") =>
    page.evaluate(
      (name) =>
        [false, undefined, null, true, {}, { test: "hello" }, [], ["1"]].map(
          (value) => {
            try {
              // @ts-ignore Ignoring to test non-strings
              Arweave.utils[name](value);
              return "did not throw";
            } catch (error) {
              return (error as Error).message;
            }
          }
        ),
      name
    );

  it("b64UrlDecode() should throw on non-strings", async () => {
    const messages = await throwsOnNonStrings("b64UrlDecode");

    assert.equal(messages.length, 8);
    for (const message of messages) {
      assert.match(message, /Failed to decode string/);
    }
  });

  it("b64UrlEncode() should throw on non-strings", async () => {
    const messages = await throwsOnNonStrings("b64UrlEncode");

    assert.equal(messages.length, 8);
    for (const message of messages) {
      assert.match(message, /Failed to encode string/);
    }
  });

  it("bufferTob64() should encode to standard base64", async () => {
    assert.deepEqual(
      await page.evaluate(
        (vectors) =>
          vectors.map((v) =>
            Arweave.utils.bufferTob64(new Uint8Array(v.bytes))
          ),
        vectors
      ),
      vectors.map((v) => v.b64)
    );
  });

  it("bufferTob64Url() should encode to url-safe base64", async () => {
    assert.deepEqual(
      await page.evaluate(
        (vectors) =>
          vectors.map((v) =>
            Arweave.utils.bufferTob64Url(new Uint8Array(v.bytes))
          ),
        vectors
      ),
      vectors.map((v) => v.b64Url)
    );
  });

  it("b64UrlToBuffer() should decode url-safe base64", async () => {
    assert.deepEqual(
      await page.evaluate(
        (vectors) =>
          vectors.map((v) =>
            Array.from(Arweave.utils.b64UrlToBuffer(v.b64Url))
          ),
        vectors
      ),
      vectors.map((v) => v.bytes)
    );
  });

  it("b64UrlToBuffer() should round trip a transaction id", async () => {
    const txId = "Sgmyo7nUqPpVQWUfK72p5yIpd85QQbhGaWAF-I8L6yE";

    const result = await page.evaluate(
      (txId) => ({
        length: Arweave.utils.b64UrlToBuffer(txId).length,
        roundTrip: Arweave.utils.bufferTob64Url(
          Arweave.utils.b64UrlToBuffer(txId)
        ),
      }),
      txId
    );

    assert.equal(result.length, 32);
    assert.equal(result.roundTrip, txId);
  });

  it("b64UrlToBuffer() should throw on malformed base64", async () => {
    await assert.rejects(
      page.evaluate(() => Arweave.utils.b64UrlToBuffer("aGVsb!8").length)
    );
  });

  it("should round trip a utf-8 string", async () => {
    assert.equal(
      await page.evaluate(() =>
        Arweave.utils.b64UrlToString(
          Arweave.utils.stringToB64Url("hello world")
        )
      ),
      "hello world"
    );
  });

  it("should round trip a buffer larger than the encoding chunk size", async () => {
    // compared in the page, so 200k bytes don't cross into node
    const result = await page.evaluate(() => {
      const buffer = new Uint8Array(200_000);

      for (let i = 0; i < buffer.length; i++) {
        buffer[i] = (i * 7) % 256;
      }

      const decoded = Arweave.utils.b64UrlToBuffer(
        Arweave.utils.bufferTob64Url(buffer)
      );

      return {
        length: decoded.length,
        firstMismatch: buffer.findIndex((byte, i) => decoded[i] !== byte),
      };
    });

    assert.equal(result.length, 200_000);
    assert.equal(result.firstMismatch, -1);
  });
});

describe("Initialization", function () {
  it("should have components", async function () {
    const names = await page.evaluate(() =>
      [
        arweave.api,
        arweave.transactions,
        arweave.wallets,
        arweave.network,
        arweave.crypto,
        arweave.silo,
      ].map((component) => component.constructor.name)
    );

    assert.deepEqual(names, [
      "Api",
      "Transactions",
      "Wallets",
      "Network",
      "WebCryptoDriver",
      "Silo",
    ]);
  });

  it("should set the Arweave global to its default export", async function () {
    // typed as the node build; the page's import map resolves it to web/
    const same = await page.evaluate(async () => {
      const { default: dist }: { default: unknown } = await import("arweave");
      return dist === Arweave;
    });

    assert.equal(same, true);
  });

  /** Loads a bundle into a blank page and describes the Arweave global it sets. */
  async function loadBundle(file: string) {
    const bundlePage = await open("/blank");
    try {
      await bundlePage.addScriptTag({
        url: `/node_modules/arweave/bundles/${file}`,
      });
      return await bundlePage.evaluate(() => {
        const instance = Arweave.init({ host: "arweave.net", port: 443 });
        return {
          types: {
            dist: typeof Arweave,
            init: typeof Arweave.init,
            instance: typeof instance,
          },
          components: [
            instance.api,
            instance.transactions,
            instance.wallets,
            instance.network,
            instance.silo,
            Arweave.crypto,
          ].map((component) => component.constructor.name),
        };
      });
    } finally {
      await bundlePage.close();
    }
  }

  const bundleTypes = { dist: "function", init: "function", instance: "object" };

  it("should initialize from the web bundle", async function () {
    const { types, components } = await loadBundle("web.bundle.js");

    assert.deepEqual(types, bundleTypes);
    assert.deepEqual(components, [
      "Api",
      "Transactions",
      "Wallets",
      "Network",
      "Silo",
      "WebCryptoDriver",
    ]);
  });

  // minifying renames classes, so only the shape is checked
  it("should initialize from the minified web bundle", async function () {
    const { types } = await loadBundle("web.bundle.min.js");

    assert.deepEqual(types, bundleTypes);
  });
});

describe("Network Info", function () {
  it("should get network info", { timeout: 10000 }, async function () {
    const { info, peers } = await page.evaluate(async () => ({
      info: await arweave.network.getInfo(),
      peers: await arweave.network.getPeers(),
    }));

    assert.ok(
      typeof info === "object" && info !== null && !Array.isArray(info)
    );

    assert.ok(
      ["height", "current", "release", "version", "blocks"].every((key) =>
        Object.keys(info).includes(key)
      )
    );

    assert.equal(typeof info.height, "number");
    assert.ok(info.height > 0);

    assert.ok(Array.isArray(peers));
  });
});

describe("Wallets and keys", function () {
  it("should generate valid JWKs", { timeout: 15000 }, async function () {
    const results = await page.evaluate(async () => {
      const walletA = await arweave.wallets.generate();
      const walletB = await arweave.wallets.generate();
      const data = Arweave.utils.stringToBuffer("arweave");

      const pairs = [
        [walletA, walletB],
        [walletB, walletA],
      ];
      return Promise.all(
        pairs.map(async ([wallet, other]) => {
          const owner = Arweave.utils.b64UrlToBuffer(wallet.n);
          const signature = await Arweave.crypto.sign(wallet, data);
          return {
            keys: Object.keys(wallet),
            kty: wallet.kty,
            e: wallet.e,
            ownerBytes: owner.byteLength,
            verifiesOwn: await Arweave.crypto.verify(wallet.n, data, signature),
            verifiesOther: await Arweave.crypto.verify(
              other.n,
              data,
              signature
            ),
            address: await arweave.wallets.jwkToAddress(wallet),
            ownerHash: Arweave.utils.bufferTob64Url(
              await Arweave.crypto.hash(owner)
            ),
          };
        })
      );
    });

    for (const result of results) {
      assert.deepEqual(
        result.keys.sort(),
        ["kty", "n", "e", "d", "p", "q", "dp", "dq", "qi"].sort()
      );
      assert.equal(result.kty, "RSA");
      assert.equal(result.e, "AQAB");

      // 4096-bit modulus, as Arweave requires
      assert.equal(result.ownerBytes, 512);

      // the private key signs for its own public key and no other
      assert.equal(result.verifiesOwn, true);
      assert.equal(result.verifiesOther, false);

      // the address is the SHA-256 of the public key
      assert.equal(result.address, result.ownerHash);
    }
  });

  it("should get wallet info", { timeout: 5000 }, async function () {
    const info = await page.evaluate(async (liveAddress) => {
      const wallet = await arweave.wallets.generate();
      const address = await arweave.wallets.jwkToAddress(wallet);
      return {
        balance: await arweave.wallets.getBalance(address),
        lastTx: await arweave.wallets.getLastTransactionID(address),
        balanceB: await arweave.wallets.getBalance(liveAddress),
        lastTxB: await arweave.wallets.getLastTransactionID(liveAddress),
      };
    }, liveAddress);

    assert.equal(typeof info.balance, "string");

    assert.equal(info.balance, "0");

    assert.equal(typeof info.lastTx, "string");

    assert.equal(info.lastTx, "");

    assert.equal(typeof info.balanceB, "string");

    assert.equal(info.balanceB, liveAddressBalance);

    assert.equal(typeof info.lastTxB, "string");

    assert.equal(info.lastTxB, liveTxid);
  });
});

describe("Transactions", function () {
  it(
    "should create and sign transactions",
    { timeout: 5000 },
    async function () {
      const result = await page.evaluate(async () => {
        const wallet = await arweave.wallets.generate();

        const transaction = await arweave.createTransaction(
          { data: "test" },
          wallet
        );

        transaction.addTag("test-tag-1", "test-value-1");
        transaction.addTag("test-tag-2", "test-value-2");
        transaction.addTag("test-tag-3", "test-value-3");

        const unsigned = {
          type: transaction.constructor.name,
          data: transaction.get("data"),
          reward: transaction.reward,
        };

        await arweave.transactions.sign(transaction, wallet);

        const signed = {
          keys: Object.keys(transaction),
          signature: transaction.signature,
          id: transaction.id,
          verified: await arweave.transactions.verify(transaction),
        };

        //@ts-ignore
        // Needs ts-ignoring as tags are readonly so chaning the tag like this isn't
        // normally an allowed operation, but it's a test, so...
        transaction.tags[1].value = "dGVzdDI";

        const verifiedWithModififedTags =
          await arweave.transactions.verify(transaction);

        return { ...unsigned, ...signed, verifiedWithModififedTags };
      });

      assert.equal(result.type, "Transaction");

      assert.equal(result.data, "dGVzdA");

      assert.match(result.reward, /^[0-9]+$/);

      assert.ok(
        ["id", "data", "tags", "signature", "reward", "owner", "last_tx"].every(
          (key) => result.keys.includes(key)
        )
      );

      assert.match(result.signature, /^[a-z0-9-_]+$/i);

      assert.match(result.id, digestRegex);

      assert.equal(typeof result.verified, "boolean");
      assert.equal(result.verified, true);

      assert.equal(typeof result.verifiedWithModififedTags, "boolean");

      assert.equal(result.verifiedWithModififedTags, false);
    }
  );

  it(
    "should create and sign transactions using external implicit wallet",
    { timeout: 120000 },
    async function () {
      await setUpWallet(browser, extensionId);

      const [{ verified, address }] = await Promise.all([
        page.evaluate(async () => {
          const transaction = await arweave.createTransaction({ data: "test" });
          await arweave.transactions.sign(transaction);

          return {
            verified: await arweave.transactions.verify(transaction),
            address: await arweave.wallets.ownerToAddress(transaction.owner),
          };
        }),
        approveConnect(browser, extensionId),
      ]);
      assert.equal(typeof verified, "boolean");
      assert.equal(verified, true);
      assert.equal(address, WALLET_ADDRESS);
    }
  );

  it("should get transaction info", { timeout: 5000 }, async function () {
    const result = await page.evaluate(async (liveDataTxid) => {
      const transactionStatus =
        await arweave.transactions.getStatus(liveDataTxid);
      const transaction = await arweave.transactions.get(liveDataTxid);

      const data = transaction.get("data", { decode: true, string: true });
      const verify = await arweave.transactions.verify(transaction);

      transaction.signature = "xxx";

      const verifyResult = await arweave.transactions
        .verify(transaction)
        .catch((error: any) => error);

      return {
        transactionStatus,
        data,
        verify,
        verifyResultIsError: verifyResult instanceof Error,
        verifyResultMessage: verifyResult?.message,
      };
    }, liveDataTxid);
    const { transactionStatus } = result;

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

    assert.ok(result.data.includes("<title>CommunityXYZ</title>"));

    assert.equal(typeof result.verify, "boolean");
    assert.equal(result.verify, true);

    assert.equal(result.verifyResultIsError, true);
    assert.match(
      result.verifyResultMessage,
      /^.*invalid transaction signature.*$/i
    );
  });

  it("should find transactions", { timeout: 5000 }, async function () {
    const results = await page.evaluate(() =>
      arweave.transactions.search("Silo-Name", "BmjRGIsemI77+eQb4zX8")
    );

    assert.ok(Array.isArray(results));
    assert.ok(results.includes("Sgmyo7nUqPpVQWUfK72p5yIpd85QQbhGaWAF-I8L6yE"));
  });
});

describe("secp256k1", function () {
  const mainnetOwnerAddress = "RymI02hes920xGugzRJ3L54eGg-jVU-_R2uCI057_nU";

  it("should sign and verify with no import map entry for it", async function () {
    const result = await page.evaluate(async (mainnetTx) => {
      const key = await arweave.wallets.generate({ type: "secp256k1" });
      const tx = await arweave.createTransaction(
        { data: "test", last_tx: "", reward: "0" },
        key
      );
      await arweave.transactions.sign(tx, key);
      const mainnet = arweave.transactions.fromRaw(mainnetTx);

      return {
        importMap: document.querySelector('script[type="importmap"]')!
          .textContent,
        owner: tx.owner,
        verified: await arweave.transactions.verify(tx),
        signer: await arweave.wallets.ownerToAddress(
          await arweave.transactions.getOwner(tx)
        ),
        address: await arweave.wallets.jwkToAddress(key),
        mainnetVerified: await arweave.transactions.verify(mainnet),
        mainnetSigner: await arweave.wallets.ownerToAddress(
          await arweave.transactions.getOwner(mainnet)
        ),
      };
    }, signedEcdsaTxFixture);

    assert.doesNotMatch(result.importMap!, /@noble/);
    assert.equal(result.owner, "");
    assert.equal(result.verified, true);
    assert.equal(result.signer, result.address);
    assert.equal(result.mainnetVerified, true);
    assert.equal(result.mainnetSigner, mainnetOwnerAddress);
  });

  it("should sign and verify in a module service worker", async function () {
    const workerPage = await open("/blank");
    try {
      const result = await workerPage.evaluate(async () => {
        // rejects if the worker's module graph fails to load
        const registration = await navigator.serviceWorker.register("/sw.js", {
          type: "module",
        });
        try {
          const worker = (registration.installing ??
            registration.waiting ??
            registration.active)!;
          if (worker.state !== "activated") {
            await new Promise<void>((resolve) =>
              worker.addEventListener("statechange", () => {
                if (worker.state === "activated") resolve();
              })
            );
          }
          const { port1, port2 } = new MessageChannel();
          const reply = new Promise<any>((resolve) => {
            port1.onmessage = (event) => resolve(event.data);
          });
          worker.postMessage(null, [port2]);
          return await reply;
        } finally {
          await registration.unregister();
        }
      });

      assert.equal(result.error, undefined);
      assert.equal(result.owner, "");
      assert.equal(result.verified, true);
      assert.equal(result.signer, result.address);
    } finally {
      await workerPage.close();
    }
  });
});

describe("Encryption", function () {
  it(
    "should encrypt and decrypt using key round trip",
    { timeout: 5000 },
    async function () {
      const text = "some data to encrypt";

      const result = await page.evaluate(async (text) => {
        const data = Arweave.utils.stringToBuffer(text);

        const key = crypto.getRandomValues(new Uint8Array(32));

        const encrypted = await Arweave.crypto.encrypt(data, key);

        const decrypted = await Arweave.crypto.decrypt(encrypted, key);

        return {
          length: encrypted.length,
          decrypted: Arweave.utils.bufferToString(decrypted),
        };
      }, text);

      assert.equal(result.length, 48);

      assert.equal(result.decrypted, text);
    }
  );

  it(
    "should encrypt and decrypt using passphrase round trip",
    { timeout: 5000 },
    async function () {
      const text = "some data to encrypt";

      const result = await page.evaluate(async (text) => {
        const data = Arweave.utils.stringToBuffer(text);

        const key = "super-secret-password";

        const encrypted = await Arweave.crypto.encrypt(data, key);

        const decrypted = await Arweave.crypto.decrypt(encrypted, key);

        return {
          length: encrypted.length,
          decrypted: Arweave.utils.bufferToString(decrypted),
        };
      }, text);

      assert.equal(result.length, 48);

      assert.equal(result.decrypted, text);
    }
  );
});

describe("Silo Web", function () {
  it("should read Silo transaction", { timeout: 5000 }, async function () {
    // This is a manually generated silo transaction
    // data = 'something'
    // uri = 'secret.1'
    // Format 1 is read/verify-only: it can no longer be created or signed.
    const result = await page.evaluate(async (raw) => {
      const transaction = arweave.transactions.fromRaw(raw);

      const verified = await arweave.transactions.verify(transaction);

      const decrypted = await arweave.silo.readTransactionData(
        transaction,
        "thing.1"
      );

      return { verified, decrypted: Arweave.utils.bufferToString(decrypted) };
    }, signedV1TxFixture);

    assert.equal(typeof result.verified, "boolean");
    assert.equal(result.verified, true);

    assert.equal(typeof result.decrypted, "string");
    assert.ok(result.decrypted.includes("<title>Hello world!</title>"));
  });

  it(
    "should pass a Silo transaction roundtrip",
    { timeout: 10000 },
    async function () {
      const result = await page.evaluate(async () => {
        const wallet = await arweave.wallets.generate();

        const transaction = await arweave.createSiloTransaction(
          { data: "test data" },
          wallet,
          "my-silo-ref.1"
        );

        const dataSize = transaction.data_size;
        const byteLength = transaction.data.byteLength.toString();

        await arweave.transactions.sign(transaction, wallet);

        const verified = await arweave.transactions.verify(transaction);

        const decrypted = await arweave.silo.readTransactionData(
          transaction,
          "my-silo-ref.1"
        );

        return {
          dataSize,
          byteLength,
          dataRoot: transaction.data_root,
          verified,
          decrypted: Arweave.utils.bufferToString(decrypted),
        };
      });

      assert.equal(result.dataSize, result.byteLength);
      assert.notEqual(result.dataSize, "0");

      assert.notEqual(result.dataRoot, "");

      assert.equal(typeof result.verified, "boolean");
      assert.equal(result.verified, true);

      assert.equal(typeof result.decrypted, "string");
      assert.equal(result.decrypted, "test data");
    }
  );

  it(
    "should get Silo data from the network",
    { timeout: 20000 },
    async function () {
      const decrypted = await page.evaluate(async () =>
        Arweave.utils.bufferToString(await arweave.silo.get("thing.1"))
      );

      assert.equal(typeof decrypted, "string");
      assert.ok(decrypted.includes("<title>Hello world!</title>"));
    }
  );

  it(
    "should throw when no Silo transaction exists",
    { timeout: 20000 },
    async function () {
      await assert.rejects(
        page.evaluate(() => arweave.silo.get("missing.1")),
        { message: /No data could be found for the Silo URI/ }
      );
    }
  );
});

describe("GraphQL", function () {
  const timeout = 20000;
  const edges = (query: string) =>
    page.evaluate(
      async (query) =>
        (await arweave.api.post("/graphql", { query })).data.data.transactions
          .edges,
      query
    );

  it("should return a list of results", { timeout }, async function () {
    const txs = await edges(`
      {
        transactions(
          tags: [
            { name: "App-Name", values: ["CommunityXYZ"] }
          ]
        ) {
          edges {
            node {
              id
            }
          }
        }
      }`);

    assert.ok(Array.isArray(txs));
    assert.ok(txs.length > 0);
  });

  it(
    "should return an empty list when no results are found",
    { timeout },
    async function () {
      const txs = await edges(`
      {
        transactions(
          owners: ["hnRI7JoN2vpv__w90o4MC_ybE9fse6SUemwQeY8hFxM"]
        ) {
          edges {
            node {
              id
            }
          }
        }
      }`);

      assert.ok(Array.isArray(txs));
      assert.equal(txs.length, 0);
    }
  );
});

describe("ArQL (emulated with GQL)", function () {
  const timeout = 30000;
  const arql = (query: object | null) =>
    page.evaluate((query) => arweave.arql(query as object), query);

  const siloTxId = "Sgmyo7nUqPpVQWUfK72p5yIpd85QQbhGaWAF-I8L6yE";
  const siloAccessKey = "BmjRGIsemI77+eQb4zX8";
  const otherSiloAccessKey = "I5/Hxg5a0DVZBlxtLrTq";
  const otherSiloTxId = "TlwKj-xyQ3vhbi0HU7HTWHfgHamDuntDFt7qR57_yqw";

  it(
    "should resolve an equals expression on a tag",
    { timeout },
    async function () {
      const results = await arql({
        op: "equals",
        expr1: "Silo-Name",
        expr2: siloAccessKey,
      });

      assert.ok(Array.isArray(results));
      assert.ok(results.includes(siloTxId));
    }
  );

  it(
    "should resolve an equals expression on the 'from' pseudo tag",
    { timeout },
    async function () {
      const results = await arql({
        op: "equals",
        expr1: "from",
        expr2: "hnRI7JoN2vpv__w90o4MC_ybE9fse6SUemwQeY8hFxM",
      });

      assert.ok(Array.isArray(results));
      assert.equal(results.length, 0);
    }
  );

  it("should narrow results with 'and'", { timeout }, async function () {
    const results = await arql({
      op: "and",
      expr1: { op: "equals", expr1: "Silo-Name", expr2: siloAccessKey },
      expr2: { op: "equals", expr1: "Content-Type", expr2: "text/html" },
    });

    assert.ok(Array.isArray(results));
    assert.ok(results.includes(siloTxId));
  });

  it(
    "should return no results for an unsatisfiable 'and'",
    { timeout },
    async function () {
      const results = await arql({
        op: "and",
        expr1: { op: "equals", expr1: "Silo-Name", expr2: siloAccessKey },
        expr2: { op: "equals", expr1: "Silo-Name", expr2: otherSiloAccessKey },
      });

      assert.ok(Array.isArray(results));
      assert.equal(results.length, 0);
    }
  );

  it("should union results with 'or'", { timeout }, async function () {
    const results = await arql({
      op: "or",
      expr1: { op: "equals", expr1: "Silo-Name", expr2: siloAccessKey },
      expr2: { op: "equals", expr1: "Silo-Name", expr2: otherSiloAccessKey },
    });

    assert.ok(Array.isArray(results));
    assert.ok(results.includes(siloTxId));
    assert.ok(results.includes(otherSiloTxId));
    assert.equal(results.length, new Set(results).size);
  });

  it("should throw on an unsupported op", { timeout }, async function () {
    await assert.rejects(arql({ op: "not", expr1: "a", expr2: "b" }), {
      message: /unsupported op/i,
    });
  });

  it("should throw on a malformed query", { timeout }, async function () {
    await assert.rejects(arql(null), { message: /invalid arql query/i });
  });
});

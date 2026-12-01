import * as chai from "chai";
import Arweave from "../../web";
import { bufferToString, stringToBuffer } from "../../src/common/lib/utils";
import "../common/lib/utils";
import signedV1TxFixture from "../fixtures/signed_v1_tx.json";

const expect = chai.expect;

let globals = global as any;

//@ts-ignore
const arweave: Arweave = self.Arweave.init({
  host: "arweave.net",
  protocol: "https",
  logging: false,
});

//@ts-ignore
self.arweave = arweave;

const digestRegex = /^[a-z0-9-_]{43}$/i;
const liveAddressBalance = "498557055636";
const liveAddress = "9_666Wkk2GzL0LGd3xhb0jY7HqNy71BaV4sULQlJsBQ";
const liveTxid = "CE-1SFiXqWUEu0aSTebE6LC0-5JBAc3IAehYGwdF5iI";

const liveDataTxid = "H53lxlOS3ZZ6_yHiTEYIoEkw-aBWjJ-koXssCKCU3z4";

describe("Initialization", function () {
  it("should have components", function () {
    expect(arweave.api).to.an("object");

    expect(arweave.transactions).to.an("object");

    expect(arweave.wallets).to.an("object");

    expect(arweave.network).to.an("object");

    expect(Arweave.crypto).to.an("object");

    expect(arweave.silo).to.an("object");
  });
});

describe("Network Info", function () {
  it("should get network info", async function () {
    this.timeout(10000);

    const info = await arweave.network.getInfo();
    const peers = await arweave.network.getPeers();

    expect(info).to.be.an("object");

    expect(Object.keys(info)).to.contain.members([
      "height",
      "current",
      "release",
      "version",
      "blocks",
    ]);

    expect(info.height).to.be.a("number").greaterThan(0);

    expect(peers).to.be.an("array");
  });
});

describe("Wallets and keys", function () {
  it("should generate valid JWKs", async function () {
    this.timeout(15000);

    const walletA = await arweave.wallets.generate();
    const walletB = await arweave.wallets.generate();
    const data = stringToBuffer("arweave");

    for (const [wallet, other] of [
      [walletA, walletB],
      [walletB, walletA],
    ]) {
      expect(wallet).to.have.all.keys(
        "kty",
        "n",
        "e",
        "d",
        "p",
        "q",
        "dp",
        "dq",
        "qi"
      );
      expect(wallet.kty).to.equal("RSA");
      expect(wallet.e).to.equal("AQAB");

      // 4096-bit modulus, as Arweave requires
      const owner = Arweave.utils.b64UrlToBuffer(wallet.n);
      expect(owner.byteLength).to.equal(512);

      // the private key signs for its own public key and no other
      const signature = await Arweave.crypto.sign(wallet, data);
      expect(await Arweave.crypto.verify(wallet.n, data, signature)).to.be.true;
      expect(await Arweave.crypto.verify(other.n, data, signature)).to.be.false;

      // the address is the SHA-256 of the public key
      expect(await arweave.wallets.jwkToAddress(wallet)).to.equal(
        Arweave.utils.bufferTob64Url(await Arweave.crypto.hash(owner))
      );
    }
  });

  it("should get wallet info", async function () {
    this.timeout(5000);

    const wallet = await arweave.wallets.generate();

    const address = await arweave.wallets.jwkToAddress(wallet);

    const balance = await arweave.wallets.getBalance(address);

    const lastTx = await arweave.wallets.getLastTransactionID(address);

    expect(balance).to.be.a("string");

    expect(balance).to.equal("0");

    expect(lastTx).to.be.a("string");

    expect(lastTx).to.equal("");

    const balanceB = await arweave.wallets.getBalance(liveAddress);

    const lastTxB = await arweave.wallets.getLastTransactionID(liveAddress);

    expect(balanceB).to.be.a("string");

    expect(balanceB).to.equal(liveAddressBalance);

    expect(lastTxB).to.be.a("string");

    expect(lastTxB).to.equal(liveTxid);
  });
});

describe("Transactions", function () {
  it("should create and sign transactions", async function () {
    this.timeout(5000);

    const wallet = await arweave.wallets.generate();

    const transaction = await arweave.createTransaction(
      { data: "test" },
      wallet
    );

    transaction.addTag("test-tag-1", "test-value-1");
    transaction.addTag("test-tag-2", "test-value-2");
    transaction.addTag("test-tag-3", "test-value-3");

    expect(transaction).to.be.an("object");

    expect(transaction.get("data")).to.equal("dGVzdA");

    expect(transaction.reward).to.match(/^[0-9]+$/);

    await arweave.transactions.sign(transaction, wallet);

    expect(Object.keys(transaction)).to.contain.members([
      "id",
      "data",
      "tags",
      "signature",
      "reward",
      "owner",
      "last_tx",
    ]);

    expect(transaction.signature).to.match(/^[a-z0-9-_]+$/i);

    expect(transaction.id).to.match(digestRegex);

    const verified = await arweave.transactions.verify(transaction);

    expect(verified).to.be.a("boolean").and.to.be.true;

    //@ts-ignore
    // Needs ts-ignoring as tags are readonly so chaning the tag like this isn't
    // normally an allowed operation, but it's a test, so...
    transaction.tags[1].value = "dGVzdDI";

    const verifiedWithModififedTags = await arweave.transactions.verify(
      transaction
    );

    expect(verifiedWithModififedTags).to.be.a("boolean");

    expect(verifiedWithModififedTags).to.be.false;
  });

  it("should create and sign transactions using external implicit wallet", async function () {
    this.timeout(120000);

    const transaction = await arweave.createTransaction({ data: "test" });
    await arweave.transactions.sign(transaction);

    const verified = await arweave.transactions.verify(transaction);
    expect(verified).to.be.a("boolean").and.to.be.true;
  });

  it("should get transaction info", async function () {
    this.timeout(5000);

    const transactionStatus = await arweave.transactions.getStatus(
      liveDataTxid
    );
    const transaction = await arweave.transactions.get(liveDataTxid);

    expect(transactionStatus).to.be.a("object");
    expect(transactionStatus.confirmed).to.be.a("object");

    expect(Object.keys(transactionStatus.confirmed!)).to.contain.members([
      "block_indep_hash",
      "block_height",
      "number_of_confirmations",
    ]);

    expect(transactionStatus.confirmed!.block_indep_hash).to.be.a("string");
    expect(transactionStatus.confirmed!.block_height).to.be.a("number");
    expect(transactionStatus.confirmed!.number_of_confirmations).to.be.a(
      "number"
    );

    expect(transaction.get("data", { decode: true, string: true })).to.contain(
      "<title>CommunityXYZ</title>"
    );

    const verify = await arweave.transactions.verify(transaction);
    expect(verify).to.be.a("boolean").and.to.be.true;

    transaction.signature = "xxx";

    const verifyResult = await (() => {
      return new Promise((resolve) => {
        arweave.transactions.verify(transaction).catch((error: any) => {
          resolve(error);
        });
      });
    })();

    expect(verifyResult)
      .to.be.an.instanceOf(Error)
      .with.property("message")
      .and.match(/^.*invalid transaction signature.*$/i);
  });

  it("should find transactions", async function () {
    this.timeout(5000);

    const results = await arweave.transactions.search(
      "Silo-Name",
      "BmjRGIsemI77+eQb4zX8"
    );

    expect(results)
      .to.be.an("array")
      .which.contains("Sgmyo7nUqPpVQWUfK72p5yIpd85QQbhGaWAF-I8L6yE");
  });
});

describe("Encryption", function () {
  it("should encrypt and decrypt using key round trip", async function () {
    this.timeout(5000);

    const text = "some data to encrypt";

    const data = stringToBuffer(text);

    const key = crypto.getRandomValues(new Uint8Array(32));

    const encrypted = await Arweave.crypto.encrypt(data, key);

    expect(encrypted).to.have.lengthOf(48);

    const decrypted = await Arweave.crypto.decrypt(encrypted, key);

    expect(bufferToString(decrypted)).to.equal(text);
  });

  it("should encrypt and decrypt using passphrase round trip", async function () {
    this.timeout(5000);

    const text = "some data to encrypt";

    const data = stringToBuffer(text);

    const key = "super-secret-password";

    const encrypted = await Arweave.crypto.encrypt(data, key);

    expect(encrypted).to.have.lengthOf(48);

    const decrypted = await Arweave.crypto.decrypt(encrypted, key);

    expect(bufferToString(decrypted)).to.equal(text);
  });
});

describe("Silo Web", function () {
  it("should read Silo transaction", async function () {
    this.timeout(5000);

    // This is a manually generated silo transaction
    // data = 'something'
    // uri = 'secret.1'
    // Format 1 is read/verify-only: it can no longer be created or signed.
    const transaction = arweave.transactions.fromRaw(signedV1TxFixture);

    const verified = await arweave.transactions.verify(transaction);

    expect(verified).to.be.a("boolean").and.to.be.true;

    const decrypted = await arweave.silo.readTransactionData(
      transaction,
      "thing.1"
    );

    expect(bufferToString(decrypted))
      .to.be.a("string")
      .and.contain("<title>Hello world!</title>");
  });

  it("should pass a Silo transaction roundtrip", async function () {
    this.timeout(10000);

    const wallet = await arweave.wallets.generate();

    const transaction = await arweave.createSiloTransaction(
      { data: "test data" },
      wallet,
      "my-silo-ref.1"
    );

    expect(transaction.data_size).to.equal(
      transaction.data.byteLength.toString()
    );
    expect(transaction.data_size).to.not.equal("0");

    await arweave.transactions.sign(transaction, wallet);

    expect(transaction.data_root).to.not.equal("");

    const verified = await arweave.transactions.verify(transaction);

    expect(verified).to.be.a("boolean").and.to.be.true;

    let decrypted = await arweave.silo.readTransactionData(
      transaction,
      "my-silo-ref.1"
    );

    expect(bufferToString(decrypted)).to.be.a("string").and.equal("test data");
  });

  it("should get Silo data from the network", async function () {
    this.timeout(20000);

    const decrypted = await arweave.silo.get("thing.1");

    expect(bufferToString(decrypted))
      .to.be.a("string")
      .and.contain("<title>Hello world!</title>");
  });

  it("should throw when no Silo transaction exists", async function () {
    this.timeout(20000);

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

describe("GraphQL", function () {
  this.timeout(20000);
  it("should return a list of results", async function () {
    const txs = (
      await arweave.api.post("/graphql", {
        query: `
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
      }`,
      })
    ).data.data.transactions.edges;

    expect(txs).to.be.an("array");
    expect(txs.length).to.be.greaterThan(0);
  });

  it("should return an empty list when no results are found", async function () {
    const txs = (
      await arweave.api.post("/graphql", {
        query: `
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
      }`,
      })
    ).data.data.transactions.edges;

    expect(txs).to.be.an("array");
    expect(txs.length).to.equal(0);
  });
});

describe("ArQL (emulated with GQL)", function () {
  this.timeout(30000);

  const siloTxId = "Sgmyo7nUqPpVQWUfK72p5yIpd85QQbhGaWAF-I8L6yE";
  const siloAccessKey = "BmjRGIsemI77+eQb4zX8";
  const otherSiloAccessKey = "I5/Hxg5a0DVZBlxtLrTq";
  const otherSiloTxId = "TlwKj-xyQ3vhbi0HU7HTWHfgHamDuntDFt7qR57_yqw";

  it("should resolve an equals expression on a tag", async function () {
    const results = await arweave.arql({
      op: "equals",
      expr1: "Silo-Name",
      expr2: siloAccessKey,
    });

    expect(results).to.be.an("array").which.contains(siloTxId);
  });

  it("should resolve an equals expression on the 'from' pseudo tag", async function () {
    const results = await arweave.arql({
      op: "equals",
      expr1: "from",
      expr2: "hnRI7JoN2vpv__w90o4MC_ybE9fse6SUemwQeY8hFxM",
    });

    expect(results).to.be.an("array").with.lengthOf(0);
  });

  it("should narrow results with 'and'", async function () {
    const results = await arweave.arql({
      op: "and",
      expr1: { op: "equals", expr1: "Silo-Name", expr2: siloAccessKey },
      expr2: { op: "equals", expr1: "Content-Type", expr2: "text/html" },
    });

    expect(results).to.be.an("array").which.contains(siloTxId);
  });

  it("should return no results for an unsatisfiable 'and'", async function () {
    const results = await arweave.arql({
      op: "and",
      expr1: { op: "equals", expr1: "Silo-Name", expr2: siloAccessKey },
      expr2: { op: "equals", expr1: "Silo-Name", expr2: otherSiloAccessKey },
    });

    expect(results).to.be.an("array").with.lengthOf(0);
  });

  it("should union results with 'or'", async function () {
    const results = await arweave.arql({
      op: "or",
      expr1: { op: "equals", expr1: "Silo-Name", expr2: siloAccessKey },
      expr2: { op: "equals", expr1: "Silo-Name", expr2: otherSiloAccessKey },
    });

    expect(results).to.be.an("array");
    expect(results).to.contain(siloTxId);
    expect(results).to.contain(otherSiloTxId);
    expect(results.length).to.equal(new Set(results).size);
  });

  it("should throw on an unsupported op", async function () {
    const error = await (() => {
      return new Promise((resolve) => {
        arweave.arql({ op: "not", expr1: "a", expr2: "b" }).catch(resolve);
      });
    })();

    expect(error)
      .to.be.an.instanceOf(Error)
      .with.property("message")
      .and.match(/unsupported op/i);
  });

  it("should throw on a malformed query", async function () {
    const error = await (() => {
      return new Promise((resolve) => {
        arweave.arql(null as any).catch(resolve);
      });
    })();

    expect(error)
      .to.be.an.instanceOf(Error)
      .with.property("message")
      .and.match(/invalid arql query/i);
  });
});

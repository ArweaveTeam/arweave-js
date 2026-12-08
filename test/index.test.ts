import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Api } from "arweave/node/lib/api.js";
import { WebCryptoDriver } from "arweave/node/lib/crypto/webcrypto-driver.js";
import { Network } from "arweave/node/network.js";
import { Silo } from "arweave/node/silo.js";
import { Transactions } from "arweave/node/transactions.js";
import { Wallets } from "arweave/node/wallets.js";

import { arweaveInstance, initInstance } from "./_instance.ts";


const arweave = arweaveInstance();

describe("Initialization", function () {
  const timeout = 100000;

  it("should have components", { timeout }, function () {
    assert.ok(arweave.api instanceof Api);

    assert.ok(arweave.transactions instanceof Transactions);

    assert.ok(arweave.wallets instanceof Wallets);

    assert.ok(arweave.network instanceof Network);

    assert.ok(arweave.crypto instanceof WebCryptoDriver);

    assert.ok(arweave.silo instanceof Silo);
  });

  it("should handle default ports", { timeout }, function () {
    assert.equal(initInstance({ port: 1234 }).api.config.port, 1234);
    assert.equal(initInstance({ protocol: "http" }).api.config.port, 80);
    assert.equal(initInstance({ protocol: "https" }).api.config.port, 443);
    assert.equal(initInstance({}).api.config.port, 80);
  });

  it("should handle the default host", { timeout }, function () {
    assert.equal(initInstance({}).api.config.host, "127.0.0.1");
    assert.equal(
      initInstance({ host: "specific-host.example" }).api.config.host,
      "specific-host.example"
    );
  });
});

describe("Network Info", function () {
  it("should get network info", { timeout: 10000 }, async function () {
    const info = await arweave.network.getInfo();
    const peers = await arweave.network.getPeers();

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

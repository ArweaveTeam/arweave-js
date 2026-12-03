import chai from "chai";
import { describe, it } from "node:test";
import { Api } from "arweave/node/lib/api.js";
import { WebCryptoDriver } from "arweave/node/lib/crypto/webcrypto-driver.js";
import { Network } from "arweave/node/network.js";
import { Silo } from "arweave/node/silo.js";
import { Transactions } from "arweave/node/transactions.js";
import { Wallets } from "arweave/node/wallets.js";

import { arweaveInstance, initInstance } from "./_instance.ts";

const { expect } = chai;

const arweave = arweaveInstance();

describe("Initialization", function () {
  const timeout = 100000;

  it("should have components", { timeout }, function () {
    expect(arweave.api).to.be.an.instanceOf(Api);

    expect(arweave.transactions).to.be.an.instanceOf(Transactions);

    expect(arweave.wallets).to.be.an.instanceOf(Wallets);

    expect(arweave.network).to.be.an.instanceOf(Network);

    expect(arweave.crypto).to.be.an.instanceOf(WebCryptoDriver);

    expect(arweave.silo).to.be.an.instanceOf(Silo);
  });

  it("should handle default ports", { timeout }, function () {
    expect(initInstance({ port: 1234 }).api.config.port).to.equal(1234);
    expect(initInstance({ protocol: "http" }).api.config.port).to.equal(80);
    expect(initInstance({ protocol: "https" }).api.config.port).to.equal(443);
    expect(initInstance({}).api.config.port).to.equal(80);
  });

  it("should handle the default host", { timeout }, function () {
    expect(initInstance({}).api.config.host).to.equal("127.0.0.1");
    expect(
      initInstance({ host: "specific-host.example" }).api.config.host
    ).to.equal("specific-host.example");
  });
});

describe("Network Info", function () {
  it("should get network info", { timeout: 10000 }, async function () {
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

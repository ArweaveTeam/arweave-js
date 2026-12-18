import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import Arweave from "arweave";

const require = createRequire(import.meta.url);
const globals = globalThis as any;

function assertComponents(instance: any) {
  assert.equal(instance.api.constructor.name, "Api");
  assert.equal(instance.transactions.constructor.name, "Transactions");
  assert.equal(instance.wallets.constructor.name, "Wallets");
  assert.equal(instance.network.constructor.name, "Network");
  assert.equal(instance.crypto.constructor.name, "WebCryptoDriver");
  assert.equal(instance.silo.constructor.name, "Silo");
}

function assertDist(dist: any) {
  assert.equal(typeof dist, "function");
  assert.equal(typeof dist.init, "function");
}

describe("Node distribution", function () {
  it("should initialize from compiled node dist", function () {
    const dist = require("arweave");

    assertDist(dist);
    assertComponents(dist.init({ host: "arweave.net", logging: false }));
  });

  it("should initialize from an ESM import", function () {
    assert.equal(Arweave, require("arweave"));

    assertDist(Arweave);
    assertComponents(Arweave.init({ host: "arweave.net", logging: false }));
  });

  it("should sign and verify secp256k1 from the CommonJS build", async function () {
    const arweave = require("arweave").init({
      host: "arweave.net",
      logging: false,
    });
    const key = await arweave.wallets.generate({ type: "secp256k1" });
    const tx = await arweave.createTransaction(
      { data: "dist", last_tx: "", reward: "0" },
      key
    );
    await arweave.transactions.sign(tx, key);

    assert.equal(tx.owner, "");
    assert.equal(await arweave.transactions.verify(tx), true);
    assert.equal(
      await arweave.wallets.ownerToAddress(
        await arweave.transactions.getOwner(tx)
      ),
      await arweave.wallets.jwkToAddress(key)
    );
  });
});

// Cloudflare Workers, Deno and React Native have no location; Chrome always does
describe("Web init without location", function () {
  it("should keep the given config when there is no location", async function () {
    const { default: dist }: any = await import("arweave/web/index.js");
    const pick = ({ host, protocol, port }: any) => ({ host, protocol, port });

    assert.equal(globals.location, undefined);

    assert.deepEqual(
      pick(
        dist
          .init({ host: "example.com", protocol: "http", port: 1984 })
          .api.getConfig()
      ),
      { host: "example.com", protocol: "http", port: 1984 }
    );

    assert.deepEqual(pick(dist.init().api.getConfig()), {
      host: "arweave.net",
      protocol: "https",
      port: 443,
    });
  });
});

describe("Shipped files", function () {
  const packageDir = dirname(require.resolve("arweave/package.json"));

  /** Shipped .js and .d.ts files in node/, web/ and bundles/, with their text. */
  const shipped = ["node", "web", "bundles"].flatMap((dir) => {
    const files = readdirSync(join(packageDir, dir), { recursive: true })
      .map(String)
      .filter((file) => file.endsWith(".js") || file.endsWith(".d.ts"));
    assert.ok(files.length > 0, `${dir}/ has no files`);
    return files.map((file) => ({
      path: `${dir}/${file}`,
      text: readFileSync(join(packageDir, dir, file), "utf8"),
    }));
  });

  it("should not depend on @noble/curves", function () {
    const { dependencies } = require("arweave/package.json");

    assert.deepEqual(
      Object.keys(dependencies).filter((name) => name.startsWith("@noble/")),
      []
    );
  });

  it("should leave no @noble import in node/, web/ or bundles/", function () {
    for (const { path, text } of shipped) {
      assert.doesNotMatch(text, /["'`]@noble\//, path);
    }
  });

  // service workers refuse import(), and bundlers keep it in their output
  it("should leave no import() in node/, web/ or bundles/", function () {
    for (const { path, text } of shipped) {
      if (path.endsWith(".js")) assert.doesNotMatch(text, /\bimport\s*\(/, path);
    }
  });
});

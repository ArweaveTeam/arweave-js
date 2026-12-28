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

  // service workers refuse import(), and bundlers keep it in their output
  it("should leave no import() in node/, web/ or bundles/", function () {
    for (const dir of ["node", "web", "bundles"]) {
      const files = readdirSync(join(packageDir, dir), { recursive: true })
        .map(String)
        .filter((file) => file.endsWith(".js"));
      assert.ok(files.length > 0, `${dir}/ has no .js files`);

      for (const file of files) {
        const text = readFileSync(join(packageDir, dir, file), "utf8");
        assert.doesNotMatch(text, /\bimport\s*\(/, `${dir}/${file}`);
      }
    }
  });
});

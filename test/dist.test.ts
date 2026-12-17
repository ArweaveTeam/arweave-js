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

/** Imports a web build for its side effect and returns what it set on globalThis. */
async function importGlobal(specifier: string) {
  delete globals.Arweave;
  await import(specifier);
  return globals.Arweave;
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

describe("Web distribution", function () {
  const webConfig = {
    host: "arweave.net",
    protocol: "https",
    port: 443,
    logging: false,
  };

  it("should initialize from web compiled dist", async function () {
    const dist = await importGlobal("arweave/web/index.js");

    const web: any = await import("arweave/web/index.js");

    assert.equal(dist, web.default);
    assertDist(dist);
    assertComponents(dist.init(webConfig));
  });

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

  it("should initialize from web bundle", async function () {
    const dist = await importGlobal("arweave/bundles/web.bundle.js");

    assertDist(dist);
    assertComponents(dist.init(webConfig));
  });

  it("should initialize from minified web bundle", async function () {
    const dist = await importGlobal("arweave/bundles/web.bundle.min.js");

    assertDist(dist);
    assert.equal(typeof dist.init(webConfig), "object");
  });
});

describe("Bundled @noble/curves", function () {
  const packageDir = dirname(require.resolve("arweave/package.json"));
  const noble = "lib/crypto/key-types/noble.js";

  it("should not be a dependency of the package", function () {
    const { dependencies } = require("arweave/package.json");

    assert.deepEqual(
      Object.keys(dependencies).filter((name) => name.startsWith("@noble/")),
      []
    );
  });

  it("should leave no @noble import in node/, web/ or bundles/", function () {
    for (const dir of ["node", "web", "bundles"]) {
      const files = readdirSync(join(packageDir, dir), { recursive: true })
        .map(String)
        .filter((file) => file.endsWith(".js") || file.endsWith(".d.ts"));
      assert.ok(files.length > 0, `${dir}/ has no files`);

      for (const file of files) {
        const text = readFileSync(join(packageDir, dir, file), "utf8");
        assert.doesNotMatch(text, /["'`]@noble\//, `${dir}/${file}`);
      }
    }
  });

  it("should load from node/ as CommonJS and from web/ as ESM", async function () {
    const node = require(`arweave/node/${noble}`);
    const web: any = await import(`arweave/web/${noble}`);

    assert.equal(typeof node.secp256k1.sign, "function");
    assert.equal(typeof web.secp256k1.sign, "function");
  });
});

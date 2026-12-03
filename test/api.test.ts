import chai from "chai";
import { describe, it } from "node:test";
import { createServer } from "http";
import type { AddressInfo } from "net";
import { Api } from "arweave/node/lib/api.js";
import { arweaveInstance } from "./_instance.ts";

const { expect } = chai;
const arweave = arweaveInstance();

const idBinary = "zvpvIoP7TDkf9S3SW6MsxoIvZAMonwAFO_ISSAxBm1A"; //a jpeg image
const idText = "Lv_IaSYGMma5vvD3jmkwl51ELchQ75rNfukltJw3Hh8"; //html page, utf-8
const idJson = "t4B9Dufi14vTWl7nS9eiFfxojeNvmNzBwoUZ0IQMar8"; //json file

describe("API", function () {
  const timeout = 20_000;

  it("should GET json requests", { timeout }, async function () {
    const res = await arweave.api.get(idJson);
    expect(res.ok).true;
    expect(res.bodyUsed).true;
    expect(res.headers.get("content-type")).eq("application/json");
    expect(typeof res.data).eq("object");
    expect(res.data).not.instanceof(ArrayBuffer);
  });
  it('should GET binary requests, using "axios" responseType', { timeout }, async function () {
    const res = await arweave.api.get(idBinary, {
      responseType: "arraybuffer",
    });
    expect(res.ok, `!res.ok status: ${res.status}`).true;
    expect(res.bodyUsed, `!res.bodyUsed status: ${res.status}`).true;
    expect(res.headers.get("content-type")).eq("image/jpeg");
    expect(typeof res.data).eq("object");
    expect(res.data).instanceof(ArrayBuffer);
  });
  it("should GET text requests", { timeout }, async function () {
    const res = await arweave.api.get(idText);
    expect(res.ok).true;
    expect(res.bodyUsed).true;
    expect(res.headers.get("content-type")).eq("text/html");
    expect(typeof res.data).eq("string");
  });

  it("should POST GQL queries return a list of results", { timeout }, async function () {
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
});

describe("API timeout", function () {
  it("should time out waiting for headers, not for the body", async function () {
    const server = createServer((req, res) => {
      if (req.url === "/slow") {
        res.writeHead(200).flushHeaders();
        setTimeout(() => res.end("slow body"), 300);
      }
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const { port } = server.address() as AddressInfo;
    const api = new Api({ port, timeout: 100 });
    try {
      const err = await api.get("hang").catch((e) => e);
      expect(err.message).to.match(/timed out after 100ms/);
      expect((await api.get("slow")).data).to.equal("slow body");
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });
});

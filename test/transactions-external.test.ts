import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { arweaveInstance } from "./_instance.ts";

const arweave = arweaveInstance();

const digestRegex = /^[a-z0-9-_]{43}$/i;

// This transaction was created by using AWS keys
const externalTransaction = "DheCVCoV7HcZHu5qxQUAlJJRYdfeOkP4oVgFJok2pWg";

describe("External Transactions", function () {
  it(
    "should verify transactions created without arweave-js",
    { timeout: 10000 },
    async function () {
      // get the transaction created externally
      const transaction = await arweave.transactions.get(
        "DheCVCoV7HcZHu5qxQUAlJJRYdfeOkP4oVgFJok2pWg"
      );

      const verified = await arweave.transactions.verify(transaction);

      assert.equal(typeof verified, "boolean");

      assert.equal(verified, true);
    }
  );
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "fs";
import { arweaveInstance } from "./_instance.ts";

const arweave = arweaveInstance();

const readFixture = (name: string) =>
  JSON.parse(
    readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")
  );

describe("Blocks", function () {
  const timeout = 50000;

  const blockTypeFields: string[] = [
    "nonce",
    "previous_block",
    "timestamp",
    "last_retarget",
    "diff",
    "height",
    "hash",
    "indep_hash",
    "txs",
    "tx_root",
    "wallet_list",
    "reward_addr",
    "tags",
    "reward_pool",
    "weave_size",
    "block_size",
    "cumulative_diff",
    "hash_list_merkle",
  ];

  it(
    "should get block's data by its indep_hash",
    { timeout },
    async function () {
      // given
      // https://arweave.net/block/hash/zbUPQFA4ybnd8h99KI9Iqh4mogXJibr0syEwuJPrFHhOhld7XBMOUDeXfsIGvYDp
      const blockIndepHash =
        "zbUPQFA4ybnd8h99KI9Iqh4mogXJibr0syEwuJPrFHhOhld7XBMOUDeXfsIGvYDp";
      const expectedResult = readFixture(`block_${blockIndepHash}.json`);

      // when
      const result = (await arweave.blocks.get(blockIndepHash)) as any; // note: any to be able to access object values by keys.

      // then
      assert.deepEqual(expectedResult, result);
    }
  );

  it("should get block's data by its height", { timeout }, async function () {
    // given
    // https://arweave.net/block/height/1000000
    const blockHeight = 1000000;
    const expectedResult = readFixture(`block_height_${blockHeight}.json`);

    // when
    const result = (await arweave.blocks.getByHeight(blockHeight)) as any; // note: any to be able to access object values by keys.

    // then
    assert.deepEqual(expectedResult, result);
  });
});

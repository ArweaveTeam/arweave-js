import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getDefaultConfig } from "arweave/web/net-config.js";

describe("Net Config", function () {
  const timeout = 2_000;

  it("should detect localhost dev environment", { timeout }, async function () {
    const file = getDefaultConfig("file", "");
    assert.equal(file.protocol, "https");
    assert.equal(file.host, "arweave.net");
    assert.equal(file.port, 443);
    const localhost = getDefaultConfig("http", "sub.fake.localhost");
    assert.equal(localhost.protocol, "https");
    assert.equal(localhost.host, "arweave.net");
    assert.equal(localhost.port, 443);
    const ipv4 = getDefaultConfig("http", "127.0.0.255");
    assert.equal(ipv4.protocol, "https");
    assert.equal(ipv4.host, "arweave.net");
    assert.equal(ipv4.port, 443);
    const ipv6 = getDefaultConfig("http", "[::1]");
    assert.equal(ipv6.protocol, "https");
    assert.equal(ipv6.host, "arweave.net");
    assert.equal(ipv6.port, 443);
  });

  it(
    "should remove first subdomain when appropriate",
    { timeout },
    async () => {
      const subdomain = getDefaultConfig("https", "arnsname.example.com");
      assert.equal(subdomain.protocol, "https");
      assert.equal(subdomain.host, "example.com");
      assert.equal(subdomain.port, undefined);
      const generated = getDefaultConfig(
        "https",
        "ngnrj2ntoigcuduz2xwowwzaxojwinwb7qugblukljxkhrymozaq.example.com"
      );
      assert.equal(generated.protocol, "https");
      assert.equal(generated.host, "example.com");
      assert.equal(generated.port, undefined);
    }
  );

  it("should let ip addresses pass through", { timeout }, async () => {
    const ipv4 = getDefaultConfig("https", "123.123.123.123");
    assert.equal(ipv4.protocol, "https");
    assert.equal(ipv4.host, "123.123.123.123");
    assert.equal(ipv4.port, undefined);
    const ipv6 = getDefaultConfig(
      "https",
      "[2001:db8:3333:4444:5555:6666:7777:8888]"
    );
    assert.equal(ipv6.protocol, "https");
    assert.equal(ipv6.host, "[2001:db8:3333:4444:5555:6666:7777:8888]");
    assert.equal(ipv6.port, undefined);
  });
});

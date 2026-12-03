import chai from "chai";
import { describe, it } from "node:test";
import { getDefaultConfig } from "arweave/web/net-config.js";

const { expect } = chai;

describe("Net Config", function () {
  const timeout = 2_000;

  it("should detect localhost dev environment", { timeout }, async function () {
    const file = getDefaultConfig("file", "");
    expect(file.protocol).equal("https");
    expect(file.host).equal("arweave.net");
    expect(file.port).equal(443);
    const localhost = getDefaultConfig("http", "sub.fake.localhost");
    expect(localhost.protocol).equal("https");
    expect(localhost.host).equal("arweave.net");
    expect(localhost.port).equal(443);
    const ipv4 = getDefaultConfig("http", "127.0.0.255");
    expect(ipv4.protocol).equal("https");
    expect(ipv4.host).equal("arweave.net");
    expect(ipv4.port).equal(443);
    const ipv6 = getDefaultConfig("http", "[::1]");
    expect(ipv6.protocol).equal("https");
    expect(ipv6.host).equal("arweave.net");
    expect(ipv6.port).equal(443);
  });

  it("should remove first subdomain when appropriate", { timeout }, async () => {
    const subdomain = getDefaultConfig("https", "arnsname.example.com");
    expect(subdomain.protocol).equal("https");
    expect(subdomain.host).equal("example.com");
    expect(subdomain.port).undefined;
    const generated = getDefaultConfig(
      "https",
      "ngnrj2ntoigcuduz2xwowwzaxojwinwb7qugblukljxkhrymozaq.example.com"
    );
    expect(generated.protocol).equal("https");
    expect(generated.host).equal("example.com");
    expect(generated.port).undefined;
  });

  it("should let ip addresses pass through", { timeout }, async () => {
    const ipv4 = getDefaultConfig("https", "123.123.123.123");
    expect(ipv4.protocol).equal("https");
    expect(ipv4.host).equal("123.123.123.123");
    expect(ipv4.port).undefined;
    const ipv6 = getDefaultConfig(
      "https",
      "[2001:db8:3333:4444:5555:6666:7777:8888]"
    );
    expect(ipv6.protocol).equal("https");
    expect(ipv6.host).equal("[2001:db8:3333:4444:5555:6666:7777:8888]");
    expect(ipv6.port).undefined;
  });
});

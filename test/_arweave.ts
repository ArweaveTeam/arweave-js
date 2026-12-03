import Arweave from "arweave";
import type { ApiConfig } from "arweave/node/lib/api.js";

export function initInstance(config: ApiConfig) {
  return new Arweave(config);
}

const defaultInstance = initInstance({
  host: "arweave.net",
  protocol: "https",
  port: 443,
  logging: false,
  timeout: 30000,
});

export function arweaveInstance() {
  return defaultInstance;
}

export function arweaveInstanceDirectNode() {
  console.log(
    `in function ${arweaveInstanceDirectNode.name} : 'arweave.net' is not a direct node`
  );
  return initInstance({
    host: "arweave.net",
    protocol: "https",
    port: 443,
    logging: false,
    timeout: 15000,
  });
}

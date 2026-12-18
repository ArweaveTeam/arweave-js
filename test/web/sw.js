// A module service worker, like an MV3 extension background: import() is refused,
// and there's no import map for web/'s bare "bignumber.js", so it loads the bundle.
import "/node_modules/arweave/bundles/web.bundle.min.js";

const arweave = Arweave.init({
  host: "arweave.net",
  port: 443,
  protocol: "https",
  logging: false,
});

self.addEventListener("message", async ({ ports: [port] }) => {
  try {
    const key = await arweave.wallets.generate({ type: "secp256k1" });
    const tx = await arweave.createTransaction(
      { data: "service worker", last_tx: "", reward: "0" },
      key
    );
    await arweave.transactions.sign(tx, key);
    port.postMessage({
      owner: tx.owner,
      verified: await arweave.transactions.verify(tx),
      signer: await arweave.wallets.ownerToAddress(
        await arweave.transactions.getOwner(tx)
      ),
      address: await arweave.wallets.jwkToAddress(key),
    });
  } catch (error) {
    port.postMessage({ error: String(error) });
  }
});

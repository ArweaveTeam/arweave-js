import Api from "./lib/api";
import CryptoInterface from "./lib/crypto/crypto-interface";
import {
  JWKInterface,
  Secp256k1JWKInterface,
  WalletJWKInterface,
} from "./lib/wallet";
import { keyTypeOf } from "./lib/crypto/key-types";
import { secp256k1 } from "./lib/crypto/key-types/secp256k1";
import * as ArweaveUtils from "./lib/utils";
import "./lib/external-wallet";

export { Wallets };
export default class Wallets {
  private api: Api;

  private crypto: CryptoInterface;

  constructor(api: Api, crypto: CryptoInterface) {
    this.api = api;
    this.crypto = crypto;
  }

  /**
   * Get the wallet balance for the given address.
   *
   * @param {string} address - The arweave address to get the balance for.
   *
   * @returns {Promise<string>} - Promise which resolves with a winston string balance.
   */
  public getBalance(address: string): Promise<string> {
    return this.api.get(`wallet/${address}/balance`).then((response) => {
      if (!response.ok) {
        throw new Error(
          `Could not getBalance. Received: ${response.data}. Status: ${response.status}, ${response.statusText}`
        );
      }
      return response.data;
    });
  }

  /**
   * Get the last transaction ID for the given wallet address.
   *
   * @param {string} address - The arweave address to get the transaction for.
   *
   * @returns {Promise<string>} - Promise which resolves with a transaction ID.
   */
  public getLastTransactionID(address: string): Promise<string> {
    return this.api.get(`wallet/${address}/last_tx`).then((response) => {
      if (!response.ok) {
        throw new Error(
          `Could not getLastTransactionID. Received: ${response.data}. Status: ${response.status}, ${response.statusText}`
        );
      }
      return response.data;
    });
  }

  /**
   * Generate a new wallet key: RSA by default, or `{ type: "secp256k1" }` for ECDSA.
   */
  public generate(options?: { type?: "rsa" }): Promise<JWKInterface>;
  public generate(options: {
    type: "secp256k1";
  }): Promise<Secp256k1JWKInterface>;
  public generate(options?: {
    type?: "rsa" | "secp256k1";
  }): Promise<WalletJWKInterface>;
  public generate({
    type = "rsa",
  }: { type?: "rsa" | "secp256k1" } = {}): Promise<WalletJWKInterface> {
    switch (type) {
      case "rsa":
        return this.crypto.generateJWK();
      case "secp256k1":
        return secp256k1.generate();
      default:
        throw new Error(`Unknown key type: ${type}`);
    }
  }

  public async jwkToAddress(
    jwk?: WalletJWKInterface | "use_wallet"
  ): Promise<string> {
    if (!jwk || jwk === "use_wallet") {
      return this.getAddress();
    } else {
      return this.getAddress(jwk);
    }
  }

  public async getAddress(
    jwk?: WalletJWKInterface | "use_wallet"
  ): Promise<string> {
    if (!jwk || jwk === "use_wallet") {
      try {
        await arweaveWallet.connect(["ACCESS_ADDRESS"]);
      } catch {
        // Permission is already granted
      }

      return arweaveWallet.getActiveAddress();
    } else {
      return this.ownerToAddress(keyTypeOf(jwk, this.crypto).publicKey(jwk));
    }
  }

  public async ownerToAddress(owner: string): Promise<string> {
    if (owner === "") {
      throw new Error(
        `Empty owner: secp256k1 transactions leave it empty. Use transactions.getOwner(tx) to recover it.`
      );
    }
    return ArweaveUtils.bufferTob64Url(
      await this.crypto.hash(ArweaveUtils.b64UrlToBuffer(owner))
    );
  }
}

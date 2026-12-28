import CryptoInterface from "../crypto-interface";
import type Transaction from "../../transaction";
import { KeyType } from "./key-type";
import { rsa } from "./rsa";

export type { KeyType };

/** Key types besides RSA, which stays the fallback. A new type adds its file here. */
const keyTypes: KeyType<any>[] = [];

export function keyTypeOf(jwk: object, crypto: CryptoInterface): KeyType {
  return keyTypes.find((type) => type.matches(jwk)) ?? rsa(crypto);
}

/**
 * The node's rule: a signed format 2 tx with an empty owner is secp256k1, anything else RSA.
 * undefined for secp256k1, which isn't supported.
 */
export function keyTypeOfTransaction(
  tx: Pick<Transaction, "format" | "owner" | "signature">,
  crypto: CryptoInterface
): KeyType | undefined {
  if (tx.format === 2 && tx.owner === "" && tx.signature !== "") {
    return undefined;
  }
  return rsa(crypto);
}

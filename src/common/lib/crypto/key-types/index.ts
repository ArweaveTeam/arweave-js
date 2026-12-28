import CryptoInterface from "../crypto-interface";
import type Transaction from "../../transaction";
import { KeyType } from "./key-type";
import { rsa } from "./rsa";

export type { KeyType };

/** Key types besides RSA, which stays the fallback. A new type adds its file here. */
const keyTypes: KeyType<any>[] = [];

export function keyTypeOf(jwk: object, crypto: CryptoInterface): KeyType {
  const keyType = keyTypes.find((type) => type.matches(jwk));
  if (keyType) return keyType;

  // without this, sign() would hand an EC key's tx to an injected wallet to sign with its own key
  if ((jwk as { kty?: unknown }).kty === "EC") {
    throw new Error(`secp256k1 and other EC keys aren't supported.`);
  }
  return rsa(crypto);
}

/** The node's rule: a signed format 2 tx with an empty owner is secp256k1, anything else RSA. */
export function keyTypeOfTransaction(
  tx: Pick<Transaction, "format" | "owner" | "signature">,
  crypto: CryptoInterface
): KeyType {
  if (tx.format === 2 && tx.owner === "" && tx.signature !== "") {
    throw new Error(`secp256k1 transactions aren't supported.`);
  }
  return rsa(crypto);
}

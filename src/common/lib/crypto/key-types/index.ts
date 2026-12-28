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
 * The key type that signed `tx`: only RSA so far. A new type adds its rule here, such as the
 * node's for secp256k1: a signed format 2 tx with an empty owner.
 */
export function keyTypeOfTransaction(
  _tx: Pick<Transaction, "format" | "owner" | "signature">,
  crypto: CryptoInterface
): KeyType {
  return rsa(crypto);
}

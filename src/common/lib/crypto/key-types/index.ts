import CryptoInterface from "../crypto-interface";
import type Transaction from "../../transaction";
import { KeyType } from "./key-type";
import { rsa } from "./rsa";
import { secp256k1 } from "./secp256k1";

export type { KeyType };

/** Key types besides RSA, which stays the fallback as before. */
const keyTypes: KeyType<any>[] = [secp256k1];

export function keyTypeOf(jwk: object, crypto: CryptoInterface): KeyType {
  return keyTypes.find((type) => type.matches(jwk)) ?? rsa(crypto);
}

/** The node's rule: a signed format 2 tx with an empty owner is ECDSA, anything else RSA. */
export function keyTypeOfTransaction(
  tx: Pick<Transaction, "format" | "owner" | "signature">,
  crypto: CryptoInterface
): KeyType {
  return tx.format === 2 && tx.owner === "" && tx.signature !== ""
    ? secp256k1
    : rsa(crypto);
}

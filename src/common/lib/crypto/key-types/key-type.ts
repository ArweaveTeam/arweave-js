import { SignatureOptions } from "../crypto-interface";
import { WalletJWKInterface } from "../../wallet";

/** One wallet key type: how its keys make addresses, owners and signatures. */
export interface KeyType<JWK extends WalletJWKInterface = WalletJWKInterface> {
  /** Whether `jwk` is a key of this type that can sign. */
  matches(jwk: object): jwk is JWK;

  generate(): Promise<JWK>;

  /** The public key, b64url; its SHA-256 is the address. */
  publicKey(jwk: JWK): string;

  /** What goes in `tx.owner`: RSA puts the public key there, ECDSA leaves it empty. */
  owner(jwk: JWK): string;

  sign(
    jwk: JWK,
    data: Uint8Array,
    options?: SignatureOptions
  ): Promise<Uint8Array>;

  /** The signer's public key, b64url, if `signature` over `data` is valid; otherwise undefined. */
  signer(
    owner: string,
    data: Uint8Array,
    signature: Uint8Array
  ): Promise<string | undefined>;
}

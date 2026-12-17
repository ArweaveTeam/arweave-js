export interface JWKPublicInterface {
  kty: string;
  e: string;
  n: string;
}

export interface JWKInterface extends JWKPublicInterface {
  d?: string;
  p?: string;
  q?: string;
  dp?: string;
  dq?: string;
  qi?: string;
}

/** secp256k1 (ECDSA) keyfile, as written by the Arweave node. */
export interface Secp256k1JWKInterface {
  kty: "EC";
  crv: "secp256k1";
  x: string;
  y: string;
  d?: string;
}

/** Any wallet key arweave-js can sign with. */
export type WalletJWKInterface = JWKInterface | Secp256k1JWKInterface;

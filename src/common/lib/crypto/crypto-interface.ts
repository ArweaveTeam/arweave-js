import { JWKInterface } from "../wallet";

export interface SignatureOptions {
  saltLength?: number;
}

export default interface CryptoInterface {
  generateJWK(): Promise<JWKInterface>;

  sign(
    jwk: JWKInterface,
    data: Uint8Array,
    options?: SignatureOptions
  ): Promise<Uint8Array>;

  verify(
    publicModulus: string,
    data: Uint8Array,
    signature: Uint8Array
  ): Promise<boolean>;

  /**
   * AES-256-CBC with a key derived by PBKDF2-SHA256.
   *
   * Don't use a password as `key`: it can be guessed.
   * Use 32 random bytes instead, `crypto.getRandomValues(new Uint8Array(32))`, and store them safely.
   * The output is unauthenticated: a wrong key or altered data may decrypt to garbage instead of throwing.
   */
  encrypt(
    data: Uint8Array,
    key: string | Uint8Array,
    salt?: string
  ): Promise<Uint8Array>;

  /** Decrypts output of `encrypt`, given the same `key` and `salt`. */
  decrypt(
    encrypted: Uint8Array,
    key: string | Uint8Array,
    salt?: string
  ): Promise<Uint8Array>;

  hash(data: Uint8Array, algorithm?: string): Promise<Uint8Array>;
}

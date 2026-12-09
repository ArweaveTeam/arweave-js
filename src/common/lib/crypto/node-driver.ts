import WebCryptoDriver from "./webcrypto-driver";
import { jwkTopem } from "./pem";

/**
 * WebCrypto driver for Node, kept for its import path and class name.
 */
export { NodeCryptoDriver };
export default class NodeCryptoDriver extends WebCryptoDriver {
  public readonly encryptionAlgorithm = "aes-256-cbc";

  /**
   * @deprecated In Node use
   * `crypto.createPrivateKey({ key: jwk, format: "jwk" }).export({ type: "pkcs1", format: "pem" })`.
   */
  public jwkToPem(jwk: object): string {
    return jwkTopem(jwk);
  }
}

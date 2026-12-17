import CryptoInterface from "../crypto-interface";
import { JWKInterface } from "../../wallet";
import { KeyType } from "./key-type";

/** RSA-PSS through the injected CryptoInterface, so custom drivers keep working. */
export function rsa(crypto: CryptoInterface): KeyType<JWKInterface> {
  return {
    // Non-exhaustive (only checks key names), but previously no jwk checking was done
    matches: (jwk: object): jwk is JWKInterface =>
      ["n", "e", "d", "p", "q", "dp", "dq", "qi"].every((key) => key in jwk),
    generate: () => crypto.generateJWK(),
    publicKey: (jwk) => jwk.n,
    owner: (jwk) => jwk.n,
    sign: (jwk, data, options) => crypto.sign(jwk, data, options),
    signer: async (owner, data, signature) =>
      (await crypto.verify(owner, data, signature)) ? owner : undefined,
  };
}

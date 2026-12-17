import { secp256k1 as curve } from "./noble";
import { Secp256k1JWKInterface } from "../../wallet";
import { b64UrlToBuffer, bufferTob64Url, concatBuffers } from "../../utils";
import { KeyType } from "./key-type";

/** A 32-byte JWK field, decoded. */
function field(jwk: Secp256k1JWKInterface, name: "x" | "y" | "d"): Uint8Array {
  const value = jwk[name];
  if (typeof value !== "string" || value === "") {
    throw new Error(`secp256k1 JWK has no ${name}`);
  }
  const bytes = b64UrlToBuffer(value);
  if (bytes.byteLength !== 32) {
    throw new Error(
      `secp256k1 JWK ${name} must be 32 bytes, got ${bytes.byteLength}`
    );
  }
  return bytes;
}

/** 04‖x‖y */
function uncompressedPublicKey(jwk: Secp256k1JWKInterface): Uint8Array {
  return concatBuffers([new Uint8Array([4]), field(jwk, "x"), field(jwk, "y")]);
}

/**
 * Recoverable ECDSA over SHA-256(data), as Arweave lays it out: r‖s‖recid, low-S.
 * Hedged by default; tests pass `extraEntropy: false` to match the node's RFC 6979 output.
 */
export function signSecp256k1(
  jwk: Secp256k1JWKInterface,
  data: Uint8Array,
  { extraEntropy = true }: { extraEntropy?: boolean } = {}
): Uint8Array {
  const d = field(jwk, "d");
  const expected = uncompressedPublicKey(jwk);
  const actual = curve.getPublicKey(d, false);
  if (!actual.every((byte, i) => byte === expected[i])) {
    throw new Error("secp256k1 JWK d does not match its x and y");
  }

  // noble's recovered format is recid‖r‖s
  const signature = curve.sign(data, d, { format: "recovered", extraEntropy });
  return concatBuffers([signature.subarray(1), signature.subarray(0, 1)]);
}

export const secp256k1: KeyType<Secp256k1JWKInterface> = {
  matches: (jwk: object): jwk is Secp256k1JWKInterface =>
    (jwk as Secp256k1JWKInterface).kty === "EC" &&
    (jwk as Secp256k1JWKInterface).crv === "secp256k1",

  async generate() {
    const d = curve.utils.randomSecretKey();
    const publicKey = curve.getPublicKey(d, false);
    return {
      kty: "EC",
      crv: "secp256k1",
      x: bufferTob64Url(publicKey.subarray(1, 33)),
      y: bufferTob64Url(publicKey.subarray(33)),
      d: bufferTob64Url(d),
    };
  },

  // compressed, 33 bytes; Point.fromBytes throws if x, y is not on the curve
  publicKey: (jwk) =>
    bufferTob64Url(
      curve.Point.fromBytes(uncompressedPublicKey(jwk)).toBytes(true)
    ),

  owner: () => "",

  async sign(jwk, data, options) {
    if (options?.saltLength !== undefined) {
      throw new Error("saltLength is for RSA keys, not secp256k1");
    }
    return signSecp256k1(jwk, data);
  },

  async signer(_owner, data, signature) {
    if (signature.byteLength !== 65 || signature[64] > 3) {
      return undefined;
    }
    const compact = signature.subarray(0, 64);
    try {
      const publicKey = curve.recoverPublicKey(
        concatBuffers([signature.subarray(64), compact]),
        data
      );
      // verify rejects high-S, as the node does
      return curve.verify(compact, data, publicKey)
        ? bufferTob64Url(publicKey)
        : undefined;
    } catch {
      return undefined;
    }
  },
};

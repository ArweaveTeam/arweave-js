import { b64UrlToBuffer, bufferTob64, concatBuffers } from "../utils";

const PRIVATE_FIELDS = ["d", "p", "q", "dp", "dq", "qi"] as const;

/**
 * @deprecated Kept for `arweave/node/lib/crypto/pem` deep imports. In Node use
 * `crypto.createPrivateKey({ key: jwk, format: "jwk" }).export({ type: "pkcs1", format: "pem" })`.
 *
 * Encodes an RSA JWK as a PKCS#1 PEM: "RSA PRIVATE KEY" when `d` is present, else "RSA PUBLIC KEY".
 */
export function jwkTopem(jwk: any): string {
  const isPrivate = !!jwk?.d;
  const fields = isPrivate ? ["n", "e", ...PRIVATE_FIELDS] : ["n", "e"];

  const ints = fields.map((field) => {
    if (typeof jwk[field] !== "string" || jwk[field] === "") {
      throw new Error(`jwkTopem: JWK field "${field}" is missing`);
    }
    return derInteger(b64UrlToBuffer(jwk[field]));
  });

  // RSAPrivateKey starts with version 0 (two-prime).
  const der = derSequence(
    isPrivate ? [derInteger(new Uint8Array([0])), ...ints] : ints
  );

  const type = isPrivate ? "PRIVATE" : "PUBLIC";
  const body = bufferTob64(der)
    .match(/.{1,64}/g)!
    .join("\n");
  return `-----BEGIN RSA ${type} KEY-----\n${body}\n-----END RSA ${type} KEY-----\n`;
}

function derLength(length: number): Uint8Array {
  if (length < 0x80) return new Uint8Array([length]);
  const bytes: number[] = [];
  for (let n = length; n > 0; n = Math.floor(n / 256)) bytes.unshift(n % 256);
  return new Uint8Array([0x80 | bytes.length, ...bytes]);
}

// Unsigned big-endian bytes to a DER INTEGER: minimal length, 0x00 prefix if the top bit is set.
function derInteger(bytes: Uint8Array): Uint8Array {
  let start = 0;
  while (start < bytes.length - 1 && bytes[start] === 0) start++;
  let value = bytes.subarray(start);
  if (value.length === 0) value = new Uint8Array([0]);
  if (value[0] & 0x80) value = concatBuffers([new Uint8Array([0]), value]);
  return concatBuffers([
    new Uint8Array([0x02]),
    derLength(value.length),
    value,
  ]);
}

function derSequence(items: Uint8Array[]): Uint8Array {
  const content = concatBuffers(items);
  return concatBuffers([
    new Uint8Array([0x30]),
    derLength(content.length),
    content,
  ]);
}

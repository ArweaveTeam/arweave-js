import Api from "./lib/api";
import CryptoInterface, {
  SignatureOptions,
} from "./lib/crypto/crypto-interface";
import ArweaveError, { ArweaveErrorType, getError } from "./lib/error";
import Transaction from "./lib/transaction";
import * as ArweaveUtils from "./lib/utils";
import { WalletJWKInterface } from "./lib/wallet";
import { keyTypeOf, keyTypeOfTransaction } from "./lib/crypto/key-types";
import {
  TransactionUploader,
  SerializedUploader,
} from "./lib/transaction-uploader";
import Chunks from "./chunks";
import "./lib/external-wallet";

export interface TransactionConfirmedData {
  block_indep_hash: string;
  block_height: number;
  number_of_confirmations: number;
}
export interface TransactionStatusResponse {
  status: number;
  confirmed: TransactionConfirmedData | null;
}

export { Transactions };
export default class Transactions {
  private api: Api;

  private crypto: CryptoInterface;

  private chunks: Chunks;

  constructor(api: Api, crypto: CryptoInterface, chunks: Chunks) {
    this.api = api;
    this.crypto = crypto;
    this.chunks = chunks;
  }

  public async getTransactionAnchor(): Promise<string> {
    const res = await this.api.get<string>(`tx_anchor`);
    if (!res.data.match(/^[a-z0-9_-]{43,}/i) || !res.ok) {
      throw new Error(
        `Could not getTransactionAnchor. Received: ${res.data}. Status: ${res.status}, ${res.statusText}`
      );
    }
    return res.data;
  }

  public async getPrice(
    byteSize: number,
    targetAddress?: string
  ): Promise<string> {
    let endpoint = targetAddress
      ? `price/${byteSize}/${targetAddress}`
      : `price/${byteSize}`;

    const res = await this.api.get(endpoint);

    if (!/^\d+$/.test(res.data) || !res.ok) {
      throw new Error(
        `Could not getPrice. Received: ${res.data}. Status: ${res.status}, ${res.statusText}`
      );
    }

    return res.data;
  }

  public async get(id: string): Promise<Transaction> {
    const response = await this.api.get(`tx/${id}`);

    if (response.status == 200) {
      const data_size = parseInt(response.data.data_size);
      if (
        response.data.format >= 2 &&
        data_size > 0 &&
        data_size <= 1024 * 1024 * 12
      ) {
        const data = await this.getData(id);
        return new Transaction({
          ...response.data,
          data,
        });
      }
      return new Transaction({
        ...response.data,
        format: response.data.format || 1,
      });
    }

    if (response.status == 404) {
      throw new ArweaveError(ArweaveErrorType.TX_NOT_FOUND);
    }

    if (response.status == 410) {
      throw new ArweaveError(ArweaveErrorType.TX_FAILED);
    }

    throw new ArweaveError(ArweaveErrorType.TX_INVALID);
  }

  public fromRaw(attributes: object): Transaction {
    return new Transaction(attributes);
  }

  /** @deprecated use GQL https://gql-guide.arweave.net */
  public async search(tagName: string, tagValue: string): Promise<string[]> {
    const query = `query($name: String!, $value: String!, $after: String) {
      transactions(
        tags: [{ name: $name, values: [$value] }]
        first: 100
        after: $after
        sort: HEIGHT_DESC
      ) {
        pageInfo { hasNextPage }
        edges { cursor node { id } }
      }
    }`;

    const ids: string[] = [];
    let after: string | undefined;

    for (;;) {
      const res = await this.api.post("graphql", {
        query,
        variables: { name: tagName, value: tagValue, after },
      });

      if (!res.ok || res.data?.errors) {
        throw new Error(
          `Could not search transactions. Received: ${res.data}. Status: ${res.status}, ${res.statusText}`
        );
      }

      const { pageInfo, edges } = res.data.data.transactions;

      ids.push(...edges.map((edge: any) => edge.node.id));

      if (!pageInfo.hasNextPage || !edges.length) break;

      after = edges[edges.length - 1].cursor;
    }

    return ids;
  }

  public getStatus(id: string): Promise<TransactionStatusResponse> {
    return this.api.get(`tx/${id}/status`).then((response) => {
      if (response.status == 200) {
        return {
          status: 200,
          confirmed: response.data,
        };
      }
      return {
        status: response.status,
        confirmed: null,
      };
    });
  }

  public async getData(
    id: string,
    options?: {
      decode?: boolean;
      string?: boolean;
    }
  ): Promise<string | Uint8Array> {
    let data: Uint8Array | undefined = undefined;

    try {
      data = await this.chunks.downloadChunkedData(id);
    } catch (error) {
      console.error(`Error while trying to download chunked data for ${id}`);
      console.error(error);
    }

    if (!data) {
      console.warn(`Falling back to gateway cache for ${id}`);
      try {
        const {
          data: resData,
          ok,
          status,
          statusText,
        } = await this.api.get(`/${id}`, { responseType: "arraybuffer" });
        if (!ok) {
          throw new Error(`Bad http status code`, {
            cause: { status, statusText },
          });
        }
        data = new Uint8Array(resData);
      } catch (error) {
        console.error(
          `Error while trying to download contiguous data from gateway cache for ${id}`
        );
        console.error(error);
      }
    }

    if (!data) {
      throw new Error(`${id} data was not found!`);
    }

    if (options && options.decode && !options.string) {
      return data;
    }
    if (options && options.decode && options.string) {
      return ArweaveUtils.bufferToString(data);
    }
    // Since decode wasn't requested, caller expects b64url encoded data.
    return ArweaveUtils.bufferTob64Url(data);
  }

  public async sign(
    transaction: Transaction,
    jwk?: WalletJWKInterface | "use_wallet", //"use_wallet" for backwards compatibility only
    options?: SignatureOptions
  ): Promise<void> {
    if (transaction.format !== 2) {
      throw new Error(
        `Only format 2 transactions can be signed. Format ${transaction.format} is no longer ` +
          `supported for signing; existing format 1 transactions can still be read and verified.`
      );
    }

    const keyType =
      typeof jwk === "object" ? keyTypeOf(jwk, this.crypto) : undefined;
    const validJwk =
      typeof jwk === "object" && keyType !== undefined && keyType.matches(jwk);
    const externalWallet = typeof arweaveWallet === "object";

    if (!validJwk && !externalWallet) {
      throw new Error(
        `No valid JWK or external wallet found to sign transaction.`
      );
    } else if (validJwk) {
      const owner = keyType.owner(jwk);
      transaction.setOwner(owner);

      let dataToSign = await transaction.getSignatureData();
      let rawSignature = await keyType.sign(jwk, dataToSign, options);
      let id = await this.crypto.hash(rawSignature);

      transaction.setSignature({
        id: ArweaveUtils.bufferTob64Url(id),
        owner,
        signature: ArweaveUtils.bufferTob64Url(rawSignature),
      });
    } else if (externalWallet) {
      try {
        const existingPermissions = await arweaveWallet.getPermissions();

        if (!existingPermissions.includes("SIGN_TRANSACTION"))
          await arweaveWallet.connect(["SIGN_TRANSACTION"]);
      } catch {
        // Permission is already granted
      }

      const signedTransaction = await arweaveWallet.sign(transaction, options);

      transaction.setSignature({
        id: signedTransaction.id,
        owner: signedTransaction.owner,
        reward: signedTransaction.reward,
        tags: signedTransaction.tags,
        signature: signedTransaction.signature,
      });
    } else {
      //can't get here, but for sanity we'll throw an error.
      throw new Error(`An error occurred while signing. Check wallet is valid`);
    }
  }

  /**
   * Checks the transaction's ID and signature. A secp256k1 transaction names no owner: altered fields still verify,
   * as a signature by some other key, so check who signed it with `getOwner()`.
   */
  public async verify(transaction: Transaction): Promise<boolean> {
    if (transaction.format === 1) {
      console.warn(
        `Verifying legacy format 1 transaction ${transaction.id}. Format 1 is deprecated: ` +
          `new format 1 transactions can no longer be created or signed.`
      );
    }

    const signaturePayload = await transaction.getSignatureData();

    /**
     * The transaction ID should be a SHA-256 hash of the raw signature bytes, so this needs
     * to be recalculated from the signature and checked against the transaction ID.
     */
    const rawSignature = transaction.get("signature", {
      decode: true,
      string: false,
    });

    const expectedId = ArweaveUtils.bufferTob64Url(
      await this.crypto.hash(rawSignature)
    );

    if (transaction.id !== expectedId) {
      throw new Error(
        `Invalid transaction signature or ID! The transaction ID doesn't match the expected SHA-256 hash of the signature.`
      );
    }

    /**
     * Now verify the signature is valid and signed by the owner wallet (owner field = originating wallet public key,
     * or empty for secp256k1, whose public key is recovered from the signature).
     */
    const signer = await keyTypeOfTransaction(transaction, this.crypto).signer(
      transaction.owner,
      signaturePayload,
      rawSignature
    );
    return signer !== undefined;
  }

  /**
   * The public key of the wallet that signed `transaction`, b64url; `wallets.ownerToAddress` turns it into the address.
   * RSA transactions carry it in `owner`. secp256k1 transactions leave `owner` empty, so it's recovered from the signature.
   */
  public async getOwner(transaction: Transaction): Promise<string> {
    if (transaction.owner !== "") {
      return transaction.owner;
    }
    if (transaction.signature === "") {
      throw new Error(
        `Transaction has no owner and no signature to recover it from.`
      );
    }

    const owner = await keyTypeOfTransaction(transaction, this.crypto).signer(
      transaction.owner,
      await transaction.getSignatureData(),
      transaction.get("signature", { decode: true, string: false })
    );
    if (owner === undefined) {
      throw new Error(
        `Invalid transaction signature: can't recover the owner from it.`
      );
    }
    return owner;
  }

  public async post(
    transaction: Transaction | Uint8Array | string | object
  ): Promise<{ status: number; statusText: string; data: any }> {
    if (typeof transaction === "string") {
      transaction = new Transaction(JSON.parse(transaction as string));
    } else if (transaction instanceof Uint8Array) {
      transaction = new Transaction(
        JSON.parse(ArweaveUtils.bufferToString(transaction))
      );
    } else if (
      typeof transaction === "object" &&
      !(transaction instanceof Transaction)
    ) {
      transaction = new Transaction(transaction as object);
    }

    if (!(transaction instanceof Transaction)) {
      throw new Error(`Must be Transaction object`);
    }

    if (!transaction.chunks) {
      await transaction.prepareChunks(transaction.data);
    }

    const uploader = await this.getUploader(transaction, transaction.data);

    // Emulate existing error & return value behavior.
    try {
      while (!uploader.isComplete) {
        await uploader.uploadChunk();
      }
    } catch (e) {
      if (uploader.lastResponseStatus > 0) {
        return {
          status: uploader.lastResponseStatus,
          statusText: uploader.lastResponseError,
          data: {
            error: uploader.lastResponseError,
          },
        };
      }
      throw e;
    }

    return {
      status: 200,
      statusText: "OK",
      data: {},
    };
  }

  /**
   * Gets an uploader than can be used to upload a transaction chunk by chunk, giving progress
   * and the ability to resume.
   *
   * Usage example:
   *
   * ```
   * const uploader = arweave.transactions.getUploader(transaction);
   * while (!uploader.isComplete) {
   *   await uploader.uploadChunk();
   *   console.log(`${uploader.pctComplete}%`);
   * }
   * ```
   *
   * @param upload a Transaction object, a previously save progress object, or a transaction id.
   * @param data the data of the transaction. Required when resuming an upload.
   */
  public async getUploader(
    upload: Transaction | SerializedUploader | string,
    data?: Uint8Array | ArrayBuffer
  ) {
    let uploader!: TransactionUploader;

    if (data instanceof ArrayBuffer) {
      data = new Uint8Array(data);
    }

    if (upload instanceof Transaction) {
      if (!data) {
        data = upload.data;
      }

      if (!(data instanceof Uint8Array)) {
        throw new Error("Data format is invalid");
      }

      if (!upload.chunks) {
        await upload.prepareChunks(data);
      }

      uploader = new TransactionUploader(this.api, upload);

      if (!uploader.data || uploader.data.length === 0) {
        uploader.data = data;
      }
    } else {
      if (typeof upload === "string") {
        upload = await TransactionUploader.fromTransactionId(this.api, upload);
      }

      if (!data || !(data instanceof Uint8Array)) {
        throw new Error(`Must provide data when resuming upload`);
      }

      // upload should be a serialized upload.
      uploader = await TransactionUploader.fromSerialized(
        this.api,
        upload,
        data
      );
    }

    return uploader;
  }

  /**
   * Async generator version of uploader
   *
   * Usage example:
   *
   * ```
   * for await (const uploader of arweave.transactions.upload(tx)) {
   *  console.log(`${uploader.pctComplete}%`);
   * }
   * ```
   *
   * @param upload a Transaction object, a previously save uploader, or a transaction id.
   * @param data the data of the transaction. Required when resuming an upload.
   */
  public async *upload(
    upload: Transaction | SerializedUploader | string,
    data: Uint8Array
  ) {
    const uploader = await this.getUploader(upload, data);

    while (!uploader.isComplete) {
      await uploader.uploadChunk();
      yield uploader;
    }

    return uploader;
  }
}

export interface ApiConfig {
  host?: string;
  protocol?: string;
  port?: string | number;
  timeout?: number;
  logging?: boolean;
  logger?: Function;
  network?: string;
}

export interface ResponseWithData<T = any> extends Response {
  data: T;
}

export interface RequestInitWithAxios extends RequestInit {
  responseType?: "arraybuffer" | "json" | "text" | "webstream";
}

export { Api };
export default class Api {
  public readonly METHOD_GET = "GET";
  public readonly METHOD_POST = "POST";

  public config!: ApiConfig;

  constructor(config: ApiConfig) {
    this.applyConfig(config);
  }

  public applyConfig(config: ApiConfig) {
    this.config = this.mergeDefaults(config);
  }

  public getConfig() {
    return this.config;
  }

  private mergeDefaults(config: ApiConfig): ApiConfig {
    const protocol = config.protocol || "http";
    const port = config.port || (protocol === "https" ? 443 : 80);

    return {
      host: config.host || "127.0.0.1",
      protocol,
      port,
      timeout: config.timeout || 20000,
      logging: config.logging || false,
      logger: config.logger || console.log,
      network: config.network,
    };
  }

  public async get<T = any>(
    endpoint: string,
    config?: RequestInitWithAxios
  ): Promise<ResponseWithData<T>> {
    return await this.request(endpoint, { ...config, method: this.METHOD_GET });
  }

  public async post<T = any>(
    endpoint: string,
    body: any,
    config?: RequestInitWithAxios
  ): Promise<ResponseWithData<T>> {
    const headers = new Headers(config?.headers || {});

    if (!headers.get("content-type")?.includes("application/json")) {
      headers.append("content-type", "application/json");
    }
    headers.append("accept", "application/json, text/plain, */*");

    return await this.request(endpoint, {
      ...config,
      method: this.METHOD_POST,
      body: typeof body !== "string" ? JSON.stringify(body) : body,
      headers,
    });
  }

  public async request<T = unknown>(
    endpoint: string,
    init?: RequestInitWithAxios
  ): Promise<ResponseWithData<T>> {
    const headers = new Headers(init?.headers || {});
    const baseURL = `${this.config.protocol}://${this.config.host}:${this.config.port}`;

    /* responseType is purely for backwards compatibility with external apps */
    const responseType = init?.responseType;
    delete init?.responseType;

    if (endpoint.startsWith("/")) {
      endpoint = endpoint.slice(1);
    }

    if (this.config.network) {
      headers.append("x-network", this.config.network);
    }

    if (this.config.logging) {
      this.config.logger!(`Requesting: ${baseURL}/${endpoint}`);
    }

    // timeout covers waiting for headers only; a caller's own signal replaces it
    const controller = new AbortController();
    const timer = setTimeout(
      () =>
        controller.abort(
          new Error(`Request timed out after ${this.config.timeout}ms`)
        ),
      this.config.timeout
    );

    let res = await fetch(`${baseURL}/${endpoint}`, {
      signal: controller.signal,
      ...(init || {}),
      headers,
    }).finally(() => clearTimeout(timer));

    if (this.config.logging) {
      this.config.logger!(`Response:   ${res.url} - ${res.status}`);
    }

    const contentType = res.headers.get("content-type");
    const charset = contentType?.match(
      /charset=([^()<>@,;:\"/[\]?.=\s]*)/i
    )?.[1];
    const response: Partial<ResponseWithData<T>> = res;

    const decodeText = async () => {
      if (charset) {
        try {
          response.data = new TextDecoder(charset).decode(
            await res.arrayBuffer()
          ) as T;
        } catch (e) {
          response.data = (await res.text()) as T;
        }
      } else {
        response.data = (await res.text()) as T;
      }
    };

    if (responseType === "arraybuffer") {
      response.data = (await res.arrayBuffer()) as T;
    } else if (responseType === "text") {
      await decodeText();
    } else if (responseType === "webstream") {
      response.data = res.body as T;
    } else {
      /** axios defaults to JSON, and then text, we mimic the behaviour */
      try {
        let test = await res.clone().json();
        if (typeof test !== "object") {
          await decodeText();
        } else {
          response.data = (await res.json()) as T;
        }
        test = null;
      } catch {
        await decodeText();
      }
    }

    return response as ResponseWithData<T>;
  }
}

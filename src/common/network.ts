import Api from "./lib/api";

export interface NetworkInfoInterface {
  network: string;
  version: number;
  release: number;
  height: number;
  current: string;
  blocks: number;
  peers: number;
  queue_length: number;
  node_state_latency: number;
}

export interface PeerList extends Array<string> {}

export { Network };
export default class Network {
  private api: Api;

  constructor(api: Api) {
    this.api = api;
  }

  public getInfo(): Promise<NetworkInfoInterface> {
    return this.api.get(`info`).then((response) => {
      if (!response.ok) {
        throw new Error(
          `Could not getInfo. Received: ${response.data}. Status: ${response.status}, ${response.statusText}`
        );
      }
      return response.data;
    });
  }

  public getPeers(): Promise<PeerList> {
    return this.api.get(`peers`).then((response) => {
      if (!response.ok) {
        throw new Error(
          `Could not getPeers. Received: ${response.data}. Status: ${response.status}, ${response.statusText}`
        );
      }
      return response.data;
    });
  }
}

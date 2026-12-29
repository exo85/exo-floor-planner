export interface TestClient {
  token: string;
  post(path: string, body: unknown): Promise<unknown>;
  ws<T = unknown>(message: { type: string; [key: string]: unknown }): Promise<T>;
  close(): void;
}
export function connect(
  url: string,
  options?: { username?: string; password?: string },
): Promise<TestClient>;

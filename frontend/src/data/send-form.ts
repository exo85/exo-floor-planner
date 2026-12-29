import type { HomeAssistant } from "./hass.ts";

/** Sends a form with a file. Errors have the text of the server, when there is one. */
export async function sendForm<T>(hass: HomeAssistant, path: string, form: FormData): Promise<T> {
  const response = await hass.fetchWithAuth(path, { method: "POST", body: form });
  if (response.ok) return (await response.json()) as T;
  let message = `${response.status}`;
  try {
    const answer = (await response.json()) as { message?: string };
    message = answer.message ?? message;
  } catch {
    // No text in the answer, for example from a proxy.
  }
  throw new Error(message);
}

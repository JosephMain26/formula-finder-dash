const GATEWAY_URL = "https://connector-gateway.lovable.dev/google_drive/drive/v3";

/** Thrown when Google Drive is not connected or its access was revoked. */
export class DriveUnavailableError extends Error {}

export async function driveFetch(path: string, params: Record<string, string>): Promise<Response> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["GOOGLE_DRIVE_API_KEY"];
  if (!lovableKey || !connectionKey) throw new DriveUnavailableError("Google Drive keys are not configured");
  const url = new URL(`${GATEWAY_URL}${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": connectionKey },
  });
  if (!response.ok) {
    const body = await response.text();
    console.error(`Google Drive request failed [${response.status}] ${path}: ${body.slice(0, 500)}`);
    if (response.status === 401) throw new DriveUnavailableError("Google Drive rejected the connection");
    if (response.status === 403 && path === "/files") throw new DriveUnavailableError("Google Drive denied access");
    if (response.status === 404) throw new Error("That file was not found in Google Drive.");
    throw new Error(`Google Drive did not answer (error ${response.status}). Try again.`);
  }
  return response;
}

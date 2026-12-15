const GATEWAY_ROOT = "https://connector-gateway.lovable.dev/google_drive";

/** Thrown when Google Drive is not connected or its access was revoked. */
export class DriveUnavailableError extends Error {}

interface DriveRequest {
  method?: "GET" | "POST";
  body?: BodyInit;
  contentType?: string;
  /** Use the upload endpoint (file content in the body). */
  upload?: boolean;
}

export async function driveFetch(path: string, params: Record<string, string>, request: DriveRequest = {}): Promise<Response> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["GOOGLE_DRIVE_API_KEY"];
  if (!lovableKey || !connectionKey) throw new DriveUnavailableError("Google Drive keys are not configured");
  const method = request.method ?? "GET";
  const url = new URL(`${GATEWAY_ROOT}${request.upload ? "/upload" : ""}/drive/v3${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": connectionKey,
      ...(request.contentType ? { "Content-Type": request.contentType } : {}),
    },
    ...(request.body !== undefined ? { body: request.body } : {}),
  });
  if (!response.ok) {
    const body = await response.text();
    console.error(`Google Drive request failed [${response.status}] ${method} ${path}: ${body.slice(0, 500)}`);
    if (response.status === 401) throw new DriveUnavailableError("Google Drive rejected the connection");
    if (response.status === 403 && method === "GET" && path === "/files") throw new DriveUnavailableError("Google Drive denied access");
    if (response.status === 403 && method === "POST") throw new Error("Google Drive did not allow saving in this folder. Choose another folder or make one with “+ New folder”.");
    if (response.status === 404) throw new Error(method === "POST" ? "That folder was not found in Google Drive. Choose another folder." : "That file was not found in Google Drive.");
    throw new Error(`Google Drive did not answer (error ${response.status}). Try again.`);
  }
  return response;
}

/** Body of a Drive multipart upload: JSON metadata part followed by the file bytes. */
export function driveMultipartBody(metadata: Record<string, unknown>, bytes: ArrayBuffer, mimeType: string, boundary: string): Blob {
  return new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
    `--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
    bytes,
    `\r\n--${boundary}--`,
  ]);
}

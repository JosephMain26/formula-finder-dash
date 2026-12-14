/** Clipboard text, or "" when reading is denied, unsupported or empty. Never throws. */
export async function readClipboardText(): Promise<string> {
  try {
    if (typeof navigator === "undefined" || !navigator.clipboard?.readText) return "";
    return (await navigator.clipboard.readText()) || "";
  } catch {
    return "";
  }
}

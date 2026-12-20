/** Shared display name for every outgoing email; addresses remain unchanged. */
export const EMAIL_SENDER_NAME = "Jobz Track";

export function withEmailSenderName(from: string): string {
  const address = from.match(/<([^<>]+)>\s*$/)?.[1] ?? from.trim();
  return `${EMAIL_SENDER_NAME} <${address}>`;
}
import { jobCity, jobZip } from "@/lib/addressParts";
import type { MarketerBalanceRow } from "@/lib/marketerBalance";
import { money } from "@/lib/reportSpec";
import { formatLocalDate } from "@/lib/utils";

/** Columns available in a marketer balance statement PDF. */
export const MARKETER_BALANCE_COLUMNS = [
  { key: "date", label: "Date" },
  { key: "jobType", label: "Job Type" },
  { key: "city", label: "City" },
  { key: "zip", label: "Zip code" },
  { key: "price", label: "Price" },
  { key: "earned", label: "Marketer Share" },
  { key: "collectedBy", label: "Collected By" },
  { key: "net", label: "Net (office view)" },
] as const;

export type MarketerBalanceColumnKey = (typeof MARKETER_BALANCE_COLUMNS)[number]["key"];

/** City and ZIP are opt-in; the previous statement columns stay selected. */
export const DEFAULT_MARKETER_BALANCE_COLUMNS: MarketerBalanceColumnKey[] = MARKETER_BALANCE_COLUMNS
  .filter((c) => c.key !== "city" && c.key !== "zip")
  .map((c) => c.key);

/** Cell values shared by the balance statement PDF and its column picker. */
export function marketerBalanceCellValue(row: MarketerBalanceRow, key: MarketerBalanceColumnKey): string {
  switch (key) {
    case "date": return formatLocalDate(row.job.job_date);
    case "jobType": return row.job.job_type || "—";
    case "city": return jobCity(row.job) || "—";
    case "zip": return jobZip(row.job) || "—";
    case "price": return money(Number(row.job.price || 0));
    case "earned": return money(row.earned);
    case "collectedBy": return (row.job as any).marketer_collected ? "Marketer" : "Office/Tech";
    case "net": return money(row.net);
    default: return "—";
  }
}

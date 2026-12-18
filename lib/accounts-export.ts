/* eslint-disable @typescript-eslint/no-explicit-any */
import { accountStatus } from "@/lib/accounts-renewal";

type Row = Record<string, string | number | boolean | null>;

/** Flattens one record to plain cell values (objects become JSON, nullish becomes empty). */
function flatten(record: Record<string, any>, skip: string[] = []): Row {
  const out: Row = {};
  for (const [key, value] of Object.entries(record || {})) {
    if (skip.includes(key)) continue;
    if (value === null || value === undefined) out[key] = "";
    else if (typeof value === "object") out[key] = JSON.stringify(value);
    else out[key] = value;
  }
  return out;
}

function sheetFrom(XLSX: any, rows: Row[], emptyMessage: string) {
  const data = rows.length ? rows : [{ Info: emptyMessage }];
  const sheet = XLSX.utils.json_to_sheet(data);
  const headers = Object.keys(data[0] || {});
  sheet["!cols"] = headers.map((header) => {
    const longest = data.reduce((max, row) => Math.max(max, String((row as any)[header] ?? "").length), header.length);
    return { wch: Math.min(Math.max(longest + 2, 10), 50) };
  });
  sheet["!freeze"] = { xSplit: 0, ySplit: 1 };
  return sheet;
}

export type AccountsExportData = {
  accounts: any[];
  sellers: any[];
  banks: any[];
  clients: any[];
  subscriptions: any[];
  followups: any[];
  debts: any[];
};

/** Builds a multi-sheet workbook with everything in the Accounts Manager and downloads it. */
export async function exportAccountsWorkbook(data: AccountsExportData): Promise<string> {
  const XLSX = await import("xlsx");

  const accountRows: Row[] = data.accounts.map((a) => {
    const assignments = a.am_assignments || [];
    return {
      Tool: a.tool_name ?? "",
      Label: a.label ?? "",
      Status: String(accountStatus(a)).replaceAll("_", " ").toUpperCase(),
      "Share Type": a.share_type ?? "",
      "Login Email": a.login_email ?? "",
      "Login Password": a.login_password ?? "",
      "Total Slots": a.total_slots ?? "",
      "Used Slots": assignments.length,
      "Remaining Slots": a.total_slots != null ? Number(a.total_slots) - assignments.length : "",
      "Start Date": a.start_date ?? "",
      "End Date": a.end_date ?? "",
      Seller: a.am_sellers?.name ?? "",
      "Buy Price": a.buy_price ?? "",
      "Buy Date": a.buy_date ?? "",
      Clients: assignments.map((x: any) => x.am_clients?.name).filter(Boolean).join(", "),
      Notes: a.notes ?? "",
      "Created At": a.created_at ?? "",
    };
  });

  const assignmentRows: Row[] = data.accounts.flatMap((a) =>
    (a.am_assignments || []).map((x: any) => ({
      Tool: a.tool_name ?? "",
      "Account Login": a.login_email ?? "",
      "Account Expires": a.end_date ?? "",
      Client: x.am_clients?.name ?? "",
      Phone: x.am_clients?.phone ?? "",
      WhatsApp: x.am_clients?.whatsapp ?? "",
      Email: x.am_clients?.email ?? "",
      Company: x.am_clients?.company ?? "",
      "Assigned Date": x.assigned_date ?? "",
      "Payment Status": x.payment_status ?? "",
      "Pending Amount": x.pending_amount ?? 0,
      Notes: x.notes ?? "",
    }))
  );

  const pendingRows: Row[] = [
    ...data.accounts.flatMap((a) =>
      (a.am_assignments || [])
        .filter((x: any) => x.payment_status === "pending" || Number(x.pending_amount) > 0)
        .map((x: any) => ({
          Type: "Member payment",
          Name: x.am_clients?.name ?? "",
          Phone: x.am_clients?.phone || x.am_clients?.whatsapp || "",
          Account: `${a.tool_name ?? ""} (${a.login_email ?? ""})`,
          "Pending Amount": Number(x.pending_amount) || 0,
          Date: x.assigned_date ?? "",
          Notes: x.notes ?? "",
        }))
    ),
    ...data.debts
      .filter((d) => d.payment_status === "pending" || Number(d.pending_amount) > 0)
      .map((d) => ({
        Type: "Personal udhaar",
        Name: d.person_name ?? "",
        Phone: d.phone ?? "",
        Account: "",
        "Pending Amount": Number(d.pending_amount) || 0,
        Date: d.debt_date ?? "",
        Notes: d.notes ?? "",
      })),
  ];

  const clientRows: Row[] = data.clients.map((c) => flatten(c, ["id"]));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheetFrom(XLSX, accountRows, "No accounts"), "Accounts");
  XLSX.utils.book_append_sheet(wb, sheetFrom(XLSX, assignmentRows, "No assignments"), "Members & Payments");
  XLSX.utils.book_append_sheet(wb, sheetFrom(XLSX, pendingRows, "No pending payments"), "Pending Payments");
  XLSX.utils.book_append_sheet(wb, sheetFrom(XLSX, data.debts.map((d) => flatten(d, ["id"])), "No personal udhaar"), "Personal Udhaar");
  XLSX.utils.book_append_sheet(wb, sheetFrom(XLSX, data.sellers.map((s) => flatten(s, ["id"])), "No sellers"), "Sellers");
  XLSX.utils.book_append_sheet(wb, sheetFrom(XLSX, data.banks.map((b) => flatten(b, ["id"])), "No bank accounts"), "Bank Accounts");
  XLSX.utils.book_append_sheet(wb, sheetFrom(XLSX, data.subscriptions.map((s) => flatten(s)), "No subscriptions"), "Subscriptions");
  XLSX.utils.book_append_sheet(wb, sheetFrom(XLSX, data.followups.map((f) => flatten(f)), "No follow-ups"), "Follow-ups");
  XLSX.utils.book_append_sheet(wb, sheetFrom(XLSX, clientRows, "No clients"), "All Clients");

  const fileName = `accounts-manager-${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}

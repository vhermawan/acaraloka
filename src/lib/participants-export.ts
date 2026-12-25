import { toCsv } from "@/lib/csv";
import { answerValue, PARTICIPANT_STATUS_LABELS, participantStatus } from "@/lib/participants";
import { dateToLocalInput } from "@/lib/timezone";

type ExportRow = {
  name: string;
  email: string;
  phone: string;
  status: string;
  createdAt: Date;
  checkedInAt: Date | null;
  answers: unknown;
  ticketType: { name: string };
  certificate: { number: string; revokedAt: Date | null } | null;
};

/** Nomor diseragamkan ke 08xx dan diberi strip supaya spreadsheet tidak membuang angka nol di depan. */
export function exportPhone(phone: string): string {
  const local = phone.replace(/^(\+62|62)/, "0");
  return local.replace(/^(\d{4})(\d{4})(\d+)$/, "$1-$2-$3");
}

function exportDate(date: Date | null, timezone: string): string {
  return date ? dateToLocalInput(date, timezone).replace("T", " ") : "";
}

export function participantsCsv(
  rows: ExportRow[],
  fields: { id: string; label: string }[],
  timezone: string,
): string {
  const header = [
    "No",
    "Nama",
    "Email",
    "HP",
    "Tiket",
    "Status",
    "Waktu daftar",
    "Waktu check-in",
    "Nomor sertifikat",
    ...fields.map((field) => field.label),
  ];
  const body = rows.map((row, index) => [
    String(index + 1),
    row.name,
    row.email,
    exportPhone(row.phone),
    row.ticketType.name,
    PARTICIPANT_STATUS_LABELS[participantStatus(row)],
    exportDate(row.createdAt, timezone),
    exportDate(row.checkedInAt, timezone),
    row.certificate ? `${row.certificate.number}${row.certificate.revokedAt ? " (dicabut)" : ""}` : "",
    ...fields.map((field) => answerValue(row.answers, field.id)),
  ]);
  return toCsv([header, ...body]);
}

import { describe, expect, it } from "vitest";

import { toCsv } from "@/lib/csv";
import { exportPhone, participantsCsv } from "@/lib/participants-export";

describe("toCsv", () => {
  it("quotes separators, quotes and line breaks", () => {
    expect(toCsv([["a;b", 'c"d', "e\nf", "g"]])).toBe('\uFEFF"a;b";"c""d";"e\nf";g\r\n');
  });

  it.each(["=1+1", "+62", "-1", "@SUM(A1)", "\t=1", " =1"])("neutralizes formula cell %j", (value) => {
    expect(toCsv([[value]]).slice(1)).toMatch(/^"?'/);
  });
});

describe("exportPhone", () => {
  it.each(["081234567890", "6281234567890", "+6281234567890"])("normalizes %s", (phone) => {
    expect(exportPhone(phone)).toBe("0812-3456-7890");
  });
});

describe("participantsCsv", () => {
  it("writes one row per participant with answers in field order", () => {
    const csv = participantsCsv(
      [
        {
          name: "Budi",
          email: "budi@kampus.test",
          phone: "081234567890",
          status: "CONFIRMED",
          createdAt: new Date("2026-12-01T02:00:00Z"),
          checkedInAt: new Date("2026-12-10T01:30:00Z"),
          answers: [{ fieldId: "f1", label: "Instansi", value: "ITS" }],
          ticketType: { name: "Umum" },
          certificate: { number: "ACR-1", revokedAt: null },
        },
      ],
      [{ id: "f1", label: "Instansi" }],
      "Asia/Jakarta",
    );
    expect(csv.split("\r\n")[1]).toBe(
      "1;Budi;budi@kampus.test;0812-3456-7890;Umum;Hadir;2026-12-01 09:00;2026-12-10 08:30;ACR-1;ITS",
    );
  });
});

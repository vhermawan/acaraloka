import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ requireEventOwner: vi.fn(), list: vi.fn() }));

vi.mock("@/server/authz", () => ({ requireEventOwner: mocks.requireEventOwner }));
vi.mock("@/server/participants", () => ({ listParticipantsForExport: mocks.list }));

const { GET } = await import("@/app/organizer/events/[id]/participants/export/route");
const context = { params: Promise.resolve({ id: "e1" }) } as never;

beforeEach(() => {
  vi.resetAllMocks();
});

describe("GET /organizer/events/[id]/participants/export", () => {
  it("reads no participants for non-owners", async () => {
    mocks.requireEventOwner.mockRejectedValue(new Error("NOT_FOUND"));
    await expect(GET(new Request("http://x"), context)).rejects.toThrow("NOT_FOUND");
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("returns an uncached CSV attachment for the owner", async () => {
    mocks.requireEventOwner.mockResolvedValue({ event: { id: "e1", slug: "seminar-a", timezone: "Asia/Jakarta" } });
    mocks.list.mockResolvedValue({ rows: [], fields: [] });
    const response = await GET(new Request("http://x"), context);
    expect(mocks.list).toHaveBeenCalledWith("e1");
    expect(response.headers.get("Content-Disposition")).toBe('attachment; filename="peserta-seminar-a.csv"');
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });
});

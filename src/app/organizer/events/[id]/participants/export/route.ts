import { participantsCsv } from "@/lib/participants-export";
import { requireEventOwner } from "@/server/authz";
import { listParticipantsForExport } from "@/server/participants";

export async function GET(_request: Request, { params }: RouteContext<"/organizer/events/[id]/participants/export">) {
  const { id } = await params;
  const { event } = await requireEventOwner(id);
  const { rows, fields } = await listParticipantsForExport(event.id);

  return new Response(participantsCsv(rows, fields, event.timezone), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="peserta-${event.slug.replace(/[^a-z0-9-]/gi, "")}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { EventLocation } from "@/components/events/event-location";
import { Container } from "@/components/layout/container";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { env } from "@/lib/env";
import { planSeatsLeft, totalReserved } from "@/lib/event-plan";
import { formatRupiah } from "@/lib/format";
import { isTicketAvailable } from "@/lib/paid-tickets";
import { descriptionExcerpt } from "@/lib/rich-text";
import { eventStructuredData, serializeJsonLd } from "@/lib/structured-data";
import { getSession } from "@/lib/session";
import { formatEventDateTime } from "@/lib/timezone";
import { getMeetingLinkForUser } from "@/server/meeting-link";
import { sanitizeDescription } from "@/server/description";
import { getPublicEvent } from "@/server/public-event";
import { POSTER_BUCKET, publicObjectUrl } from "@/server/storage";

export async function generateMetadata({ params }: PageProps<"/e/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const event = await getPublicEvent(slug);
  if (!event) return { title: "Acara tidak ditemukan" };

  const description = descriptionExcerpt(event.description);
  const images = event.posterPath ? [{ url: publicObjectUrl(POSTER_BUCKET, event.posterPath) }] : undefined;
  return {
    title: event.title,
    description,
    alternates: { canonical: `/e/${event.slug}` },
    openGraph: { type: "website", title: event.title, description, url: `/e/${event.slug}`, images },
    twitter: { card: images ? "summary_large_image" : "summary", title: event.title, description },
  };
}

export default async function PublicEventPage({ params }: PageProps<"/e/[slug]">) {
  const { slug } = await params;
  const event = await getPublicEvent(slug);
  if (!event) notFound();

  const session = await getSession();
  const meetingUrl = await getMeetingLinkForUser(event.id, session?.user.id ?? null);
  const cancelled = event.status === "CANCELLED";
  const ended = event.endAt <= new Date();
  const availableTickets = event.ticketTypes.filter(isTicketAvailable);
  const planLeft = planSeatsLeft(event.plan, totalReserved(event.ticketTypes));
  const ticketsLeft = availableTickets.reduce((sum, ticket) => sum + Math.max(ticket.quota - ticket.reservedCount, 0), 0);
  const remaining = Math.min(ticketsLeft, planLeft);
  const registrationOpen = !cancelled && !ended && remaining > 0;
  const posterUrl = event.posterPath ? publicObjectUrl(POSTER_BUCKET, event.posterPath) : null;

  return (
    <Container className="py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(eventStructuredData(event, env.APP_BASE_URL, posterUrl)) }}
      />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <article className="flex min-w-0 flex-col gap-6">
          {cancelled ? (
            <div role="status" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm">
              <p className="font-medium text-destructive">Acara dibatalkan</p>
              {event.cancelReason ? <p className="mt-1 text-foreground">{event.cancelReason}</p> : null}
            </div>
          ) : null}
          {posterUrl ? (
            <Image
              src={posterUrl}
              alt={`Poster ${event.title}`}
              width={800}
              height={1000}
              unoptimized
              priority
              className="w-full max-w-md rounded-lg border border-border object-cover"
            />
          ) : null}
          <header className="flex flex-col gap-2">
            <p className="text-sm text-muted-foreground">{event.organizer.orgName}</p>
            <h1 className="text-balance text-3xl font-semibold tracking-tight">{event.title}</h1>
          </header>
          <dl className="grid gap-3 text-sm sm:grid-cols-[6rem_minmax(0,1fr)]">
            <dt className="text-muted-foreground">Mulai</dt>
            <dd>{formatEventDateTime(event.startAt, event.timezone)}</dd>
            <dt className="text-muted-foreground">Selesai</dt>
            <dd>{formatEventDateTime(event.endAt, event.timezone)}</dd>
            <dt className="text-muted-foreground">Lokasi</dt>
            <dd>
              <EventLocation
                location={event.location}
                eventTitle={event.title}
                meetingUrl={meetingUrl}
                embedKey={env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY}
              />
            </dd>
          </dl>
          <div className="rich-text text-sm" dangerouslySetInnerHTML={{ __html: sanitizeDescription(event.description) }} />
        </article>

        <aside className="flex h-fit flex-col gap-4 rounded-lg border border-border p-4 lg:sticky lg:top-6">
          <h2 className="font-medium">Tiket</h2>
          <ul className="flex flex-col gap-3">
            {event.ticketTypes.map((ticket) => {
              const left = Math.min(Math.max(ticket.quota - ticket.reservedCount, 0), planLeft);
              return (
                <li key={ticket.id} className="flex items-center justify-between gap-3 text-sm">
                  <div className="flex flex-col">
                    <span className="font-medium">{ticket.name}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {!isTicketAvailable(ticket) ? "Belum tersedia" : left > 0 ? `Sisa ${left.toLocaleString("id-ID")}` : "Habis"}
                    </span>
                  </div>
                  <Badge variant="secondary">{ticket.price > 0 ? formatRupiah(ticket.price) : "Gratis"}</Badge>
                </li>
              );
            })}
          </ul>
          {registrationOpen ? (
            <Button size="lg" nativeButton={false} render={<Link href={`/e/${event.slug}/register`} />}>
              Daftar
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">
              {cancelled ? "Pendaftaran ditutup." : ended ? "Acara sudah selesai." : availableTickets.length === 0 ? "Pendaftaran belum tersedia." : "Kuota sudah habis."}
            </p>
          )}
        </aside>
      </div>
    </Container>
  );
}

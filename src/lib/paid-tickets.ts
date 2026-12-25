/**
 * Alur bayar peserta (tampilan harga, konfirmasi, batas waktu) belum ada, jadi tiket
 * berharga di atas 0 ditutup. Ubah ke true setelah pendaftaran memakai `paymentStatus`.
 */
export const PAID_TICKETS_ENABLED: boolean = false;

export const PAID_TICKETS_UNAVAILABLE = "Tiket berbayar belum tersedia. Isi harga 0 untuk tiket gratis.";

export function isTicketAvailable(ticket: { price: number }): boolean {
  return PAID_TICKETS_ENABLED || ticket.price === 0;
}

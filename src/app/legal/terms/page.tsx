import type { Metadata } from "next";

import { LegalDocument } from "@/components/legal/legal-document";
import { APP_NAME } from "@/lib/brand";
import { EVENT_PLANS } from "@/lib/event-plan";
import { LEGAL_OPERATOR } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Syarat Layanan",
  description: `Aturan pemakaian ${APP_NAME} untuk peserta dan panitia acara.`,
};

export default function TermsPage() {
  return (
    <LegalDocument title="Syarat Layanan">
      <p>
        Dengan memakai {APP_NAME}, kamu menyetujui syarat berikut. {APP_NAME}
        dikelola oleh {LEGAL_OPERATOR.name}, {LEGAL_OPERATOR.address}, kontak{" "}
        {LEGAL_OPERATOR.email} atau {LEGAL_OPERATOR.phone}.
      </p>

      <h2>Layanan</h2>
      <p>
        {APP_NAME} adalah alat bantu bagi panitia untuk mengelola pendaftaran,
        e-tiket, check-in, dan sertifikat acara. {APP_NAME} bukan penyelenggara
        acara yang tampil di platform.
      </p>

      <h2>Akun</h2>
      <ul>
        <li>Kamu masuk memakai akun Google dan bertanggung jawab atas aktivitas di akunmu.</li>
        <li>Data yang kamu isi harus benar.</li>
        <li>Kami dapat menonaktifkan akun yang melanggar syarat ini.</li>
      </ul>

      <h2>Kewajiban panitia</h2>
      <ul>
        <li>Informasi acara harus akurat dan acara tidak melanggar hukum.</li>
        <li>
          Data peserta hanya dipakai untuk keperluan acara tersebut dan
          dilindungi sesuai Kebijakan Privasi.
        </li>
        <li>Panitia bertanggung jawab atas pelaksanaan, perubahan, dan pembatalan acara.</li>
      </ul>

      <h2>Paket acara</h2>
      <ul>
        <li>
          Acara sampai {EVENT_PLANS.FREE.maxParticipants} peserta gratis. Untuk
          acara yang lebih besar, panitia membayar paket kepada {APP_NAME}.
          Harga dan batas peserta tiap paket tercantum di halaman utama.
        </li>
        <li>Paket dibayar sekali dan berlaku untuk satu acara, bukan langganan.</li>
        <li>Paket aktif setelah pembayaran kami konfirmasi.</li>
        <li>
          Pembayaran paket dikembalikan penuh jika panitia memintanya sebelum
          sertifikat pertama di acara tersebut diterbitkan. Setelah itu,
          pembayaran paket tidak bisa dikembalikan. Permintaan dikirim ke{" "}
          {LEGAL_OPERATOR.email} atau {LEGAL_OPERATOR.phone}.
        </li>
        <li>
          Setelah pembayaran dikembalikan, acara kembali ke paket gratis.
          Peserta yang sudah terdaftar tetap terdaftar.
        </li>
        <li>Perubahan harga tidak berlaku untuk paket yang sudah dibayar.</li>
      </ul>

      <h2>Pembatalan acara dan refund peserta</h2>
      <p>
        Refund kepada peserta sepenuhnya menjadi tanggung jawab panitia acara. {APP_NAME} tidak
        memegang dana peserta, tidak memproses refund, dan tidak menjamin
        refund. Jika acara dibatalkan, {APP_NAME} hanya menghentikan pendaftaran,
        menampilkan status pembatalan, dan meneruskan informasi dari panitia.
      </p>

      <h2>Sertifikat</h2>
      <p>
        Sertifikat diterbitkan oleh panitia. {APP_NAME} menyediakan halaman
        verifikasi agar keaslian sertifikat bisa dicek, tetapi tidak menilai isi
        maupun kelayakan penerbitannya.
      </p>

      <h2>Batasan tanggung jawab</h2>
      <p>
        Layanan disediakan apa adanya. Kami berusaha menjaga layanan tetap
        tersedia, tetapi tidak bertanggung jawab atas kerugian akibat gangguan
        layanan, kesalahan data dari panitia, atau pelaksanaan acara.
      </p>

      <h2>Perubahan syarat</h2>
      <p>
        Jika syarat ini berubah, kami akan meminta persetujuanmu lagi saat kamu
        masuk berikutnya. Syarat ini tunduk pada hukum Republik Indonesia.
      </p>
    </LegalDocument>
  );
}

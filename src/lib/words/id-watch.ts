// Indonesian words for keeping watch: scale photos, approvals, cash counts, warning signs and the history of changes.
import type { Fmt } from '../i18n';
import type { CashPart } from '../types';

export const watch = {
  watchT: 'Pengawasan',
  someone: 'seseorang', loading: 'Memuat…', photoBtn: 'Foto timbangan', photoTake: 'Ambil foto timbangan', photoAgain: 'Ganti foto', photoMust: 'wajib',
  photoNeed: 'Pabrik ini wajib foto timbangan. Ambil fotonya dulu.', photoNotYet: 'Foto timbangan belum terkirim. Coba lagi saat ada sinyal.', photoErr: 'Foto tidak bisa dibuka. Coba lagi.',
  photoBy: (w: string) => `Ditimbang dan difoto oleh ${w}.`, photoRule: 'Wajib foto timbangan', photoOn: 'aktif: pembelian tanpa foto ditolak', photoOff: 'tidak wajib',
  okWaiting: 'Menunggu persetujuan', okForYou: 'perlu jawaban Anda', okWaitOwner: 'Menunggu pemilik', okLimit: 'Perlu persetujuan di atas', okLimitOff: 'Tidak aktif', okLimitOffS: 'semua langsung tercatat',
  okYes: 'Setujui', okPayYes: 'Boleh dibayar', okNo: 'Tolak', okNoQ: 'Tolak dan hapus catatan ini?', okDone: 'Disetujui.', okRefused: 'Ditolak dan dihapus.',
  okAsked: (w: string, d: string) => `diminta ${w}, ${d}`, okBought: (w: string, d: string) => `ditimbang ${w}, ${d}`, okAdv: 'Kasbon', okExp: 'Pengeluaran', okPay: 'Pembayaran ke petani',
  okNone: 'Tidak ada yang menunggu persetujuan.', okRulesT: 'Aturan', okLimitL: 'Batas persetujuan (Rp). Kosongkan untuk mematikan.',
  okLimitHint: 'Kasbon, pengeluaran, dan pembayaran ke petani di atas batas ini menunggu persetujuan Anda dulu. Catatan Anda sendiri tidak perlu disetujui.',
  okSent: 'Kasbon ini menunggu persetujuan pemilik.', needsOkErr: 'Pembayaran di atas batas perlu persetujuan pemilik dulu.', payNeedsOk: 'Perlu OK pemilik',
  cashLast: 'Hitungan terakhir', cashNone: 'Belum ada hitungan kas.', cashShortT: 'Kurang di kas', cashShortS: 'di hitungan terakhir tiap pabrik',
  cashCountT: 'Hitung kas', cashCountL: 'Uang tunai di kas sekarang (Rp)', cashSave: 'Simpan hitungan',
  cashHint: 'Hitung uang di kas, lalu isi jumlahnya. Aplikasi menghitung berapa yang seharusnya ada: hitungan sebelumnya, ditambah penjualan lunas dan kasbon yang dibayar, dikurangi pembayaran ke petani, pengeluaran, dan kasbon yang diberikan. Yang dibayar lewat transfer tidak ikut dihitung.',
  cashFirst: 'hitungan pertama', cashExact: 'pas', cashNear: (x: string) => `selisih ${x}`, cashShortL: (x: string) => `kurang ${x}`, cashOverL: (x: string) => `lebih ${x}`, cashShould: (x: string) => `seharusnya ${x}`,
  partsT: 'Rinciannya', cashShouldL: 'Seharusnya ada', cashAll: 'Semua hitungan',
  cashParts: { opening: 'Hitungan sebelumnya', sales: 'Penjualan, tunai', repaid: 'Kasbon dibayar tunai', paddy: 'Dibayar ke petani, tunai', expenses: 'Pengeluaran, tunai', advances: 'Kasbon diberikan, tunai' } satisfies Record<CashPart, string>,
  sigOpen: 'Perlu dicek', sigWeek: '7 hari terakhir', sigChecked: 'Sudah dicek', sigCheckedS: 'ditandai sudah dicek', sigDone: 'Sudah dicek',
  sigHint: 'Tanda bahaya bukan bukti kecurangan. Cek catatannya dulu, lalu tanyakan baik-baik ke orangnya.', sigOpenL: 'Perlu dicek', sigSeenL: 'Sudah dicek', sigNone: 'Tidak ada tanda bahaya. Semua terlihat wajar.',
  sig: {
    cashShort: (g: any, f: Fmt): [string, string] => [`Kas ${g.millName} kurang ${f.rp(g.short)}`, `Dihitung ${g.who}: ${f.rp(g.counted)}, seharusnya ${f.rp(g.expected)}.`],
    recountShort: (g: any, f: Fmt): [string, string] => [`Stok ${g.itemName} di ${g.millName} kurang ${f.kg(g.kg)} saat dihitung ulang`, `Dicatat ${g.who}.`],
    yieldDrop: (g: any, f: Fmt): [string, string] => [`Rendemen ${f.pct(g.yield)} di ${g.millName}, biasanya ${f.pct(g.usual)}`, `Sekitar ${f.kg(g.lostKg)} beras kurang dari biasanya. Dicatat ${g.who}.`],
    priceHigh: (g: any, f: Fmt): [string, string] => [`Gabah ${g.farmer} dibeli ${f.rp(g.price)}/kg, biasanya ${f.rp(g.usual)}`, `${f.rp(g.extraRp)} lebih mahal dari biasanya di ${g.millName}. Dicatat ${g.who}.`],
    twice: (g: any, f: Fmt): [string, string] => [`${g.farmer} tercatat dua kali dengan berat sama, ${f.kg(g.kg)}`, `Di ${g.millName} pada hari yang sama. Mungkin dibayar dua kali. Dicatat ${g.who}.`],
    night: (g: any): [string, string] => [`${g.who} mencatat ${g.count} catatan uang di malam hari`, 'Antara jam 22.00 dan 05.00.'],
    manyHides: (g: any): [string, string] => [`${g.who} menghapus ${g.count} catatan minggu ini`, 'Lihat rinciannya di Riwayat ubah.'],
  },
  logN: 'Perubahan', log30: '30 hari terakhir', logHides: 'Catatan dihapus', logList: 'Siapa mengubah apa', logWhoL: 'Orang', logAll: 'Semua orang', logNone: 'Belum ada perubahan dalam 30 hari.',
  logHint: 'Penghapusan, pelunasan, persetujuan, dan perubahan lain. Catatan baru tidak ada di sini, karena setiap catatan sudah menyimpan siapa pembuatnya.',
  logVerb: { deleted_at: 'menghapus', DELETE: 'menghapus permanen', paid: 'menandai lunas', approved_at: 'menyetujui', pay_ok_at: 'mengizinkan bayar', closed_at: 'menutup', done_at: 'mengeluarkan', last_service_on: 'mencatat servis', other: 'mengubah' },
  logThing: { paddy_purchases: 'pembelian gabah', milling_runs: 'hasil giling', sales: 'penjualan', stock_adjustments: 'hitungan stok', gate_visits: 'truk', expenses: 'pengeluaran', advances: 'kasbon', orders: 'pesanan', cash_counts: 'hitungan kas', permits: 'izin', tax_settings: 'data pajak', machines: 'mesin', mills: 'pabrik', farmers: 'petani', buyers: 'pembeli', memberships: 'anggota tim', organizations: 'perusahaan' },
  logField: { name: 'nama', role: 'peran', phone: 'no. HP', village: 'desa', need_photo: 'wajib foto', approve_over_rp: 'batas persetujuan', milling_cost_per_kg: 'biaya giling', byproduct_per_kg: 'hasil samping', hpp_per_kg: 'HPP', het_per_kg: 'HET', capacity_t_day: 'kapasitas', service_every_days: 'jadwal servis' },
};

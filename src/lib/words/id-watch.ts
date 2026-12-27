// Indonesian words for keeping watch: alerts and warning signs, approvals, cash counts, and who changed what.
import type { Fmt } from '../i18n';
import type { CashPart } from '../types';

const by = (g: { who?: string }) => (g.who ? ` Dicatat ${g.who}.` : '');
const days = (k: number) => (k < 0 ? `terlambat ${-k} hari` : k === 0 ? 'hari ini' : k === 1 ? 'besok' : `${k} hari lagi`);

const al = {
  loss: (a: any, f: Fmt): [string, string] => [`${a.millName} rugi ${f.rp(a.perKg)} tiap kg beras`, `Gabah dibeli ${f.rp(a.paddy)}, padahal batas ruginya ${f.rp(a.breakEven)}.`],
  service: (a: any): [string, string] => [`${a.machine}: servis ${days(a.every - a.since)}`, `${a.millName}. Terakhir diservis ${a.since} hari lalu, biasanya tiap ${a.every} hari.`],
  serviceSoon: (a: any): [string, string] => [`${a.machine}: servis ${days(a.every - a.since)}`, `${a.millName}. Terakhir diservis ${a.since} hari lalu, biasanya tiap ${a.every} hari.`],
  truckWait: (a: any): [string, string] => [`Truk ${a.plate} di ${a.millName}`, `Sudah menunggu ${a.minutes >= 60 ? `${Math.floor(a.minutes / 60)} jam ${a.minutes % 60 ? `${a.minutes % 60} menit` : ''}` : `${a.minutes} menit`}.`],
  negStock: (a: any): [string, string] => [`Stok di ${a.millName} kurang dari nol`, 'Mungkin stok awal belum diisi, atau ada pembelian yang belum dicatat.'],
  orderDue: (a: any, f: Fmt): [string, string] => [`Pesanan ${a.buyerName || a.itemName.toLowerCase()}: ${days(a.days)}`, `Masih ${f.kg(a.leftKg)} ${a.itemName.toLowerCase()} yang belum dikirim.`],
  permit: (a: any): [string, string] => [a.days < 0 ? `${a.name} sudah habis` : `${a.name} habis ${days(a.days)}`, `${a.millName ? a.millName + '. ' : ''}Urus perpanjangannya.`],
  yearly: (a: any): [string, string] => [`SPT Tahunan: ${days(a.days)}`, 'Lapor lewat Coretax di pajak.go.id, atau minta tolong konsultan pajak.'],
  tax: (a: any, f: Fmt): [string, string] => [`Pajak ${f.jt(a.total)}: ${days(a.days)}`, 'Bayar paling lambat tanggal 15.'],
  cashNeg: (a: any, f: Fmt): [string, string] => [`Kas ${a.millName} kurang dari nol menurut catatan`, `Tunai yang keluar ${f.rp(a.short)} lebih banyak dari yang ada. Mungkin ada yang sebenarnya dibayar lewat transfer, atau uang masuk yang belum dicatat.`],
  payNo: (a: any, f: Fmt): [string, string] => [`Jangan bayar ${a.farmer} dulu`, `${f.rp(a.amount)}. Alasan pemilik: ${a.why}`],
  okWait: (a: any): [string, string] => [`${a.count} catatan menunggu izin Anda`, 'Uang keluar di atas batas yang Anda pasang.'],
};
const sig = {
  cashShort: (g: any, f: Fmt): [string, string] => [`Kas ${g.millName} kurang ${f.rp(g.short)}`, `Dihitung ${f.rp(g.counted)}, seharusnya ${f.rp(g.expected)}.${by(g)}`],
  recountShort: (g: any, f: Fmt): [string, string] => [`Stok ${g.itemName} di ${g.millName} kurang ${f.kg(g.kg)}`, `Ketahuan saat gudang dihitung ulang.${by(g)}`],
  yieldDrop: (g: any, f: Fmt): [string, string] => [`Rendemen ${f.pct(g.yield)} di ${g.millName}, biasanya ${f.pct(g.usual)}`, `Sekitar ${f.kg(g.lostKg)} beras kurang dari biasanya.${by(g)}`],
  priceHigh: (g: any, f: Fmt): [string, string] => [`Gabah ${g.farmer} dibeli ${f.rp(g.price)}, biasanya ${f.rp(g.usual)}`, `${f.jt(g.extraRp)} lebih mahal dari biasanya.${by(g)}`],
  twice: (g: any, f: Fmt): [string, string] => [`${g.farmer} tercatat dua kali, ${f.kg(g.kg)}`, `Berat yang sama di hari yang sama. Mungkin dibayar dua kali.${by(g)}`],
  night: (g: any): [string, string] => [`${g.count} catatan uang di malam hari`, `Antara jam 22.00 dan 05.00.${by(g)}`],
  manyHides: (g: any): [string, string] => [`${g.count} catatan dihapus minggu ini`, g.who ? `Semua oleh ${g.who}.` : 'Semua oleh satu orang.'],
};
type Kind = keyof typeof al | keyof typeof sig;

export const watch = {
  needsT: 'Perlu dicek', allDone: 'Tidak ada yang perlu dicek.', checkedBtn: 'Sudah dicek', checkedAll: 'Semua sudah dicek', checkedT: 'Sudah dicek', checkBack: 'Kembalikan', sigDoneOk: 'Ditandai sudah dicek.',
  sigHint: 'Catatan yang janggal belum tentu curang. Cek catatannya dulu, lalu tanyakan baik-baik ke orangnya.',
  al, sig,
  /** The heading above one of a kind. */
  needT: {
    loss: 'Sedang rugi', service: 'Mesin waktunya servis', serviceSoon: 'Mesin segera servis', truckWait: 'Truk menunggu lama', negStock: 'Stok tidak cocok', orderDue: 'Pesanan harus dikirim', permit: 'Izin habis', yearly: 'Lapor pajak', tax: 'Bayar pajak', okWait: 'Menunggu izin Anda', cashNeg: 'Uang kas tidak cocok', payNo: 'Pemilik bilang jangan dibayar',
    cashShort: 'Uang kas kurang', recountShort: 'Stok hilang', yieldDrop: 'Beras kurang dari biasanya', priceHigh: 'Gabah dibeli mahal', twice: 'Mungkin tercatat dua kali', night: 'Catatan malam hari', manyHides: 'Banyak catatan dihapus',
  } satisfies Record<Kind, string>,
  /** The same for several at once. */
  needN: {
    loss: (n) => `${n} pabrik sedang rugi`, service: (n) => `${n} mesin waktunya servis`, serviceSoon: (n) => `${n} mesin segera servis`, truckWait: (n) => `${n} truk menunggu lama`, negStock: (n) => `Stok ${n} pabrik tidak cocok`, orderDue: (n) => `${n} pesanan harus dikirim`,
    permit: (n) => `${n} izin habis`, yearly: () => 'Lapor pajak', tax: () => 'Bayar pajak', okWait: () => 'Menunggu izin Anda', cashNeg: (n) => `Uang kas ${n} pabrik tidak cocok`, payNo: (n) => `Pemilik bilang jangan dibayar, ${n} nota`, cashShort: (n) => `Uang kas kurang di ${n} pabrik`, recountShort: (n) => `${n} kali stok hilang`, yieldDrop: (n) => `${n} kali beras kurang dari biasanya`,
    priceHigh: (n) => `${n} pembelian gabah mahal`, twice: (n) => `${n} pembelian mungkin tercatat dua kali`, night: (n) => `Catatan malam hari, ${n} kali`, manyHides: (n) => `${n} orang menghapus banyak catatan`,
  } satisfies Record<Kind, (n: number) => string>,
  /** The button for what to do about it. */
  doIt: {
    loss: 'Hitung harga beli', service: 'Sudah diservis', serviceSoon: 'Sudah diservis', truckWait: 'Timbang', negStock: 'Hitung stok', orderDue: 'Catat pengiriman', permit: 'Perpanjang', yearly: 'Lihat pajak', tax: 'Lihat pajak', okWait: 'Lihat dan putuskan', cashNeg: 'Lihat kas', payNo: 'Lihat catatannya',
    cashShort: 'Lihat hitungannya', recountShort: 'Lihat hitungannya', yieldDrop: 'Lihat catatannya', priceHigh: 'Lihat catatannya', twice: 'Lihat catatannya', night: 'Lihat catatan', manyHides: 'Lihat yang dihapus',
  } satisfies Record<Kind, string>,

  // approvals and the owner's rules
  okWaitOwner: 'Menunggu izin pemilik', okYes: 'Setujui', okPayYes: 'Boleh dibayar', okNo: 'Tolak', okPayNo: 'Jangan dibayar', okSaidYes: 'Disetujui', okSaidNo: 'Ditolak', okNoPayDone: 'Dicatat. Tidak dibayar sampai Anda mengizinkan.',
  okRefusedT: 'Jangan dibayar dulu', okWaitYou: 'Menunggu izin Anda', okWaitHim: 'Menunggu izin pemilik', okNoQ: (x: string) => `Tolak ${x}?`, okNoS: 'Catatannya ikut dihapus.', okDone: 'Disetujui.', okRefused: 'Ditolak dan dihapus.', okBy: (w: string) => `oleh ${w}`,
  okAdv: 'Kasbon', okExp: 'Pengeluaran', okPay: 'Bayar petani', okNone: 'Tidak ada yang menunggu.', seeRecord: 'Lihat catatan',
  priceOff: (x: string, off: number) => (off === 0 ? `${x}/kg, sama dengan biasanya` : `${x}/kg, ${Math.abs(off)}% ${off > 0 ? 'di atas' : 'di bawah'} biasanya`),
  okLimitT: 'Batas uang keluar', okLimitL: 'Perlu izin Anda di atas (Rp)', okLimitHint: 'Kasbon, pengeluaran, dan pembayaran ke petani di atas angka ini menunggu izin Anda. Kosongkan kalau tidak perlu.',
  okLimitNow: (x: string) => `Uang keluar di atas ${x} menunggu izin pemilik.`, okLimitNone: 'Belum ada batas, jadi semua uang keluar langsung tercatat.', okLimitEdit: 'Ubah batasnya', okSent: 'Dicatat. Menunggu izin pemilik.', needsOkErr: 'Pembayaran di atas batas perlu izin pemilik dulu.',
  photoRule: 'Wajib foto timbangan', photoOn: 'Pembelian tanpa foto ditolak', photoOff: 'Tidak wajib',

  // the cash box
  cashNow: 'Seharusnya ada sekarang', cashLastWas: (x: string, when: string) => `Terakhir dihitung ${x}, ${when}.`, cashLast: 'Hitungan terakhir', cashNone: 'Belum pernah dihitung.', cashAll: 'Semua hitungan', cashCountL: 'Uang tunai di kas sekarang (Rp)', cashHint: 'Hitung semua uang tunai di kas, lalu ketik jumlahnya. Setelah disimpan, aplikasi menunjukkan apakah cocok.',
  cashHow: 'Yang seharusnya ada: hitungan sebelumnya, ditambah uang tunai yang masuk, dikurangi yang keluar. Transfer tidak ikut dihitung.', cashSavedS: 'Hitungan disimpan.', cashFirst: 'hitungan pertama', cashExact: 'pas', cashNear: (x: string) => `selisih ${x}`, cashShortL: (x: string) => `kurang ${x}`, cashOverL: (x: string) => `lebih ${x}`,
  cashShouldL: 'Seharusnya ada', cashCountedL: 'Dihitung', cashDiffL: 'Hasilnya',
  cashParts: { opening: 'Hitungan sebelumnya', sales: 'Dibayar pembeli', repaid: 'Kasbon dibayar', paddy: 'Dibayar ke petani', expenses: 'Pengeluaran', advances: 'Kasbon diberikan' } satisfies Record<CashPart, string>,

  // who changed what
  someone: 'seseorang', logWhoL: 'Siapa', logAll: 'Semua orang', logNone: 'Tidak ada perubahan di waktu ini.', logHint: 'Catatan baru tidak ada di sini. Siapa yang mencatat bisa dilihat dengan membuka catatannya.', logFixed: 'memperbaiki', logFrom: (name: string, a: string, b: string) => `${name.toLowerCase()} ${a} menjadi ${b}`,
  logVerb: { deleted_at: 'menghapus', DELETE: 'menghapus', part: 'mencatat pembayaran', paid: 'melunasi', approved_at: 'menyetujui', pay_ok_at: 'mengizinkan bayar', pay_no_why: 'melarang bayar', closed_at: 'menyelesaikan', done_at: 'mengeluarkan', last_service_on: 'menyervis', other: 'mengubah' },
  /** The same change taken back. */
  logBack: { deleted_at: 'mengembalikan', paid: 'membatalkan lunas', approved_at: 'membatalkan persetujuan', pay_ok_at: 'membatalkan izin bayar', pay_no_why: 'mencabut larangan bayar' },
  logThing: { paddy_purchases: 'pembelian gabah', milling_runs: 'hasil giling', sales: 'penjualan', stock_adjustments: 'hitungan stok', gate_visits: 'truk', expenses: 'pengeluaran', advances: 'kasbon', orders: 'pesanan', cash_counts: 'hitungan kas', permits: 'izin', payments: 'pembayaran', tax_settings: 'data pajak', machines: 'mesin', mills: 'pabrik', farmers: 'petani', buyers: 'pembeli', memberships: 'anggota tim', organizations: 'perusahaan' },
  logField: { name: 'nama', role: 'tugas', phone: 'nomor HP', village: 'desa', need_photo: 'wajib foto', approve_over_rp: 'batas uang keluar', milling_cost_per_kg: 'biaya giling', byproduct_per_kg: 'hasil samping', hpp_per_kg: 'HPP', het_per_kg: 'HET', capacity_t_day: 'kapasitas', service_every_days: 'jadwal servis' },
};

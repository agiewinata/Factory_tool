// Every word on screen in Indonesian. This file has the pages, today, money and stock; the rest is in the files next to it:
// recording and forms (id-record), alerts, approvals, cash and changes (id-watch), signing in and settings (id-account), permits and tax (id-legal).
import type { PageName } from '../pages';
import type { ExpenseKind, Item } from '../types';
import { account } from './id-account.ts';
import { legal } from './id-legal.ts';
import { record } from './id-record.ts';
import { watch } from './id-watch.ts';

export const id = {
  // The name of every page, and the line below it (the pages are in lib/pages.ts).
  pages: {
    home: ['Beranda', ''], menu: ['Lainnya', ''], mill: ['Pabrik', ''],
    profit: ['Untung', ''], alerts: ['Peringatan', ''],
    history: ['Catatan', 'Cari pembelian, hasil giling, dan penjualan'], stock: ['Stok gudang', 'Isi gudang dan hitung ulang'], changes: ['Siapa mengubah', 'Yang dihapus, dilunasi, atau diubah 30 hari terakhir'],
    payments: ['Bayar & tagih', 'Yang belum dibayar ke petani dan oleh pembeli'], expenses: ['Pengeluaran', 'Solar, listrik, upah, dan biaya lain'],
    cash: ['Uang kas', 'Cocokkan uang tunai dengan catatan'], advances: ['Kasbon petani', 'Uang yang dipinjam petani'],
    margin: ['Hitung harga beli', 'Berapa paling mahal membeli gabah tanpa rugi'], approvals: ['Persetujuan', 'Uang keluar yang menunggu izin pemilik'],
    farmers: ['Petani', 'Utang, kasbon, dan gabah tiap petani'], farmer: ['Data petani', ''], buyers: ['Pembeli', 'Tagihan dan pembelian tiap pembeli'], buyer: ['Data pembeli', ''],
    orders: ['Pesanan', 'Pesanan pembeli yang harus dikirim'],
    permits: ['Izin usaha', 'Izin dan tanggal habisnya'], tax: ['Pajak', 'Pajak bulan ini dan cara hitungnya'],
    settings: ['Pengaturan', 'Bahasa, ukuran huruf, tim, dan pabrik'],
    mills: ['Data pabrik', 'Nama, kapasitas, biaya giling, harga, dan lokasi'], rules: ['Aturan pemilik', 'Batas uang keluar dan wajib foto timbangan'],
    team: ['Tim', 'Siapa yang boleh memakai aplikasi ini'], backup: ['Cadangan data', 'Unduh semua catatan dalam satu file Excel'],
    people: ['Data pribadi', 'Hapus nomor HP dan desa jika orangnya meminta'], 'two-step': ['Login 2 langkah', 'Kode dari HP Anda, selain kata sandi'],
  } satisfies Record<PageName, [string, string]>,
  booksG: 'Catatan & stok', moneyG: 'Uang', peopleG: 'Petani & pembeli',
  mills: 'Pabrik', millL: 'Pabrik', allMills: 'Semua pabrik', add: 'Catat', today: 'Hari ini', todayW: 'hari ini',
  save: 'Simpan', setSaved: 'Disimpan.', close: 'Tutup', cancel: 'Batal', back: 'Kembali', undo: 'Batalkan', undone: 'Dikembalikan.', optional: 'boleh kosong', loading: 'Memuat…',
  needed: 'Isi dulu.', emailBad: 'Alamat email belum lengkap, contohnya nama@gmail.com.', numberBad: 'Isi dengan angka.', codeBad: 'Isi 6 angka.',
  atLeast: (x: string) => `Paling sedikit ${x}.`, atMost: (x: string) => `Paling banyak ${x}.`,
  items: { paddy: 'Gabah', rice: 'Beras', broken: 'Menir', bran: 'Dedak', husk: 'Sekam' } satisfies Record<Item, string>,
  farmer: 'Petani', buyer: 'Pembeli', yield: 'Rendemen', total: 'Total', note: 'Catatan tambahan', dateL: 'Tanggal',
  showMore: (k: number) => `Tampilkan ${k} lagi`, seeAll: (k: number) => `Lihat semua (${k})`,

  // today
  run: 'sudah giling', alert: 'perlu dicek', pause: 'belum giling',
  profitToday: 'Perkiraan untung hari ini', profitWhy: (kg: string) => `Dari ${kg} beras yang digiling hari ini, dengan harga rata-rata 30 hari.`, riceToday: 'Beras hari ini', paddyToday: 'Gabah masuk hari ini', noMillYet: 'Belum ada giling', noData: 'Belum cukup data',
  todayFlow: (paddy: string, rice: string) => `Gabah masuk ${paddy}, beras keluar ${rice}`,
  owedT: 'Belum dibayar', toFarmers: 'Ke petani', fromBuyers: 'Dari pembeli', nRec: (k: number) => `${k} nota`,
  todayRecords: 'Catatan hari ini', allRecords: 'Semua catatan', tlNone: 'Belum ada catatan hari ini.',
  gateT: 'Truk antre', gateN: (k: number) => `${k} truk antre`, gateNone: 'Tidak ada truk yang menunggu.', weighBtn: 'Timbang', truckLeft: 'Truk sudah pergi', truckLeftQ: (plate: string) => `${plate} sudah pergi?`, truckLeftYes: 'Ya, sudah pergi', truckGone: 'Truk keluar dari antrean.',
  weather: 'Cuaca jemur', wxNoLoc: 'Isi lokasi pabrik supaya cuaca untuk menjemur gabah muncul di sini.', wxSetLoc: 'Isi lokasi', wxErr: 'Cuaca tidak bisa dimuat sekarang.',
  wxDryUntil: (h: string) => `Jemur sampai jam ${h}.00`, wxWetNow: 'Hujan mungkin turun, pakai pengering', wxAllDry: 'Kering 12 jam ke depan',
  wxMore: 'lihat kemungkinan hujan tiap jam', wxSource: 'Kemungkinan hujan tiap jam, dari Open-Meteo.',
  reportBtn: 'Kirim laporan hari ini',
  firstT: 'Tiga hal pertama',
  firstStock: ['Isi stok yang ada sekarang', 'Supaya stok gabah dan beras di aplikasi sama dengan isi gudang.', 'Isi stok'] as [string, string, string],
  firstBuy: ['Catat pembelian gabah pertama', 'Pilih petani, ketik berat, kadar air, dan harga.', 'Beli gabah'] as [string, string, string],
  firstTeam: ['Ajak orang kantor dan gerbang', 'Mereka mencatat dari HP masing-masing.', 'Tambah orang'] as [string, string, string],

  // profit
  periodL: 'Waktu', periods: { today: 'Hari ini', week: '7 hari', month: 'Bulan ini', lastMonth: 'Bulan lalu', 90: '90 hari' },
  profitW: 'Untung', lossW: 'Rugi', profitFrom: (kg: string, per: string) => `dari ${kg} beras, ${per} per kg`,
  riceWorth: 'Nilai beras yang digiling', bypL: 'Hasil samping', paddyCost: 'Harga gabahnya', procL: 'Biaya giling',
  profitHow: 'Untung dihitung dari beras yang digiling, dengan harga jual, harga gabah, dan rendemen rata-rata 30 hari. Ini belum tentu sama dengan uang yang masuk.',
  unknownKg: (kg: string) => `${kg} beras belum ikut dihitung, karena harga beli atau harga jualnya belum ada.`,
  perMill: 'Tiap pabrik', costKg: (x: string) => `modal ${x}/kg`, monthBefore: 'Bulan sebelumnya', monthAfter: 'Bulan berikutnya', calHint: 'Untung tiap hari, dalam juta rupiah. Merah berarti rugi.',
  costReal: (x: string) => `Biaya giling ${x} per kg beras, dari pengeluaran yang dicatat 30 hari terakhir.`,
  costUsed: (x: string) => `Biaya giling yang dipakai di waktu ini rata-rata ${x} per kg beras.`,
  costTyped: (x: string) => `Biaya giling ${x} per kg beras, dari Pengaturan.`, costSoon: (days: number) => `Kalau pengeluaran sudah dicatat 28 hari, biaya yang sebenarnya dipakai (sekarang ${days} hari).`,

  // one mill
  capOf: (t: string) => `kapasitas ${t} ton beras per hari`, ofCap: (t: string) => `dari ${t} ton`,
  paddyInL: 'Gabah masuk', riceOutL: 'Beras keluar', yieldTodayL: 'Rendemen hari ini', yield30: (x: string) => `rata-rata 30 hari ${x}`, shippedL: 'Beras dikirim',
  moneyKg: 'Untung tiap kg beras', moneyKgNone: 'Muncul setelah ada pembelian gabah, hasil giling, dan penjualan beras.',
  sellL: 'Harga jual', paddyL: 'Gabah untuk 1 kg beras', paddyLS: (price: string, y: string) => `gabah ${price}/kg, rendemen ${y}`,
  stock: 'Stok di gudang', buysToday: 'Gabah dibeli hari ini', buysNone: 'Belum ada pembelian hari ini.',
  quality: 'Mutu beras', qHead: 'Beras kepala', qBroken: 'Butir patah', qTarget: 'sebaiknya di atas 80%', qLimit: 'sebaiknya di bawah 20%', qFrom: (x: string) => `Dari hasil giling ${x}.`,
  machines: 'Mesin', machLast: (d: number) => (d === 0 ? 'servis hari ini' : `servis ${d} hari lalu`), machEvery: (d: number) => `tiap ${d} hari`, machDue: 'Waktunya servis', machSoon: 'Segera servis', machOk: 'Baik',
  serviced: 'Sudah diservis', servicedOk: 'Dicatat: diservis hari ini.',

  // what to pay for paddy
  maxPrice: 'Harga gabah paling mahal', maxPriceS: 'per kg. Di atas ini Anda rugi.', maxPriceEg: 'Dengan angka di bawah, paling mahal', maxPriceEgS: 'per kg. Ini contoh, belum angka pabrik Anda.', withPrice: (x: string) => `Kalau beli ${x}/kg`, profitPerKg: 'untung per kg beras', lossPerKg: 'rugi per kg beras',
  monthFull: 'Sebulan giling penuh', changeNumbers: 'Coba angka lain',
  advice: {
    buy: (x: string) => `Aman membeli, selama harganya di bawah ${x}.`, even: (x: string) => `Pas-pasan. Usahakan membeli di bawah ${x}.`, wait: (x: string) => `Lebih baik tunggu harga turun ke ${x}, atau naikkan harga jual.`,
  },
  calcExample: 'Pabrik ini belum punya cukup catatan, jadi semua angka di sini hanya contoh. Ganti dulu dengan angka Anda sendiri.',
  sliderT: { paddy: 'Harga gabah per kg', yield: 'Rendemen', sell: 'Harga jual beras per kg', proc: 'Biaya giling per kg beras', byp: 'Hasil samping per kg beras' },
  sliderS: (hpp: string, het: string) => ({ paddy: `Harga pemerintah (HPP) ${hpp}`, yield: 'Kg beras dari 100 kg gabah', sell: `Batas harga eceran (HET) ${het}`, proc: 'Listrik, solar, upah, karung', byp: 'Dari dedak, sekam, dan menir' }),
  price30: 'Harga gabah 30 hari', priceLast: (x: string, d: string) => `Terakhir ${x} per kg, ${d}.`, price30Note: (hpp: string) => `Rata-rata yang Anda bayar tiap hari. HPP adalah harga pemerintah, ${hpp}.`, impas: 'batas rugi',

  // stock
  countStock: 'Hitung stok', stockHow: 'Stok naik saat gabah dibeli dan beras digiling, dan turun saat dijual. Hitung isi gudang sesekali supaya tetap cocok.',
  paddyDay: 'Kurang dari satu hari giling penuh.', paddyLasts: (days: string) => `Cukup untuk sekitar ${days} hari giling penuh.`, riceValue: (x: string) => `Nilainya sekitar ${x} dengan harga jual sekarang.`,
  stockCounts: 'Hitungan sebelumnya', stockCountsNone: 'Belum pernah dihitung ulang.', stockCountS: 'Timbang atau hitung isi gudang, lalu ketik yang benar-benar ada.', stockThere: 'Yang ada sekarang (kg)',
  stockKnown: (kg: string) => `Menurut catatan ${kg}`, stockMinus: 'Menurut catatan kurang dari nol, jadi hitungan ini penting', stockDiff: (kg: string) => `Selisih dengan catatan ${kg}`, stockSame: 'Cocok dengan catatan. Tidak ada yang diubah.', stockSaved: 'Stok disamakan dengan hitungan Anda.',

  // expenses, advances, orders, payments, people
  exp30L: '30 hari terakhir', perRice: (x: string) => `${x} per kg beras`, expList: 'Yang dicatat', expNone: 'Belum ada pengeluaran.', expKind: 'Untuk apa', amountRp: 'Jumlah (Rp)', amountL: 'Jumlah',
  expKinds: { diesel: 'Solar', electricity: 'Listrik', wages: 'Upah', repair: 'Perbaikan', transport: 'Angkut', other: 'Lainnya' } satisfies Record<ExpenseKind, string>,
  advTotal: 'Sisa kasbon semua petani', advN: (k: number) => `${k} petani`, advLast: (d: string) => `terakhir pinjam ${d}`, advNone: 'Tidak ada petani yang masih punya kasbon.', advHist: 'Dipinjam dan dibayar',
  advHow: 'Kasbon dipotong dari pembelian gabah berikutnya. Jumlah potongannya bisa diubah saat menimbang.', advKept: 'Dipotong dari gabah',
  advRepaid: 'bayar kasbon', advGiven: 'kasbon', advRepaidL: 'Dibayar kembali', advGivenL: 'Dipinjam', advLeftL: 'Sisa kasbon', advTake: 'Potong kasbon', toPay: 'Untuk petani', kasbonOf: (x: string) => `kasbon ${x}`,
  toDeliver: 'Belum dikirim', ordersN: (k: number, late: number) => `${k} pesanan${late ? `, ${late} terlambat` : ''}`, ordNone: 'Tidak ada pesanan yang harus dikirim.', ordDone: 'Sudah selesai', ordIsDone: 'selesai', noDue: 'tanpa tanggal',
  dueL: (d: string, k: number) => `${d}, ${k < 0 ? `terlambat ${-k} hari` : k === 0 ? 'hari ini' : k === 1 ? 'besok' : `${k} hari lagi`}`,
  stillOpen: 'Belum dibayar', allPaid: 'Semua sudah lunas.', oldest: (k: number) => (k === 0 ? 'hari ini' : `paling lama ${k} hari`),
  paidL: 'Lunas', paidTransfer: 'Lunas, transfer', unpaidL: 'Belum dibayar', leftOf: (x: string) => `Sisa ${x}`, byTransfer: 'transfer', hows: { cash: 'Tunai', transfer: 'Transfer' },
  toFarmerL: 'Belum dibayar ke petani ini', fromBuyerL: 'Belum dibayar pembeli ini', nothingOpen: 'Tidak ada', hisYield: 'Rendemen gabahnya', usualHere: (x: string) => `biasanya di pabrik ini ${x}`, yieldOf: (x: string) => `rendemen ${x}`,
  hisPaddy: 'Gabah yang dibeli', hisBuys: 'Yang dibeli', farmersNone: 'Belum ada petani. Petani tercatat sendiri saat Anda membeli gabahnya.', buyersNone: 'Belum ada pembeli. Pembeli tercatat sendiri saat Anda mencatat penjualan.',
  noPage: 'Halaman tidak ada', noPageS: 'Alamatnya mungkin salah ketik, atau halamannya sudah dipindah.', personGone: 'Orang ini tidak ditemukan.', phoneAdd: 'Tambah nomor HP', phoneEdit: 'Ubah nomor HP', repayBtn: 'Terima bayar kasbon',

  // history
  monthL: 'Bulan yang lebih lama', monthNone: 'Pilih bulan',
  histKinds: { buys: 'Pembelian', runs: 'Giling', sales: 'Penjualan' }, findRecord: 'Cari nama atau angka', findNone: (x: string) => `Tidak ada yang cocok dengan “${x}”.`, hNone: 'Tidak ada catatan di waktu ini.', recordsL: 'Jumlah catatan', download: 'Unduh Excel',
  xBuys: ['Tanggal', 'Jam', 'Pabrik', 'Petani', 'Berat kotor (kg)', 'Potongan (kg)', 'Berat bersih (kg)', 'Kadar air (%)', 'Harga (Rp/kg)', 'Total (Rp)', 'Status', 'Cara bayar', 'Sudah dibayar (Rp)', 'No'],
  xRuns: ['Tanggal', 'Jam', 'Pabrik', 'Petani', 'Gabah (kg)', 'Beras (kg)', 'Rendemen (%)', 'Menir (kg)', 'Dedak (kg)', 'Sekam (kg)', 'Beras kepala (%)', 'No'],
  xSales: ['Tanggal', 'Jam', 'Pabrik', 'Pembeli', 'Barang', 'Berat (kg)', 'Harga (Rp/kg)', 'Total (Rp)', 'Status', 'Cara bayar', 'Sudah dibayar (Rp)', 'No'],

  // signal and errors
  pending: 'belum terkirim', pendingS: 'Catatan ini masih di HP ini. Setelah terkirim, bisa diperbaiki atau dihapus.', pendingN: (k: number) => `${k} catatan belum terkirim. Dikirim sendiri saat ada sinyal.`, sendNow: 'Kirim sekarang',
  offline: 'Tidak ada sinyal. Anda tetap bisa mencatat.', noPermission: 'Anda tidak punya izin untuk ini.', needSignal: 'Perlu sinyal untuk ini. Coba lagi nanti.', refusedN: (k: number) => `${k} catatan ditolak.`,
  dupErr: 'Sudah ada. Tidak perlu ditambah lagi.', badValue: 'Ada angka atau isian yang tidak sesuai.', linkErr: 'Data yang dipakai sudah tidak ada. Muat ulang lalu coba lagi.', mustPos: 'Harus lebih dari 0.', noFuture: 'Tanggal tidak boleh di masa depan.', nameNeeded: 'Isi nama dulu.', tooBig: 'Angkanya terlalu besar.',
  previewNote: 'Ini contoh. Yang Anda catat hanya tersimpan di sini.',
  ...record,
  ...watch,
  ...account,
  ...legal,
};

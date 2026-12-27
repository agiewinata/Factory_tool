// Indonesian words for recording: the steps, a record that was opened, paying, and the forms.
import type { Fmt } from '../i18n';
import type { FlowKind, FormName, OpenTable } from '../store';

type Kinds = Record<FlowKind | 'expense' | 'advance' | 'order' | 'cash' | 'stock', [string, string]>;

export const record = {
  addT: 'Catat apa?', addMore: 'Yang lain: pengeluaran, kasbon, kas, stok',
  addKinds: {
    truck: ['Truk masuk', 'Truk yang antre di gerbang'], buy: ['Beli gabah', 'Timbang gabah dari petani'], mill: ['Hasil giling', 'Beras yang keluar dari gabah'], sell: ['Jual', 'Kiriman ke pembeli'],
    expense: ['Catat pengeluaran', ''], advance: ['Beri kasbon', ''], order: ['Catat pesanan', ''], cash: ['Hitung kas', ''], stock: ['Hitung stok', ''],
  } satisfies Kinds as Kinds,
  stepOf: (k: number, n: number) => `langkah ${k} dari ${n}`, next: 'Lanjut', which: 'Pabrik mana?', who: 'Petani siapa?', whoMaybe: 'Petani siapa? (boleh kosong)', toWho: 'Pembeli siapa?', whatItem: 'Jual apa?',
  fromTruck: 'Truk yang antre', plate: 'Nomor polisi', typeName: 'Cari atau ketik nama', newName: (x: string) => `“${x}”`, newPerson: 'Orang baru, akan ditambahkan', mixed: 'Campuran atau tidak tahu', phoneL: 'Nomor HP', phoneHint: 'Untuk kirim nota lewat WhatsApp. Minta izin orangnya dulu.', villageL: 'Desa',
  weight: 'Berapa beratnya?', moistQ: 'Berapa kadar airnya?', paddyKgQ: 'Berapa gabah yang digiling?', riceKgQ: 'Berapa beras yang keluar?', priceQ: 'Berapa harga per kg?',
  priceOld: 'Harga terakhir. Ketik kalau harganya lain.', usually: 'biasanya', inStock: (kg: string) => `Ada ${kg} di gudang`, eraseKey: 'Hapus satu angka',
  check: 'Cek dulu, sudah benar?', changeIt: 'Ubah', saved: 'Tersimpan', saveAnyway: 'Sudah benar, simpan',
  weightL: 'Berat', grossL: 'Berat kotor', deductionL: 'Potongan', netL: 'Berat bersih', moistL: 'Kadar air', priceL: 'Harga per kg', paddyKg: 'Gabah digiling', riceKg: 'Beras keluar', itemL: 'Barang', estP: 'Perkiraan untung', usualYield: 'Biasanya di pabrik ini',
  deduction: 'Potongan (kg)', broken: 'Menir (kg)', bran: 'Dedak (kg)', husk: 'Sekam (kg)', headRice: 'Beras kepala (%)', addByproducts: 'Isi menir, dedak, dan sekam',
  advTakeL: 'Potong kasbon (Rp)', advLeftOf: (x: string) => `Sisa kasbonnya ${x}.`, forOrder: 'Untuk pesanan', noOrder: 'Bukan untuk pesanan', stillKg: (kg: string) => `${kg} kg lagi`,
  paidNowBuyQ: 'Sudah dibayar ke petani?', paidNowSellQ: 'Sudah dibayar pembeli?', notYet: 'Belum',
  photoBtn: 'Foto timbangan', photoTake: 'Foto timbangan', photoTakeMust: 'Foto timbangan dulu (wajib)', photoAgain: 'Ganti foto', photoSee: 'Lihat foto timbangan',
  photoNeed: 'Pabrik ini wajib foto timbangan. Ambil fotonya dulu.', photoNotYet: 'Foto timbangan belum terkirim. Coba lagi saat ada sinyal.', photoErr: 'Foto tidak bisa dibuka. Coba lagi.', photoBy: (w: string) => `Ditimbang dan difoto oleh ${w}.`,

  // what is wrong, or looks wrong
  stockLow: 'Stok di gudang tidak cukup. Cek beratnya, atau hitung stok dulu.', riceMore: 'Beras tidak boleh lebih dari gabah.', plateNeeded: 'Isi nomor polisi dulu.', moistBad: 'Kadar air harus antara 0 dan 40%.',
  deductionBad: 'Potongan harus kurang dari berat.', outMoreThanIn: 'Beras, menir, dedak, dan sekam tidak boleh lebih dari gabah.', headBad: 'Beras kepala antara 0 dan 100%.',
  oddTwice: (kg: string) => `Petani ini sudah dicatat hari ini dengan berat yang sama, ${kg} kg. Mungkin tercatat dua kali?`, oddWeight: (kg: string) => `${kg} kg sekali timbang itu banyak sekali. Kelebihan satu angka?`,
  oddMoist: (x: string) => `Kadar air ${x}% tidak biasa.`, oddPrice: (x: string, usual: string) => `${x} per kg jauh dari biasanya, ${usual}.`, oddYield: (x: string) => `Rendemen ${x} hampir tidak mungkin. Cek berat gabah dan berasnya.`,

  // after saving
  savedMsg: {
    truck: (x: { plate: string; mill: string }) => `Truk ${x.plate} menunggu di ${x.mill}.`,
    buy: (x: { kg: number; who: string; mill: string }, f: Fmt) => `${f.kg(x.kg)} gabah dari ${x.who} masuk ke ${x.mill}.`,
    mill: (x: { kg: number; y: number; mill: string }, f: Fmt) => `${f.kg(x.kg)} beras di ${x.mill}, rendemen ${f.pct(x.y)}.`,
    sell: (x: { kg: number; who: string; mill: string }, f: Fmt) => `${f.kg(x.kg)} untuk ${x.who}, dari ${x.mill}.`,
  },
  unpaidNow: 'Belum dibayar. Ada di Bayar & tagih.', unpaidBoss: 'Pemilik atau manajer yang membayar petaninya.', weighNow: 'Timbang sekarang', doneBtn: 'Selesai',
  again: { truck: 'Truk berikutnya', buy: 'Beli lagi', mill: 'Catat lagi', sell: 'Jual lagi' } satisfies Record<FlowKind, string>,
  sendWa: 'Kirim nota WhatsApp', printR: 'Cetak nota', printed: 'Nota dikirim ke printer.', printNoWrite: 'Printer ini tidak bisa menerima nota. Coba printer thermal Bluetooth lain.', printFail: 'Tidak bisa mencetak. Pastikan printer menyala dan Bluetooth aktif, lalu coba lagi.',

  // a record that was opened
  recordT: { paddy_purchases: 'Pembelian gabah', milling_runs: 'Hasil giling', sales: 'Penjualan', expenses: 'Pengeluaran', advances: 'Kasbon', orders: 'Pesanan', cash_counts: 'Hitungan kas', stock_adjustments: 'Hitungan stok' } satisfies Record<OpenTable, string>,
  evTruck: 'truk tiba', fromPaddy: (kg: string) => `dari ${kg} kg gabah`, statusL: 'Status', howL: 'Dibayar dengan', writtenL: 'Dicatat', orderedL: 'Dipesan', deliveredL: 'Sudah dikirim', leftKgL: 'Belum dikirim', dueShort: 'Kirim paling lambat', changedByL: 'Diubah',
  fixBtn: 'Perbaiki', fixT: 'Perbaiki', wrongAsk: 'Ada yang salah? Minta pemilik atau manajer memperbaikinya.',
  hide: 'Hapus', hideQ: (x: string) => `Hapus ${x}?`, hideS: 'Stok dan untung dihitung ulang. Catatan yang dihapus tidak bisa dikembalikan.', hideTruckS: 'Truknya hilang dari antrean.', hideCashS: 'Catatan yang dihapus tidak bisa dikembalikan.', hideOrderS: 'Penjualan yang sudah dicatat tetap ada.', hidden: 'Catatan dihapus.',
  deliverBtn: 'Catat pengiriman', closeOrder: 'Pesanan selesai', closeQ: 'Pesanan ini selesai?', closeS: (kg: string) => `Sisa ${kg} tidak akan dikirim lagi.`, closed: 'Pesanan selesai.', cancelOrder: 'Batalkan pesanan',
  dropQ: 'Buang catatan ini?', dropS: 'Yang sudah Anda ketik akan hilang.', dropYes: 'Buang', dropNo: 'Lanjut mengisi',

  // paying
  payFarmer: 'Bayar petani', getPaid: 'Terima pembayaran', receiptsL: 'Untuk', oldestFirst: 'yang paling lama dilunasi dulu', payHowMuch: 'Dibayar berapa? (Rp)', getHowMuch: 'Diterima berapa? (Rp)', payHowQ: 'Dibayar dengan apa?', getHowQ: 'Diterima lewat apa?', advHowQ: 'Diberikan lewat apa?',
  restStays: (x: string) => `Sisanya ${x} tetap tercatat belum dibayar.`, payTooMuch: (x: string) => `Paling banyak ${x}.`, paidOk: 'Lunas.', paidPartOk: (x: string) => `Dicatat. Sisanya ${x}.`,
  paidPart: 'Sudah dibayar', hidePart: 'Hapus pembayaran', hidePartQ: (x: string) => `Hapus pembayaran ${x}?`, hidePartS: 'Notanya jadi belum dibayar sebesar itu lagi.', unpayBtn: 'Ternyata belum dibayar', unpaidOk: 'Dicatat belum dibayar.', payNeedsOk: 'Di atas batas. Pemilik harus menyetujui dulu.',

  // forms
  formT: {
    expense: 'Catat pengeluaran', advance: 'Beri kasbon', repay: 'Terima bayar kasbon', cash: 'Hitung kas', stock: 'Hitung stok', order: 'Catat pesanan', farmer: 'Data petani', buyer: 'Data pembeli',
    member: 'Anggota tim', invite: 'Tambah orang', company: 'Nama perusahaan', newmill: 'Tambah pabrik',
  } satisfies Record<FormName, string>,
  anyMill: 'Tidak ada pabrik tertentu', advHint: 'Dipotong sendiri dari pembelian gabah petani ini berikutnya.', repayQ: 'Dibayar berapa? (Rp)', repayBad: 'Lebih banyak dari sisa kasbonnya.', repaid: 'Pembayaran kasbon dicatat.',
  kgOrdered: 'Berapa kg?', dueOn: 'Kirim paling lambat',
};

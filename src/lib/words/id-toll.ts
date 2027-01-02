// Indonesian words for jasa giling (milling somebody else's paddy) and the quality sheet of a batch.
import type { LotState, Measure } from '../model';
import type { OwnerKind, TollTerms } from '../types';

export const toll = {
  tollOpen: 'Gabah titipan', tollOpenN: (k: number) => `${k} titipan berjalan`, tollBack: 'Beras harus dikembalikan', tollFeeLeft: (x: string) => `ongkos belum dibayar ${x}`,
  tollRunning: 'Berjalan', tollNone: 'Tidak ada titipan yang berjalan.', tollDone: 'Sudah selesai', tollApart: 'Gabah dan beras titipan tidak masuk ke stok dan untung pabrik. Yang dihitung sebagai pendapatan hanya ongkos gilingnya.',
  tollAdd: 'Terima gabah titipan', tollOwner: 'Pemilik gabah', tollOwners: 'Pemilik gabah', ownerKind: 'Jenis pemilik', tollSave: 'Simpan titipan', sacksL: 'Jumlah karung', docL: 'No. surat jalan atau SPK', moistL: 'Kadar air (%)',
  ownerKinds: { farmer: 'Petani', trader: 'Pedagang', bulog: 'Bulog', other: 'Lainnya' } satisfies Record<OwnerKind, string>,
  lotStates: { terms: 'Atur ongkos dulu', mill: 'Belum digiling', hand: 'Serahkan berasnya', pay: 'Ongkos belum dibayar', done: 'Selesai' } satisfies Record<LotState, string>,
  lotIn: 'Gabah masuk', lotDried: 'Air hilang di pengering', lotMilled: 'Sudah digiling', lotRice: 'Beras keluar', lotLeft: 'Gabah belum digiling', lotDue: 'Beras untuk pemilik', lotHanded: 'Sudah diserahkan', lotHere: 'Masih harus diserahkan', lotFee: 'Ongkos giling', lotPaid: 'Sudah dibayar', lotOpen: 'Ongkos belum dibayar', lotKept: 'Beras untuk pabrik',
  lotHistory: 'Catatan titipan ini', lotReceived: 'Gabah diterima', lotHandedTo: (who: string) => `diambil ${who}`, lotPaidHow: 'Ongkos dibayar', lotClose: 'Tutup titipan ini', lotCloseQ: 'Tutup titipan ini? Sisa yang belum diserahkan atau dibayar tidak akan dihitung lagi.', lotClosed: 'Titipan ditutup.', lotGone: 'Titipan ini tidak ada lagi.',
  doL: 'Catat', doMill: 'Hasil giling', doHand: 'Serah terima', doPay: 'Bayar ongkos', paddyMilled: 'Gabah digiling (kg)', riceOut: 'Beras keluar (kg)', handWhat: 'Yang diserahkan', handTo: 'Diambil oleh', handSave: 'Simpan serah terima', paySave: 'Simpan pembayaran',
  terms: 'Kesepakatan', termsNone: 'Belum ada kesepakatan', termsSet: 'Atur kesepakatan', termsNew: 'Ubah kesepakatan', termsHint: 'Berlaku untuk titipan berikutnya. Titipan yang sudah masuk tetap memakai kesepakatan lama.', termsFirst: 'Berlaku untuk titipan ini dan yang berikutnya.',
  feeHow: 'Ongkos dihitung dari', feeHows: { paddy: 'Rupiah per kg gabah', rice: 'Rupiah per kg beras', share: 'Bagi hasil beras' } satisfies Record<TollTerms['fee_how'], string>,
  feeRp: 'Ongkos (Rp per kg)', feePct: 'Bagian pabrik (% dari beras)', ricePct: 'Beras yang dijanjikan (kg dari 100 kg gabah)', ricePctHint: 'Kosongkan kalau yang dikembalikan beras yang benar-benar keluar.',
  extrasL: 'Dedak, menir, dan sekam untuk', extras: { mill: 'Pabrik', owner: 'Pemilik gabah' } satisfies Record<TollTerms['extras'], string>,
  termsLine: (x: { fee: string; how: TollTerms['fee_how']; rice: string | null; extras: TollTerms['extras'] }): string =>
    [{ paddy: `${x.fee} per kg gabah`, rice: `${x.fee} per kg beras`, share: `bagi hasil ${x.fee} beras untuk pabrik` }[x.how], x.rice && `beras kembali ${x.rice}`, `dedak untuk ${x.extras === 'mill' ? 'pabrik' : 'pemilik'}`].filter(Boolean).join(', '),
  tollTooMuch: 'Lebih banyak dari yang masih ada di titipan ini.', tollPaidMuch: 'Lebih besar dari sisa ongkos.', tollNoTerms: 'Kesepakatan ongkos belum diatur. Minta pemilik atau manajer mengaturnya dulu.', takenNeeded: 'Isi nama yang mengambil.',
  sendIn: 'Kirim tanda terima', sendOut: 'Kirim bukti serah terima', moreOf: 'Lihat semua titipannya', ownerLots: 'Titipannya', ownerSame: 'Pemilik dengan nama itu sudah ada.', ownerBack: 'Beras sudah dikembalikan',
  // the quality of a batch
  qMeasured: 'Sudah diukur', qMeasuredS: (a: number, b: number) => `${a} dari ${b} hasil giling`, qPremium: 'Masuk batas premium', qPremiumS: 'dari yang diukur', qTodo: 'Belum diukur', qTodoNone: 'Semua hasil giling sudah diukur.', qSheets: 'Lembar mutu', qSheetsNone: 'Belum ada lembar mutu.', qMeasure: 'Ukur',
  qMeasureT: 'Ukur mutu', qBatch: 'Hasil giling', qToll: 'titipan', qRice: (x: string) => `${x} beras`,
  measures: { water_pct: 'Kadar air (%)', broken_pct: 'Butir patah (%)', menir_pct: 'Butir menir (%)', polish_pct: 'Derajat sosoh (%)', other_pct: 'Butir lain: kuning, rusak, kapur, merah (%)', paddy_grains: 'Butir gabah (per 100 g)', dirt_pct: 'Benda lain (%)' } satisfies Record<Measure, string>,
  qMore: 'Ukuran lain (boleh dikosongkan)', qSave: 'Simpan lembar mutu', qNo: 'Nomor', qValue: 'Hasil ukur', qAtMost: (x: string) => `maks. ${x}`, qAtLeast: (x: string) => `min. ${x}`, qNotMeasured: 'belum diukur',
  grades: { premium: 'Masuk batas premium', medium: 'Masuk batas medium', none: 'Di luar batas medium' }, gradesShort: { premium: 'Premium', medium: 'Medium', none: 'Di luar batas' },
  qHow: 'Diukur sendiri oleh pabrik dan dibandingkan dengan batas mutu di Peraturan Badan Pangan Nasional No. 2 Tahun 2023. Lembar ini bukan sertifikat.', qPartly: 'Hanya ukuran yang diisi yang dibandingkan.', qTooMuch: 'Yang menahan kelasnya',
  qPrint: 'Cetak lembar', qSend: 'Kirim ke pembeli', qPhoto: 'Foto beras', qPhotoTake: 'Ambil foto beras', qSold: (kg: string, k: number) => `${kg} terjual ke ${k} pembeli`, qGone: 'Lembar ini tidak ada lagi.', qSheetFor: 'Lembar mutu (boleh kosong)', qNoSheet: 'Tanpa lembar mutu', qTitle: 'Lembar mutu beras', qMade: 'Digiling', qChecked: 'Diukur oleh',
};

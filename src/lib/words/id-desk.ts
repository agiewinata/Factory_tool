// Indonesian words for all mills together, farmers, warnings and reports that people write, and documents.
import type { Topic } from '../types';

export const desk = {
  openMillL: 'Pabrik yang dibuka', perDay: (t: string) => `${t} t / hari`, markedDone: 'Ditandai selesai.', andMore: (k: number) => `dan ${k} lainnya.`,
  farmersT: 'Semua petani', farmersL: 'Petani', farmersSold: (k: number) => `${k} pernah menjual ke sini`, farmersKg: 'Gabah dari petani', farmersNone: 'Belum ada petani. Tambahkan di bawah, atau ketik namanya saat membeli gabah.',
  farmerFind: 'Cari nama, desa, atau nomor HP', farmerNoMatch: 'Tidak ada petani yang cocok.', farmerAdd: 'Tambah petani', farmerEdit: 'Ubah data petani', farmerName: 'Nama petani', farmerVillage: 'Desa (boleh kosong)', farmerSame: 'Sudah ada petani dengan nama itu.',
  farmerNew: 'belum pernah menjual', loadsN: (k: number) => `${k} kali jual`, farmerToPay: 'Belum dibayar', farmerSold: 'Gabah yang dijual ke sini', farmerWorth: 'Nilai gabahnya', farmerBuys: 'Pembelian terakhir', farmerNoBuys: 'Belum ada pembelian dalam 90 hari terakhir.',
  farmerNoDetails: 'Desa dan nomor HP belum diisi.', farmerWrite: 'Tulis di WhatsApp',
  topics: { machine: 'Mesin', stock: 'Stok', farmer: 'Petani', people: 'Karyawan', other: 'Lainnya' } satisfies Record<Topic, string>,
  urgentL: 'Mendesak', urgentW: 'mendesak', wordsNeeded: 'Tulis dulu isinya.', noticesDone: 'Sudah selesai', doneBy: (who: string, when: string) => `selesai${who ? ` oleh ${who}` : ''}, ${when}`,
  warnNew: 'Tulis peringatan', warnWhat: 'Apa yang perlu diperhatikan?', warnDue: 'Paling lambat (boleh kosong)', warnHint: 'Semua orang di pabrik ini melihatnya, sampai ada yang menandai selesai.', warnSave: 'Pasang peringatan', warningSaved: 'Peringatan dipasang.',
  reportNew: 'Lapor ke pemilik', reportTopic: 'Tentang apa', reportWhat: 'Apa yang terjadi?', reportHint: 'Hanya pemilik dan Anda yang bisa membacanya.', reportSend: 'Kirim laporan', reportSent: 'Laporan dikirim ke pemilik.',
  reportsOpen: 'Belum selesai', reportsNone: 'Tidak ada laporan yang menunggu.', reportsOwner: 'Yang dilaporkan karyawan. Mereka melihat balasan Anda.',
  answer: 'Balas', answerAgain: 'Ubah balasan', answerSend: 'Kirim balasan', answerOf: 'Balasan pemilik', photoL: 'Foto (boleh kosong)',
  document: 'Dokumen', docAdd: 'Lampirkan dokumen', docSending: 'Mengirim…', docSaved: 'Dokumen disimpan.', fileKind: 'Pilih file PDF atau foto.', fileBig: 'File terlalu besar. Paling besar 4 MB.',
};

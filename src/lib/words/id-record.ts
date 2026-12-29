// Indonesian words for cash or transfer, counting stock, a price that looks wrong, and putting a saved record right.
import type { How } from '../types';

export const record = {
  howL: 'Tunai atau transfer', hows: { cash: 'Tunai', transfer: 'Transfer' } satisfies Record<How, string>, payHow: 'Dibayar dengan apa?',
  paidCash: 'Lunas, tunai', paidTransfer: 'Lunas, transfer',
  stockThere: 'Yang ada sekarang (kg)',
  stockKnown: (kg: string) => `Menurut catatan: ${kg}`, stockDiff: (kg: string) => `Selisih dengan catatan: ${kg}`,
  stockSame: 'Cocok dengan catatan. Tidak ada yang diubah.', stockSaved: 'Stok disamakan dengan hitungan Anda.',
  oddPrice: (x: string) => `${x} per kg, sudah benar?`, oddPriceS: (usual: string) => `Biasanya sekitar ${usual}. Mungkin kelebihan atau kurang satu angka.`,
  changePrice: 'Ubah harga', saveAnyway: 'Harga sudah benar, simpan', changeIt: 'Ubah',
  fix: 'Perbaiki', fixT: 'Perbaiki catatan', fixS: 'Ubah yang salah, lalu simpan. Catatan ini menggantikan yang lama, dengan tanggal yang sama.',
  fixSave: 'Simpan perbaikan', fixHide: 'Hapus catatan ini', fixPaid: 'Pembayaran',
  logFixed: 'memperbaiki', logFrom: (before: string) => `Sebelumnya ${before}`,
};

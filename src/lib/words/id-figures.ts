// Indonesian words for the profit calendar, the weather and the accounting page.
import type { MoneyKey, Span } from '../model';
import type { Sky } from '../weather';

export const figures = {
  // the profit calendar
  cal: 'Kalender untung', spanL: 'Berapa lama', spans: { week: 'Minggu', month: 'Bulan', quarter: '3 bulan', half: '6 bulan', year: 'Tahun' } satisfies Record<Span, string>,
  spansBefore: { week: 'minggu', month: 'bulan', quarter: '3 bulan', half: '6 bulan', year: 'tahun' } satisfies Record<Span, string>,
  calBack: 'Sebelumnya', calNext: 'Berikutnya', calN: (a: number, b: number) => `${a} dari ${b} hari giling untung`, calMore: (x: string) => `naik ${x}`, calLess: (x: string) => `turun ${x}`,
  calThan: (span: string, running: boolean) => `dibanding ${span} sebelumnya${running ? ' di hari yang sama' : ''}`, calNone: 'Belum ada giling di waktu ini.', calNoSignal: 'Perlu sinyal untuk angka yang lebih lama.', calUnit: 'dalam juta rupiah',
  calHow: 'Untung dihitung dari beras yang digiling hari itu, dengan harga rata-rata 30 hari.', riceSold: 'Beras terjual', loss: 'Rugi', noMill: 'tidak ada giling',
  // the weather
  weather: 'Cuaca jemur', wxNoLoc: 'Isi lokasi pabrik di Pengaturan untuk melihat cuaca.', wxErr: 'Cuaca tidak bisa dimuat sekarang.', wxSource: 'Prakiraan Open-Meteo',
  wxDryUntil: (to: string) => `Jemur sampai ${to}`, wxDryFrom: (from: string, to: string) => `Jemur dari ${from} sampai ${to}`, wxNoDry: 'Belum bisa jemur, pakai pengering', wxDry: 'Waktu jemur', wxWet: 'Peluang hujan', wxRain: 'Hujan',
  wxFeels: 'Terasa', wxHumid: 'Kelembapan', wxWind: 'Angin', kmh: 'km/jam',
  skies: { sun: 'Cerah', cloudy: 'Cerah berawan', cloud: 'Berawan', fog: 'Berkabut', rain: 'Hujan', storm: 'Hujan petir' } satisfies Record<Sky, string>,
  // accounting
  periodL: 'Waktu', wholeYear: 'Setahun', pYear: 'Setahun', sentLater: (when: string) => `terkirim ${when}`,
  bookProfit: 'Untung rugi', bookMoney: 'Uang masuk dan keluar', bookMonths: 'Per bulan', bookMonth: 'Bulan',
  bookRice: 'Penjualan beras', bookOther: 'Penjualan menir, dedak, sekam', bookToll: 'Ongkos jasa giling', bookIncome: 'Pendapatan', bookPaddy: 'Gabah untuk beras yang terjual', bookNoPrice: 'harga atau rendemen belum ada', bookCosts: 'Biaya', bookNet: 'Untung bersih',
  bookWhy: 'Di sini untung dihitung dari beras yang terjual. Kalender untung menghitung beras yang digiling, jadi angkanya berbeda di bulan saat stok beras naik atau turun.',
  bookIn: 'Uang masuk', bookOut: 'Uang keluar', bookLeft: 'Selisih', bookCash: 'Selisih uang',
  moneyNames: { sales: 'Dibayar pembeli', repaid: 'Kasbon dibayar kembali', paddy: 'Dibayar ke petani', expenses: 'Pengeluaran', advances: 'Kasbon diberikan', toll: 'Ongkos jasa giling', oldIn: 'Tagihan lama dibayar', oldOut: 'Utang lama ke petani dibayar' } satisfies Record<MoneyKey, string>,
  bookMoneyWhy: 'Hanya yang benar-benar sudah dibayar, tunai dan transfer, di bulan pembayarannya.', bookAdvice: 'Pembukuan sederhana dari catatan di aplikasi. Untuk laporan pajak, cek dengan akuntan.',
};

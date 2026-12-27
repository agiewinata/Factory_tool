// Indonesian words for signing in, the company, the team and the settings.
import type { AuthMode } from '../store';
import type { Role } from '../types';

export const account = {
  /** For each way in: the title, the line below it, and the button. */
  auth: {
    in: ['Masuk', 'Untuk melihat pabrik Anda.', 'Masuk'], up: ['Buat akun', 'Kalau pemilik sudah menambahkan email Anda, pakai email itu.', 'Buat akun'],
    forgot: ['Lupa kata sandi', 'Kami kirim tautan ke email Anda untuk membuat kata sandi baru.', 'Kirim tautan'], newpw: ['Kata sandi baru', 'Buat kata sandi baru untuk akun Anda.', 'Simpan'],
  } satisfies Record<AuthMode, [string, string, string]> as Record<AuthMode, [string, string, string]>,
  signIn: 'Masuk', signOut: 'Keluar dari akun', email: 'Email', password: 'Kata sandi', newPw: 'Kata sandi baru', pwHint: 'Paling sedikit 8 huruf atau angka.', haveAcc: 'Sudah punya akun? Masuk', noAcc: 'Belum punya akun? Buat akun', forgotQ: 'Lupa kata sandi?',
  checkMail: 'Cek email Anda dan klik tautan konfirmasi, lalu masuk.', authErr: 'Email atau kata sandi salah.', pwShort: 'Kata sandi paling sedikit 8 huruf atau angka.', pwChanged: 'Kata sandi sudah diganti.', pwWrong: 'Kata sandi salah.',
  linkSent: 'Kalau email itu terdaftar, tautannya sudah dikirim. Cek email Anda.', linkOld: 'Tautan ini sudah tidak berlaku. Minta tautan baru dari Lupa kata sandi.', mailErr: 'Email tidak bisa dikirim sekarang. Coba lagi nanti.',
  notConfirmed: 'Email belum dikonfirmasi. Kami baru mengirim tautan baru: klik dulu, lalu masuk.', confirmed: 'Email Anda sudah dikonfirmasi. Silakan masuk.', confirmOld: 'Tautan ini sudah lewat. Masuk dengan kata sandi Anda, lalu kami kirim tautan baru.',
  codeAgain: 'Waktunya habis. Masuk lagi dengan kata sandi, lalu ketik kode yang baru.', tooMany: 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.',
  notConfigured: 'Aplikasi belum disambungkan ke database. Isi DATABASE_URL di file .env, jalankan npm run db:setup, lalu mulai ulang.',

  // 2-step login
  mfaS: 'Selain kata sandi, minta kode 6 angka dari aplikasi di HP Anda (Google Authenticator atau sejenisnya). Kata sandi yang dicuri saja tidak cukup untuk masuk. Disarankan untuk pemilik.', mfaStart: 'Nyalakan login 2 langkah', mfaScan: 'Buka aplikasi authenticator, tambah akun, lalu pindai kode ini.', mfaKey: 'Tidak bisa memindai? Ketik kunci ini:', mfaCode: 'Kode 6 angka', mfaConfirm: 'Nyalakan',
  mfaDone: 'Login 2 langkah menyala.', mfaWrong: 'Kode salah atau sudah lewat. Coba kode yang baru.', mfaOn: 'Menyala.', mfaOnS: 'Setiap masuk, Anda diminta kode dari aplikasi authenticator. Tanpa ini akun Anda kurang aman.', mfaOffBtn: 'Matikan login 2 langkah', mfaOffDone: 'Login 2 langkah dimatikan.', mfaPw: 'Kata sandi Anda, untuk memastikan ini Anda',
  mfaAsk: 'Buka aplikasi authenticator di HP Anda dan ketik kode 6 angka untuk Giling.', mfaLost: 'HP hilang? Minta orang yang mengurus server Giling mematikan login 2 langkah Anda.',

  // the company
  setupT: 'Mulai', setupS: 'Buat perusahaan dan pabrik pertama Anda, atau coba dulu dengan contoh.', newOrg: 'Tambah perusahaan lain', newOrgS: 'Terpisah dari yang ini, dengan pabrik dan catatan sendiri', noNewOrg: 'Akun ini belum bisa membuat perusahaan. Minta pemilik menambahkan email Anda di Pengaturan, Tim.',
  company: 'Nama perusahaan', companyEg: 'Contohnya PB Winata', companyHint: 'Muncul di nota dan laporan.', companyEdit: 'ubah nama', orgPick: 'Perusahaan', orgOpen: 'Yang dibuka', millName: 'Nama pabrik', millEg: 'Contohnya nama desanya, Haurgeulis', capT: 'Kapasitas (ton beras per hari)', create: 'Buat perusahaan',
  demo: 'Coba dulu dengan contoh', demoMaking: 'Membuat contoh…', invited: 'Kalau Anda diajak oleh pemilik pabrik, minta dia menambahkan email ini:',

  // settings
  manageT: 'Atur', helpT: 'Bantuan', guideL: 'Panduan untuk staf', privacyL: 'Kebijakan privasi', lang: 'Bahasa', lettersL: 'Ukuran huruf', lettersNormal: 'Biasa', lettersBig: 'Besar',
  addMill: 'Tambah pabrik', addMillHint: 'Orang yang boleh di semua pabrik langsung bisa memakai pabrik ini.', copyFrom: (m: string) => `Sama seperti ${m}`, copyWhat: (k: number) => `Biaya giling, harga HPP dan HET, aturan foto, dan ${k} mesin. Bisa diubah nanti.`, millAdded: (m: string) => `${m} sudah ditambahkan.`, millSame: 'Sudah ada pabrik dengan nama itu.',
  millCost: 'Biaya giling per kg beras (Rp)', millCostS: 'Dipakai sampai pengeluaran sudah dicatat 28 hari.', bypKg: 'Hasil samping per kg beras (Rp)', bypKgS: 'Dari dedak, sekam, dan menir.', hppKg: 'HPP gabah (Rp per kg)', hppKgS: 'Harga beli dari pemerintah.', hetKg: 'HET beras (Rp per kg)', hetKgS: 'Batas harga eceran dari pemerintah.',
  placeL: 'Lokasi, untuk cuaca jemur', placeKnown: 'Sudah diisi.', placeNone: 'Belum diisi.', placeHere: 'Pakai lokasi HP ini', placeTyped: 'Ketik sendiri', placeNo: 'Lokasi HP tidak bisa dibaca. Izinkan lokasi di browser, atau ketik sendiri.', lat: 'Lintang (latitude)', lon: 'Bujur (longitude)',
  role: 'Tugas', invite: 'Tambah orang', you: 'Anda', nameL: 'Nama', nameHint: 'Supaya terlihat siapa yang mencatat.', inviteHint: 'Dipakai orang ini untuk masuk.', inviteWa: 'Kirim undangan WhatsApp',
  inviteText: (x: { name: string; company: string; email: string; link: string }) => `Halo${x.name ? ' ' + x.name : ''}, Anda diajak memakai Giling untuk ${x.company}.\n\n1. Buka ${x.link}\n2. Tekan "Buat akun", pakai email ${x.email}\n3. Klik tautan di email Anda, lalu masuk.`,
  millWhat: 'Hari ini, stok, mesin, dan mutu beras', remove: 'Keluarkan', removeBtn: 'Keluarkan dari tim', removeQ: (x: string) => `Keluarkan ${x} dari tim?`, removeS: 'Orang ini tidak bisa lagi membuka perusahaan ini. Catatannya tetap ada.', removed: 'Dikeluarkan dari tim.',
  roles: { owner: 'Pemilik', manager: 'Manajer', clerk: 'Petugas gerbang', operator: 'Operator giling', accountant: 'Akuntan', viewer: 'Hanya melihat' } satisfies Record<Role, string>,
  roleCan: {
    owner: 'Melihat dan mengubah semuanya.', manager: 'Mencatat, membayar, dan memperbaiki catatan. Tidak bisa mengatur tim.', clerk: 'Mencatat truk dan pembelian gabah. Tidak melihat untung.',
    operator: 'Mencatat hasil giling dan servis mesin. Tidak melihat uang.', accountant: 'Melihat semua uang, mencatat pengeluaran dan pembayaran pembeli.', viewer: 'Melihat semuanya, tidak bisa mengubah.',
  } satisfies Record<Role, string>,
  backupS: 'Unduh semua catatan perusahaan, termasuk yang sudah dihapus, dalam satu file Excel. Simpan di tempat aman, misalnya Google Drive pribadi. Sebaiknya tiap minggu.', backupBtn: 'Unduh cadangan', backupMaking: 'Menyiapkan…', backupDone: 'Cadangan sudah diunduh.', backupWhat: 'Hal', backupVal: 'Isi', backupAt: 'Dibuat',
  pdpS: 'Nomor HP dan desa adalah data pribadi (UU PDP). Hapus jika orangnya meminta. Namanya tetap ada di catatan lama.', pdpErase: 'Hapus nomor dan desa', pdpNone: 'Belum ada nomor HP atau desa yang disimpan.', pdpQ: (x: string) => `Hapus nomor HP dan desa ${x}?`, pdpQS: 'Tidak bisa dibatalkan.', pdpDone: 'Data pribadi dihapus.',
};

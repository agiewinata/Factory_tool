// The three sample mills of one company, each with its own size, prices, people, farmers and buyers. Every name is made up.
// The first one is also the sample that the real app can make ("try it with sample data").
import type { Notice, OwnerKind, Role, TollTerms } from '../types';

export type Staff = Extract<Role, 'owner' | 'manager' | 'clerk' | 'operator' | 'accountant'>;
/** Something that was written: `ago` days ago at some hour, who by, and what became of it. */
export interface Written { kind: Notice['kind']; topic: Notice['topic']; by: Staff; ago: number; hour: number; body: string; urgent?: true; due?: number; reply?: string; done?: true }
/** What makes a day different from the others: an odd load, rice that is missing after milling, cash that is short. */
export interface Odd { load?: { gross?: number; dearer?: number; typed?: number; twice?: boolean }; missing?: number; short?: number }
export interface MillFacts {
  name: string; capacity: number; /** How big everything is, next to the first mill. */ size: number; workers: number;
  lat: number; lon: number; plate: string; /** Rupiah a kilo more or less than elsewhere. */ paddy: number; rice: number;
  staff: Record<Staff, string>;
  /** Name, village, and the kilos of rice that 100 kg of their paddy usually gives. */
  farmers: [name: string, village: string, rice: number][];
  /** Shops take a few sacks and pay in cash. Distributors take a truck and pay by transfer some days later. The last three buy bran, husk and broken rice. */
  buyers: [name: string, kind: 'shop' | 'distributor' | 'other'][];
  /** Rice that was ordered: `ago` days ago for in `due` days, and what was sent since: [days ago, kg]. */
  orders: { buyer: number; kg: number; ago: number; due: number; sent: [ago: number, kg: number][] }[];
  /** Money lent to farmers: [which farmer, days ago, how much]. A minus is money that was paid back. */
  advances: [farmer: number, ago: number, amount: number][];
  /** Days since each machine was serviced. */
  serviced: Record<string, number>;
  /** By working days ago: a few things for the warning signs and the list of changes. More would look like a mill with nothing but trouble. */
  odd: Record<number, Odd>;
  written: Written[];
  /** Jasa giling: whose paddy and what was agreed (null: nothing yet), and the last lots: [which owner, days ago, kg, how far it came]. */
  toll: { owners: [name: string, kind: OwnerKind, terms: (Pick<TollTerms, 'fee_how' | 'extras'> & Partial<TollTerms>) | null][]; lots: [owner: number, ago: number, kg: number, upTo: 'in' | 'mill' | 'hand' | 'pay'][] };
  /** Fields of farmers: [which farmer, hectares, variety, days until the harvest]. */
  plantings: [farmer: number, ha: number, variety: string, days: number][];
  /** A bill from before the app, and a truck of rice that was not paid in time: how many days ago it left. */
  oldBill: { buyer: number; rp: number }; late?: { buyer: number; ago: number; kg: number };
  /** Days since a load came out of the dryer much too light, and what sends its numbers itself: 1 a scale, 2 the dryer too. */
  dryLoss?: number; devices: 0 | 1 | 2;
}

const OWNER = 'pemilik', ACCOUNTANT = 'yuni';
export const MILLS: [MillFacts, ...MillFacts[]] = [
  {
    name: 'Karawang', capacity: 12, size: 1, workers: 16, lat: -6.3227, lon: 107.3376, plate: 'T', paddy: 0, rice: 0,
    staff: { owner: OWNER, manager: 'wawan', clerk: 'rina', operator: 'dedi', accountant: ACCOUNTANT },
    farmers: [
      ['Pak Darto', 'Rengasdengklok', 56.6], ['Bu Sri', 'Telagasari', 55.9], ['Pak Ujang', 'Lemahabang', 55.1], ['Bu Narti', 'Tempuran', 54.6],
      ['Pak Asep', 'Cilamaya', 53.9], ['Pak Rahmat', 'Rawamerta', 55.4], ['Pak Kasim', 'Pedes', 56.1], ['Bu Tarsih', 'Kutawaluya', 54.9],
      ['Pak Warsito', 'Jatisari', 55.6], ['Pak Endang', 'Batujaya', 54.2], ['Bu Wati', 'Cikampek', 55.2], ['Pak Sanusi', 'Tirtajaya', 56.3],
    ],
    buyers: [
      ['Agen Pak Hendra', 'distributor'], ['Grosir Bu Mulyani', 'distributor'], ['Agen Pak Tatang', 'distributor'],
      ['Toko Bu Lastri', 'shop'], ['Kios Mbak Wulan', 'shop'], ['Toko Pak Dadang', 'shop'], ['Katering Bu Yanti', 'shop'],
      ['Ternak bebek Pak Karsa', 'other'], ['Pabrik tahu Pak Juhri', 'other'], ['Tepung beras Bu Ijah', 'other'],
    ],
    orders: [
      { buyer: 0, kg: 20000, ago: 9, due: 8, sent: [[6, 6500], [2, 6000]] }, { buyer: 3, kg: 3000, ago: 7, due: 2, sent: [[4, 1500]] },
      { buyer: 6, kg: 1500, ago: 3, due: 5, sent: [] }, { buyer: 1, kg: 12000, ago: 33, due: -21, sent: [[28, 6000], [23, 6000]] },
    ],
    advances: [[1, 52, 8000000], [4, 36, 5000000], [6, 24, 7500000], [4, 19, -1000000], [9, 13, 4000000], [2, 5, 2500000]],
    serviced: { 'Pemecah kulit': 27, Pemutih: 18, Pengilap: 33, 'Pemilah warna': 47 },
    odd: { 1: { short: 150000 }, 2: { load: { gross: 4380, typed: 3480 } }, 3: { missing: 5.2 }, 4: { load: { twice: true } }, 5: { load: { gross: 3150, dearer: 1.13 } } },
    written: [
      { kind: 'report', topic: 'machine', by: 'operator', ago: 1, hour: 15.4, urgent: true, body: 'Pemutih bunyi kasar sejak siang. Sudah saya pelankan, sepertinya bantalan porosnya mulai aus.' },
      { kind: 'report', topic: 'farmer', by: 'clerk', ago: 4, hour: 9.8, body: 'Bu Narti minta gabahnya diambil hari Senin, truknya sedang di bengkel.', reply: 'Boleh. Pakai truk kita, berangkat jam 7.', done: true },
      { kind: 'alert', topic: 'other', by: 'manager', ago: 1, hour: 16.9, due: 3, body: 'Ganti terpal jemur di sisi timur, sudah robek dua.' },
    ],
    toll: {
      owners: [['Pak Haji Somad', 'farmer', { fee_how: 'paddy', fee_rp: 500, extras: 'mill' }], ['Pedagang Bu Enok', 'trader', { fee_how: 'share', fee_pct: 9, extras: 'owner' }], ['Gudang Bulog (contoh)', 'bulog', { fee_how: 'paddy', fee_rp: 620, rice_pct: 53, extras: 'mill' }], ['Kelompok Tani Mekar', 'farmer', null]],
      lots: [[3, 1, 2150, 'in'], [0, 2, 3400, 'mill'], [2, 4, 9800, 'hand'], [1, 7, 4250, 'pay'], [0, 10, 2760, 'pay']],
    },
    plantings: [[6, 3.5, 'Inpari 32', 5], [0, 4.2, 'Ciherang', 8], [3, 2, 'Ciherang', 14], [8, 2.75, 'Mekongga', 17], [5, 5, 'Inpari 32', 23], [1, 3.1, 'Ciherang', 31], [10, 1.8, 'Inpari 42', 38], [11, 6, 'Inpari 32', 46], [7, 2.4, 'IR64', 59], [2, 3.3, 'Ciherang', 72]],
    oldBill: { buyer: 2, rp: 6750000 }, late: { buyer: 2, ago: 24, kg: 5200 }, devices: 2,
  },
  {
    name: 'Cianjur', capacity: 8, size: 0.65, workers: 11, lat: -6.8168, lon: 107.1425, plate: 'F', paddy: 110, rice: 260,
    staff: { owner: OWNER, manager: 'asti', clerk: 'galih', operator: 'tono', accountant: ACCOUNTANT },
    farmers: [
      ['Pak Dudung', 'Warungkondang', 56.9], ['Bu Euis', 'Cibeber', 55.7], ['Pak Maman', 'Cilaku', 55.3], ['Pak Yayat', 'Gekbrong', 56.4],
      ['Bu Imas', 'Cugenang', 54.8], ['Pak Oding', 'Karangtengah', 54.4], ['Bu Neneng', 'Sukaluyu', 55.9], ['Pak Aceng', 'Ciranjang', 53.8], ['Pak Udin', 'Bojongpicung', 55.0],
    ],
    buyers: [
      ['Agen Bu Rosmala', 'distributor'], ['Grosir Pak Iwan', 'distributor'],
      ['Toko Pak Gunawan', 'shop'], ['Warung Bu Tini', 'shop'], ['Rumah makan Sari Sunda', 'shop'],
      ['Ternak ayam Pak Nana', 'other'], ['Bata merah Pak Kosim', 'other'], ['Kue basah Bu Popon', 'other'],
    ],
    orders: [{ buyer: 0, kg: 9000, ago: 6, due: 4, sent: [[3, 4000]] }, { buyer: 4, kg: 800, ago: 2, due: 1, sent: [] }],
    advances: [[2, 44, 6000000], [5, 20, 3500000], [7, 5, 4500000], [2, 3, 2500000]],
    serviced: { 'Pemecah kulit': 12, Pemutih: 41, Pengilap: 22, 'Pemilah warna': 64 },
    odd: { 4: { missing: 5.4 }, 6: { load: { twice: true } } },
    written: [
      { kind: 'report', topic: 'stock', by: 'operator', ago: 2, hour: 14.2, body: 'Karung 25 kg tinggal kira-kira 300 lembar, cukup sampai akhir minggu.', reply: 'Sudah dipesan, datang lusa.' },
      { kind: 'alert', topic: 'other', by: 'manager', ago: 0, hour: 7.2, body: 'Jalan ke Cibeber longsor sebagian. Truk lewat Cilaku dulu.' },
    ],
    toll: {
      owners: [['Pak Encep', 'farmer', { fee_how: 'rice', fee_rp: 850, extras: 'mill' }], ['Pedagang Pak Iding', 'trader', { fee_how: 'paddy', fee_rp: 550, extras: 'owner' }]],
      lots: [[1, 1, 2900, 'in'], [0, 5, 2200, 'mill'], [1, 9, 3100, 'pay']],
    },
    plantings: [[0, 2.5, 'Pandan Wangi', 11], [3, 3.2, 'Ciherang', 20], [6, 1.6, 'Pandan Wangi', 29], [1, 2.2, 'Inpari 32', 43], [8, 2.8, 'Ciherang', 64]],
    oldBill: { buyer: 1, rp: 4500000 }, dryLoss: 4, devices: 1,
  },
  {
    name: 'Purwakarta', capacity: 6, size: 0.45, workers: 8, lat: -6.5569, lon: 107.4431, plate: 'T', paddy: -70, rice: -190,
    staff: { owner: OWNER, manager: 'bayu', clerk: 'sinta', operator: 'rudi', accountant: ACCOUNTANT },
    farmers: [
      ['Pak Kardi', 'Bungursari', 55.2], ['Bu Lilis', 'Campaka', 54.7], ['Pak Sobari', 'Pasawahan', 55.8], ['Pak Tedi', 'Wanayasa', 56.2],
      ['Bu Cucu', 'Plered', 53.6], ['Pak Mamat', 'Darangdan', 54.9], ['Pak Agus', 'Cibatu', 55.5],
    ],
    buyers: [
      ['Agen Pak Rustam', 'distributor'], ['Toko Bu Elis', 'shop'], ['Kantin pabrik Bu Ratna', 'shop'], ['Warung Pak Jajang', 'shop'],
      ['Ternak lele Pak Dede', 'other'], ['Pabrik tahu Bu Ooh', 'other'], ['Bubur bayi Bu Mimin', 'other'],
    ],
    orders: [{ buyer: 2, kg: 1200, ago: 5, due: 6, sent: [[1, 500]] }],
    advances: [[1, 30, 3000000], [4, 4, 4000000]],
    serviced: { 'Pemecah kulit': 38, Pemutih: 25, Pengilap: 9, 'Pemilah warna': 52 },
    odd: { 2: { missing: 5 } },
    written: [{ kind: 'report', topic: 'people', by: 'manager', ago: 1, hour: 16.4, body: 'Dua orang bagian jemur izin sampai Kamis. Saya minta bantuan dua orang dari desa, upah harian.' }],
    toll: { owners: [['Bu Haji Oneng', 'farmer', { fee_how: 'paddy', fee_rp: 480, extras: 'mill' }]], lots: [[0, 1, 1750, 'in'], [0, 8, 2300, 'pay']] },
    plantings: [[0, 2, 'Ciherang', 16], [3, 1.5, 'Inpari 32', 27], [6, 2.6, 'Ciherang', 52]],
    oldBill: { buyer: 0, rp: 3250000 }, devices: 0,
  },
];

// The sample mill: who comes there and what things cost. Every name and number is made up. The prices follow what West Java mills
// saw at the end of 2026:
//   paddy (GKP)   Rp8.300 to 9.000 a kg in Indramayu and Karawang (SPI, December 2026; KTNA Indramayu, 14 October 2026)
//   premium rice  Rp15.313 a kg at the mill (BPS, November 2026). HET Rp14.900, HPP Rp6.500.
//   yield         54 to 56 kg of rice from 100 kg of GKP, and Rp600 to 670 a kg to dry, mill and pack it (Jurnal Pangan 35/2, August 2026)
import type { ExpenseKind, Item, Role } from '../types';

export const COMPANY = { mill: 'Karawang', capacity: 12, name: { id: 'Contoh: PB Sumber Rejeki', en: 'Sample: PB Sumber Rejeki' } };
export const MILL = { lat: -6.3227, lon: 107.3376, milling_cost_per_kg: 650, byproduct_per_kg: 1000, hpp_per_kg: 6500, het_per_kg: 14900 };
/** Payments, expenses and advances above this wait for the owner. */
export const LIMIT = 40000000;

/** Who writes what down. Only the demo shows their names: on a real server every record of the sample is the owner's. */
export const STAFF = { owner: 'pemilik', manager: 'wawan', clerk: 'rina', operator: 'dedi', accountant: 'yuni' } as const satisfies Partial<Record<Role, string>>;
export type Staff = keyof typeof STAFF;

/** Name, village, and the kilos of rice that 100 kg of their paddy usually gives. */
export const FARMERS: [name: string, village: string, rice: number][] = [
  ['Pak Darto', 'Rengasdengklok', 56.6], ['Bu Sri', 'Telagasari', 55.9], ['Pak Ujang', 'Lemahabang', 55.1], ['Bu Narti', 'Tempuran', 54.6],
  ['Pak Asep', 'Cilamaya', 53.9], ['Pak Rahmat', 'Rawamerta', 55.4], ['Pak Kasim', 'Pedes', 56.1], ['Bu Tarsih', 'Kutawaluya', 54.9],
  ['Pak Warsito', 'Jatisari', 55.6], ['Pak Endang', 'Batujaya', 54.2], ['Bu Wati', 'Cikampek', 55.2], ['Pak Sanusi', 'Tirtajaya', 56.3],
];
/** Shops take a few sacks and pay in cash. Distributors take a truck and pay by transfer some days later. */
export const BUYERS: [name: string, kind: 'shop' | 'distributor' | 'other'][] = [
  ['Agen Pak Hendra', 'distributor'], ['Grosir Bu Mulyani', 'distributor'], ['Agen Pak Tatang', 'distributor'],
  ['Toko Bu Lastri', 'shop'], ['Kios Mbak Wulan', 'shop'], ['Toko Pak Dadang', 'shop'], ['Katering Bu Yanti', 'shop'],
  ['Ternak bebek Pak Karsa', 'other'], ['Pabrik tahu Pak Juhri', 'other'], ['Tepung beras Bu Ijah', 'other'],
];
export const PLATES = ['T 8124 KQ', 'T 9031 DF', 'T 8460 LB', 'T 9377 GN', 'T 8715 HE', 'T 9208 KM'];

/** Prices over the last months: [days ago, Rp per kg], with a straight line in between. */
const PADDY = [[90, 8375], [52, 8475], [41, 8750], [30, 8475], [12, 8425], [0, 8475]];
const RICE = [[90, 15025], [60, 15050], [40, 15200], [20, 15275], [0, 15325]];
const between = (points: number[][], ago: number) => {
  const next = Math.max(1, points.findIndex(([day]) => day <= ago)), [[a, x], [b, y]] = [points[next - 1], points[next]];
  return x + ((a - ago) / (a - b)) * (y - x);
};
export const paddyPrice = (ago: number) => between(PADDY, ago);
export const ricePrice = (ago: number) => between(RICE, ago);

/** What is left besides rice, from 100 kg of paddy. The rest is water and dirt. */
export const BESIDES: Record<Exclude<Item, 'paddy' | 'rice'>, number> = { broken: 2.7, bran: 7.7, husk: 16.8 };
/** By-products leave when there is a truck full: [from how many kg, price, buyer]. */
export const BYPRODUCTS: [item: Exclude<Item, 'paddy' | 'rice'>, from: number, price: number, buyer: number][] = [
  ['bran', 3600, 4200, 7], ['broken', 1800, 7000, 9], ['husk', 7000, 300, 8],
];

/** Costs that come back: which days, at what hour, how much, and how they are paid. `day` is the day of the week, or of the month. */
interface Cost { kind: ExpenseKind; on: 'week' | 'month'; day: number[]; hour: number; from: number; to: number; how: 'cash' | 'transfer'; note: { id: string; en: string } }
export const COSTS: Cost[] = [
  { kind: 'wages', on: 'week', day: [6], hour: 15.2, from: 11800000, to: 12600000, how: 'transfer', note: { id: 'Upah mingguan 16 orang', en: 'Weekly wages, 16 people' } },
  { kind: 'diesel', on: 'week', day: [1, 4], hour: 8.3, from: 3000000, to: 3700000, how: 'cash', note: { id: 'Solar pengering dan truk', en: 'Diesel for the dryer and truck' } },
  { kind: 'transport', on: 'week', day: [2, 5], hour: 13.6, from: 1400000, to: 2100000, how: 'cash', note: { id: 'Sewa truk antar beras', en: 'Hired truck for rice' } },
  { kind: 'electricity', on: 'month', day: [5, 20], hour: 10.4, from: 16600000, to: 18400000, how: 'transfer', note: { id: 'Listrik setengah bulan', en: 'Electricity, half a month' } },
  { kind: 'other', on: 'month', day: [4, 17], hour: 11.3, from: 8800000, to: 9900000, how: 'transfer', note: { id: 'Karung 25 kg', en: 'Sacks of 25 kg' } },
  { kind: 'repair', on: 'month', day: [2, 11, 23], hour: 14.4, from: 1400000, to: 3200000, how: 'cash', note: { id: 'Rol karet dan sabuk mesin', en: 'Rubber rolls and machine belts' } },
];

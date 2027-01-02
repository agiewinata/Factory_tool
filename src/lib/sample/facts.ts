// What things cost at the sample mills (their people are in mills.ts). Every number is made up. The prices follow what West Java mills
// saw at the end of 2026:
//   paddy (GKP)   Rp8.300 to 9.000 a kg in Indramayu and Karawang (SPI, December 2026; KTNA Indramayu, 14 October 2026)
//   premium rice  Rp15.313 a kg at the mill (BPS, November 2026). HET Rp14.900, HPP Rp6.500.
//   yield         54 to 56 kg of rice from 100 kg of GKP, and Rp600 to 670 a kg to dry, mill and pack it (Jurnal Pangan 35/2, August 2026)
// Before that they go up and down with the harvest: paddy is cheap in March and April and dear from November to January.
import type { ExpenseKind, Item } from '../types';

export const COMPANY = { id: 'Contoh: PB Sumber Rejeki', en: 'Sample: PB Sumber Rejeki' };
/** The settings of every mill. */
export const SETTINGS = { milling_cost_per_kg: 650, byproduct_per_kg: 1000, hpp_per_kg: 6500, het_per_kg: 14900 };
/** Payments, expenses and advances above this wait for the owner. */
export const LIMIT = 40000000;
/** How much a distributor may owe, and how many days they have to pay. */
export const CREDIT = { limit_rp: 900000000, pay_days: 14 };

/** Prices over the last months: [days ago, Rp per kg], with a straight line in between. */
const PADDY = [[470, 8100], [420, 8200], [385, 8500], [350, 8550], [310, 7950], [275, 7700], [240, 7900], [205, 8150], [170, 8480], [140, 8350], [90, 8375], [62, 8450], [46, 8930], [34, 8550], [12, 8425], [0, 8475]];
const RICE = [[470, 14650], [385, 14850], [350, 14900], [290, 14700], [240, 14600], [170, 14800], [90, 15025], [60, 15050], [40, 15200], [20, 15275], [0, 15325]];
const between = (points: number[][], ago: number) => {
  const next = Math.max(1, points.findIndex(([day]) => day <= ago)), [[a, x], [b, y]] = [points[next - 1], points[next]];
  return x + ((a - ago) / (a - b)) * (y - x);
};
export const paddyPrice = (ago: number) => between(PADDY, Math.min(ago, PADDY[0][0]));
export const ricePrice = (ago: number) => between(RICE, Math.min(ago, RICE[0][0]));

/** What is left besides rice, from 100 kg of paddy. The rest is water and dirt. */
export const BESIDES: Record<Exclude<Item, 'paddy' | 'rice'>, number> = { broken: 2.7, bran: 7.7, husk: 16.8 };
/** By-products leave when there is a truck full: [from how many kg, price, buyer]. The buyer is one of the last three of a mill. */
export const BYPRODUCTS: [item: Exclude<Item, 'paddy' | 'rice'>, from: number, price: number, buyer: number][] = [
  ['bran', 3600, 4200, -3], ['broken', 1800, 7000, -1], ['husk', 7000, 300, -2],
];

/** Costs that come back: which days, at what hour, how much, and how they are paid. `day` is the day of the week, or of the month. */
interface Cost { kind: ExpenseKind; on: 'week' | 'month'; day: number[]; hour: number; from: number; to: number; how: 'cash' | 'transfer'; note: { id: string; en: string } /* # is how many people work there */ }
export const COSTS: Cost[] = [
  { kind: 'wages', on: 'week', day: [6], hour: 15.2, from: 11800000, to: 12600000, how: 'transfer', note: { id: 'Upah mingguan # orang', en: 'Weekly wages, # people' } },
  { kind: 'diesel', on: 'week', day: [1, 4], hour: 8.3, from: 3000000, to: 3700000, how: 'cash', note: { id: 'Solar pengering dan truk', en: 'Diesel for the dryer and truck' } },
  { kind: 'transport', on: 'week', day: [2, 5], hour: 13.6, from: 1400000, to: 2100000, how: 'cash', note: { id: 'Sewa truk antar beras', en: 'Hired truck for rice' } },
  { kind: 'electricity', on: 'month', day: [5, 20], hour: 10.4, from: 16600000, to: 18400000, how: 'transfer', note: { id: 'Listrik setengah bulan', en: 'Electricity, half a month' } },
  { kind: 'other', on: 'month', day: [4, 17], hour: 11.3, from: 8800000, to: 9900000, how: 'transfer', note: { id: 'Karung 25 kg', en: 'Sacks of 25 kg' } },
  { kind: 'repair', on: 'month', day: [2, 11, 23], hour: 14.4, from: 1400000, to: 3200000, how: 'cash', note: { id: 'Rol karet dan sabuk mesin', en: 'Rubber rolls and machine belts' } },
];

// The shape of every record, as it comes from the database (the tables are in db/).
// Numbers in weight columns can arrive as text from the database, so the sums always pass them through Number().

import type { Table } from './records';

export type Id = string;
export type Lang = 'id' | 'en';
export type Role = 'owner' | 'manager' | 'clerk' | 'operator' | 'accountant' | 'viewer';
/** What a mill sells or keeps in stock. */
export type Item = 'paddy' | 'rice' | 'broken' | 'bran' | 'husk';
/** How something was paid: only cash goes through the cash box. */
export type How = 'cash' | 'transfer';
export type ExpenseKind = 'diesel' | 'electricity' | 'wages' | 'repair' | 'transport' | 'other';
export type PermitKind = 'nib' | 'standard' | 'env' | 'building' | 'scale' | 'bpjs' | 'k3' | 'halal' | 'food' | 'land' | 'other';

interface Base {
  id: Id;
  created_at: string;
  created_by?: Id | null;
  updated_at?: string;
  deleted_at?: string | null;
  /** Made on this phone and not sent yet. */
  _pending?: boolean;
  /** Its photo, while it still waits on this phone. */
  _photo?: string;
}

export interface Org { id: Id; name: string }
export interface Membership extends Partial<Omit<Base, 'id'>> { id?: Id; org_id: Id; mill_id: Id | null; role: Role; email: string }

/** Who is signed in, their companies, and what they may do there (GET /api/me). */
export interface Me { user: { id: Id; email: string }; orgs: Org[]; mine: Membership[] }

export interface Mill extends Base {
  org_id: Id; name: string; capacity_t_day: number; milling_cost_per_kg: number; byproduct_per_kg: number;
  hpp_per_kg: number; het_per_kg: number; lat: number | null; lon: number | null; need_photo?: boolean;
  /** Money above this waits for the owner; empty: off. */
  approve_over_rp?: number | null;
}
export interface Farmer extends Base { mill_id: Id; name: string; village?: string | null; phone?: string | null }
export interface Buyer extends Base { mill_id: Id; name: string; kind?: string; phone?: string | null; village?: null }
export interface GateVisit extends Base { mill_id: Id; plate: string; farmer_id: Id | null; arrived_at: string; done_at?: string | null }

export interface Purchase extends Base {
  mill_id: Id; farmer_id: Id; gate_visit_id?: Id | null; gross_kg: number; moisture_pct: number; deduction_kg: number;
  net_kg: number; price_per_kg: number; total_rp: number; paid: boolean; paid_at?: string | null; paid_how?: How | null; advance_rp?: number;
  photo?: string | null; pay_ok_at?: string | null; pay_ok_by?: Id | null;
  /** The wrong record that this one took the place of. */
  replaces?: Id | null;
  /** When it reached the server: later than created_at when the phone had no signal. */
  sent_at?: string | null;
}
export interface MillingRun extends Base {
  mill_id: Id; farmer_id: Id | null; paddy_kg: number; rice_kg: number; broken_kg: number; bran_kg: number; husk_kg: number;
  head_rice_pct: number | null; broken_pct?: number | null; replaces?: Id | null; sent_at?: string | null;
}
/** How much rice came out and when: all that a gate clerk gets of a milling result. */
export type RiceMade = Pick<MillingRun, 'mill_id' | 'created_at' | 'rice_kg'>;
export interface Sale extends Base {
  mill_id: Id; buyer_id: Id; item: Item; kg: number; price_per_kg: number; total_rp: number; paid: boolean; paid_at?: string | null; paid_how?: How | null; order_id?: Id | null; replaces?: Id | null; sent_at?: string | null;
}
export interface StockAdjustment extends Base { mill_id: Id; item: Item; kg: number; note?: string | null }
export interface Machine extends Base { mill_id: Id; name: string; service_every_days: number; last_service_on: string }
export interface Expense extends Base { mill_id: Id; kind: ExpenseKind; amount_rp: number; spent_on: string; how?: How; note?: string | null; approved_at?: string | null; approved_by?: Id | null }
export interface Advance extends Base { mill_id: Id; farmer_id: Id; kind: 'give' | 'repay'; amount_rp: number; given_on: string; how?: How; note?: string | null; approved_at?: string | null; approved_by?: Id | null }
export interface Order extends Base { mill_id: Id; buyer_id: Id; item: Item; kg: number; price_per_kg: number | null; due_on: string | null; note?: string | null; closed_at?: string | null }
export type CashPart = 'opening' | 'sales' | 'repaid' | 'paddy' | 'expenses' | 'advances';
export interface CashCount extends Base { mill_id: Id; counted_rp: number; expected_rp?: number | null; since?: string | null; parts?: Partial<Record<CashPart, number>> | null; note?: string | null }
export interface Permit extends Base { org_id: Id; mill_id: Id | null; kind: PermitKind; name: string; number?: string | null; issued_on?: string | null; expires_on?: string | null; note?: string | null }

/** What people write themselves: a warning for everyone at the mill, or a report to the owner. */
export type Topic = 'machine' | 'stock' | 'farmer' | 'people' | 'other';
export interface Notice extends Base {
  mill_id: Id; kind: 'alert' | 'report'; topic: Topic; body: string; urgent: boolean; due_on: string | null;
  author: string; reply?: string | null; replied_at?: string | null; done_at?: string | null; done_by?: string | null;
}
/** A document of a permit, or the photo of a report. The file itself is only fetched when someone opens it. */
export interface FileInfo extends Base { org_id: Id; permit_id: Id | null; notice_id: Id | null; name: string; type: string; size: number }

export type Entity = 'person' | 'pt_one' | 'koperasi' | 'cv' | 'firma' | 'pt';
export type Regime = 'final05' | 'normal';
export interface TaxSettings {
  org_id?: Id; entity?: Entity; regime?: Regime; registered_on?: string | null; prior_year?: number | null; prior_turnover_rp?: number;
  pph25_monthly?: number; pph21_monthly?: number; pph23_monthly?: number; updated_at?: string;
}
export interface StockRow { mill_id: Id; item: Item; kg: number }
export interface AdvanceBalance { farmer_id: Id; mill_id: Id; left_rp: number; last_given_on: string | null }
export interface OrderStatus { order_id: Id; mill_id: Id; delivered_kg: number }
export interface MonthTurnover { mill_id: Id; month: string; total_rp: number; other_rp: number }
/** Everything a farmer ever sold here. */
export interface Sold { farmer_id: Id; loads: number; kg: number; rp: number; last_at: string }
export interface Person { user_id: Id; email: string }
/** One change to a record, for the owner's "who changed what" list. */
export interface Activity {
  id: number; table_name: string; row_id: Id; action: string; at: string; user_id: Id | null; email: string | null;
  fields?: Record<string, any> | null; changed?: string[] | null;
}

/** The totals of one mill on one day. */
export interface DayTotals {
  buyKg: number; buyRp: number; /** Milled, and what came out. */ paddyKg: number; riceKg: number;
  saleKg: number; saleRp: number; /** Sales of broken rice, bran and husk. */ otherRp: number; costRp: number;
}
/** One mill on one day, as the server adds it up; what is 0 is left out. */
export type DayRow = Partial<DayTotals> & { mill_id: Id; day: string };
/** A year of totals for the profit calendar and the accounting page (GET /api/books). */
export interface Books {
  year: number; days: DayRow[];
  costs: { mill_id: Id; month: number; kind: ExpenseKind; rp: number }[];
  /** Money that came in and went out, in the month it was paid. */
  money: { mill_id: Id; month: number; sales?: number; repaid?: number; paddy?: number; expenses?: number; advances?: number }[];
}

/** Everything one company has on screen: what the phone saves so the app opens with no signal. */
export interface OrgData {
  orgId: Id; at?: number; fullAt?: number;
  mills: Mill[]; farmers: Farmer[]; buyers: Buyer[]; members: Membership[]; tax: TaxSettings | null;
  stock: StockRow[]; machines: Machine[]; expenses: Expense[]; advances: Advance[]; advBal: AdvanceBalance[];
  orders: Order[]; orderStatus: OrderStatus[]; turnover: MonthTurnover[]; cash: CashCount[]; adj: StockAdjustment[];
  people: Person[]; activity: Activity[]; permits: Permit[]; notices: Notice[]; files: FileInfo[]; sold: Sold[];
  /** The first year with records. */
  firstYear: number | null;
  gate: GateVisit[]; buys: Purchase[]; runs: MillingRun[]; sales: Sale[];
  /** The rice of the last day for a gate clerk, who may not read `runs`. Empty for everyone else. */
  riceToday: RiceMade[];
  /** Unpaid purchases and sales of any age. */
  owedBuys?: Purchase[]; owedSales?: Sale[];
  /** Totals of days that are too old to be kept record by record. Only while a page needs them, never saved. */
  older?: DayRow[];
}

/** A new record waiting on the phone to be sent. */
export interface OutboxItem {
  user: string; orgId: Id; table: Table; row: Record<string, any> & { id: Id }; local: Record<string, any>;
  photo?: { path: string; data?: string };
  /** A photo or document that goes along after the record: it hangs on it. */
  file?: { id: Id; name: string; data: string };
}

// The shape of every record, as it comes from the database (the tables are in db/).
// Numbers in weight columns can arrive as text from the database, so the sums always pass them through Number().

import type { Table } from './records';

export type Id = string;
export type Lang = 'id' | 'en';
export type Role = 'owner' | 'manager' | 'clerk' | 'operator' | 'accountant' | 'viewer';
/** What a mill sells or keeps in stock. */
export type Item = 'paddy' | 'rice' | 'broken' | 'bran' | 'husk';
export type ExpenseKind = 'diesel' | 'electricity' | 'wages' | 'repair' | 'transport' | 'other';
/** How money changed hands. Only cash goes through the cash box. */
export type How = 'cash' | 'transfer';
export type PermitKind = 'nib' | 'standard' | 'env' | 'building' | 'scale' | 'bpjs' | 'k3' | 'halal' | 'food' | 'land' | 'other';

interface Base {
  id: Id;
  created_at: string;
  created_by?: Id | null;
  updated_at?: string;
  deleted_at?: string | null;
  /** The wrong record that this one was written down again for. */
  replaces?: Id | null;
  /** Made on this phone and not sent yet. */
  _pending?: boolean;
  /** From a month of longer ago (lib/months.ts): only to look at. */
  _old?: boolean;
}

export interface Org { id: Id; name: string; approve_over_rp?: number | null }
export interface Membership extends Partial<Omit<Base, 'id'>> { id?: Id; org_id: Id; mill_id: Id | null; role: Role; email: string; name?: string | null }

/** Who is signed in, their companies, and what they may do there (GET /api/me). */
export interface Me { user: { id: Id; email: string }; orgs: Org[]; mine: Membership[] }

export interface Mill extends Base {
  org_id: Id; name: string; capacity_t_day: number; milling_cost_per_kg: number; byproduct_per_kg: number;
  hpp_per_kg: number; het_per_kg: number; lat: number | null; lon: number | null; need_photo?: boolean;
}
export interface Farmer extends Base { org_id: Id; name: string; village?: string | null; phone?: string | null }
export interface Buyer extends Base { org_id: Id; name: string; kind?: string; phone?: string | null; village?: null }
export interface GateVisit extends Base { mill_id: Id; plate: string; farmer_id: Id | null; arrived_at: string; done_at?: string | null }

export interface Purchase extends Base {
  mill_id: Id; farmer_id: Id; gate_visit_id?: Id | null; gross_kg: number; moisture_pct: number; deduction_kg: number;
  net_kg: number; price_per_kg: number; total_rp: number; paid: boolean; paid_at?: string | null; paid_how?: How | null; advance_rp?: number;
  photo?: string | null; pay_ok_at?: string | null; pay_ok_by?: Id | null;
  /** Why the owner does not want this to be paid. */
  pay_no_why?: string | null; pay_no_at?: string | null;
  /** The photo itself, while the purchase still waits on this phone. */
  _photo?: string;
}
export interface MillingRun extends Base {
  mill_id: Id; farmer_id: Id | null; paddy_kg: number; rice_kg: number; broken_kg: number; bran_kg: number; husk_kg: number;
  head_rice_pct: number | null; broken_pct?: number | null;
}
export interface Sale extends Base {
  mill_id: Id; buyer_id: Id; item: Item; kg: number; price_per_kg: number; total_rp: number; paid: boolean; paid_at?: string | null; paid_how?: How | null; order_id?: Id | null;
}
export interface StockAdjustment extends Base { mill_id: Id; item: Item; kg: number; note?: string | null }
export interface Machine extends Base { mill_id: Id; name: string; service_every_days: number; last_service_on: string }
export interface Expense extends Base { mill_id: Id; kind: ExpenseKind; amount_rp: number; spent_on: string; how?: How; note?: string | null; approved_at?: string | null; approved_by?: Id | null }
export interface Advance extends Base { org_id: Id; farmer_id: Id; mill_id: Id | null; kind: 'give' | 'repay'; amount_rp: number; given_on: string; how?: How; note?: string | null; approved_at?: string | null; approved_by?: Id | null }
/** Part of a purchase or sale, paid before the rest. */
export interface Payment extends Base { mill_id: Id; purchase_id: Id | null; sale_id: Id | null; amount_rp: number; how: How }
export interface Order extends Base { mill_id: Id; buyer_id: Id; item: Item; kg: number; price_per_kg: number | null; due_on: string | null; note?: string | null; closed_at?: string | null }
export type CashPart = 'opening' | 'sales' | 'repaid' | 'paddy' | 'expenses' | 'advances';
export interface CashCount extends Base { mill_id: Id; counted_rp: number; expected_rp?: number | null; since?: string | null; parts?: Partial<Record<CashPart, number>> | null; note?: string | null }
export interface Permit extends Base { org_id: Id; mill_id: Id | null; kind: PermitKind; name: string; number?: string | null; issued_on?: string | null; expires_on?: string | null; note?: string | null }

export type Entity = 'person' | 'pt_one' | 'koperasi' | 'cv' | 'firma' | 'pt';
export type Regime = 'final05' | 'normal';
export interface TaxSettings {
  org_id?: Id; entity?: Entity; regime?: Regime; registered_on?: string | null; prior_year?: number | null; prior_turnover_rp?: number;
  pph25_monthly?: number; pph21_monthly?: number; pph23_monthly?: number; updated_at?: string;
}
export interface StockRow { mill_id: Id; item: Item; kg: number }
export interface AdvanceBalance { farmer_id: Id; org_id?: Id; left_rp: number; last_given_on: string | null }
export interface OrderStatus { order_id: Id; mill_id: Id; delivered_kg: number }
export interface MonthTurnover { month: string; total_rp: number; other_rp: number }
export interface Person { user_id: Id; email: string; name?: string | null }
/** One change to a record, for the owner's "who changed what" list. */
export interface Activity {
  id: number; table_name: string; row_id: Id; action: string; at: string; user_id: Id | null; email: string | null;
  fields?: Record<string, any> | null; changed?: string[] | null;
  /** For a record that was deleted to write it down again: the right one. */
  fix?: Record<string, any> | null;
}

/** Everything one company has on screen: what the phone saves so the app opens with no signal. */
export interface OrgData {
  orgId: Id; at?: number; fullAt?: number;
  mills: Mill[]; farmers: Farmer[]; buyers: Buyer[]; members: Membership[]; tax: TaxSettings | null;
  stock: StockRow[]; machines: Machine[]; expenses: Expense[]; advances: Advance[]; advBal: AdvanceBalance[];
  orders: Order[]; orderStatus: OrderStatus[]; turnover: MonthTurnover[]; cash: CashCount[]; adj: StockAdjustment[];
  people: Person[]; activity: Activity[]; permits: Permit[];
  /** Missing in copies saved before part payments existed. */
  payments?: Payment[];
  gate: GateVisit[]; buys: Purchase[]; runs: MillingRun[]; sales: Sale[];
  /** Unpaid purchases and sales of any age. */
  owedBuys?: Purchase[]; owedSales?: Sale[];
}

/** A new record waiting on the phone to be sent. */
export interface OutboxItem {
  user: string; orgId: Id; table: Table; row: Record<string, any> & { id: Id }; local: Record<string, any>;
  photo?: { path: string; data?: string };
}

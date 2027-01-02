// Paddy bought from farmers: record one, mark it paid, the owner allows a big payment, or delete (hide) one.
import { records } from '@/server/records';
export const { POST, PATCH } = records('paddy_purchases', {
  add: ['mill_id', 'farmer_id', 'gate_visit_id', 'gross_kg', 'moisture_pct', 'deduction_kg', 'price_per_kg', 'advance_rp', 'photo', 'paid', 'paid_how', 'reading_id', 'tare_id', 'created_at', 'replaces'],
  change: ['paid', 'paid_how', 'pay_ok_at', 'deleted_at'],
});

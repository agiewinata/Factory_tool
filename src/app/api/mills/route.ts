// Mills: add one, or change its settings (costs, prices, place, whether a scale photo is needed).
import { records } from '@/server/records';
const settings = ['name', 'capacity_t_day', 'milling_cost_per_kg', 'byproduct_per_kg', 'hpp_per_kg', 'het_per_kg', 'lat', 'lon', 'need_photo'];
export const { POST, PATCH } = records('mills', { add: ['org_id', ...settings], change: settings });

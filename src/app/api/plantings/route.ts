// The harvest calendar: what a farmer planted, when it will be harvested, that they were called, or that it is over.
import { records } from '@/server/records';
export const { POST, PATCH } = records('plantings', {
  add: ['mill_id', 'farmer_id', 'area_ha', 'variety', 'planted_on', 'harvest_on', 'expected_kg'],
  change: ['harvest_on', 'expected_kg', 'called_at', 'closed_at', 'deleted_at'],
});

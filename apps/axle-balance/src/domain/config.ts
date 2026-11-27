/**
 * Domain constants and thresholds for Axle Balance (Day 3.7).
 */
export const MAX_HEIGHT_MM = 2700;
export const LATERAL_LIMIT_RATIO = 0.05; // 5% of payload
export const WEIGHBRIDGE_TOLERANCE_RATIO = 0.03; // 3% variance flags pallet weights as suspect
export const SLOTS_PER_ROW = 2; // left (odd slot: 1,3,5...) and right (even slot: 2,4,6...)
export const STANDARD_BAY_LENGTH_MM = 1200; // EUR/ISO pallet bay pitch along trailer length
export const DEPARTURE_URGENT_HOURS = 4; // Today panel threshold for departing trips
export const MAX_LAYERS = 2;

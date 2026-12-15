import { RENT_RULES, RENT_MISSING } from './rent';
import { LABOR_RULES, LABOR_MISSING } from './labor';
import { FREELANCE_RULES, FREELANCE_MISSING } from './freelance';
import { PREPAID_RULES, PREPAID_MISSING } from './prepaid';
import { GENERAL_RULES, GENERAL_MISSING } from './general';
import type { MissingRule, RiskRule } from '../types';

export const RULE_VERSION = '2026.12';

export const ALL_RULES: RiskRule[] = [
  ...RENT_RULES,
  ...LABOR_RULES,
  ...FREELANCE_RULES,
  ...PREPAID_RULES,
  ...GENERAL_RULES,
];

export const ALL_MISSING: MissingRule[] = [
  ...RENT_MISSING,
  ...LABOR_MISSING,
  ...FREELANCE_MISSING,
  ...PREPAID_MISSING,
  ...GENERAL_MISSING,
];

export function getRuleCount(): number {
  return ALL_RULES.length;
}

export function getLegalRefCount(): number {
  const set = new Set<string>();
  for (const r of ALL_RULES) {
    for (const lb of r.legalBasis) set.add(`${lb.law}|${lb.article}`);
  }
  for (const m of ALL_MISSING) {
    for (const lb of m.legalBasis) set.add(`${lb.law}|${lb.article}`);
  }
  return set.size;
}

export { RENT_RULES, RENT_MISSING, LABOR_RULES, LABOR_MISSING, FREELANCE_RULES, FREELANCE_MISSING, PREPAID_RULES, PREPAID_MISSING, GENERAL_RULES, GENERAL_MISSING };

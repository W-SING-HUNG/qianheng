import type {
  ClauseDiff,
  Comparison,
  FindingDelta,
  FindingLite,
  MissingClause,
  MissingDelta,
} from '../../shared/types';
import type { CompareSide } from './types';

function toLite(f: CompareSide['findings'][number]): FindingLite {
  return {
    ruleId: f.ruleId,
    severity: f.severity,
    category: f.category,
    title: f.title,
    clauseRef: f.clauseRef,
    quote: f.quote,
    explanation: f.explanation,
    suggestion: f.suggestion,
    revisedText: f.revisedText,
    negotiationPoint: f.negotiationPoint,
    legalBasis: f.legalBasis,
    estimatedLoss: f.estimatedLoss,
  };
}

function toMissing(m: CompareSide['missingClauses'][number]): MissingClause {
  return {
    id: `${m.ruleId}`,
    reviewId: '',
    ruleId: m.ruleId,
    severity: m.severity,
    title: m.title,
    why: m.why,
    legalBasis: m.legalBasis,
    suggestedText: m.suggestedText,
    accepted: false,
  };
}

function normClause(s: string): string {
  return s.replace(/\s+/g, '').trim();
}

function similarClause(a: string, b: string): boolean {
  const na = normClause(a);
  const nb = normClause(b);
  if (!na || !nb) return false;
  if (na.slice(0, 40) === nb.slice(0, 40)) return true;
  if (na.length >= 16 && nb.length >= 16 && (na.includes(nb) || nb.includes(na))) return true;
  return false;
}

function buildClauseDiffs(base: CompareSide, target: CompareSide): ClauseDiff[] {
  const baseClauses = base.clauses ?? [];
  const targetClauses = target.clauses ?? [];
  if (baseClauses.length === 0 && targetClauses.length === 0) return [];

  const usedTarget = new Set<number>();
  const diffs: ClauseDiff[] = [];

  for (const bc of baseClauses) {
    let ti = targetClauses.findIndex((tc, i) => !usedTarget.has(i) && tc.ref === bc.ref);
    if (ti < 0) {
      ti = targetClauses.findIndex((tc, i) => !usedTarget.has(i) && similarClause(bc.text, tc.text));
    }
    if (ti >= 0) {
      usedTarget.add(ti);
      const tc = targetClauses[ti];
      if (normClause(bc.text) !== normClause(tc.text)) {
        diffs.push({ clauseRef: tc.ref || bc.ref, status: 'modified', before: bc.text, after: tc.text });
      }
    } else {
      diffs.push({ clauseRef: bc.ref, status: 'removed', before: bc.text, after: '' });
    }
  }

  targetClauses.forEach((tc, i) => {
    if (!usedTarget.has(i)) {
      diffs.push({ clauseRef: tc.ref, status: 'added', before: '', after: tc.text });
    }
  });

  return diffs.slice(0, 20);
}

export function compareReviews(base: CompareSide, target: CompareSide): Comparison {
  const baseFindings = new Map<string, FindingLite>();
  for (const f of base.findings) {
    if (!baseFindings.has(f.ruleId)) baseFindings.set(f.ruleId, toLite(f));
  }
  const targetFindings = new Map<string, FindingLite>();
  for (const f of target.findings) {
    if (!targetFindings.has(f.ruleId)) targetFindings.set(f.ruleId, toLite(f));
  }

  const resolved: FindingDelta[] = [];
  const persisting: FindingDelta[] = [];
  const added: FindingDelta[] = [];

  for (const [ruleId, before] of baseFindings) {
    const after = targetFindings.get(ruleId);
    if (!after) {
      resolved.push({
        ruleId,
        title: before.title,
        severity: before.severity,
        category: before.category,
        changeType: 'resolved',
        before,
        after: null,
        changeNote: '新版本已删除或改写相关条款',
      });
    } else {
      const changed = before.quote.trim() !== after.quote.trim() || before.revisedText.trim() !== after.revisedText.trim();
      persisting.push({
        ruleId,
        title: after.title,
        severity: after.severity,
        category: after.category,
        changeType: 'persisting',
        before,
        after,
        changeNote: changed ? '条款表述已调整，但风险点仍需确认' : '该风险仍未消除',
      });
    }
  }
  for (const [ruleId, after] of targetFindings) {
    if (!baseFindings.has(ruleId)) {
      added.push({
        ruleId,
        title: after.title,
        severity: after.severity,
        category: after.category,
        changeType: 'added',
        before: null,
        after,
        changeNote: '新版本新增的风险点',
      });
    }
  }

  const baseMissing = new Map<string, MissingClause>();
  for (const m of base.missingClauses) {
    if (!baseMissing.has(m.ruleId)) baseMissing.set(m.ruleId, toMissing(m));
  }
  const targetMissing = new Map<string, MissingClause>();
  for (const m of target.missingClauses) {
    if (!targetMissing.has(m.ruleId)) targetMissing.set(m.ruleId, toMissing(m));
  }

  const missingResolved: MissingDelta[] = [];
  const missingPersisting: MissingDelta[] = [];
  const missingAdded: MissingDelta[] = [];

  for (const [ruleId, before] of baseMissing) {
    const after = targetMissing.get(ruleId);
    if (!after) {
      missingResolved.push({
        ruleId,
        title: before.title,
        severity: before.severity,
        changeType: 'resolved',
        before,
        after: null,
      });
    } else {
      missingPersisting.push({
        ruleId,
        title: after.title,
        severity: after.severity,
        changeType: 'persisting',
        before,
        after,
      });
    }
  }
  for (const [ruleId, after] of targetMissing) {
    if (!baseMissing.has(ruleId)) {
      missingAdded.push({
        ruleId,
        title: after.title,
        severity: after.severity,
        changeType: 'added',
        before: null,
        after,
      });
    }
  }

  const scoreDelta = target.score - base.score;
  const dir = scoreDelta > 0 ? '提升至' : scoreDelta < 0 ? '下降至' : '保持在';
  const sign = scoreDelta > 0 ? `+${scoreDelta}` : `${scoreDelta}`;
  const summary = `安全分由 ${base.score} ${dir} ${target.score}（${sign}）：已解决 ${resolved.length} 项风险，仍有 ${persisting.length} 项需确认，新增 ${added.length} 项风险。`;

  return {
    baseReviewId: base.id,
    targetReviewId: target.id,
    baseVersion: base.version,
    targetVersion: target.version,
    baseTitle: base.title,
    targetTitle: target.title,
    scoreBefore: base.score,
    scoreAfter: target.score,
    scoreDelta,
    gradeBefore: base.grade,
    gradeAfter: target.grade,
    resolved,
    persisting,
    added,
    missingResolved,
    missingPersisting,
    missingAdded,
    clauseDiffs: buildClauseDiffs(base, target),
    summary,
    generatedAt: new Date().toISOString(),
  };
}

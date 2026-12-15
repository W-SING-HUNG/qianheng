/**
 * 条款库种子：从 server/data/library.ts 读取并幂等 upsert 到 library_items。
 */
import type { DB } from './platform/db';
import { buildLibrarySeeds, LIBRARY_UPDATED_AT } from './data/library';

export function seedLibrary(db: DB): number {
  const seeds = buildLibrarySeeds();
  if (!Array.isArray(seeds)) return 0;

  const upsert = db.prepare(`
    INSERT INTO library_items
      (id, slug, contract_type, category, title, risky_clause, why_risky, legal_basis, safer_clause, negotiation_tip, tags, sort_order, updated_at)
    VALUES
      (@id, @slug, @contractType, @category, @title, @riskyClause, @whyRisky, @legalBasis, @saferClause, @negotiationTip, @tags, @sortOrder, @updatedAt)
    ON CONFLICT(slug) DO UPDATE SET
      contract_type = excluded.contract_type,
      category = excluded.category,
      title = excluded.title,
      risky_clause = excluded.risky_clause,
      why_risky = excluded.why_risky,
      legal_basis = excluded.legal_basis,
      safer_clause = excluded.safer_clause,
      negotiation_tip = excluded.negotiation_tip,
      tags = excluded.tags,
      sort_order = excluded.sort_order,
      updated_at = excluded.updated_at
  `);

  const run = db.transaction((items: typeof seeds) => {
    items.forEach((item, index) => {
      upsert.run({
        id: `lib_${item.slug}`,
        slug: item.slug,
        contractType: item.contractType,
        category: item.category,
        title: item.title,
        riskyClause: item.riskyClause,
        whyRisky: item.whyRisky,
        legalBasis: JSON.stringify(item.legalBasis ?? []),
        saferClause: item.saferClause,
        negotiationTip: item.negotiationTip,
        tags: JSON.stringify(item.tags ?? []),
        sortOrder: index,
        updatedAt: LIBRARY_UPDATED_AT,
      });
    });

    // 清理已下线的旧条目，保证数量与种子一致
    if (items.length > 0) {
      const placeholders = items.map(() => '?').join(',');
      db.prepare(`DELETE FROM library_items WHERE slug NOT IN (${placeholders})`).run(...items.map((i) => i.slug));
    }
  });

  run(seeds);
  return seeds.length;
}

export { LIBRARY_UPDATED_AT };

export type ImportBatchStatus = { id: string; accountId: string | null; filename: string; createdAt: Date };
export type ImportedAccountActivity = { accountId: string | null; batchId: string | null; lastMovement: string | null; count: number };
export type AccountImportStatus = { filename: string; importedAt: Date; importedCount: number; lastMovement: string | null };

/** Only actual uploads older than 30 elapsed days are flagged. */
export function isStatementStale(importedAt: Date | undefined, now: Date): boolean {
  return importedAt !== undefined && now.getTime() - importedAt.getTime() > 30 * 24 * 60 * 60 * 1000;
}

/** A batch can route movements to multiple accounts; zero-row uploads still belong to the selected account. */
export function accountImportStatuses(batches: ImportBatchStatus[], activity: ImportedAccountActivity[]) {
  const result = new Map<string, AccountImportStatus>();
  const byBatch = new Map<string, ImportedAccountActivity[]>();
  for (const row of activity) {
    if (!row.batchId || !row.accountId) continue;
    byBatch.set(row.batchId, [...(byBatch.get(row.batchId) ?? []), row]);
  }
  for (const batch of batches) {
    const rows = byBatch.get(batch.id) ?? [];
    const ids = new Set(rows.map((r) => r.accountId!));
    if (batch.accountId) ids.add(batch.accountId);
    for (const id of ids) {
      const row = rows.find((r) => r.accountId === id);
      const old = result.get(id);
      const lastMovement = [old?.lastMovement, row?.lastMovement].filter((v): v is string => Boolean(v)).sort().at(-1) ?? null;
      if (!old || batch.createdAt.getTime() > old.importedAt.getTime()) result.set(id, { filename: batch.filename, importedAt: batch.createdAt, importedCount: row?.count ?? 0, lastMovement });
      else old.lastMovement = lastMovement;
    }
  }
  return result;
}

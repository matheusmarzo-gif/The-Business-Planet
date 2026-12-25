const LEGACY_STORAGE_PREFIX = 'valdora:commerce-demand:';

type LegacyCommerceDiagnosticsStorage = Pick<Storage, 'length' | 'key' | 'removeItem'>;

export function clearLegacyCommerceDiagnostics(storage: LegacyCommerceDiagnosticsStorage): void {
  const keysToRemove: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key?.startsWith(LEGACY_STORAGE_PREFIX)) keysToRemove.push(key);
  }
  for (const key of keysToRemove) {
    storage.removeItem(key);
  }
}

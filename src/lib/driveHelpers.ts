/**
 * Pure helper math for filtering and formatting Google Drive 3D model files.
 * Kept DOM-free so it is directly testable with node:test.
 */

export function isSupportedModelFile(name: string): boolean {
  return /\.(glb|gltf)$/i.test(name.trim());
}

export function stripModelExtension(name: string): string {
  return name.replace(/\.(glb|gltf)$/i, '').trim() || 'Mech Model';
}

export function formatFileSize(bytes?: number | string | null): string {
  if (bytes === undefined || bytes === null || bytes === '') return 'Size unknown';
  const n = typeof bytes === 'string' ? Number(bytes) : bytes;
  if (!Number.isFinite(n) || n < 0) return 'Size unknown';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function buildDriveModelQuery(folderId?: string | null, searchAll = false): string {
  const extFilter = "(name contains '.glb' or name contains '.gltf' or name contains '.GLB' or name contains '.GLTF')";
  if (searchAll || !folderId) {
    return `trashed = false and mimeType != 'application/vnd.google-apps.folder' and ${extFilter}`;
  }
  return `'${folderId}' in parents and trashed = false and mimeType != 'application/vnd.google-apps.folder' and ${extFilter}`;
}

export function computeTransferPercent(loaded: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((loaded / total) * 100)));
}

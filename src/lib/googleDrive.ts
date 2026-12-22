import { buildDriveModelQuery, computeTransferPercent, isSupportedModelFile } from './driveHelpers';

export const IRONFIELD_FOLDER_NAME = 'IRONFIELD Models';

export interface DriveModelFile {
  id: string;
  name: string;
  sizeBytes: number;
  modifiedTime?: string;
  mimeType?: string;
  parents?: string[];
}

export class DriveAuthError extends Error {
  constructor(message = 'Your Google Drive session expired. Please sign in again.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

async function ensureOk(res: Response): Promise<Response> {
  if (res.status === 401) {
    throw new DriveAuthError();
  }
  if (!res.ok) {
    let detail = `Google Drive error (${res.status})`;
    try {
      const json = (await res.json()) as { error?: { message?: string } };
      if (json?.error?.message) detail = json.error.message;
    } catch {
      // ignore non-JSON body
    }
    throw new Error(detail);
  }
  return res;
}

/**
 * Finds or creates the dedicated "IRONFIELD Models" folder in the user's Google Drive.
 */
export async function ensureModelsFolder(accessToken: string): Promise<string> {
  const q = encodeURIComponent(
    `name = '${IRONFIELD_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
  );
  const searchRes = await ensureOk(
    await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=5`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    }),
  );
  const searchJson = (await searchRes.json()) as { files?: Array<{ id: string; name: string }> };
  if (searchJson.files && searchJson.files.length > 0) {
    return searchJson.files[0].id;
  }

  const createRes = await ensureOk(
    await fetch('https://www.googleapis.com/drive/v3/files', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: IRONFIELD_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }),
  );
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

/**
 * Lists real .glb / .gltf files from the user's Google Drive (either scoped to
 * IRONFIELD Models or across all of My Drive).
 */
export async function listDriveModelFiles(
  accessToken: string,
  folderId: string | null,
  searchAll: boolean,
): Promise<DriveModelFile[]> {
  const q = encodeURIComponent(buildDriveModelQuery(folderId, searchAll));
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime%20desc&pageSize=40&fields=files(id,name,size,modifiedTime,mimeType,parents)`;
  const res = await ensureOk(
    await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    }),
  );
  const json = (await res.json()) as {
    files?: Array<{
      id: string;
      name: string;
      size?: string;
      modifiedTime?: string;
      mimeType?: string;
      parents?: string[];
    }>;
  };
  return (json.files ?? [])
    .filter((f) => isSupportedModelFile(f.name))
    .map((f) => ({
      id: f.id,
      name: f.name,
      sizeBytes: f.size ? Number(f.size) : 0,
      modifiedTime: f.modifiedTime,
      mimeType: f.mimeType,
      parents: f.parents,
    }));
}

/**
 * Streams a .glb/.gltf file from Google Drive with real byte progress reporting
 * so large 50MB–90MB mech models show clear download progress.
 */
export async function downloadDriveModelBlob(
  accessToken: string,
  fileId: string,
  expectedSizeBytes: number,
  onProgress?: (percent: number, loadedBytes: number, totalBytes: number) => void,
): Promise<Blob> {
  const res = await ensureOk(
    await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    }),
  );

  const headerLen = Number(res.headers.get('content-length') || 0);
  const totalBytes = headerLen > 0 ? headerLen : expectedSizeBytes;

  if (!res.body) {
    const blob = await res.blob();
    onProgress?.(100, blob.size, blob.size);
    return blob;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      if (onProgress && totalBytes > 0) {
        onProgress(computeTransferPercent(loaded, totalBytes), loaded, totalBytes);
      }
    }
  }
  onProgress?.(100, loaded, Math.max(loaded, totalBytes));
  return new Blob(chunks as BlobPart[], { type: 'model/gltf-binary' });
}

/**
 * Uploads large .glb/.gltf models (50MB–90MB+) directly to Google Drive using the
 * resumable upload protocol with real upload progress.
 */
export async function uploadDriveModelResumable(
  accessToken: string,
  file: File,
  folderId: string | null,
  onProgress?: (percent: number, loadedBytes: number, totalBytes: number) => void,
): Promise<DriveModelFile> {
  const metadata: Record<string, unknown> = {
    name: file.name,
    mimeType: file.name.toLowerCase().endsWith('.gltf') ? 'model/gltf+json' : 'model/gltf-binary',
  };
  if (folderId) {
    metadata.parents = [folderId];
  }

  const initRes = await ensureOk(
    await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,modifiedTime', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': metadata.mimeType as string,
        'X-Upload-Content-Length': String(file.size),
      },
      body: JSON.stringify(metadata),
    }),
  );

  const sessionUrl = initRes.headers.get('Location');
  if (!sessionUrl) {
    throw new Error('Could not start Google Drive resumable upload.');
  }

  return await new Promise<DriveModelFile>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', sessionUrl, true);
    xhr.setRequestHeader('Content-Type', metadata.mimeType as string);

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        onProgress(computeTransferPercent(evt.loaded, evt.total), evt.loaded, evt.total);
      }
    };

    xhr.onload = () => {
      if (xhr.status === 401) {
        reject(new DriveAuthError());
        return;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText) as {
            id: string;
            name: string;
            size?: string;
            modifiedTime?: string;
          };
          onProgress?.(100, file.size, file.size);
          resolve({
            id: parsed.id,
            name: parsed.name || file.name,
            sizeBytes: parsed.size ? Number(parsed.size) : file.size,
            modifiedTime: parsed.modifiedTime,
          });
        } catch {
          reject(new Error('Upload finished, but could not read the Drive response.'));
        }
      } else {
        reject(new Error(`Upload failed (${xhr.status}). Please try again.`));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading to Google Drive.'));
    xhr.send(file);
  });
}

/**
 * Deletes a file from Google Drive. Call ONLY after explicit user confirmation.
 */
export async function deleteDriveModelFile(accessToken: string, fileId: string): Promise<void> {
  await ensureOk(
    await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    }),
  );
}

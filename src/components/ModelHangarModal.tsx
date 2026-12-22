import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Cloud,
  FolderOpen,
  LogOut,
  RefreshCw,
  Trash2,
  Upload,
  X,
  HardDrive,
  Box,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { MODEL_REGISTRY, REPO_MODEL_FOLDERS } from '../game/modelRegistry';
import type { ModelEntry } from '../game/types';
import { formatFileSize, stripModelExtension } from '../lib/driveHelpers';
import {
  clearCachedDriveToken,
  initGoogleDriveAuth,
  signInWithGoogleDrive,
  signOutGoogleDrive,
} from '../lib/googleAuth';
import {
  deleteDriveModelFile,
  downloadDriveModelBlob,
  DriveAuthError,
  ensureModelsFolder,
  IRONFIELD_FOLDER_NAME,
  listDriveModelFiles,
  uploadDriveModelResumable,
  type DriveModelFile,
} from '../lib/googleDrive';

interface ModelHangarModalProps {
  activeModelName: string;
  modelSource: 'procedural' | 'repo' | 'local' | 'drive';
  modelError: string | null;
  onSelectEntry: (entry: ModelEntry) => void;
  onPickLocalFile: (file: File) => void;
  onLoadBlob: (blob: Blob, name: string, source: 'drive' | 'local') => Promise<boolean>;
  onClose: () => void;
}

type HangarTab = 'drive' | 'device' | 'registry';

export const ModelHangarModal: React.FC<ModelHangarModalProps> = ({
  activeModelName,
  modelSource,
  modelError,
  onSelectEntry,
  onPickLocalFile,
  onLoadBlob,
  onClose,
}) => {
  const localInputRef = useRef<HTMLInputElement>(null);
  const driveUploadRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<HangarTab>('drive');
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const [folderId, setFolderId] = useState<string | null>(null);
  const [searchAllDrive, setSearchAllDrive] = useState(false);
  const [driveFiles, setDriveFiles] = useState<DriveModelFile[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);

  const [transfer, setTransfer] = useState<{
    kind: 'upload' | 'download';
    label: string;
    percent: number;
    detail: string;
  } | null>(null);

  const [pendingDelete, setPendingDelete] = useState<DriveModelFile | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const unsub = initGoogleDriveAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setFolderId(null);
        setDriveFiles([]);
        setIsCheckingAuth(false);
      },
    );
    return unsub;
  }, []);

  const refreshDriveFiles = useCallback(
    async (activeToken: string, allDrive: boolean) => {
      setLoadingList(true);
      setDriveError(null);
      try {
        const fid = allDrive ? folderId : await ensureModelsFolder(activeToken);
        if (fid) setFolderId(fid);
        const files = await listDriveModelFiles(activeToken, fid, allDrive);
        setDriveFiles(files);
      } catch (err) {
        if (err instanceof DriveAuthError) {
          clearCachedDriveToken();
          setToken(null);
          setUser(null);
          setDriveError(err.message);
        } else {
          setDriveError(err instanceof Error ? err.message : 'Could not load your Google Drive files.');
        }
      } finally {
        setLoadingList(false);
      }
    },
    [folderId],
  );

  useEffect(() => {
    if (token && tab === 'drive') {
      void refreshDriveFiles(token, searchAllDrive);
    }
  }, [token, tab, searchAllDrive, refreshDriveFiles]);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setDriveError(null);
    try {
      const res = await signInWithGoogleDrive();
      setUser(res.user);
      setToken(res.accessToken);
    } catch {
      setDriveError('Sign-in was cancelled or blocked. Please allow pop-ups and try again.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOutGoogleDrive();
    setUser(null);
    setToken(null);
    setFolderId(null);
    setDriveFiles([]);
    setDriveError(null);
  };

  const handleUploadToDrive = async (file: File) => {
    if (!token) return;
    setDriveError(null);
    setTransfer({
      kind: 'upload',
      label: `Uploading ${file.name}`,
      percent: 0,
      detail: `0 B / ${formatFileSize(file.size)}`,
    });
    try {
      const fid = folderId ?? (await ensureModelsFolder(token));
      setFolderId(fid);
      await uploadDriveModelResumable(token, file, fid, (percent, loaded, total) => {
        setTransfer({
          kind: 'upload',
          label: `Uploading ${file.name}`,
          percent,
          detail: `${formatFileSize(loaded)} / ${formatFileSize(total)}`,
        });
      });
      await refreshDriveFiles(token, searchAllDrive);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearCachedDriveToken();
        setToken(null);
        setUser(null);
      }
      setDriveError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setTransfer(null);
    }
  };

  const handleLoadFromDrive = async (file: DriveModelFile) => {
    if (!token) return;
    setDriveError(null);
    setTransfer({
      kind: 'download',
      label: `Downloading ${file.name}`,
      percent: 0,
      detail: `0 B / ${formatFileSize(file.sizeBytes)}`,
    });
    try {
      const blob = await downloadDriveModelBlob(
        token,
        file.id,
        file.sizeBytes,
        (percent, loaded, total) => {
          setTransfer({
            kind: 'download',
            label: `Downloading ${file.name}`,
            percent,
            detail: `${formatFileSize(loaded)} / ${formatFileSize(total)}`,
          });
        },
      );
      const ok = await onLoadBlob(blob, stripModelExtension(file.name), 'drive');
      if (ok) {
        onClose();
      }
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearCachedDriveToken();
        setToken(null);
        setUser(null);
      }
      setDriveError(err instanceof Error ? err.message : 'Could not download this model from Drive.');
    } finally {
      setTransfer(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!token || !pendingDelete) return;
    setDeleting(true);
    setDriveError(null);
    try {
      await deleteDriveModelFile(token, pendingDelete.id);
      setDriveFiles((prev) => prev.filter((f) => f.id !== pendingDelete.id));
      setPendingDelete(null);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearCachedDriveToken();
        setToken(null);
        setUser(null);
      }
      setDriveError(err instanceof Error ? err.message : 'Could not delete this file.');
    } finally {
      setDeleting(false);
    }
  };

  const sourceLabel =
    modelSource === 'drive'
      ? 'Google Drive'
      : modelSource === 'local'
        ? 'This device'
        : modelSource === 'repo'
          ? 'Repo asset'
          : 'Built-in';

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[rgba(14,20,28,0.68)] p-4"
      role="dialog"
      aria-label="Model hangar"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden border border-white/22 bg-[rgba(22,30,39,0.97)] text-[#edf2f7]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/12 px-6 pt-5 pb-4">
          <div>
            <h2 className="font-display text-xl font-bold tracking-[0.1em] uppercase">Model Hangar</h2>
            <p className="mt-1 text-xs text-[#b4c4d2]">
              Active: <strong className="text-white">{activeModelName}</strong> · {sourceLabel}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close model hangar"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center border border-white/18 text-white/80 hover:bg-white/10 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Clean segmented tabs */}
        <div className="flex items-center gap-1 border-b border-white/12 bg-[rgba(15,21,28,0.6)] px-6 py-2">
          <button
            type="button"
            onClick={() => setTab('drive')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
              tab === 'drive' ? 'bg-[#38e8ff] text-[#0d1c24]' : 'text-[#b8c7d4] hover:text-white'
            }`}
          >
            <Cloud className="h-3.5 w-3.5" />
            Google Drive
          </button>
          <button
            type="button"
            onClick={() => setTab('device')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
              tab === 'device' ? 'bg-[#38e8ff] text-[#0d1c24]' : 'text-[#b8c7d4] hover:text-white'
            }`}
          >
            <HardDrive className="h-3.5 w-3.5" />
            This Device
          </button>
          <button
            type="button"
            onClick={() => setTab('registry')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
              tab === 'registry' ? 'bg-[#38e8ff] text-[#0d1c24]' : 'text-[#b8c7d4] hover:text-white'
            }`}
          >
            <Box className="h-3.5 w-3.5" />
            Built-in / Repo
          </button>
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto px-6 py-5">
          {tab === 'drive' && (
            <div>
              {isCheckingAuth ? (
                <div className="py-10 text-center text-xs text-[#9db0c0]">Checking Google Drive connection...</div>
              ) : !token ? (
                <div className="border border-white/15 bg-white/4 p-5">
                  <div className="text-sm font-semibold text-white">Store large 3D models in Google Drive</div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#b4c4d2]">
                    GitHub blocks big 50MB–90MB model uploads on mobile. Connect Google Drive to upload, store, and
                    load your .glb and .gltf mech files directly into the arena.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleSignIn()}
                    disabled={isSigningIn}
                    className="mt-4 inline-flex items-center gap-3 rounded-sm border border-[#747775] bg-white px-4 py-2.5 text-sm font-medium text-[#1f1f1f] transition hover:bg-[#f1f3f4] disabled:opacity-60 cursor-pointer"
                  >
                    <svg viewBox="0 0 48 48" className="h-4 w-4 shrink-0" aria-hidden="true">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    </svg>
                    {isSigningIn ? 'Signing in...' : 'Sign in with Google'}
                  </button>
                  {driveError && (
                    <p className="mt-3 text-xs font-medium text-[#ff9385]" role="alert">
                      {driveError}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Account strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3 text-xs">
                    <span className="text-[#c8d5e0]">
                      Connected as <strong className="text-white">{user?.email ?? user?.displayName ?? 'Google user'}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      className="inline-flex items-center gap-1 text-[#b4c4d2] hover:text-white cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign out
                    </button>
                  </div>

                  {/* Upload & filter bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <input
                        ref={driveUploadRef}
                        type="file"
                        accept=".glb,.gltf"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleUploadToDrive(file);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        disabled={Boolean(transfer)}
                        onClick={() => driveUploadRef.current?.click()}
                        className="inline-flex items-center gap-1.5 bg-[#38e8ff] px-3.5 py-2 text-xs font-bold text-[#0e1b22] transition hover:bg-[#6df0ff] disabled:opacity-50 cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Upload .glb to Drive
                      </button>
                      <button
                        type="button"
                        aria-label="Refresh Drive files"
                        disabled={loadingList || Boolean(transfer)}
                        onClick={() => void refreshDriveFiles(token, searchAllDrive)}
                        className="inline-flex h-8 w-8 items-center justify-center border border-white/20 text-[#d4e0ea] hover:bg-white/10 disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
                      </button>
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs text-[#b8c8d6] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={searchAllDrive}
                        onChange={(e) => setSearchAllDrive(e.target.checked)}
                        className="accent-[#38e8ff]"
                      />
                      Search all Drive .glb files
                    </label>
                  </div>

                  {/* Transfer progress bar (for 50MB-90MB uploads/downloads) */}
                  {transfer && (
                    <div className="border border-[#38e8ff]/40 bg-[#38e8ff]/10 p-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-white">{transfer.label}</span>
                        <span className="shrink-0 font-mono text-[#7cf7ff] tabular-nums">{transfer.percent}%</span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden bg-white/12">
                        <div
                          className="h-full bg-[#38e8ff] transition-[width] duration-150"
                          style={{ width: `${transfer.percent}%` }}
                        />
                      </div>
                      <div className="mt-1 text-[11px] text-[#b4c4d2] tabular-nums">{transfer.detail}</div>
                    </div>
                  )}

                  {driveError && (
                    <div className="border border-[#ff9385]/40 bg-[#ff9385]/10 px-3 py-2 text-xs text-[#ffb0a6]" role="alert">
                      {driveError}
                    </div>
                  )}

                  {modelError && (
                    <div className="border border-[#ff9385]/40 bg-[#ff9385]/10 px-3 py-2 text-xs text-[#ffb0a6]" role="alert">
                      {modelError}
                    </div>
                  )}

                  {/* Real Drive files list */}
                  <div className="space-y-2">
                    {loadingList ? (
                      <div className="space-y-2 py-2">
                        <div className="h-14 w-full animate-pulse bg-white/6" />
                        <div className="h-14 w-full animate-pulse bg-white/6" />
                      </div>
                    ) : driveFiles.length === 0 ? (
                      <div className="border border-dashed border-white/20 px-4 py-6 text-center text-xs text-[#a8bac9]">
                        {searchAllDrive
                          ? 'No .glb or .gltf files were found anywhere in your Google Drive yet.'
                          : `No .glb models inside "${IRONFIELD_FOLDER_NAME}" yet. Upload one above or tick "Search all Drive .glb files".`}
                      </div>
                    ) : (
                      driveFiles.map((file) => (
                        <div
                          key={file.id}
                          className="flex items-center justify-between gap-3 border border-white/14 bg-white/4 px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-white">{file.name}</div>
                            <div className="text-[11px] text-[#9fb1c0] tabular-nums">
                              {formatFileSize(file.sizeBytes)}
                              {file.modifiedTime ? ` · ${new Date(file.modifiedTime).toLocaleDateString()}` : ''}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <button
                              type="button"
                              disabled={Boolean(transfer)}
                              onClick={() => void handleLoadFromDrive(file)}
                              className="border border-[#38e8ff]/60 bg-[#38e8ff]/16 px-3 py-1.5 text-xs font-semibold text-[#c9fbff] hover:bg-[#38e8ff]/28 disabled:opacity-50 cursor-pointer"
                            >
                              Load
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${file.name} from Google Drive`}
                              disabled={Boolean(transfer)}
                              onClick={() => setPendingDelete(file)}
                              className="flex h-8 w-8 items-center justify-center border border-white/15 text-[#c8d4de] hover:border-[#ff8e80]/50 hover:text-[#ff9b8f] disabled:opacity-50 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'device' && (
            <div className="border border-dashed border-white/28 bg-white/5 p-5">
              <div className="text-sm font-semibold text-white">Try a .glb model from this device</div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#b4c4d2]">
                Pick a .glb or .gltf file right from your phone or computer. It loads immediately in the arena
                without uploading anywhere, auto-scaled to 5.2m tall.
              </p>
              <input
                ref={localInputRef}
                type="file"
                accept=".glb,.gltf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onPickLocalFile(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => localInputRef.current?.click()}
                className="mt-4 inline-flex items-center gap-2 bg-[#38e8ff] px-4 py-2 text-xs font-bold text-[#0e1b22] transition hover:bg-[#6df0ff] cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Choose .glb / .gltf File
              </button>
              {modelError && (
                <p className="mt-3 text-xs font-medium text-[#ff9385]" role="alert">
                  {modelError}
                </p>
              )}
            </div>
          )}

          {tab === 'registry' && (
            <div>
              <div className="text-xs font-semibold tracking-wide text-[#9db0c0]">Registered models</div>
              <div className="mt-2 flex flex-col gap-2">
                {MODEL_REGISTRY.map((entry) => {
                  const isSelected = activeModelName === entry.name;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => onSelectEntry(entry)}
                      className={`flex w-full items-center justify-between border px-3.5 py-2.5 text-left transition cursor-pointer ${
                        isSelected
                          ? 'border-[#38e8ff]/70 bg-[#38e8ff]/12 text-white'
                          : 'border-white/15 bg-white/5 text-[#d4dfe8] hover:bg-white/10'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-semibold">{entry.name}</div>
                        <div className="text-[11px] text-[#9fb1c0]">{entry.notes}</div>
                      </div>
                      <span className="ml-3 shrink-0 text-[11px] font-semibold">{isSelected ? 'Active' : 'Use'}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-5 border-t border-white/12 pt-4 text-xs text-[#adc0cf]">
                <div className="flex items-center gap-1.5 font-semibold text-white">
                  <FolderOpen className="h-3.5 w-3.5" />
                  Small models in your GitHub repo (under 25MB)
                </div>
                <div className="mt-2 space-y-1 font-mono text-[11px] text-[#d5e3ed]">
                  <div>{REPO_MODEL_FOLDERS.mechs}</div>
                  <div>{REPO_MODEL_FOLDERS.weapons}</div>
                  <div>{REPO_MODEL_FOLDERS.props}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Explicit Delete Confirmation Modal (Mandatory for destructive Drive actions) */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-[rgba(8,12,18,0.72)] p-4"
          role="alertdialog"
          aria-label="Confirm delete from Google Drive"
          onClick={(e) => {
            e.stopPropagation();
            if (!deleting) setPendingDelete(null);
          }}
        >
          <div
            className="w-full max-w-sm border border-[#ff9385]/40 bg-[rgba(24,32,40,0.98)] p-5 text-[#eef3f7]"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-lg font-bold">Delete from Google Drive?</h3>
            <p className="mt-2 text-xs leading-relaxed text-[#c2d0dc]">
              This will permanently delete <strong className="text-white">{pendingDelete.name}</strong> (
              {formatFileSize(pendingDelete.sizeBytes)}) from your Google Drive. This cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                className="border border-white/22 px-3.5 py-2 text-xs font-semibold text-[#dce6ee] hover:bg-white/10 disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="bg-[#d9534f] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#e56460] disabled:opacity-50 cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Delete File'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

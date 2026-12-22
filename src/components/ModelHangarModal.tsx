import React, { useRef } from 'react';
import { FolderOpen, Upload, X } from 'lucide-react';
import { MODEL_REGISTRY, REPO_MODEL_FOLDERS } from '../game/modelRegistry';
import type { ModelEntry } from '../game/types';

interface ModelHangarModalProps {
  activeModelName: string;
  modelSource: 'procedural' | 'repo' | 'local';
  modelError: string | null;
  onSelectEntry: (entry: ModelEntry) => void;
  onPickLocalFile: (file: File) => void;
  onClose: () => void;
}

/**
 * Plain-English model drop-in panel so the user can:
 * 1) Test any local .glb/.gltf file immediately in the arena before pushing to GitHub
 * 2) See the exact repo folders where future models should be uploaded
 * 3) Switch between registered models in modelRegistry.ts
 */
export const ModelHangarModal: React.FC<ModelHangarModalProps> = ({
  activeModelName,
  modelSource,
  modelError,
  onSelectEntry,
  onPickLocalFile,
  onClose,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[rgba(14,20,28,0.62)] p-4"
      role="dialog"
      aria-label="Model hangar"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg border border-white/22 bg-[rgba(22,30,39,0.96)] p-6 text-[#edf2f7]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold tracking-[0.1em] uppercase">Model Hangar</h2>
            <p className="mt-1 text-xs text-[#b4c4d2]">
              Active: <strong className="text-white">{activeModelName}</strong> ·{' '}
              {modelSource === 'local' ? 'Local preview' : modelSource === 'repo' ? 'Repo asset' : 'Built-in'}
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

        {/* Instant local GLB preview */}
        <div className="mt-5 border border-dashed border-white/28 bg-white/5 p-4">
          <div className="text-sm font-semibold text-white">Try a .glb model right now</div>
          <p className="mt-1 text-xs text-[#b4c4d2]">
            Pick a .glb or .gltf file from your device. It will auto-scale to 5.2m tall and stand flush on the arena floor.
          </p>
          <input
            ref={inputRef}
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
            onClick={() => inputRef.current?.click()}
            className="mt-3 inline-flex items-center gap-2 bg-[#38e8ff] px-4 py-2 text-xs font-bold text-[#0e1b22] transition hover:bg-[#6df0ff] cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            Choose .glb / .gltf File
          </button>
          {modelError && (
            <p className="mt-2.5 text-xs font-medium text-[#ff9385]" role="alert">
              {modelError}
            </p>
          )}
        </div>

        {/* Registered models list */}
        <div className="mt-5">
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
                  <span className="ml-3 shrink-0 text-[11px] font-semibold">
                    {isSelected ? 'Active' : 'Use'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* GitHub upload folder guide */}
        <div className="mt-5 border-t border-white/12 pt-4 text-xs text-[#adc0cf]">
          <div className="flex items-center gap-1.5 font-semibold text-white">
            <FolderOpen className="h-3.5 w-3.5" />
            Where to upload models in your GitHub repo
          </div>
          <div className="mt-2 space-y-1 font-mono text-[11px] text-[#d5e3ed]">
            <div>{REPO_MODEL_FOLDERS.mechs}</div>
            <div>{REPO_MODEL_FOLDERS.weapons}</div>
            <div>{REPO_MODEL_FOLDERS.props}</div>
          </div>
        </div>
      </div>
    </div>
  );
};

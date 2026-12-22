import React from 'react';
import { Box, Home, Play, RotateCcw } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface PauseModalProps {
  activeModelName: string;
  targetsHit: number;
  onResume: () => void;
  onReset: () => void;
  onOpenModels: () => void;
  onTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  activeModelName,
  targetsHit,
  onResume,
  onReset,
  onOpenModels,
  onTitle,
}) => {
  return (
    <div
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[rgba(14,20,28,0.56)] p-4"
      role="dialog"
      aria-label="Game paused"
    >
      <div className="w-full max-w-sm border border-white/22 bg-[rgba(24,33,42,0.94)] p-6 text-[#edf2f7]">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold tracking-[0.12em] uppercase">Paused</h2>
          <PWAInstallButton />
        </div>

        <div className="mt-4 flex items-center justify-between border-y border-white/12 py-3 text-xs text-[#b8c7d4]">
          <span>Frame: {activeModelName}</span>
          <span className="tabular-nums">Hits: {targetsHit}</span>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="flex w-full items-center justify-center gap-2 bg-[#e8eff5] py-2.5 font-display text-sm font-bold tracking-[0.12em] text-[#17212b] uppercase hover:bg-white cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            Resume
          </button>
          <button
            type="button"
            onClick={onOpenModels}
            className="flex w-full items-center justify-center gap-2 border border-white/22 bg-white/8 py-2.5 text-xs font-semibold hover:bg-white/16 cursor-pointer"
          >
            <Box className="h-4 w-4" />
            Model Hangar (.GLB)
          </button>
          <button
            type="button"
            onClick={onReset}
            className="flex w-full items-center justify-center gap-2 border border-white/22 bg-white/8 py-2.5 text-xs font-semibold hover:bg-white/16 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Reset Position
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="flex w-full items-center justify-center gap-2 border border-white/16 bg-transparent py-2 text-xs font-medium text-[#c2d0dc] hover:bg-white/8 cursor-pointer"
          >
            <Home className="h-3.5 w-3.5" />
            Back to Title
          </button>
        </div>
      </div>
    </div>
  );
};

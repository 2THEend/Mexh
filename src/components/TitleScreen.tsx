import React from 'react';
import { Box, Play } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  activeModelName: string;
  onStart: () => void;
  onOpenModels: () => void;
}

/**
 * Full-bleed live-world title screen:
 * Keeps the hero mech completely visible in the right/center of the misty arena,
 * placing the bespoke SVG wordmark and primary Start action in the calm left space.
 */
export const TitleScreen: React.FC<TitleScreenProps> = ({ activeModelName, onStart, onOpenModels }) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10">
      {/* Subtle atmospheric contrast scrim along left and bottom edges */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            'linear-gradient(90deg, rgba(16,24,32,0.52) 0%, rgba(16,24,32,0.22) 34%, rgba(16,24,32,0) 60%), linear-gradient(0deg, rgba(14,21,28,0.46) 0%, rgba(14,21,28,0) 22%)',
        }}
      />
      {/* Top-right subtle install button only */}
      <div className="flex justify-end">
        <PWAInstallButton />
      </div>

      {/* Left calm negative-space lockup */}
      <div className="pointer-events-auto max-w-md bg-[rgba(18,26,34,0.34)] p-6 sm:bg-transparent sm:p-0">
        <svg viewBox="0 0 380 86" className="h-16 w-auto sm:h-20" role="img" aria-label="IRONFIELD">
          {/* Geometric armored crest bar */}
          <path d="M0 10 L36 10 L46 22 L0 22 Z" fill="#d46854" />
          <path d="M52 10 L132 10 L124 22 L52 22 Z" fill="rgba(232,240,246,0.78)" />
          <text
            x="0"
            y="72"
            fill="#f4f7fa"
            fontSize="58"
            fontWeight="700"
            letterSpacing="5"
            style={{
              fontFamily: 'Chakra Petch, sans-serif',
              filter: 'drop-shadow(0 3px 14px rgba(10,16,24,0.52))',
            }}
          >
            IRONFIELD
          </text>
        </svg>

        <div className="mt-2 text-sm font-medium text-[#eef3f7] hud-text-shadow">
          Active frame: {activeModelName}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="inline-flex items-center gap-2.5 bg-[#e6edf2] px-6 py-3 font-display text-sm font-bold tracking-[0.14em] text-[#17212b] uppercase transition hover:bg-white cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            Enter Arena
          </button>
          <button
            type="button"
            onClick={onOpenModels}
            className="inline-flex items-center gap-2 border border-white/40 bg-[rgba(20,28,36,0.58)] px-5 py-3 text-xs font-semibold tracking-wide text-white transition hover:bg-[rgba(32,44,56,0.78)] cursor-pointer"
          >
            <Box className="h-4 w-4" />
            Models
          </button>
        </div>
      </div>

      {/* Flat borderless bottom control hint line */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-[#eef3f7]/90 hud-text-shadow">
        <span>WASD Move</span>
        <span aria-hidden="true">·</span>
        <span>Space Jump</span>
        <span aria-hidden="true">·</span>
        <span>Shift Boost</span>
        <span aria-hidden="true">·</span>
        <span>Q Weapon Wheel</span>
        <span aria-hidden="true">·</span>
        <span>F Fire</span>
      </div>
    </div>
  );
};

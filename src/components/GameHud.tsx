import React, { useRef, useState } from 'react';
import { Box, Crosshair, Layers, Pause, Volume2, VolumeX, ArrowUp } from 'lucide-react';
import { getWeaponBySlot } from '../game/weaponWheelMath';
import type { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onPause: () => void;
  onToggleMute: () => void;
  onOpenModels: () => void;
  onToggleWheel: () => void;
  onVirtualStick: (x: number, y: number) => void;
  onFirePress: (down: boolean) => void;
  onJump: () => void;
}

const COMPASS_LABELS: Array<{ deg: number; label: string }> = [
  { deg: 0, label: 'N' },
  { deg: 45, label: 'NE' },
  { deg: 90, label: 'E' },
  { deg: 135, label: 'SE' },
  { deg: 180, label: 'S' },
  { deg: 225, label: 'SW' },
  { deg: 270, label: 'W' },
  { deg: 315, label: 'NW' },
];

function signedAngleDiff(a: number, b: number): number {
  let d = (b - a + 540) % 360 - 180;
  if (d < -180) d += 360;
  return d;
}

/**
 * World-matched minimalist mech HUD inspired directly by Reference Image 2:
 * - Subtle angled edge framing hairlines
 * - Top-center compass heading strip
 * - Top-right compact pause / mute / models buttons
 * - Bottom-center diegetic amber (Hull) & ice-blue (Boost) curved arc gauges
 * - Bottom-left circular frosted thumbstick ring
 * - Bottom-right circular Fire/Action button with curved heat arc + Jump & Wheel buttons
 * Uses zero CSS backdrop-filter so software WebGL renders crisply and fast.
 */
export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onPause,
  onToggleMute,
  onOpenModels,
  onToggleWheel,
  onVirtualStick,
  onFirePress,
  onJump,
}) => {
  const stickRef = useRef<HTMLDivElement>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const stickActiveRef = useRef(false);

  const weapon = getWeaponBySlot(hud.activeSlot);
  const hullRatio = Math.max(0, Math.min(1, hud.hull / hud.maxHull));
  const boostRatio = Math.max(0, Math.min(1, hud.boost / hud.maxBoost));
  const heatRatio = Math.max(0, Math.min(1, hud.heat / 100));

  const updateStick = (clientX: number, clientY: number) => {
    const rect = stickRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnobOffset({ x: dx, y: dy });
    onVirtualStick(dx / maxR, dy / maxR);
  };

  const resetStick = () => {
    stickActiveRef.current = false;
    setKnobOffset({ x: 0, y: 0 });
    onVirtualStick(0, 0);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {/* Subtle angled left & right cockpit hairline framing brackets */}
      <svg className="pointer-events-none fixed inset-0 h-full w-full" preserveAspectRatio="none" viewBox="0 0 1440 900" aria-hidden="true">
        <line x1="62" y1="145" x2="34" y2="760" stroke="rgba(255,255,255,0.42)" strokeWidth="1.2" />
        <circle cx="62" cy="145" r="2.2" fill="rgba(255,255,255,0.6)" />
        <line x1="1378" y1="145" x2="1406" y2="760" stroke="rgba(255,255,255,0.42)" strokeWidth="1.2" />
        <circle cx="1378" cy="145" r="2.2" fill="rgba(255,255,255,0.6)" />
      </svg>

      {/* Top-Center Compact Compass Heading Tape */}
      <div className="absolute top-3.5 left-1/2 flex -translate-x-1/2 flex-col items-center">
        <div className="relative h-6 w-64 overflow-hidden sm:w-80">
          {COMPASS_LABELS.map((item) => {
            const diff = signedAngleDiff(hud.headingDeg, item.deg);
            if (Math.abs(diff) > 68) return null;
            const pct = 50 + (diff / 68) * 46;
            const isCenter = Math.abs(diff) < 12;
            return (
              <div
                key={item.label}
                style={{ left: `${pct}%` }}
                className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
              >
                <span
                  className={`font-display text-[11px] font-semibold tracking-wider hud-text-shadow ${
                    isCenter ? 'text-white' : 'text-white/65'
                  }`}
                >
                  {item.label}
                </span>
                <span className={`mt-0.5 block w-px ${isCenter ? 'h-2 bg-white' : 'h-1.5 bg-white/45'}`} />
              </div>
            );
          })}
        </div>
        <div className="h-px w-24 bg-white/45" />
      </div>

      {/* Top-Left Compact Practice Readout */}
      <div className="absolute top-4 left-5 flex items-baseline gap-4 hud-text-shadow">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/75">Targets</div>
          <div className="font-display text-xl leading-tight font-bold text-white tabular-nums">{hud.targetsActive}</div>
        </div>
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/75">Hits</div>
          <div className="font-display text-xl leading-tight font-bold text-white tabular-nums">{hud.targetsHit}</div>
        </div>
      </div>

      {/* Top-Right Compact Utility Controls (Mute / Models / Pause) */}
      <div className="pointer-events-auto absolute top-4 right-5 flex items-center gap-2">
        <button
          type="button"
          tabIndex={-1}
          aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/22 bg-[rgba(22,30,38,0.6)] text-white transition hover:bg-[rgba(34,46,58,0.82)] cursor-pointer"
        >
          {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label="Open model hangar"
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenModels();
          }}
          className="flex h-10 items-center gap-1.5 rounded-lg border border-white/22 bg-[rgba(22,30,38,0.6)] px-3 text-xs font-semibold text-white transition hover:bg-[rgba(34,46,58,0.82)] whitespace-nowrap cursor-pointer"
        >
          <Box className="h-4 w-4" />
          <span className="hidden sm:inline">Models</span>
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label="Pause game"
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/22 bg-[rgba(22,30,38,0.72)] text-white transition hover:bg-[rgba(34,46,58,0.9)] cursor-pointer"
        >
          <Pause className="h-4 w-4 fill-current" />
        </button>
      </div>

      {/* Center Minimal Aim Reticle + Hit Feedback */}
      <div className="pointer-events-none fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
        <div className="relative flex h-7 w-7 items-center justify-center">
          <div className="h-1.5 w-1.5 rounded-full bg-white shadow-[0_0_6px_rgba(12,20,28,0.85)]" />
          <span className="absolute top-0 h-1.5 w-px bg-white/75" />
          <span className="absolute bottom-0 h-1.5 w-px bg-white/75" />
          <span className="absolute left-0 h-px w-1.5 bg-white/75" />
          <span className="absolute right-0 h-px w-1.5 bg-white/75" />
        </div>
        {hud.lastHitLabel && (
          <div className="font-display absolute top-8 left-1/2 -translate-x-1/2 whitespace-nowrap text-xs font-bold tracking-wider text-[#ffcf87] hud-text-shadow">
            {hud.lastHitLabel}
          </div>
        )}
      </div>

      {/* Bottom-Center Diegetic Curved Hull (Amber) & Boost (Ice-Blue) Arcs + Speed */}
      <div className="pointer-events-none absolute bottom-4 left-1/2 flex -translate-x-1/2 flex-col items-center">
        <div className="-mb-3 flex items-baseline gap-1.5 hud-text-shadow">
          <span className="font-display text-2xl font-bold leading-none text-white tabular-nums hud-stroke">{hud.speedMs}</span>
          <span className="text-[11px] font-semibold tracking-[0.14em] text-white/90">m/s</span>
        </div>
        <svg viewBox="0 0 280 54" className="h-11 w-60 sm:w-72" aria-hidden="true">
          {/* Background thin tracks */}
          <path d="M 16 14 Q 82 48 134 46" fill="none" stroke="rgba(12,18,26,0.62)" strokeWidth="5" strokeLinecap="round" />
          <path d="M 264 14 Q 198 48 146 46" fill="none" stroke="rgba(12,18,26,0.62)" strokeWidth="5" strokeLinecap="round" />

          {/* Left Hull Arc (Warm Amber) */}
          <path
            d="M 16 14 Q 82 48 134 46"
            fill="none"
            stroke="#f5a65b"
            strokeWidth="4.6"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray={`${hullRatio * 100} 100`}
          />
          {/* Right Boost Energy Arc (Ice Blue) */}
          <path
            d="M 264 14 Q 198 48 146 46"
            fill="none"
            stroke={hud.boosting ? '#d2f6ff' : '#68c8ff'}
            strokeWidth="4.6"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray={`${boostRatio * 100} 100`}
          />
        </svg>
        <div className="-mt-1 text-[11px] font-semibold tracking-wide text-white/92 hud-text-shadow">
          {hud.overheated ? 'Cooling weapons' : `${weapon.name} · Drag screen to look`}
        </div>
      </div>

      {/* Bottom-Left Frosted Virtual Thumbstick Ring (matching Reference Image 2) */}
      <div
        ref={stickRef}
        role="application"
        aria-label="Movement thumbstick"
        className="pointer-events-auto absolute bottom-6 left-6 flex h-28 w-28 items-center justify-center rounded-full border border-white/55 bg-[rgba(18,28,36,0.28)] touch-none sm:h-32 sm:w-32"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          stickActiveRef.current = true;
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (stickActiveRef.current) {
            updateStick(e.clientX, e.clientY);
          }
        }}
        onPointerUp={resetStick}
        onPointerCancel={resetStick}
      >
        <div className="h-[74%] w-[74%] rounded-full border border-white/25" />
        <div
          style={{ transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)` }}
          className="absolute h-10 w-10 rounded-full border border-white/70 bg-[rgba(232,242,250,0.28)]"
        />
      </div>

      {/* Bottom-Right Primary Action Cluster (Weapon Wheel + Jump + Fire with curved heat arc) */}
      <div className="pointer-events-auto absolute right-6 bottom-6 flex items-end gap-3">
        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Open weapon wheel"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleWheel();
            }}
            className="flex h-12 w-12 items-center justify-center rounded-full border border-white/35 bg-[rgba(22,32,42,0.58)] text-white transition hover:bg-[rgba(36,54,70,0.8)] cursor-pointer"
            title="Weapon Wheel (Q)"
          >
            <Layers className="h-5 w-5" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Jump or hover"
            onPointerDown={(e) => {
              e.currentTarget.blur();
              onJump();
            }}
            className="flex h-12 w-12 items-center justify-center rounded-full border border-white/35 bg-[rgba(22,32,42,0.58)] text-white transition hover:bg-[rgba(36,54,70,0.8)] cursor-pointer"
            title="Jump (Space)"
          >
            <ArrowUp className="h-5 w-5" />
          </button>
        </div>

        {/* Large circular Fire button with curved heat arc (matching Reference Image 2) */}
        <button
          type="button"
          tabIndex={-1}
          aria-label="Fire active weapon"
          onPointerDown={(e) => {
            e.currentTarget.blur();
            onFirePress(true);
          }}
          onPointerUp={() => onFirePress(false)}
          onPointerLeave={() => onFirePress(false)}
          onPointerCancel={() => onFirePress(false)}
          className="relative flex h-24 w-24 items-center justify-center rounded-full border border-white/45 bg-[rgba(20,30,40,0.54)] text-white transition active:scale-95 cursor-pointer sm:h-28 sm:w-28"
        >
          <svg viewBox="0 0 100 100" className="pointer-events-none absolute -inset-1.5 h-[calc(100%+12px)] w-[calc(100%+12px)] -rotate-90" aria-hidden="true">
            <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="2.4" />
            <circle
              cx="50"
              cy="50"
              r="46"
              fill="none"
              stroke={hud.overheated ? '#ff6b5a' : '#50e4ff'}
              strokeWidth="3.8"
              strokeLinecap="round"
              pathLength="100"
              strokeDasharray={`${Math.max(8, (1 - heatRatio) * 72)} 100`}
            />
          </svg>
          <div className="flex flex-col items-center">
            <Crosshair className="h-7 w-7" />
            <span className="font-display mt-0.5 text-[10px] font-semibold tracking-[0.16em] uppercase">
              {hud.overheated ? 'Cool' : 'Fire'}
            </span>
          </div>
        </button>
      </div>
    </div>
  );
};

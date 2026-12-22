import React, { useRef } from 'react';
import { selectWheelSlotFromOffset, WEAPON_LOADOUT } from '../game/weaponWheelMath';
import type { WeaponSlotIndex } from '../game/types';

interface RadialWeaponWheelProps {
  activeSlot: WeaponSlotIndex;
  hoveredSlot: WeaponSlotIndex;
  onHoverSlot: (slot: WeaponSlotIndex) => void;
  onSelectSlot: (slot: WeaponSlotIndex) => void;
  onClose: () => void;
}

const WeaponSilhouette: React.FC<{ kind: 'pulse' | 'rail'; active: boolean }> = ({ kind, active }) => {
  const stroke = active ? '#ebfcff' : 'rgba(205, 224, 236, 0.72)';
  const fill = active ? 'rgba(18, 46, 56, 0.72)' : 'rgba(20, 32, 42, 0.56)';
  if (kind === 'pulse') {
    return (
      <svg viewBox="0 0 96 56" className="h-11 w-20" aria-hidden="true">
        <path
          d="M12 20 L22 14 L56 14 L64 10 L72 14 L84 18 L84 26 L70 30 L64 46 L52 46 L50 32 L30 32 L22 30 L12 26 Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <line x1="28" y1="22" x2="66" y2="22" stroke={stroke} strokeWidth="1.5" opacity="0.85" />
        <circle cx="42" cy="22" r="4.2" fill="none" stroke={stroke} strokeWidth="1.5" />
        <line x1="20" y1="18" x2="20" y2="28" stroke={stroke} strokeWidth="1.5" />
        <line x1="24" y1="17" x2="24" y2="29" stroke={stroke} strokeWidth="1.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 112 56" className="h-11 w-24" aria-hidden="true">
      <path
        d="M8 24 L26 17 L88 17 L102 22 L102 28 L86 30 L74 30 L68 45 L56 45 L54 31 L24 31 L8 28 Z"
        fill={fill}
        stroke={stroke}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <line x1="16" y1="23" x2="94" y2="23" stroke={stroke} strokeWidth="1.6" />
      <rect x="44" y="13" width="18" height="4" fill="none" stroke={stroke} strokeWidth="1.5" />
      <line x1="76" y1="17" x2="76" y2="30" stroke={stroke} strokeWidth="1.4" />
    </svg>
  );
};

/**
 * Radial 4-slot frosted-slate weapon wheel matching our reference visual:
 * - Outer translucent slate bezel with hairline border
 * - Top category arc (LT / Med / Weapons / Shield / RT)
 * - 4 separated quadrant slices: active/hovered sector illuminated in crisp cyan
 * - Unused slots visibly labeled "EMPTY" ready for future weapon models
 */
export const RadialWeaponWheel: React.FC<RadialWeaponWheelProps> = ({
  activeSlot,
  hoveredSlot,
  onHoverSlot,
  onSelectSlot,
  onClose,
}) => {
  const wheelRef = useRef<HTMLDivElement>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = wheelRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = e.clientX - (rect.left + rect.width * 0.5);
    const dy = e.clientY - (rect.top + rect.height * 0.5);
    const slot = selectWheelSlotFromOffset(dx, dy, 26, hoveredSlot);
    onHoverSlot(slot);
  };

  const renderSlice = (slot: WeaponSlotIndex, pathD: string, labelPos: { x: number; y: number }, arrowPath: string) => {
    const spec = WEAPON_LOADOUT[slot];
    const isHighlighted = hoveredSlot === slot;
    const isEquipped = activeSlot === slot && !spec.empty;
    return (
      <g
        key={slot}
        role="button"
        tabIndex={0}
        aria-label={spec.empty ? `Empty weapon slot ${slot + 1}` : `Select ${spec.name}`}
        onPointerEnter={() => onHoverSlot(slot)}
        onClick={(e) => {
          e.stopPropagation();
          onSelectSlot(slot);
          if (!spec.empty) onClose();
        }}
        className="cursor-pointer outline-none"
      >
        <path
          d={pathD}
          fill={
            isHighlighted
              ? 'url(#cyanActiveSlice)'
              : isEquipped
                ? 'rgba(56, 200, 224, 0.22)'
                : 'rgba(34, 48, 56, 0.72)'
          }
          stroke={isHighlighted ? '#7cf7ff' : 'rgba(210, 226, 238, 0.24)'}
          strokeWidth={isHighlighted ? 2.4 : 1.2}
          filter={isHighlighted ? 'url(#subtleCyanEdge)' : undefined}
        />
        {/* Inner directional indicator wedge matching reference wheel hub */}
        <path
          d={arrowPath}
          fill={isHighlighted ? '#d8ffff' : 'rgba(18, 28, 35, 0.78)'}
          stroke={isHighlighted ? '#5ceeff' : 'rgba(140, 165, 180, 0.16)'}
          strokeWidth="1"
        />
        {/* ForeignObject holds crisp vector silhouettes or EMPTY copy */}
        <foreignObject x={labelPos.x - 62} y={labelPos.y - 34} width="124" height="68" className="pointer-events-none">
          <div className="flex h-full w-full flex-col items-center justify-center text-center">
            {spec.empty ? (
              <span className="font-display text-sm font-semibold tracking-[0.22em] text-[rgba(175,194,206,0.52)]">
                EMPTY
              </span>
            ) : (
              <>
                <WeaponSilhouette kind={spec.id === 'pulse-rifle' ? 'pulse' : 'rail'} active={isHighlighted || isEquipped} />
                <span
                  className={`font-display mt-0.5 text-[11px] font-semibold tracking-[0.12em] uppercase ${
                    isHighlighted ? 'text-white' : 'text-[rgba(222,235,244,0.82)]'
                  }`}
                >
                  {spec.name}
                </span>
              </>
            )}
          </div>
        </foreignObject>
      </g>
    );
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[rgba(18,28,36,0.42)]"
      onClick={onClose}
      onPointerMove={handlePointerMove}
      role="dialog"
      aria-label="Weapon selection wheel"
    >
      <div
        ref={wheelRef}
        className="relative h-[360px] w-[360px] sm:h-[420px] sm:w-[420px]"
        onClick={(e) => e.stopPropagation()}
      >
        <svg viewBox="0 0 400 400" className="h-full w-full drop-shadow-[0_18px_40px_rgba(8,14,20,0.45)]">
          <defs>
            <radialGradient id="wheelOuterRim" cx="50%" cy="35%" r="65%">
              <stop offset="0%" stopColor="rgba(165, 184, 198, 0.56)" />
              <stop offset="100%" stopColor="rgba(96, 114, 126, 0.52)" />
            </radialGradient>
            <radialGradient id="cyanActiveSlice" cx="50%" cy="62%" r="72%">
              <stop offset="0%" stopColor="rgba(82, 244, 255, 0.88)" />
              <stop offset="52%" stopColor="rgba(42, 186, 204, 0.68)" />
              <stop offset="100%" stopColor="rgba(28, 128, 146, 0.52)" />
            </radialGradient>
            <filter id="subtleCyanEdge" x="-15%" y="-15%" width="130%" height="130%">
              <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#48f0ff" floodOpacity="0.65" />
            </filter>
          </defs>

          {/* Outer frosted bezel ring */}
          <circle cx="200" cy="200" r="192" fill="url(#wheelOuterRim)" stroke="rgba(235, 244, 250, 0.6)" strokeWidth="1.5" />
          <circle cx="200" cy="200" r="144" fill="rgba(20, 30, 38, 0.36)" stroke="rgba(210, 226, 236, 0.16)" strokeWidth="1" />

          {/* Top header legend matching Reference Image 1 (LT · Icons · WEAPONS · RT) */}
          <g transform="translate(200, 30)" className="pointer-events-none">
            <rect x="-78" y="-2" width="22" height="14" rx="3" fill="none" stroke="rgba(28,40,50,0.65)" strokeWidth="1.4" transform="rotate(-18 -67 5)" />
            <text x="-67" y="9" textAnchor="middle" fill="rgba(20,32,42,0.85)" fontSize="8.5" fontWeight="700" transform="rotate(-18 -67 5)">
              Q
            </text>

            <rect x="56" y="-2" width="22" height="14" rx="3" fill="none" stroke="rgba(28,40,50,0.65)" strokeWidth="1.4" transform="rotate(18 67 5)" />
            <text x="67" y="9" textAnchor="middle" fill="rgba(20,32,42,0.85)" fontSize="8.5" fontWeight="700" transform="rotate(18 67 5)">
              R
            </text>

            {/* Small weapon crest icon */}
            <path d="M-8 -10 L6 -10 L10 -6 L3 -6 L1 2 L-4 2 L-3 -5 L-8 -6 Z" fill="#e8fbff" />
            <text
              x="0"
              y="18"
              textAnchor="middle"
              fill="#f4fbff"
              fontSize="11.5"
              fontWeight="700"
              letterSpacing="2.2"
              style={{ fontFamily: 'Chakra Petch, sans-serif' }}
            >
              WEAPONS
            </text>
          </g>

          {/* Top Slice (0): Pulse Rifle */}
          {renderSlice(
            0,
            'M 200 186 L 108 94 A 136 136 0 0 1 292 94 Z',
            { x: 200, y: 112 },
            'M 191 178 L 191 166 L 200 156 L 209 166 L 209 178 Z',
          )}

          {/* Left Slice (1): Rail Lance */}
          {renderSlice(
            1,
            'M 186 200 L 94 292 A 136 136 0 0 1 94 108 Z',
            { x: 112, y: 200 },
            'M 178 191 L 166 191 L 156 200 L 166 209 L 178 209 Z',
          )}

          {/* Bottom Slice (2): EMPTY */}
          {renderSlice(
            2,
            'M 200 214 L 292 306 A 136 136 0 0 1 108 306 Z',
            { x: 200, y: 288 },
            'M 191 222 L 191 234 L 200 244 L 209 234 L 209 222 Z',
          )}

          {/* Right Slice (3): EMPTY */}
          {renderSlice(
            3,
            'M 214 200 L 306 108 A 136 136 0 0 1 306 292 Z',
            { x: 288, y: 200 },
            'M 222 191 L 234 191 L 244 200 L 234 209 L 222 209 Z',
          )}
        </svg>

        {/* Bottom quick close hint */}
        <div className="pointer-events-none absolute -bottom-7 left-0 right-0 text-center text-xs font-medium text-[#e4edf4] hud-text-shadow">
          Click a weapon or press Q / Esc to close
        </div>
      </div>
    </div>
  );
};

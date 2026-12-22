import { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { ModelHangarModal } from './components/ModelHangarModal';
import { PauseModal } from './components/PauseModal';
import { RadialWeaponWheel } from './components/RadialWeaponWheel';
import { TitleScreen } from './components/TitleScreen';
import { MechArenaEngine } from './game/engine/MechArenaEngine';
import type { HudSnapshot, ModelEntry } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  hull: 100,
  maxHull: 100,
  boost: 100,
  maxBoost: 100,
  heat: 0,
  overheated: false,
  speedMs: 0,
  headingDeg: 0,
  grounded: true,
  boosting: false,
  activeSlot: 0,
  wheelOpen: false,
  hoveredWheelSlot: 0,
  fireCooldownRatio: 0,
  targetsActive: 6,
  targetsHit: 0,
  muted: false,
  activeModelName: 'Vanguard Mk-I (Built-in)',
  modelSource: 'procedural',
  modelError: null,
  lastHitLabel: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<MechArenaEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [hangarOpen, setHangarOpen] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    const engine = new MechArenaEngine(
      container,
      (snapshot) => {
        setHud(snapshot);
      },
      autostart,
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelectModelEntry = (entry: ModelEntry) => {
    void engineRef.current?.loadModelFromUrl(
      entry.url,
      entry.name,
      entry.targetHeightMeters,
      entry.rotationOffsetY,
    );
  };

  const handlePickLocalFile = (file: File) => {
    void engineRef.current?.loadModelFromFile(file);
  };

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#9caab5]">
      {/* Isolated WebGL canvas mount so React HUD updates never tear down the 3D scene */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {hud.phase === 'title' && !hangarOpen && (
        <TitleScreen
          activeModelName={hud.activeModelName}
          onStart={() => engineRef.current?.startPlaying()}
          onOpenModels={() => setHangarOpen(true)}
        />
      )}

      {hud.phase === 'playing' && (
        <GameHud
          hud={hud}
          onPause={() => engineRef.current?.setPhase('paused')}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onOpenModels={() => setHangarOpen(true)}
          onToggleWheel={() => engineRef.current?.setWheelOpen(!hud.wheelOpen)}
          onVirtualStick={(x, y) => engineRef.current?.setVirtualStick(x, y)}
          onFirePress={(down) => engineRef.current?.setFirePressed(down)}
          onJump={() => engineRef.current?.triggerJump()}
        />
      )}

      {hud.phase === 'playing' && hud.wheelOpen && (
        <RadialWeaponWheel
          activeSlot={hud.activeSlot}
          hoveredSlot={hud.hoveredWheelSlot}
          onHoverSlot={(slot) => engineRef.current?.setHoveredWheelSlot(slot)}
          onSelectSlot={(slot) => engineRef.current?.selectWeapon(slot)}
          onClose={() => engineRef.current?.setWheelOpen(false)}
        />
      )}

      {hud.phase === 'paused' && !hangarOpen && (
        <PauseModal
          activeModelName={hud.activeModelName}
          targetsHit={hud.targetsHit}
          onResume={() => engineRef.current?.setPhase('playing')}
          onReset={() => {
            engineRef.current?.resetPosition();
            engineRef.current?.setPhase('playing');
          }}
          onOpenModels={() => setHangarOpen(true)}
          onTitle={() => engineRef.current?.setPhase('title')}
        />
      )}

      {hangarOpen && (
        <ModelHangarModal
          activeModelName={hud.activeModelName}
          modelSource={hud.modelSource}
          modelError={hud.modelError}
          onSelectEntry={handleSelectModelEntry}
          onPickLocalFile={handlePickLocalFile}
          onLoadBlob={(blob, name, source) =>
            engineRef.current ? engineRef.current.loadModelFromBlob(blob, name, source) : Promise.resolve(false)
          }
          onClose={() => setHangarOpen(false)}
        />
      )}
    </main>
  );
}

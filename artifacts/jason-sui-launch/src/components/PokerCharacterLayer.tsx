import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Html, useAnimations, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import './poker-character-layer.css';

type CharacterAction = 'idle' | 'deal' | 'look' | 'celebrate';

const baseUrl = import.meta.env.BASE_URL || '/';
const ANIMATION_LIBRARY_URL = `${baseUrl}characters/mesh2motion-human-animations.glb`;
const SKETCHFAB_MODELS = {
  jason: {
    label: 'JASON',
    title: 'GTA 6 Jason character on Sketchfab',
    embed: 'https://sketchfab.com/models/09d34f386e96450b94fe2f9e80085d33/embed?autostart=1&preload=1&ui_infos=0&ui_watermark=0&ui_stop=0&ui_theatre=1&ui_controls=0&ui_settings=0&ui_help=0&ui_annotations=0&transparent=1',
    source: 'https://sketchfab.com/3d-models/gta-6-jason-grand-theft-auto-vi-09d34f386e96450b94fe2f9e80085d33',
  },
  lucia: {
    label: 'LUCIA',
    title: 'GTA 6 Lucia character on Sketchfab',
    embed: 'https://sketchfab.com/models/9b78319ffbb74892844e262d2003ab5e/embed?autostart=1&preload=1&ui_infos=0&ui_watermark=0&ui_stop=0&ui_theatre=1&ui_controls=0&ui_settings=0&ui_help=0&ui_annotations=0&transparent=1',
    source: 'https://sketchfab.com/3d-models/gta-6-lucia-grand-theft-auto-vi-9b78319ffbb74892844e262d2003ab5e',
  },
} as const;
type SketchfabModelId = keyof typeof SKETCHFAB_MODELS;
const modelSeats: Array<{ id: SketchfabModelId; label: string; className: string }> = [
  { id: 'jason', label: 'JASON / SEAT 01', className: 'poker-sketchfab-seat-left' },
  { id: 'lucia', label: 'LUCIA / SEAT 06', className: 'poker-sketchfab-seat-right' },
];
const CHARACTER_ASSETS = [
  `${baseUrl}characters/mesh2motion-male.glb`,
  `${baseUrl}characters/mesh2motion-female.glb`,
  `${baseUrl}characters/mesh2motion-male-10.glb`,
  `${baseUrl}characters/mesh2motion-female-31.glb`,
  `${baseUrl}characters/mesh2motion-male.glb`,
  `${baseUrl}characters/mesh2motion-female.glb`,
] as const;

const characterSpots = [
  { id: 'aqua', url: CHARACTER_ASSETS[0], position: [-3.75, -0.82, -0.08] as [number, number, number], rotation: [0, 0.38, 0] as [number, number, number], scale: 0.68 },
  { id: 'nova', url: CHARACTER_ASSETS[1], position: [-2.15, -0.62, -0.38] as [number, number, number], rotation: [0, 0.18, 0] as [number, number, number], scale: 0.67 },
  { id: 'cipher', url: CHARACTER_ASSETS[2], position: [-0.72, -0.54, -0.52] as [number, number, number], rotation: [0, 0.06, 0] as [number, number, number], scale: 0.64 },
  { id: 'ace', url: CHARACTER_ASSETS[3], position: [0.72, -0.54, -0.52] as [number, number, number], rotation: [0, -0.06, 0] as [number, number, number], scale: 0.64 },
  { id: 'rook', url: CHARACTER_ASSETS[4], position: [2.15, -0.62, -0.38] as [number, number, number], rotation: [0, -0.18, 0] as [number, number, number], scale: 0.67 },
  { id: 'wisp', url: CHARACTER_ASSETS[5], position: [3.75, -0.82, -0.08] as [number, number, number], rotation: [0, -0.38, 0] as [number, number, number], scale: 0.68 },
];

const seatedPlayers = [
  { id: 'aqua', name: 'AQUA', stack: '18.4K', image: `${baseUrl}poker-actor-aqua.png`, className: 'aqua' },
  { id: 'nova', name: 'NOVA', stack: '22.3K', image: `${baseUrl}poker-actor-nova.png`, className: 'nova' },
  { id: 'cipher', name: 'CIPHER', stack: '19.8K', image: `${baseUrl}poker-actor-cipher.png`, className: 'cipher' },
  { id: 'ace', name: 'ACE', stack: '17.9K', image: `${baseUrl}poker-actor-ace.png`, className: 'ace' },
  { id: 'rook', name: 'ROOK', stack: '14.6K', image: `${baseUrl}poker-actor-nova.png`, className: 'rook' },
  { id: 'wisp', name: 'WISP', stack: '26.1K', image: `${baseUrl}poker-actor-aqua.png`, className: 'wisp' },
] as const;

function animationForAction(name: string, requested: CharacterAction) {
  const normalized = name.toLowerCase();
  const matchers: Record<CharacterAction, RegExp[]> = {
    idle: [/crouch_idle/, /idle_a/, /idle_subtle/, /idle/],
    deal: [/interact/, /consume/, /chest_open/, /idle_rail_call/],
    look: [/idle_talking/, /idle_rail/, /idle/],
    celebrate: [/dance_simple/, /dance/, /victory/],
  };
  return matchers[requested].find((matcher) => matcher.test(normalized)) ? name : null;
}

function RiggedCharacter({
  url,
  action,
  position,
  rotation,
  scale,
}: {
  url: string;
  action: CharacterAction;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
}) {
  const group = useRef<THREE.Group>(null);
  const { scene } = useGLTF(url);
  const { animations } = useGLTF(ANIMATION_LIBRARY_URL);
  const { actions, names } = useAnimations(animations, group);
  const clonedScene = useMemo(() => SkeletonUtils.clone(scene), [scene]);
  const selectedName = names.map((name) => animationForAction(name, action)).find(Boolean) || names[0];

  useEffect(() => {
    const selected = selectedName ? actions[selectedName] : undefined;
    if (!selected) return;

    Object.values(actions).forEach((clip) => clip?.stop());
    selected.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(0.24).play();
    return () => {
      selected.fadeOut(0.2);
    };
  }, [action, actions, selectedName]);

  return (
    <group ref={group} position={position} rotation={rotation} scale={scale}>
      <primitive object={clonedScene} />
    </group>
  );
}

function RigLoading() {
  return <Html center className="poker-rig-loading">LOADING CC0 RIGS</Html>;
}

function RigStage({ action }: { action: CharacterAction }) {
  return (
    <>
      <ambientLight intensity={1.8} color="#c5d8ff" />
      <directionalLight position={[-3, 4, 4]} intensity={3.2} color="#67c7ff" />
      <directionalLight position={[4, 2, -1]} intensity={2.3} color="#ff2dbd" />
      <spotLight position={[0, 5, 3]} angle={0.55} penumbra={0.8} intensity={4} color="#ffdf5d" />
      {characterSpots.map((spot) => <RiggedCharacter key={spot.id} action={action} {...spot} />)}
    </>
  );
}

function supportsWebGL() {
  if (typeof document === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export function PokerCharacterLayer({ action }: { action: CharacterAction }) {
  const [webglSupported] = useState(supportsWebGL);
  const [displayMode, setDisplayMode] = useState<'sketchfab' | 'rigged'>('sketchfab');
  const [sketchfabModel, setSketchfabModel] = useState<SketchfabModelId>('jason');
  const activeSketchfabModel = SKETCHFAB_MODELS[sketchfabModel];

  return (
    <div className={`poker-character-layer ${webglSupported ? 'has-webgl' : 'is-static'} poker-character-layer-mode-${displayMode} poker-character-layer-action-${action}`} aria-label="Six seated poker players">
      <div className="poker-seated-player-layer" aria-hidden="true">
        {seatedPlayers.map((player, index) => (
          <div className={`poker-static-player poker-static-player-${player.className}`} key={player.id}>
            <img src={player.image} alt="" />
            <div className="poker-static-player-rail">
              <span><i />{player.name}</span>
              <strong>{player.stack}</strong>
            </div>
            <div className="poker-static-player-chips"><i /><i /><i /></div>
            {index === 2 && <b className="poker-static-player-focus">YOUR TABLE</b>}
          </div>
        ))}
      </div>
      {displayMode === 'sketchfab' ? (
        <div className="poker-sketchfab-seats" aria-label="Hosted Sketchfab poker players">
          {modelSeats.map((seat) => {
            const model = SKETCHFAB_MODELS[seat.id];
            return (
              <div className={`poker-sketchfab-seat ${seat.className}`} key={seat.id}>
                <iframe
                  src={model.embed}
                  title={model.title}
                  allow="autoplay; fullscreen; xr-spatial-tracking"
                  allowFullScreen
                  loading="eager"
                  aria-label={seat.label}
                />
              </div>
            );
          })}
        </div>
      ) : webglSupported ? (
        <Canvas
          className="poker-character-canvas"
          camera={{ position: [0, 0.82, 9], fov: 26 }}
          dpr={[1, 1.5]}
          gl={{ alpha: true, antialias: true }}
        >
          <Suspense fallback={<RigLoading />}>
            <RigStage action={action} />
          </Suspense>
        </Canvas>
      ) : (
        <div className="poker-rig-fallback" role="status">
          <strong>3D RIG PREVIEW UNAVAILABLE</strong>
          <span>WebGL is disabled in this browser preview. The CC0 Mesh2Motion rig remains ready for a WebGL-capable browser.</span>
        </div>
      )}
      <div className="poker-rig-dock">
        <div className="poker-rig-dock-heading">
          <span>CHARACTER SOURCE / LIVE PREVIEW</span>
          <span className="poker-rig-dock-action">{action.toUpperCase()}</span>
        </div>
        <p className="poker-character-source-copy">
          {displayMode === 'sketchfab'
            ? 'Creator-hosted Jason model. Interact with the viewer to inspect the rig.'
            : 'Local CC0 rig fallback. Poker actions drive the motion clips.'}
        </p>
        <div className="poker-character-source-actions">
          <button type="button" className={displayMode === 'sketchfab' ? 'is-active' : ''} onClick={() => setDisplayMode('sketchfab')}>LIVE MODEL</button>
          <button type="button" className={displayMode === 'rigged' ? 'is-active' : ''} onClick={() => setDisplayMode('rigged')}>LOCAL RIG</button>
          <button type="button" className={sketchfabModel === 'jason' ? 'is-active' : ''} onClick={() => { setSketchfabModel('jason'); setDisplayMode('sketchfab'); }}>JASON</button>
          <button type="button" className={sketchfabModel === 'lucia' ? 'is-active' : ''} onClick={() => { setSketchfabModel('lucia'); setDisplayMode('sketchfab'); }}>LUCIA</button>
          <a href={activeSketchfabModel.source} target="_blank" rel="noreferrer">OPEN SOURCE ↗</a>
        </div>
      </div>
    </div>
  );
}

useGLTF.preload(ANIMATION_LIBRARY_URL);
CHARACTER_ASSETS.forEach((url) => useGLTF.preload(url));
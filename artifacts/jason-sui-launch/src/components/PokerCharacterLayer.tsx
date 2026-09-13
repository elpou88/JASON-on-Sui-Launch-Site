import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { useAnimations, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import './poker-character-layer.css';

type CharacterAction = 'idle' | 'deal' | 'look' | 'celebrate';

const baseUrl = import.meta.env.BASE_URL || '/';
const ANIMATION_LIBRARY_URL = `${baseUrl}characters/mesh2motion-human-animations.glb`;
const CHARACTER_ASSETS = [
  `${baseUrl}characters/mesh2motion-male.glb`,
  `${baseUrl}characters/mesh2motion-female.glb`,
] as const;

const sideCharacterSpots = {
  jason: { url: CHARACTER_ASSETS[0], position: [0, -1.05, 0] as [number, number, number], rotation: [0, 0.18, 0] as [number, number, number], scale: 0.7 },
  lucia: { url: CHARACTER_ASSETS[1], position: [0, -1.05, 0] as [number, number, number], rotation: [0, -0.18, 0] as [number, number, number], scale: 0.7 },
} as const;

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

function RigStage({ action, character }: { action: CharacterAction; character: keyof typeof sideCharacterSpots }) {
  const spot = sideCharacterSpots[character];
  return (
    <>
      <ambientLight intensity={1.8} color="#c5d8ff" />
      <directionalLight position={[-3, 4, 4]} intensity={3.2} color="#67c7ff" />
      <directionalLight position={[4, 2, -1]} intensity={2.3} color="#ff2dbd" />
      <spotLight position={[0, 5, 3]} angle={0.55} penumbra={0.8} intensity={4} color="#ffdf5d" />
      <RiggedCharacter action={action} {...spot} />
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

export function PokerCharacterLayer({ action, character = 'jason' }: { action: CharacterAction; character?: keyof typeof sideCharacterSpots }) {
  const [webglSupported] = useState(supportsWebGL);

  return (
    <div className={`poker-character-layer poker-character-layer-character-${character} poker-character-layer-action-${action}`} aria-label={`${character.toUpperCase()} poker character`}>
      {webglSupported ? (
        <Canvas
          className="poker-character-canvas"
          camera={{ position: [0, 0.25, 7], fov: 34 }}
          dpr={[1, 1.5]}
          gl={{ alpha: true, antialias: true }}
        >
          <Suspense fallback={null}>
            <RigStage action={action} character={character} />
          </Suspense>
        </Canvas>
      ) : (
        <div className="poker-character-fallback" aria-hidden="true">
          <div className="poker-character-fallback-figure">
            <i className="poker-character-fallback-head" />
            <i className="poker-character-fallback-body" />
            <i className="poker-character-fallback-arm poker-character-fallback-arm-near" />
            <i className="poker-character-fallback-arm poker-character-fallback-arm-far" />
            <i className="poker-character-fallback-leg poker-character-fallback-leg-near" />
            <i className="poker-character-fallback-leg poker-character-fallback-leg-far" />
          </div>
          <strong>{character.toUpperCase()} / SIDE SEAT</strong>
        </div>
      )}
    </div>
  );
}

useGLTF.preload(ANIMATION_LIBRARY_URL);
CHARACTER_ASSETS.forEach((url) => useGLTF.preload(url));
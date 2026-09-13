import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Html, useAnimations, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import './poker-character-layer.css';

type CharacterAction = 'idle' | 'deal' | 'look' | 'celebrate';

const baseUrl = import.meta.env.BASE_URL || '/';
const ANIMATION_LIBRARY_URL = `${baseUrl}characters/mesh2motion-human-animations.glb`;
const CHARACTER_ASSETS = [
  `${baseUrl}characters/mesh2motion-male.glb`,
  `${baseUrl}characters/mesh2motion-female.glb`,
  `${baseUrl}characters/mesh2motion-male-10.glb`,
  `${baseUrl}characters/mesh2motion-female-31.glb`,
] as const;

const characterSpots = [
  { id: 'aqua', url: CHARACTER_ASSETS[0], position: [-3.15, -0.52, -0.25] as [number, number, number], rotation: [0, 0.18, 0] as [number, number, number], scale: 0.82 },
  { id: 'nova', url: CHARACTER_ASSETS[1], position: [-1.35, -0.44, -0.45] as [number, number, number], rotation: [0, 0.06, 0] as [number, number, number], scale: 0.78 },
  { id: 'cipher', url: CHARACTER_ASSETS[2], position: [1.35, -0.44, -0.45] as [number, number, number], rotation: [0, -0.06, 0] as [number, number, number], scale: 0.78 },
  { id: 'ace', url: CHARACTER_ASSETS[3], position: [3.15, -0.52, -0.25] as [number, number, number], rotation: [0, -0.18, 0] as [number, number, number], scale: 0.82 },
];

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

  return (
    <div className="poker-character-layer" aria-label="Free CC0 rigged character layer">
      {webglSupported ? (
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
    </div>
  );
}

useGLTF.preload(ANIMATION_LIBRARY_URL);
CHARACTER_ASSETS.forEach((url) => useGLTF.preload(url));
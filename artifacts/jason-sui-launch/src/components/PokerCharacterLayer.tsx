import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, useAnimations, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import './poker-character-layer.css';

type CharacterAction = 'idle' | 'deal' | 'look' | 'celebrate';

type PredictionResponse = {
  id?: string;
  status?: string;
  rawStatus?: string;
  stage?: 'model' | 'rigging';
  progress?: number;
  output?: unknown;
  error?: unknown;
};

function errorMessage(value: unknown, fallback: string) {
  return typeof value === 'string' ? value : fallback;
}

const DEFAULT_CHARACTER_URL = 'https://raw.githubusercontent.com/TreyAirman7/ThreeJS_Models/main/female_human_1_with_walk_animation.glb';
const CHARACTER_ASSETS = [
  `${import.meta.env.BASE_URL}characters/female-walk.glb`,
  `${import.meta.env.BASE_URL}characters/female-jog.glb`,
  `${import.meta.env.BASE_URL}characters/male-two.glb`,
  `${import.meta.env.BASE_URL}characters/male-three.glb`,
] as const;
const DEFAULT_MODEL_VERSION = 'v3.1-20260211';
const TERMINAL_STATUSES = new Set(['succeeded', 'failed', 'canceled', 'cancelled']);

const characterSpots = [
  { id: 'aqua', url: CHARACTER_ASSETS[0], position: [-2.75, 0.16, 0] as [number, number, number], rotation: [0, 0.24, 0] as [number, number, number], scale: 0.58, motionPhase: 0 },
  { id: 'nova', url: CHARACTER_ASSETS[1], position: [-1.18, 0.34, -0.3] as [number, number, number], rotation: [0, 0.1, 0] as [number, number, number], scale: 0.52, motionPhase: 1.3 },
  { id: 'cipher', url: CHARACTER_ASSETS[2], position: [1.18, 0.34, -0.3] as [number, number, number], rotation: [0, -0.1, 0] as [number, number, number], scale: 0.52, motionPhase: 2.6 },
  { id: 'ace', url: CHARACTER_ASSETS[3], position: [2.75, 0.16, 0] as [number, number, number], rotation: [0, -0.24, 0] as [number, number, number], scale: 0.58, motionPhase: 3.9 },
];

function findOutputUrl(value: unknown): string | null {
  if (typeof value === 'string' && /^https?:\/\//i.test(value)) return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      const url = findOutputUrl(item);
      if (url) return url;
    }
    return null;
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of ['pbr_model', 'base_model', 'glb', 'model', 'file', 'url', 'output']) {
      const url = findOutputUrl(record[key]);
      if (url) return url;
    }
  }
  return null;
}

function actionForName(name: string, requested: CharacterAction) {
  const normalized = name.toLowerCase();
  const matchers: Record<CharacterAction, RegExp[]> = {
    idle: [/idle/, /stand/],
    deal: [/deal/, /reach/, /wave/],
    look: [/look/, /turn/, /inspect/, /idle/],
    celebrate: [/celebr/, /dance/, /jump/, /victory/],
  };
  return matchers[requested].find((matcher) => matcher.test(normalized)) ? name : null;
}

function RiggedCharacter({
  url,
  action,
  position,
  rotation,
  scale,
  motionPhase,
}: {
  url: string;
  action: CharacterAction;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
  motionPhase: number;
}) {
  const group = useRef<THREE.Group>(null);
  const { scene, animations } = useGLTF(url);
  const { actions, names } = useAnimations(animations, group);
  const clonedScene = useMemo(() => SkeletonUtils.clone(scene), [scene]);
  const gestureBones = useMemo(() => {
    const bones: Array<{ bone: THREE.Bone; rest: THREE.Euler }> = [];
    clonedScene.traverse((object) => {
      if (object.type !== 'Bone' || !/(hand|forearm|arm|wrist|shoulder)/i.test(object.name)) return;
      bones.push({ bone: object as THREE.Bone, rest: object.rotation.clone() });
    });
    return bones.slice(0, 8);
  }, [clonedScene]);
  const selectedName = names
    .map((name) => actionForName(name, action))
    .find(Boolean)
    || names.find((name) => /(idle|stand|deal|reach|look|turn|inspect|celebr|dance|jump|victory)/i.test(name));

  useEffect(() => {
    const selected = selectedName ? actions[selectedName] : undefined;
    if (!selected) return;

    Object.values(actions).forEach((clip) => clip?.stop());
    selected.reset().fadeIn(0.24).play();
    return () => {
      selected.fadeOut(0.2);
    };
  }, [action, actions, selectedName]);

  useFrame(({ clock }) => {
    if (!group.current) return;
    const time = clock.getElapsedTime() * 1.15 + motionPhase;
    group.current.position.y = position[1] + Math.sin(time) * 0.035;
    group.current.rotation.y = rotation[1] + Math.sin(time * 0.72) * 0.055;

    const isAction = action !== 'idle';
    const gestureAmount = isAction ? 0.18 : 0.065;
    gestureBones.forEach(({ bone, rest }, index) => {
      bone.rotation.copy(rest);
      bone.rotation.z += Math.sin(time * 1.25 + index * 0.7) * gestureAmount * (index % 2 ? 0.7 : 1);
      bone.rotation.x += Math.cos(time * 0.9 + motionPhase + index) * gestureAmount * 0.35;
    });
  });

  return (
    <group ref={group} position={position} rotation={rotation} scale={scale}>
      <primitive object={clonedScene} />
    </group>
  );
}

function RigLoading() {
  return <Html center className="poker-rig-loading">LOADING RIG</Html>;
}

function RigStage({ url, action }: { url: string; action: CharacterAction }) {
  return (
    <>
      <ambientLight intensity={1.8} color="#c5d8ff" />
      <directionalLight position={[-3, 4, 4]} intensity={3.2} color="#67c7ff" />
      <directionalLight position={[4, 2, -1]} intensity={2.3} color="#ff2dbd" />
      <spotLight position={[0, 5, 3]} angle={0.55} penumbra={0.8} intensity={4} color="#ffdf5d" />
      {characterSpots.map((spot) => (
        <RiggedCharacter key={spot.id} action={action} {...spot} url={spot.url || url} />
      ))}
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
  const [assetUrl, setAssetUrl] = useState(DEFAULT_CHARACTER_URL);
  const [modelVersion, setModelVersion] = useState(DEFAULT_MODEL_VERSION);
  const [prompt, setPrompt] = useState('realistic stylish casino poker player, full body, neutral stance, clean silhouette, game-ready character');
  const [imageUrl, setImageUrl] = useState('');
  const [status, setStatus] = useState('4 FREE HUMAN 3D RIGS · POKER MOTION');
  const [isGenerating, setIsGenerating] = useState(false);
  const [dockOpen, setDockOpen] = useState(false);

  async function generateRig(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsGenerating(true);
    setDockOpen(true);
      setStatus('STARTING TRIPO3D MODEL TASK…');

    try {
      const basePath = import.meta.env.BASE_URL || '/';
      const response = await fetch(`${basePath}api-server/api/tripo3d/rigs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modelVersion,
          prompt,
          ...(imageUrl.trim() ? { imageUrl: imageUrl.trim() } : {}),
        }),
      });
      const created = await response.json() as PredictionResponse;
      if (!response.ok) throw new Error(errorMessage(created.error, 'Tripo3D rejected the rig task.'));
      if (!created.id) throw new Error('Tripo3D did not return a rig task id.');

      let prediction = created;
      let predictionId = created.id;
      let attempts = 0;
      while (!prediction.output && prediction.status && !TERMINAL_STATUSES.has(prediction.status) && attempts < 90) {
        await new Promise((resolve) => window.setTimeout(resolve, 2500));
        const pollResponse = await fetch(`${basePath}api-server/api/tripo3d/rigs/${encodeURIComponent(predictionId)}`, { cache: 'no-store' });
        prediction = await pollResponse.json() as PredictionResponse;
        if (!pollResponse.ok) throw new Error(errorMessage(prediction.error, 'Could not read Tripo3D task status.'));
        predictionId = prediction.id || predictionId;
        attempts += 1;
        const stage = prediction.stage === 'rigging' ? 'RIGGING' : 'MODEL';
        const progress = typeof prediction.progress === 'number' ? ` · ${prediction.progress}%` : '';
        setStatus(`GENERATING ${stage}${progress}`);
      }

      if (prediction.status !== 'succeeded') {
        throw new Error(errorMessage(prediction.error, 'The Tripo3D rig task did not succeed.'));
      }
      const nextUrl = findOutputUrl(prediction.output);
      if (!nextUrl) throw new Error('Tripo3D succeeded but did not return a downloadable model URL.');

      setAssetUrl(nextUrl);
      setStatus('TRIPO3D RIG ACTIVE · OUTPUT URL LOADED');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not generate the rig.');
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <div className="poker-character-layer" aria-label="3D rigged character layer">
      {webglSupported ? (
        <Canvas
          className="poker-character-canvas"
          camera={{ position: [0, 1.2, 8], fov: 30 }}
          dpr={[1, 1.5]}
          gl={{ alpha: true, antialias: true }}
        >
          <Suspense fallback={<RigLoading />}>
            <RigStage url={assetUrl} action={action} />
          </Suspense>
        </Canvas>
      ) : (
        <div className="poker-rig-fallback" role="status">
          <strong>3D RIG PREVIEW UNAVAILABLE</strong>
          <span>WebGL is disabled in this browser preview. The generated GLB asset pipeline remains ready for a WebGL-capable browser.</span>
        </div>
      )}
      <div className="poker-rig-badge">
        <span className="poker-rig-live-dot" />
        <strong>3D RIG LAYER</strong>
        <small>{status}</small>
      </div>
      {dockOpen ? (
        <div className="poker-rig-dock">
          <div className="poker-rig-dock-heading">
            <span>FREE ASSET MODE</span>
            <button type="button" className="poker-rig-dock-close" onClick={() => setDockOpen(false)} aria-label="Close asset pipeline">×</button>
          </div>
          <p className="poker-rig-free-copy">
             FOUR DIFFERENT HUMAN GLBS ARE ACTIVE, ONE PER SEAT. PAID AI GENERATION IS DISABLED, SO THIS TABLE WILL NOT SPEND CREDITS.
          </p>
        </div>
      ) : (
        <button type="button" className="poker-rig-dock-toggle" onClick={() => setDockOpen(true)}>
          <strong>3D ASSET PIPELINE</strong>
          <small>{isGenerating ? 'FREE ASSET ACTIVE' : 'OPEN FREE ASSET INFO'} ↗</small>
        </button>
      )}
    </div>
  );
}

useGLTF.preload(DEFAULT_CHARACTER_URL);
CHARACTER_ASSETS.forEach((url) => useGLTF.preload(url));
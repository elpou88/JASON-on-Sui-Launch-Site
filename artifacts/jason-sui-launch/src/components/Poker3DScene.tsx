import { Canvas, useLoader, useThree } from '@react-three/fiber';
import type { EventManager, RootStore } from '@react-three/fiber';
import { ContactShadows, Environment, Html, useGLTF } from '@react-three/drei';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { Box3, Mesh, MeshStandardMaterial, Object3D, SRGBColorSpace, Texture, TextureLoader, Vector3 } from 'three';
import { useEffect, useMemo } from 'react';
import { useDeferred3D, useWebGLAvailable } from './poker-3d-loading';

const baseUrl = import.meta.env.BASE_URL || '/';
const fallbackAssets = {
  jason: `${baseUrl}poker-jason-transparent.png`,
  lucia: `${baseUrl}poker-lucia-transparent.png`,
  skirt: `${baseUrl}poker-lucia-transparent.png`,
} as const;
const assetUrl = (path: string) => `${baseUrl}poker-assets/${path}`;

export type CharacterId = 'jason' | 'lucia' | 'skirt';
type CharacterAction = 'idle' | 'deal' | 'look' | 'celebrate';
export type CharacterFacing = 'left' | 'right' | 'center';

useGLTF.preload(assetUrl('jason/jason.glb'));
useGLTF.preload(assetUrl('cyber/cyberleek.glb'));
useLoader.preload(FBXLoader, assetUrl('lucia/GirlintheSkirt.fbx'));
useLoader.preload(OBJLoader, assetUrl('table/poker-table.obj'));
useLoader.preload(TextureLoader, [
  assetUrl('table/table-basecolor.png'),
  assetUrl('table/table-normal.png'),
  assetUrl('table/table-roughness.png'),
]);

const disabledCanvasEvents = (_store: RootStore): EventManager<HTMLElement> => ({
  priority: 1,
  enabled: false,
  connected: undefined,
  handlers: {} as EventManager<HTMLElement>['handlers'],
  connect: () => undefined,
  disconnect: () => undefined,
});

function CameraAim({ target }: { target: [number, number, number] }) {
  const { camera } = useThree();
  useEffect(() => {
    camera.lookAt(...target);
    camera.updateProjectionMatrix();
  }, [camera, target]);
  return null;
}

function fitCharacter(object: Object3D, targetHeight: number) {
  const bounds = new Box3().setFromObject(object);
  const size = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  const scale = size.y > 0 ? targetHeight / size.y : 1;
  return {
    scale,
    position: [-center.x * scale, -bounds.min.y * scale - 1.72, -center.z * scale] as [number, number, number],
  };
}

function GltfCharacterModel({ character, action, facing }: { character: Exclude<CharacterId, 'skirt'>; action: CharacterAction; facing: CharacterFacing }) {
  const source = useGLTF(assetUrl(character === 'jason' ? 'jason/jason.glb' : 'cyber/cyberleek.glb')).scene;
  const fit = useMemo(() => fitCharacter(source, character === 'jason' ? 2.7 : 2.55), [source, character]);
  const actionOffset = action === 'celebrate' ? -0.12 : action === 'deal' ? 0.08 : 0;
  const actionTilt = action === 'look' ? 0.08 : action === 'deal' ? -0.06 : 0;
  const facingRotation = facing === 'right' ? -Math.PI / 8 : facing === 'left' ? Math.PI / 8 : 0;

  return (
    <group position={[0, actionOffset, 0]} rotation={[0, actionTilt, 0]}>
      <group scale={fit.scale} position={fit.position}>
        <primitive object={source} rotation={[0, facingRotation, 0]} />
      </group>
    </group>
  );
}

function FbxCharacterModel({ action, facing }: { action: CharacterAction; facing: CharacterFacing }) {
  const source = useLoader(FBXLoader, assetUrl('lucia/GirlintheSkirt.fbx'));
  const fit = useMemo(() => fitCharacter(source, 2.62), [source]);
  const actionOffset = action === 'celebrate' ? -0.12 : action === 'deal' ? 0.08 : 0;
  const actionTilt = action === 'look' ? 0.08 : action === 'deal' ? -0.06 : 0;
  const facingRotation = facing === 'right' ? Math.PI / 2 : facing === 'left' ? -Math.PI / 2 : 0;

  return (
    <group position={[0, actionOffset, 0]} rotation={[0, actionTilt, 0]}>
      <group scale={fit.scale} position={fit.position}>
        <primitive object={source} rotation={[0, facingRotation, 0]} />
      </group>
    </group>
  );
}

function CharacterModel({ character, action, facing }: { character: CharacterId; action: CharacterAction; facing: CharacterFacing }) {
  return character === 'skirt'
    ? <FbxCharacterModel action={action} facing={facing} />
    : <GltfCharacterModel character={character} action={action} facing={facing} />;
}

function CharacterFallback({ label }: { label: string }) {
  return (
    <mesh position={[0, 0.4, 0]}>
      <capsuleGeometry args={[0.46, 1.45, 8, 16]} />
      <meshStandardMaterial color="#233c56" emissive="#10243b" emissiveIntensity={0.4} />
      <Html center distanceFactor={7}>
        <span className="poker-3d-loading">{label} / LOADING</span>
      </Html>
    </mesh>
  );
}

export function PokerCharacterCanvas({ character, action, facing = 'center' }: { character: CharacterId; action: CharacterAction; facing?: CharacterFacing }) {
  const webglAvailable = useWebGLAvailable();
  if (!webglAvailable) {
    return (
      <div className={`poker-3d-static-fallback poker-3d-static-fallback-${character}`} aria-label={`${character} 3D preview fallback`}>
        <img
          src={fallbackAssets[character]}
          alt=""
          draggable="false"
        />
        <span>LOCAL MODEL / WEBGL OFF</span>
      </div>
    );
  }
  return (
    <Canvas
      className="poker-character-canvas"
      camera={{ position: [0, 0.28, 5.9], fov: 34 }}
      dpr={[0.8, 1]}
      frameloop="demand"
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
      events={disabledCanvasEvents}
    >
      <CameraAim target={[0, -0.25, 0]} />
      <ambientLight intensity={1.6} color="#cfe8ff" />
      <hemisphereLight intensity={1.35} color="#d6f4ff" groundColor="#06111f" />
      <spotLight position={[-2.8, 5, 3]} intensity={26} angle={0.52} penumbra={0.8} color="#91d9ff" castShadow />
      <pointLight position={[2.4, 1.4, 2]} intensity={9} color={character === 'jason' ? '#67c7ff' : '#ff70c6'} />
       <CharacterModel character={character} action={action} facing={facing} />
      <ContactShadows position={[0, -1.7, 0]} opacity={0.72} scale={4.4} blur={2.8} far={3.5} color="#01050d" />
      <Environment preset="city" environmentIntensity={0.28} />
    </Canvas>
  );
}

function prepareTable(source: Object3D, baseColor: Texture, normal: Texture, roughness: Texture) {
  const table = source.clone(true);
  baseColor.colorSpace = SRGBColorSpace;
  table.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    child.material = new MeshStandardMaterial({
      map: baseColor,
      normalMap: normal,
      roughnessMap: roughness,
      roughness: 0.66,
      metalness: 0.12,
      envMapIntensity: 0.55,
    });
    child.castShadow = true;
    child.receiveShadow = true;
  });
  return table;
}

function TableModel() {
  const source = useLoader(OBJLoader, assetUrl('table/poker-table.obj'));
  const [baseColor, normal, roughness] = useLoader(TextureLoader, [
    assetUrl('table/table-basecolor.png'),
    assetUrl('table/table-normal.png'),
    assetUrl('table/table-roughness.png'),
  ]);
  const table = useMemo(() => prepareTable(source, baseColor, normal, roughness), [source, baseColor, normal, roughness]);
  const bounds = useMemo(() => new Box3().setFromObject(table), [table]);
  const size = bounds.getSize(new Vector3());
  const longestSide = Math.max(size.x, size.z);
  const scale = longestSide > 0 ? 7.8 / longestSide : 1;
  const center = bounds.getCenter(new Vector3());

  return (
    <group scale={scale} position={[-center.x * scale, -bounds.min.y * scale, -center.z * scale]} rotation={[0, Math.PI / 2, 0]}>
      <primitive object={table} />
    </group>
  );
}

export function PokerTableCanvas() {
  const webglAvailable = useWebGLAvailable();
  if (!webglAvailable) {
    return (
      <div className="poker-table-static-fallback" aria-label="Poker table preview fallback">
        <img src={`${baseUrl}poker-table-fallback.png`} alt="" draggable="false" />
        <span>3D TABLE / WEBGL REQUIRED</span>
      </div>
    );
  }
  return (
    <Canvas
      className="poker-table-canvas"
      camera={{ position: [0, 7.8, 6.4], fov: 40 }}
      dpr={[0.8, 1]}
      frameloop="demand"
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
      shadows
      events={disabledCanvasEvents}
    >
      <CameraAim target={[0, 0.2, 0]} />
      <color attach="background" args={['#07141d']} />
      <ambientLight intensity={1.55} color="#d6f4ff" />
      <hemisphereLight intensity={1.7} color="#8ed9ff" groundColor="#06101b" />
      <spotLight position={[-4, 7, 4]} intensity={42} angle={0.52} penumbra={0.82} color="#a8e7ff" castShadow />
      <spotLight position={[4, 5, 2]} intensity={32} angle={0.48} penumbra={0.8} color="#ff6ebd" />
      <TableModel />
      <ContactShadows position={[0, -0.35, 0]} opacity={0.58} scale={9} blur={2.8} far={5.5} color="#02040a" />
      <Environment preset="night" environmentIntensity={0.38} />
    </Canvas>
  );
}
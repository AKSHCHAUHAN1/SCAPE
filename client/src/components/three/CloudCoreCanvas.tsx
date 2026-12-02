import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ResolvedTheme } from '../../store/themeStore.js';

interface CloudCoreCanvasProps {
  theme: ResolvedTheme;
}

export const CloudCoreCanvas: React.FC<CloudCoreCanvasProps> = ({ theme }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const webglCanvasRef = useRef<HTMLCanvasElement>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );

  const themeRef = useRef<ResolvedTheme>(theme);
  themeRef.current = theme;

  // Imperative scene refs for instant theme reactivity without recreating WebGL context
  const sceneRefs = useRef<{
    scene?: THREE.Scene;
    coreMat?: THREE.MeshPhysicalMaterial;
    wireMat?: THREE.LineBasicMaterial;
    ringMat?: THREE.MeshBasicMaterial;
    satMat?: THREE.MeshStandardMaterial;
    rimLight?: THREE.PointLight;
    keyLight?: THREE.DirectionalLight;
  }>({});

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setPrefersReducedMotion(query.matches);
    query.addEventListener?.('change', updatePreference);
    return () => query.removeEventListener?.('change', updatePreference);
  }, []);

  // Sync theme changes to live Three.js materials & fog
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs.scene) return;
    const isDark = theme === 'dark';
    const bgHex = isDark ? 0x0b0d14 : 0xf6f5f0;
    refs.scene.background = new THREE.Color(bgHex);
    refs.scene.fog = new THREE.FogExp2(bgHex, isDark ? 0.088 : 0.075);

    if (refs.coreMat) {
      refs.coreMat.color.setHex(isDark ? 0x8ca0ff : 0x3b52ec);
      refs.coreMat.emissive.setHex(isDark ? 0x161f4d : 0x0e1a66);
      refs.coreMat.emissiveIntensity = isDark ? 0.35 : 0.14;
    }
    if (refs.wireMat) {
      refs.wireMat.color.setHex(isDark ? 0x5b73ff : 0x3b52ec);
      refs.wireMat.opacity = isDark ? 0.24 : 0.18;
    }
    if (refs.ringMat) {
      refs.ringMat.color.setHex(isDark ? 0xf4f4f0 : 0x111318);
      refs.ringMat.opacity = isDark ? 0.14 : 0.12;
    }
    if (refs.satMat) {
      refs.satMat.color.setHex(isDark ? 0xf4f4f0 : 0x1e2538);
      refs.satMat.emissive.setHex(isDark ? 0x5b73ff : 0x3b52ec);
    }
    if (refs.rimLight) {
      refs.rimLight.color.setHex(isDark ? 0x5b73ff : 0x3b52ec);
      refs.rimLight.intensity = isDark ? 4.5 : 3.2;
    }
    if (refs.keyLight) {
      refs.keyLight.intensity = isDark ? 1.8 : 2.2;
    }
  }, [theme]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = webglCanvasRef.current;
    if (!container || !canvas) return;

    if (prefersReducedMotion) {
      setWebglUnavailable(true);
      return;
    }
    setWebglUnavailable(false);

    if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
      setWebglUnavailable(true);
      return;
    }

    // Three.js logs a renderer error before throwing when a browser exposes no
    // usable WebGL2 context. Probe first so headless or restricted GPUs use the
    // static architectural fallback without a console error.
    let webglContext: WebGL2RenderingContext | null = null;
    try {
      webglContext = canvas.getContext('webgl2', { antialias: true, alpha: false });
    } catch {
      webglContext = null;
    }
    if (!webglContext || webglContext.isContextLost()) {
      setWebglUnavailable(true);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const isDarkInit = themeRef.current === 'dark';
    const initBgHex = isDarkInit ? 0x0b0d14 : 0xf6f5f0;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initBgHex);
    scene.fog = new THREE.FogExp2(initBgHex, isDarkInit ? 0.088 : 0.075);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 40);
    const ORBIT_RADIUS = 4.9;
    camera.position.set(0, 0.25, ORBIT_RADIUS);
    camera.lookAt(0, 0, 0);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();

    const hemiLight = new THREE.HemisphereLight(0xf4f4f0, 0x171a26, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, isDarkInit ? 1.8 : 2.2);
    keyLight.position.set(4, 5, 4);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(isDarkInit ? 0x5b73ff : 0x3b52ec, isDarkInit ? 4.5 : 3.2, 14);
    rimLight.position.set(-3.2, -1.8, 2.5);
    scene.add(rimLight);

    // Sculptural 3D Cloud Core group
    const coreGroup = new THREE.Group();
    scene.add(coreGroup);

    const knotGeo = new THREE.TorusKnotGeometry(1.02, 0.28, 180, 28, 2, 3);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: isDarkInit ? 0x8ca0ff : 0x3b52ec,
      emissive: isDarkInit ? 0x161f4d : 0x0e1a66,
      emissiveIntensity: isDarkInit ? 0.35 : 0.14,
      metalness: 0.92,
      roughness: 0.09,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
      iridescence: 0.65,
      iridescenceIOR: 1.45,
    });
    const coreMesh = new THREE.Mesh(knotGeo, coreMat);
    coreGroup.add(coreMesh);

    const cageGeo = new THREE.IcosahedronGeometry(1.92, 1);
    const wireGeo = new THREE.EdgesGeometry(cageGeo);
    const wireMat = new THREE.LineBasicMaterial({
      color: isDarkInit ? 0x5b73ff : 0x3b52ec,
      transparent: true,
      opacity: isDarkInit ? 0.24 : 0.18,
    });
    const wireMesh = new THREE.LineSegments(wireGeo, wireMat);
    coreGroup.add(wireMesh);

    // Orbital rings + 4 infrastructure satellite nodes (ECS, RDS, S3, CloudFront)
    const ringGeo = new THREE.TorusGeometry(2.35, 0.008, 12, 120);
    const ringMat = new THREE.MeshBasicMaterial({
      color: isDarkInit ? 0xf4f4f0 : 0x111318,
      transparent: true,
      opacity: isDarkInit ? 0.14 : 0.12,
    });

    const ring1 = new THREE.Mesh(ringGeo, ringMat);
    ring1.rotation.x = Math.PI * 0.38;
    ring1.rotation.y = Math.PI * 0.14;
    coreGroup.add(ring1);

    const ring2 = new THREE.Mesh(ringGeo, ringMat);
    ring2.rotation.x = -Math.PI * 0.28;
    ring2.rotation.y = -Math.PI * 0.24;
    ring2.scale.setScalar(1.16);
    coreGroup.add(ring2);

    const satGeo = new THREE.OctahedronGeometry(0.11, 0);
    const satMat = new THREE.MeshStandardMaterial({
      color: isDarkInit ? 0xf4f4f0 : 0x1e2538,
      emissive: isDarkInit ? 0x5b73ff : 0x3b52ec,
      emissiveIntensity: 0.65,
      metalness: 0.8,
      roughness: 0.2,
    });

    const satellites: { mesh: THREE.Mesh; radius: number; speed: number; phase: number; tilt: number }[] = [
      { mesh: new THREE.Mesh(satGeo, satMat), radius: 2.35, speed: 0.42, phase: 0, tilt: 0.35 },
      { mesh: new THREE.Mesh(satGeo, satMat), radius: 2.35, speed: 0.42, phase: Math.PI, tilt: 0.35 },
      { mesh: new THREE.Mesh(satGeo, satMat), radius: 2.72, speed: -0.32, phase: Math.PI * 0.5, tilt: -0.45 },
      { mesh: new THREE.Mesh(satGeo, satMat), radius: 2.72, speed: -0.32, phase: Math.PI * 1.5, tilt: -0.45 },
    ];
    satellites.forEach((sat) => coreGroup.add(sat.mesh));

    sceneRefs.current = { scene, coreMat, wireMat, ringMat, satMat, rimLight, keyLight };

    // Damped cursor physics state
    let targetNx = 0;
    let targetNy = 0;
    let currentYaw = 0;
    let currentPitch = 0;

    const pointerRegion = container.closest('section') ?? container;
    let pointerBounds = pointerRegion.getBoundingClientRect();
    const updatePointerBounds = () => {
      pointerBounds = pointerRegion.getBoundingClientRect();
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      if (!pointerBounds.width || !pointerBounds.height) return;
      targetNx = Math.max(-1, Math.min(1, ((event.clientX - pointerBounds.left) / pointerBounds.width) * 2 - 1));
      targetNy = Math.max(-1, Math.min(1, ((event.clientY - pointerBounds.top) / pointerBounds.height) * 2 - 1));
    };

    const onPointerLeave = () => {
      targetNx = 0;
      targetNy = 0;
    };

    pointerRegion.addEventListener('pointermove', onPointerMove, { passive: true });
    pointerRegion.addEventListener('pointerleave', onPointerLeave);
    pointerRegion.addEventListener('pointerenter', updatePointerBounds);
    window.addEventListener('scroll', updatePointerBounds, { passive: true });

    const resizeScene = (width: number, height: number) => {
      const safeWidth = Math.max(Math.round(width), 280);
      const safeHeight = Math.max(Math.round(height), 280);
      camera.aspect = safeWidth / safeHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(safeWidth, safeHeight, false);
    };
    const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      resizeScene(entry.contentRect.width, entry.contentRect.height);
      updatePointerBounds();
    }) : null;
    const onWindowResize = () => {
      resizeScene(container.clientWidth, container.clientHeight);
      updatePointerBounds();
    };
    if (resizeObserver) resizeObserver.observe(container);
    else window.addEventListener('resize', onWindowResize);
    window.addEventListener('resize', updatePointerBounds, { passive: true });

    let rafId = 0;
    let isInViewport = true;
    const clock = new THREE.Clock();

    const tick = () => {
      rafId = 0;
      if (document.hidden) return;

      // Use elapsed time rather than a fixed per-frame interpolation amount so
      // pointer-follow stays consistent on 60 Hz and high-refresh displays.
      const delta = Math.min(clock.getDelta(), 1 / 30);
      const t = clock.elapsedTime;

      // Frame-rate independent damping, capped after long tab suspensions.
      const yawTarget = targetNx * 0.5;
      const pitchTarget = targetNy * 0.4;
      const damping = 1 - Math.exp(-4.2 * delta);
      currentYaw += (yawTarget - currentYaw) * damping;
      currentPitch += (pitchTarget - currentPitch) * damping;

      camera.position.x = Math.sin(currentYaw) * ORBIT_RADIUS;
      camera.position.y = Math.sin(currentPitch) * (ORBIT_RADIUS * 0.55) + 0.2;
      camera.position.z = Math.cos(currentYaw) * Math.cos(currentPitch) * ORBIT_RADIUS;
      camera.lookAt(0, 0, 0);

      // Gentle core drift
      coreMesh.rotation.y = t * 0.22;
      coreMesh.rotation.x = Math.sin(t * 0.18) * 0.24 + 0.2;
      wireMesh.rotation.y = -t * 0.09;
      wireMesh.rotation.z = t * 0.05;

      satellites.forEach((sat) => {
        const angle = t * sat.speed + sat.phase;
        sat.mesh.position.set(
          Math.cos(angle) * sat.radius,
          Math.sin(angle) * sat.radius * Math.sin(sat.tilt),
          Math.sin(angle) * sat.radius * Math.cos(sat.tilt),
        );
        sat.mesh.rotation.y = t * 0.9;
      });

      renderer.render(scene, camera);
      if (!document.hidden && isInViewport) rafId = requestAnimationFrame(tick);
    };

    const intersectionObserver = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([entry]) => {
        isInViewport = Boolean(entry?.isIntersecting);
        if (!isInViewport && rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        } else if (isInViewport && !document.hidden && !rafId) {
          rafId = requestAnimationFrame(tick);
        }
      }, { threshold: 0.01 })
      : null;
    intersectionObserver?.observe(container);

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (isInViewport && !rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      intersectionObserver?.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', onWindowResize);
      window.removeEventListener('resize', updatePointerBounds);
      window.removeEventListener('scroll', updatePointerBounds);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      pointerRegion.removeEventListener('pointermove', onPointerMove);
      pointerRegion.removeEventListener('pointerleave', onPointerLeave);
      pointerRegion.removeEventListener('pointerenter', updatePointerBounds);
      knotGeo.dispose();
      cageGeo.dispose();
      wireGeo.dispose();
      ringGeo.dispose();
      satGeo.dispose();
      coreMat.dispose();
      wireMat.dispose();
      ringMat.dispose();
      satMat.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.renderLists.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      sceneRefs.current = {};
    };
  }, [prefersReducedMotion]);

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden select-none">
      <div className="architectural-canvas absolute inset-0 bg-bg-secondary" aria-hidden="true">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-secondary/10" />
      </div>
      <canvas
        ref={webglCanvasRef}
        className={`absolute inset-0 block h-full w-full transition-opacity duration-300 ${webglUnavailable || prefersReducedMotion ? 'opacity-0' : 'opacity-100'}`}
        aria-hidden="true"
      />

      {/* Soft edge vignette for legibility */}
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-bg/85 via-transparent to-bg/40"
        aria-hidden="true"
      />

    </div>
  );
};

export default CloudCoreCanvas;

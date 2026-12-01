import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ResolvedTheme } from '../../store/themeStore.js';

interface CloudCoreCanvasProps {
  theme: ResolvedTheme;
}

const HUD_TAGS = [
  {
    label: 'Terraform State: Encrypted',
    meta: 'S3 + DynamoDB Lock',
    position: 'top-8 left-6 xl:top-10 xl:left-10',
    depth: 26,
    dotClass: 'bg-emerald-400',
  },
  {
    label: 'Zero-Trust IAM',
    meta: 'Least-privilege OIDC',
    position: 'top-1/2 right-5 -translate-y-1/2 xl:right-9',
    depth: 40,
    dotClass: 'bg-primary',
  },
  {
    label: '60s GitHub CI/CD',
    meta: 'Automated ECR & CloudFront',
    position: 'bottom-10 left-8 xl:bottom-12 xl:left-12',
    depth: 18,
    dotClass: 'bg-amber-400',
  },
] as const;

export const CloudCoreCanvas: React.FC<CloudCoreCanvasProps> = ({ theme }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const webglCanvasRef = useRef<HTMLCanvasElement>(null);
  const blueprintCanvasRef = useRef<HTMLCanvasElement>(null);
  const hudWrapperRef = useRef<HTMLDivElement>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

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

  // Sync theme changes to live Three.js materials & fog
  useEffect(() => {
    const refs = sceneRefs.current;
    if (!refs.scene) return;
    const isDark = theme === 'dark';
    const bgHex = isDark ? 0x0a0b10 : 0xefece6;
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
    const bpCanvas = blueprintCanvasRef.current;
    if (!container || !canvas) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isTouchDevice =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;

    if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) {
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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const isDarkInit = themeRef.current === 'dark';
    const initBgHex = isDarkInit ? 0x0a0b10 : 0xefece6;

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

    // Canvas 2D Blueprint Reveal Accent setup (desktop pointer only)
    let bpCtx: CanvasRenderingContext2D | null = null;
    let bpPatternCanvas: HTMLCanvasElement | null = null;
    let bpTrailCanvas: HTMLCanvasElement | null = null;
    let bpTrailCtx: CanvasRenderingContext2D | null = null;
    let bpTempCanvas: HTMLCanvasElement | null = null;
    let bpTempCtx: CanvasRenderingContext2D | null = null;

    const rebuildBlueprintBuffers = (w: number, h: number) => {
      if (!bpCanvas || isTouchDevice || reducedMotion) return;
      bpCanvas.width = w;
      bpCanvas.height = h;
      bpCtx = bpCanvas.getContext('2d');

      bpPatternCanvas = document.createElement('canvas');
      bpPatternCanvas.width = w;
      bpPatternCanvas.height = h;
      const pCtx = bpPatternCanvas.getContext('2d');
      if (pCtx) {
        const step = 36;
        pCtx.strokeStyle = themeRef.current === 'dark'
          ? 'rgba(91, 115, 255, 0.28)'
          : 'rgba(59, 82, 236, 0.22)';
        pCtx.lineWidth = 1;
        for (let x = 0; x <= w; x += step) {
          pCtx.beginPath();
          pCtx.moveTo(x + 0.5, 0);
          pCtx.lineTo(x + 0.5, h);
          pCtx.stroke();
        }
        for (let y = 0; y <= h; y += step) {
          pCtx.beginPath();
          pCtx.moveTo(0, y + 0.5);
          pCtx.lineTo(w, y + 0.5);
          pCtx.stroke();
        }
      }

      bpTrailCanvas = document.createElement('canvas');
      bpTrailCanvas.width = w;
      bpTrailCanvas.height = h;
      bpTrailCtx = bpTrailCanvas.getContext('2d');

      bpTempCanvas = document.createElement('canvas');
      bpTempCanvas.width = w;
      bpTempCanvas.height = h;
      bpTempCtx = bpTempCanvas.getContext('2d');
    };

    rebuildBlueprintBuffers(width, height);

    // Damped cursor physics state
    let targetNx = 0;
    let targetNy = 0;
    let currentYaw = 0;
    let currentPitch = 0;
    let hudTiltX = 0;
    let hudTiltY = 0;
    let pointerX = -1;
    let pointerY = -1;
    let prevPointerX = -1;
    let prevPointerY = -1;

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const localX = event.clientX - rect.left;
      const localY = event.clientY - rect.top;
      targetNx = Math.max(-1, Math.min(1, (localX / rect.width) * 2 - 1));
      targetNy = Math.max(-1, Math.min(1, (localY / rect.height) * 2 - 1));
      pointerX = localX;
      pointerY = localY;
      if (prevPointerX < 0) {
        prevPointerX = localX;
        prevPointerY = localY;
      }
    };

    const onPointerLeave = () => {
      targetNx = 0;
      targetNy = 0;
      pointerX = -1;
      pointerY = -1;
      prevPointerX = -1;
      prevPointerY = -1;
    };

    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerleave', onPointerLeave);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(Math.round(entry.contentRect.width), 280);
      const h = Math.max(Math.round(entry.contentRect.height), 280);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      rebuildBlueprintBuffers(w, h);
      if (reducedMotion) {
        renderer.render(scene, camera);
      }
    });
    resizeObserver.observe(container);

    // Render static frame immediately for reduced motion
    if (reducedMotion) {
      coreMesh.rotation.set(0.35, 0.65, 0.1);
      satellites.forEach((sat) => {
        sat.mesh.position.set(
          Math.cos(sat.phase) * sat.radius,
          Math.sin(sat.phase) * sat.radius * Math.sin(sat.tilt),
          Math.sin(sat.phase) * sat.radius * Math.cos(sat.tilt),
        );
      });
      renderer.render(scene, camera);
    }

    let rafId = 0;
    const clock = new THREE.Clock();

    const paintBrushDab = (ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) => {
      const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
      grad.addColorStop(0, 'rgba(255,255,255,0.65)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    };

    const tick = () => {
      rafId = requestAnimationFrame(tick);
      if (document.hidden) return;

      const t = clock.getElapsedTime();

      // Damped Immersive Room orbit (lerp 0.06)
      const yawTarget = targetNx * 0.5;
      const pitchTarget = targetNy * 0.4;
      currentYaw += (yawTarget - currentYaw) * 0.06;
      currentPitch += (pitchTarget - currentPitch) * 0.06;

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

      // Parallax HUD layer (slightly stronger tilt than room for closer depth)
      if (hudWrapperRef.current) {
        const targetHudY = targetNx * 5.5;
        const targetHudX = -targetNy * 4.5;
        hudTiltX += (targetHudX - hudTiltX) * 0.08;
        hudTiltY += (targetHudY - hudTiltY) * 0.08;
        hudWrapperRef.current.style.transform = `perspective(1000px) rotateX(${hudTiltX.toFixed(2)}deg) rotateY(${hudTiltY.toFixed(2)}deg)`;
      }

      // Canvas 2D Blueprint Reveal (continuous stroke + 0.045 destination-out trail fade)
      if (bpCtx && bpTrailCtx && bpTempCtx && bpPatternCanvas && bpTrailCanvas && bpTempCanvas && !isTouchDevice) {
        const bw = bpTrailCanvas.width;
        const bh = bpTrailCanvas.height;

        bpTrailCtx.save();
        bpTrailCtx.globalCompositeOperation = 'destination-out';
        bpTrailCtx.fillStyle = 'rgba(0, 0, 0, 0.045)';
        bpTrailCtx.fillRect(0, 0, bw, bh);
        bpTrailCtx.restore();

        if (pointerX >= 0 && pointerY >= 0) {
          const brushRadius = Math.max(56, bh * 0.16);
          const dx = pointerX - prevPointerX;
          const dy = pointerY - prevPointerY;
          const dist = Math.hypot(dx, dy);
          const spacing = Math.max(8, brushRadius * 0.33);
          const steps = Math.max(1, Math.ceil(dist / spacing));
          for (let i = 0; i <= steps; i++) {
            const sx = prevPointerX + (dx * i) / steps;
            const sy = prevPointerY + (dy * i) / steps;
            paintBrushDab(bpTrailCtx, sx, sy, brushRadius);
          }
          prevPointerX = pointerX;
          prevPointerY = pointerY;
        }

        bpTempCtx.clearRect(0, 0, bw, bh);
        bpTempCtx.globalCompositeOperation = 'source-over';
        bpTempCtx.drawImage(bpPatternCanvas, 0, 0);
        bpTempCtx.globalCompositeOperation = 'destination-in';
        bpTempCtx.drawImage(bpTrailCanvas, 0, 0);

        bpCtx.clearRect(0, 0, bw, bh);
        bpCtx.drawImage(bpTempCanvas, 0, 0);
      }
    };

    if (!reducedMotion) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerleave', onPointerLeave);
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
      renderer.dispose();
      sceneRefs.current = {};
    };
  }, []);

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden select-none">
      {!webglUnavailable ? (
        <canvas
          ref={webglCanvasRef}
          className="absolute inset-0 h-full w-full block"
          aria-hidden="true"
        />
      ) : (
        <div
          className="absolute inset-0 bg-gradient-to-br from-bg-secondary via-bg to-primary/15"
          aria-hidden="true"
        />
      )}

      {/* Subtle blueprint reveal overlay */}
      <canvas
        ref={blueprintCanvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      />

      {/* Soft edge vignette for legibility */}
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-bg/85 via-transparent to-bg/40"
        aria-hidden="true"
      />

      {/* Parallax HUD Telemetry Tags */}
      <div
        ref={hudWrapperRef}
        className="pointer-events-none absolute inset-0 hidden transform-gpu lg:block"
        style={{ transformStyle: 'preserve-3d' }}
        aria-hidden="true"
      >
        {HUD_TAGS.map((tag) => (
          <div
            key={tag.label}
            className={`absolute ${tag.position} rounded-xl border border-border bg-surface/80 px-3.5 py-2 shadow-lg backdrop-blur-md`}
            style={{ transform: `translateZ(${tag.depth}px)` }}
          >
            <div className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${tag.dotClass}`} />
              <span className="font-mono text-[11px] font-semibold text-text">{tag.label}</span>
            </div>
            <p className="mt-0.5 pl-4 font-mono text-[10px] text-text-muted">{tag.meta}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

export default CloudCoreCanvas;

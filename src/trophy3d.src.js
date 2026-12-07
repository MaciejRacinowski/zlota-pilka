// Trofeum 3D: złota kula na czarnym cokole, reflektor, pył w snopie światła i tabliczka do grawerowania.
// Źródło – zbudowane do assets/js/trophy3d.js przez esbuild.
import {
  WebGLRenderer, Scene, PerspectiveCamera, SphereGeometry, CylinderGeometry, ConeGeometry, PlaneGeometry,
  MeshPhysicalMaterial, MeshBasicMaterial, ShaderMaterial, PointsMaterial, Mesh, Points, Group,
  BufferGeometry, Float32BufferAttribute, PMREMGenerator, SpotLight, PointLight, DirectionalLight, CanvasTexture,
  ACESFilmicToneMapping, SRGBColorSpace, AdditiveBlending, DoubleSide, Vector3, Color, MathUtils
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const PHI = (1 + Math.sqrt(5)) / 2;
function centers() {
  const p = [], h = [], ip = 1 / PHI;
  for (const a of [-1, 1]) for (const b of [-PHI, PHI]) p.push([0, a, b], [a, b, 0], [b, 0, a]);
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) h.push([x, y, z]);
  for (const a of [-ip, ip]) for (const b of [-PHI, PHI]) h.push([0, a, b], [a, b, 0], [b, 0, a]);
  return [...p, ...h].map(([x, y, z]) => new Vector3(x, y, z).normalize());
}
function panelBall(mat) {
  const uCenters = { value: centers() };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCenters = uCenters;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vObjN;")
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nvObjN = normalize(objectNormal);");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vObjN;\nuniform vec3 uCenters[32];")
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 bn = normalize(vObjN);
        float d1 = -9.0, d2 = -9.0; int bi = 0;
        for (int i = 0; i < 32; i++) {
          float d = dot(bn, uCenters[i]) + (i < 12 ? -0.027 : 0.0);
          if (d > d1) { d2 = d1; d1 = d; bi = i; } else if (d > d2) { d2 = d; }
        }
        float seam = 1.0 - smoothstep(0.004, 0.02, d1 - d2);
        bool pent = bi < 12;
        vec3 pc = pent ? vec3(0.22, 0.13, 0.025) : vec3(1.0, 0.70, 0.24);
        diffuseColor.rgb = mix(pc, vec3(0.08, 0.05, 0.01), seam);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = mix(pent ? 0.5 : 0.22, 0.7, seam);`);
  };
  return mat;
}

function softDot() {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,240,200,1)"); r.addColorStop(0.35, "rgba(255,220,150,.45)"); r.addColorStop(1, "rgba(255,220,150,0)");
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}
function pool() {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d"), r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, "rgba(255,236,190,.55)"); r.addColorStop(0.45, "rgba(255,220,160,.18)"); r.addColorStop(1, "rgba(255,220,160,0)");
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  return new CanvasTexture(c);
}

export function mountTrophy(el, opts = {}) {
  const { plaque = "", lit = false, interactive = true, scale = 1, pedestal = true } = opts;
  let renderer;
  try { renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" }); } catch (e) { return null; }
  if (!renderer.getContext()) return null;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = SRGBColorSpace;
  el.appendChild(renderer.domElement);

  const scene = new Scene();
  const pm = new PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.0;

  const camera = new PerspectiveCamera(26, 1, 0.1, 100);
  const camBase = new Vector3(0, 1.05, 8.2);
  camera.position.copy(camBase);

  // ---------- trofeum ----------
  const gold = new MeshPhysicalMaterial({ color: new Color("#f2c76b"), metalness: 1, roughness: 0.16, clearcoat: 0.6, clearcoatRoughness: 0.1 });
  const goldSatin = new MeshPhysicalMaterial({ color: new Color("#d9ab4f"), metalness: 1, roughness: 0.35 });
  const black = new MeshPhysicalMaterial({ color: new Color("#050505"), metalness: 0.3, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 });

  const trophy = new Group();
  trophy.scale.setScalar(scale);
  const plinth = new Mesh(new CylinderGeometry(0.6, 0.66, 0.92, 96), black); plinth.position.y = -0.46; trophy.add(plinth);
  const step = new Mesh(new CylinderGeometry(0.74, 0.78, 0.14, 96), black); step.position.y = -0.99; trophy.add(step);
  const band1 = new Mesh(new CylinderGeometry(0.605, 0.61, 0.045, 96), goldSatin); band1.position.y = -0.03; trophy.add(band1);
  const band2 = new Mesh(new CylinderGeometry(0.665, 0.67, 0.035, 96), goldSatin); band2.position.y = -0.9; trophy.add(band2);
  const collar = new Mesh(new CylinderGeometry(0.2, 0.36, 0.16, 96), gold); collar.position.y = 0.06; trophy.add(collar);
  const ballMat = panelBall(new MeshPhysicalMaterial({ color: 0xffffff, metalness: 1, roughness: 0.25, clearcoat: 0.7, clearcoatRoughness: 0.12 }));
  const ball = new Mesh(new SphereGeometry(0.86, 128, 96), ballMat); ball.position.y = 0.92; ball.rotation.set(0.35, 0.6, 0.12); trophy.add(ball);

  // tabliczka (zakrzywiona, na froncie cokołu)
  const pc = document.createElement("canvas"); pc.width = 1024; pc.height = 256;
  const pctx = pc.getContext("2d");
  const ptex = new CanvasTexture(pc); ptex.colorSpace = SRGBColorSpace;
  const plaqueMat = new MeshPhysicalMaterial({ map: ptex, metalness: 1, roughness: 0.3, color: 0xffffff });
  const plaqueMesh = new Mesh(new CylinderGeometry(0.626, 0.65, 0.42, 64, 1, true, -0.8, 1.6), plaqueMat);
  plaqueMesh.position.y = -0.47; trophy.add(plaqueMesh);
  let plaqueText = plaque, engraveK = 1;
  function drawPlaque() {
    const w = pc.width, h = pc.height;
    const bg = pctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#a8782a"); bg.addColorStop(0.35, "#e9c574"); bg.addColorStop(0.6, "#c39340"); bg.addColorStop(1, "#f0d38a");
    pctx.fillStyle = bg; pctx.fillRect(0, 0, w, h);
    // szczotkowany metal
    for (let y = 0; y < h; y += 2) { pctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; pctx.fillRect(0, y, w, 1); }
    pctx.strokeStyle = "rgba(60,38,8,.55)"; pctx.lineWidth = 4; pctx.strokeRect(14, 14, w - 28, h - 28);
    if (plaqueText) {
      let size = 108;
      pctx.font = `${size}px Marcellus, Georgia, serif`;
      while (pctx.measureText(plaqueText).width > w - 120 && size > 40) { size -= 4; pctx.font = `${size}px Marcellus, Georgia, serif`; }
      const tw = pctx.measureText(plaqueText).width, x0 = (w - tw) / 2;
      pctx.save();
      pctx.beginPath(); pctx.rect(0, 0, x0 + tw * engraveK, h); pctx.clip();
      pctx.textAlign = "left"; pctx.textBaseline = "middle";
      pctx.fillStyle = "rgba(255,240,200,.55)"; pctx.fillText(plaqueText, x0 + 2, h / 2 + 3);
      pctx.fillStyle = "#3a2508"; pctx.fillText(plaqueText, x0, h / 2);
      pctx.restore();
      return x0 + tw * engraveK;
    }
    return w / 2;
  }
  drawPlaque();
  if (document.fonts) document.fonts.load("108px Marcellus").then(() => { drawPlaque(); ptex.needsUpdate = true; });

  scene.add(trophy);
  trophy.position.y = -0.05;
  if (!pedestal) { [plinth, step, band1, band2, collar, plaqueMesh].forEach((m) => (m.visible = false)); ball.scale.setScalar(1.12); }

  // ---------- podłoga i plama światła ----------
  const poolMat = new MeshBasicMaterial({ map: pool(), transparent: true, blending: AdditiveBlending, depthWrite: false, opacity: 0 });
  const poolMesh = new Mesh(new PlaneGeometry(4.2, 4.2), poolMat); poolMesh.rotation.x = -Math.PI / 2; poolMesh.position.y = pedestal ? -1.1 : -0.62; scene.add(poolMesh);

  // ---------- światło ----------
  const spot = new SpotLight(0xfff0d0, 0, 14, 0.36, 0.55, 1.2);
  spot.position.set(0, 6.2, 1.2); spot.target.position.set(0, 0.3, 0); scene.add(spot, spot.target);
  const rim = new DirectionalLight(0xffb84d, 0); rim.position.set(4, -1, -3); scene.add(rim);
  const key = new DirectionalLight(0xfff1cc, 0); key.position.set(-3, 4, 5); scene.add(key);
  const glint = new PointLight(0xfff4d6, 0, 6, 1.5); scene.add(glint);

  // snop światła
  const coneH = 7;
  const coneMat = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    uniforms: { uOpacity: { value: 0 }, uH: { value: coneH } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY; uniform float uH;
      void main(){ vY = (position.y + uH*0.5)/uH; vec4 mv = modelViewMatrix*vec4(position,1.0); vV = -mv.xyz; vN = normalMatrix*normal; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV; varying float vY; uniform float uOpacity;
      void main(){ float e = abs(dot(normalize(vN), normalize(vV))); float a = uOpacity * pow(e, 2.2) * (0.15 + 0.85*vY) * smoothstep(0.0, 0.35, vY) * (1.0 - smoothstep(0.78, 0.98, vY));
      gl_FragColor = vec4(vec3(1.0, 0.9, 0.7) * a, a); }`
  });
  const cone = new Mesh(new ConeGeometry(1.75, coneH, 64, 1, true), coneMat);
  cone.position.set(0, 6.2 - coneH / 2, 0.6); cone.rotation.x = -0.08; scene.add(cone);

  // pył w snopie
  const N = 360, pos = new Float32Array(N * 3), speed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const y = Math.random() * 6 - 1, r = Math.random() * (0.2 + (5.2 - y) * 0.27);
    const a = Math.random() * Math.PI * 2;
    pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = y; pos[i * 3 + 2] = Math.sin(a) * r * 0.7 + 0.5; speed[i] = 0.02 + Math.random() * 0.06;
  }
  const dustGeo = new BufferGeometry(); dustGeo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  const dustMat = new PointsMaterial({ size: 0.045, map: softDot(), transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0, color: 0xffe3a8 });
  const dust = new Points(dustGeo, dustMat); scene.add(dust);

  // iskry przy grawerowaniu
  const SN = 60, spos = new Float32Array(SN * 3), svel = new Float32Array(SN * 3), slife = new Float32Array(SN);
  const sparkGeo = new BufferGeometry(); sparkGeo.setAttribute("position", new Float32BufferAttribute(spos, 3));
  const sparkMat = new PointsMaterial({ size: 0.06, map: softDot(), transparent: true, depthWrite: false, blending: AdditiveBlending, color: 0xfff1c4 });
  const sparks = new Points(sparkGeo, sparkMat); trophy.add(sparks);
  let sparkI = 0;
  function spark(u) { // u: 0..1 pozycja na tabliczce
    const th = -0.8 + 1.6 * u, r = 0.67;
    for (let k = 0; k < 3; k++) {
      const i = sparkI++ % SN;
      spos[i * 3] = Math.sin(th) * r; spos[i * 3 + 1] = -0.47 + (Math.random() - 0.5) * 0.12; spos[i * 3 + 2] = Math.cos(th) * r;
      svel[i * 3] = (Math.random() - 0.5) * 0.03; svel[i * 3 + 1] = Math.random() * 0.03; svel[i * 3 + 2] = 0.01 + Math.random() * 0.03; slife[i] = 1;
    }
  }

  // ---------- pętla ----------
  let face = false, w = 0, h = 0, light = lit ? 1 : 0, lightTarget = light, px = 0, py = 0, spin = 0, visible = true, raf = 0, t0 = performance.now(), last = t0;
  function resize() {
    const r = el.getBoundingClientRect();
    if (r.width === w && r.height === h) return;
    w = r.width; h = r.height;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = "100%"; renderer.domElement.style.height = "100%";
    camera.aspect = w / Math.max(1, h);
    camera.position.z = camBase.z * Math.max(1, 0.9 / camera.aspect);
    camera.updateProjectionMatrix();
  }
  const onMove = (e) => { px = e.clientX / innerWidth - 0.5; py = e.clientY / innerHeight - 0.5; };
  if (interactive) addEventListener("pointermove", onMove, { passive: true });
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); });
  io.observe(el);

  function applyLight(k, now) {
    const flick = k < 1 && k > 0 ? (Math.sin(now / 23) > 0.2 ? 1 : 0.55) : 1;
    const v = k * flick;
    spot.intensity = 70 * v; rim.intensity = 3.2 * v; key.intensity = 2.4 * v; glint.intensity = 3 * v;
    scene.environmentIntensity = 0.1 + 0.65 * v;
    coneMat.uniforms.uOpacity.value = 0.5 * v; poolMat.opacity = v; dustMat.opacity = 0.85 * v;
  }
  function loop() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame((now) => {
      const dt = Math.min((now - last) / 1000, 0.05); last = now;
      resize();
      light += (lightTarget - light) * Math.min(1, dt * 2.2);
      applyLight(light, now);
      const t = (now - t0) / 1000;
      trophy.rotation.y = !pedestal ? 0 : face ? trophy.rotation.y * 0.9 : Math.sin(t * 0.35) * 0.4;
      ball.rotation.y += dt * (0.3 + spin);
      spin *= 0.96;
      if (!pedestal) { ball.position.y = 0.5 + Math.sin(t * 1.1) * 0.06; poolMat.opacity *= 0.9 - Math.sin(t * 1.1) * 0.1; }
      glint.position.set(Math.cos(t * 0.8) * 2.2, 2.2 + Math.sin(t * 0.5) * 0.6, Math.sin(t * 0.8) * 2.2);
      camera.position.x += (camBase.x + px * 1.2 - camera.position.x) * 0.04;
      camera.position.y += (camBase.y - py * 0.6 - camera.position.y) * 0.04;
      camera.lookAt(0, 0.45, 0);
      const p = dustGeo.attributes.position;
      for (let i = 0; i < N; i++) { let y = p.getY(i) + speed[i] * dt * 3; if (y > 5) y = -1; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t + i) * 0.0008); }
      p.needsUpdate = true;
      for (let i = 0; i < SN; i++) if (slife[i] > 0) {
        slife[i] -= dt * 1.6; spos[i * 3] += svel[i * 3]; spos[i * 3 + 1] += svel[i * 3 + 1]; svel[i * 3 + 1] -= 0.0015; spos[i * 3 + 2] += svel[i * 3 + 2];
        if (slife[i] <= 0) spos[i * 3 + 1] = -99;
      }
      sparkGeo.attributes.position.needsUpdate = true;
      renderer.render(scene, camera);
      if (visible) loop();
    });
  }
  loop();

  return {
    lightOn() { lightTarget = 1; },
    lightOff() { lightTarget = 0; },
    spin(v = 2.5) { spin += v; },
    setPlaque(text) { face = true; plaqueText = text; engraveK = 1; drawPlaque(); ptex.needsUpdate = true; },
    engrave(text, ms = 2600, onTick) {
      plaqueText = text; engraveK = 0; face = true;
      return new Promise((res) => {
        const s = performance.now();
        (function step() {
          engraveK = Math.min(1, (performance.now() - s) / ms);
          const x = drawPlaque(); ptex.needsUpdate = true;
          if (engraveK < 1) { spark(x / pc.width); if (onTick) onTick(engraveK); requestAnimationFrame(step); } else res();
        })();
      });
    },
    dispose() { io.disconnect(); cancelAnimationFrame(raf); removeEventListener("pointermove", onMove); renderer.dispose(); el.innerHTML = ""; }
  };
}

window.ZPTrophy = { mountTrophy };

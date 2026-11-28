#!/usr/bin/env python3
"""Usage: python make.py [your_game.html]
Writes a -final.html version with the survival-game upgrades applied.
Run it on the original source, not on a file you already edited."""
import re, sys

path = sys.argv[1] if len(sys.argv) > 1 else "index.html"
src = open(path, encoding="utf-8").read()


def lit(old, new):
    global src
    if src.count(old) != 1:
        sys.exit("Anchor not found exactly once: " + old[:70])
    src = src.replace(old, new)


def rx(pat, new):
    global src
    src, n = re.subn(pat, lambda m: new, src, count=1, flags=re.S)
    if n != 1:
        sys.exit("Pattern not found: " + pat[:70])


CDN = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/"
tags = "".join(
    f'\n    <script src="{CDN}{p}"></script>'
    for p in [
        "shaders/CopyShader.js",
        "shaders/LuminosityHighPassShader.js",
        "postprocessing/EffectComposer.js",
        "postprocessing/RenderPass.js",
        "postprocessing/ShaderPass.js",
        "postprocessing/UnrealBloomPass.js",
    ]
)
lit('three.min.js"></script>', 'three.min.js"></script>' + tags)
lit("Q bow · H hero", "Q bow · H hero · J jump · Mouse/Z/X camera · V auto-cam")

# lights, shadows, materials
lit("const glr = new THREE.WebGLRenderer({ antialias: true });",
    """const glr = new THREE.WebGLRenderer({ antialias: true });
glr.outputEncoding = THREE.sRGBEncoding;
""")
lit("scene.add(amb, sun, sun.target, tl);",
    "const hemi = new THREE.HemisphereLight(0xbfe3ff, 0x4a5a30, 0.6);\nscene.add(amb, hemi, sun, sun.target, tl);")
lit("sun.shadow.mapSize.set(2048, 2048);",
    'sun.shadow.mapSize.set(...(matchMedia("(pointer:coarse)").matches ? [2048, 2048] : [4096, 4096]));')
lit("sun.shadow.bias = -0.0006;", "sun.shadow.bias = -0.0006;\nsun.shadow.normalBias = 0.03;\nsun.shadow.radius = 3;")
rx(r"terrMat = new THREE\.MeshLambertMaterial\(\{.*?\}\);",
   "terrMat = new THREE.MeshStandardMaterial({ map: surfaceMap, vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });")
lit("new THREE.MeshLambertMaterial({ color: c })",
    "new THREE.MeshStandardMaterial({ color: c, map: surfaceMap, roughness: 0.8, metalness: 0.02 })")

# post-processing (subtle bloom and clean color grade)
COMPOSER = r"""
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time; varying vec2 vUv;
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.,1.); }
    void main(){
      vec3 c=texture2D(tDiffuse,vUv).rgb;
      c=aces(c*1.08);
      c=pow(c,vec3(.96));
      c=(c-.5)*1.04+.5;
      gl_FragColor=vec4(clamp(c,0.,1.),1.);
    }`,
};
const composer = new THREE.EffectComposer(glr),
  grade = new THREE.ShaderPass(GradeShader);
composer.setPixelRatio(DPR);
composer.addPass(new THREE.RenderPass(scene, cam3));
composer.addPass(new THREE.UnrealBloomPass(new THREE.Vector2(W, H), 0.18, 0.45, 0.92));
composer.addPass(grade);
composer.setSize(W, H);
addEventListener("resize", () => composer.setSize(W, H));
cam3.fov = 55;
cam3.updateProjectionMatrix();
const surfaceCanvas = document.createElement("canvas");
surfaceCanvas.width = surfaceCanvas.height = 64;
const surfaceCtx = surfaceCanvas.getContext("2d"),
  surfacePixels = surfaceCtx.createImageData(64, 64);
for (let y = 0; y < 64; y++)
  for (let x = 0; x < 64; x++) {
    const i = (y * 64 + x) * 4,
      wave = Math.sin(x * 0.31) * 3 + Math.cos(y * 0.27) * 3,
      grain = H32(x, y, 707) * 14,
      shade = Math.min(255, Math.max(205, 239 + wave + grain));
    surfacePixels.data[i] = surfacePixels.data[i + 1] = surfacePixels.data[i + 2] = shade;
    surfacePixels.data[i + 3] = 255;
  }
surfaceCtx.putImageData(surfacePixels, 0, 0);
const surfaceMap = new THREE.CanvasTexture(surfaceCanvas);
surfaceMap.encoding = THREE.sRGBEncoding;
surfaceMap.wrapS = surfaceMap.wrapT = THREE.RepeatWrapping;
surfaceMap.repeat.set(2, 2);
surfaceMap.anisotropy = Math.min(8, glr.capabilities.getMaxAnisotropy());
"""
lit("const HT = [", COMPOSER + "const HT = [")
lit("const PS = [],\n    CL = [],",
    "const PS = [],\n    CL = [],\n    UV = [],")
lit("PS.push(...a, ...b, ...c);",
    """PS.push(...a, ...b, ...c);
      for (const p of [a, b, c]) UV.push((p[0] + p[2]) * 2, (p[1] + p[0] - p[2]) * 2);""")
lit('bg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(PS), 3));',
    'bg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(PS), 3));\n  bg.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(UV), 2));')

# animated water
WATER = r"""
const wGeo = new THREE.PlaneGeometry(90, 90, 60, 60);
wGeo.rotateX(-Math.PI / 2);
const water = new THREE.Mesh(wGeo, new THREE.MeshPhysicalMaterial({
  color: 0x327da0, roughness: 0.18, metalness: 0.08, clearcoat: 0.85,
  clearcoatRoughness: 0.12, transparent: true, opacity: 0.88, flatShading: true }));
scene.add(water);
const wBase = wGeo.attributes.position.array.slice();
"""
lit("v3 = new THREE.Vector3();", "v3 = new THREE.Vector3();" + WATER)

# grass blades + natural variation
lit("tq([tx + 1, h, ty], [tx, h, ty + 1], [tx + 1, h, ty + 1], c);",
    """tq([tx + 1, h, ty], [tx, h, ty + 1], [tx + 1, h, ty + 1], c);
      if (t === 3 || t === 4)
        for (let n = 0; n < 4; n++) {
          const gx = tx + H32(tx, ty, 90 + n), gz = ty + H32(tx, ty, 95 + n),
            bh = 0.28 + H32(tx, ty, 100 + n) * 0.22, ln = (H32(tx, ty, 105 + n) - 0.5) * 0.25,
            bc = [c[0] * 0.55, c[1] * 0.6, c[2] * 0.5], tc = [c[0] * 1.25, c[1] * 1.3, c[2] * 0.9];
          PS.push(gx - 0.06, h, gz, gx + 0.06, h, gz, gx + ln, h + bh, gz + ln * 0.5);
          CL.push(...bc, ...bc, ...tc);
        }""")
rx(r"return gp;\s*\}\s*function mkNPC",
   """if (!["house", "lamp", "chest"].includes(o.t)) {
    gp.rotation.y = H32(tx, ty, 5) * 6.283;
    gp.scale.multiplyScalar(0.8 + H32(tx, ty, 6) * 0.45);
  }
  return gp;
}
function mkNPC""")

# render(): view distance, sky/fog, camera, water, post
lit("let terrSeed = null,", "let camYaw = 0, camYawT = 0, camPitch = 0.35, camPitchT = 0.35, autoCam = true, lookIdle = 0,\n  terrSeed = null,")
rx(r"const tx0 = Math\.floor\(cx\) - 13,.*?ty1 = Math\.floor\(cz\) \+ 9;",
   "const tx0 = Math.floor(cx) - 22, tx1 = Math.floor(cx) + 22,\n    ty0 = Math.floor(cz) - 22, ty1 = Math.floor(cz) + 22;")
rx(r"const o = obj\(tx, ty\);\s*if \(!o\) continue;\s*const k = tx",
   "if (Math.hypot(tx - cx, ty - cz) > 22) continue;\n      const o = obj(tx, ty);\n      if (!o) continue;\n      const k = tx")
lit("scene.background = new THREE.Color(0x9fd8f5).lerp(new THREE.Color(0x0b1234), 1 - Math.min(1, Lt * 1.6));",
    """const du = Math.max(0, 1 - Math.abs(Lt - 0.5) / 0.2);
  const sky = new THREE.Color(0x8ecdf0).lerp(new THREE.Color(0xff9a5a), du * 0.5)
    .lerp(new THREE.Color(0x070b20), 1 - Math.min(1, Lt * 1.6));
  scene.background = sky;
  if (!scene.fog) scene.fog = new THREE.Fog(sky.getHex(), 34, 95);
  scene.fog.color.copy(sky);
  hemi.intensity = 0.15 + 0.6 * Lt;
  sun.color.setHex(0xfff2d0).lerp(new THREE.Color(0xff8a40), du * 0.7);""")
lit("amb.intensity = 0.3 + 0.42 * Lt;", "amb.intensity = 0.1 + 0.12 * Lt;")
lit("sun.position.set(cx - 6 + Math.sin(S.time * 6.283) * 5, 14, cz + 5);",
    "const solar = S.time * 6.283;\n  sun.position.set(cx + Math.cos(solar) * 18, 3 + Math.max(0, Math.sin(solar)) * 22, cz + Math.sin(solar) * 18);")
rx(r"cam3\.position\.set\(cx \+ kx, 13.*?cam3\.lookAt\([^;]*;",
   """camYaw += (camYawT - camYaw) * 0.12;
  camPitch += (camPitchT - camPitch) * 0.12;
  const ch_ = 6 * Math.cos(camPitch), cv_ = 1.1 + 6 * Math.sin(camPitch);
  const sy_ = Math.sin(camYaw), cy_ = Math.cos(camYaw), rxx = cy_, rzz = -sy_;
  cam3.position.set(cx + sy_ * ch_ + rxx * 0.9 + kx, py3 + cv_, cz + cy_ * ch_ + rzz * 0.9 + kz);
  cam3.lookAt(cx + rxx * 0.9 - sy_ * 2 + kx, py3 + 1.1, cz + rzz * 0.9 - cy_ * 2 + kz);""")
lit("glr.render(scene, cam3);",
    """water.position.set(Math.round(cx), -0.1, Math.round(cz));
  const wp = wGeo.attributes.position.array;
  for (let i = 0; i < wp.length; i += 3) {
    const wx = wBase[i] + water.position.x, wz = wBase[i + 2] + water.position.z;
    wp[i + 1] = Math.sin(wx * 0.9 + tm * 1.6) * 0.04 + Math.cos(wz * 1.1 + tm * 1.3) * 0.04;
  }
  wGeo.attributes.position.needsUpdate = true;
  grade.uniforms.time.value = tm % 100;
  composer.render();""")

# lightweight movement inertia and a gravity-driven jump
lit("fx: 0,\n            fy: 1,",
    "fx: 0,\n            fy: 1,\n            vx: 0,\n            vy: 0,\n            jumpY: 0,\n            jumpV: 0,")
lit("function update(dt) {",
    """function jump() {
          if (state !== "play" || paused || P.jumpY > 0) return;
          P.jumpV = 6.2;
        }
        function update(dt) {
          if (P.jumpY > 0 || P.jumpV > 0) {
            P.jumpV -= 18 * dt;
            P.jumpY = Math.max(0, P.jumpY + P.jumpV * dt);
            if (P.jumpY === 0) P.jumpV = 0;
          }""")
lit("P.moving = ml > 0.15;\n          const ptx",
    "const movingInput = ml > 0.15;\n          P.moving = movingInput;\n          const ptx")
lit("if (P.moving) {\n            P.fx = mx / ml;",
    "if (movingInput) {\n            P.fx = mx / ml;")
lit("move(P.fx * sp * dt, P.fy * sp * dt);",
    """const blend = 1 - Math.exp(-(t === 1 ? 7 : 12) * dt);
            P.vx += (P.fx * sp - P.vx) * blend;
            P.vy += (P.fy * sp - P.vy) * blend;
            move(P.vx * dt, P.vy * dt);""")
lit("} else S.food -= dt * 0.08;",
    """} else {
            const drag = Math.exp(-9 * dt);
            P.vx *= drag;
            P.vy *= drag;
            move(P.vx * dt, P.vy * dt);
            P.moving = Math.hypot(P.vx, P.vy) > 8;
            S.food -= dt * 0.08;
          }""")
lit('else if (e.code === "KeyF") eat();',
    'else if (e.code === "KeyF") eat();\n          else if (e.code === "KeyJ") jump();')
lit('<button class="tb" id="bUse">Use</button>',
    '<button class="tb" id="bUse">Use</button>\n      <button class="tb" id="bJump">Jump</button>')
lit('const bA = $("bAtk");',
    'const bA = $("bAtk");\n        $("bJump").addEventListener("pointerdown", (e) => { e.preventDefault(); jump(); });')
lit("</style>", "#bJump{right:22px;bottom:190px;width:54px;height:54px;background:#b9dbe8}\n    </style>")
lit("plr.position.set(S.x / T, py3, S.y / T);",
    "plr.position.set(S.x / T, py3 + P.jumpY, S.y / T);")

# camera-relative movement, Z/X to turn, drag to turn (mouse right button / touch)
lit("const ml = Math.hypot(mx, my);",
    """if (K.KeyZ) { camYawT += dt * 1.8; lookIdle = 0; }
          if (K.KeyX) { camYawT -= dt * 1.8; lookIdle = 0; }
          { const c = Math.cos(camYaw), s = Math.sin(camYaw), a = mx * c + my * s, b = -mx * s + my * c; mx = a; my = b; }
          const ml = Math.hypot(mx, my);""")
rx(r'cv\.addEventListener\("pointerdown".*?attack\(\);\s*\}\);',
   """const locked = () => document.pointerLockElement === cv;
        cv.addEventListener("pointerdown", (e) => {
          if (e.pointerType === "touch") dragX = e.clientX;
          if (e.pointerType !== "mouse" || state !== "play" || paused) return;
          if (!locked()) { if (cv.requestPointerLock) cv.requestPointerLock(); return; }
          if (e.button !== 0) return;
          P.fx = -Math.sin(camYaw);
          P.fy = -Math.cos(camYaw);
          mouseHeld = true;
          attack();
        });
        document.addEventListener("mousemove", (e) => {
          if (!locked()) return;
          camYawT -= e.movementX * 0.003;
          if (e.movementX || e.movementY) lookIdle = 0;
          camPitchT = Math.max(0.1, Math.min(1.2, camPitchT + e.movementY * 0.003));
        });
        setInterval(() => {
          if (document.pointerLockElement && (paused || state !== "play")) document.exitPointerLock();
        }, 100);
        let dragX = null;
        cv.addEventListener("pointermove", (e) => {
          if (dragX === null || e.pointerType !== "touch") return;
          camYawT -= (e.clientX - dragX) * 0.006;
          lookIdle = 0;
          dragX = e.clientX;
        });
        addEventListener("pointerup", () => { dragX = null; });""")

lit("const ml = Math.hypot(mx, my);",
    """const ml = Math.hypot(mx, my);
          lookIdle += dt;
          if (autoCam && ml > 0.15 && lookIdle > 1.5) {
            let d = Math.atan2(-mx, -my) - camYawT;
            d = Math.atan2(Math.sin(d), Math.cos(d));
            if (Math.abs(d) < 1.9) camYawT += d * Math.min(1, dt * 1.2);
          }""")
lit('else if (e.code === "KeyH") openCust();',
    'else if (e.code === "KeyH") openCust();\n          else if (e.code === "KeyV") { autoCam = !autoCam; toast("Auto camera " + (autoCam ? "on" : "off")); }')

# minimap: hero arrow showing facing direction (refresh faster so it feels live)
lit("miniT = 0.4;", "miniT = 0.15;")
rx(r'mg\.fillStyle = "#fff";\s*mg\.strokeStyle = "#000";\s*mg\.lineWidth = 1\.5;\s*mg\.beginPath\(\);\s*mg\.arc\(MS / 2, MS / 2, 3\.5, 0, 6\.283\);\s*mg\.fill\(\);\s*mg\.stroke\(\);',
   """mg.save();
          mg.translate(MS / 2, MS / 2);
          mg.rotate(Math.atan2(P.fy, P.fx));
          mg.fillStyle = "#fff";
          mg.strokeStyle = "#000";
          mg.lineWidth = 1.5;
          mg.beginPath();
          mg.moveTo(8, 0); mg.lineTo(-5, -5); mg.lineTo(-2, 0); mg.lineTo(-5, 5);
          mg.closePath();
          mg.fill();
          mg.stroke();
          mg.restore();""")

# floating names: one anchor above each head, stacked upward with fixed spacing
rx(r'\{\s*const \[nx, ny\] = proj\(S\.x / T, py3 \+ 1\.2, S\.y / T\);\s*label\(HERO\.name[^;]*;\s*\}',
   """{
    const [nx, ny] = proj(S.x / T, py3 + (HERO.style === "mage" ? 1.6 : 1.2), S.y / T);
    label(HERO.name, Math.round(nx), Math.round(ny) - 6, "800 12px Nunito,sans-serif", "#ffffff");
  }""")
rx(r'for \(const \[p, v, wx, wz\] of lab\) \{.*?\}\s*for \(const e of E\) \{\s*const z = ',
   """for (const [p, v, wx, wz] of lab) {
    const d = Math.hypot(S.x - wx * T, S.y - wz * T),
      m = p.elder ? marker(v) : "",
      [x, y] = proj(wx, p.elder ? 1.4 : 1.12, wz),
      F = "800 12px Nunito,sans-serif", Ls = [];
    if (d < 4 * T) Ls.push([p.name, F, "#f4ecd8", 0]);
    if (p.elder && d < 7 * T) Ls.push([v.name, F, "#f4ecd8", 0]);
    if (m) Ls.push([m, '700 22px "Pixelify Sans",monospace', "#f2c14e", 1]);
    let yy = Math.round(y) - 6;
    for (const [t, f, c, big] of Ls) {
      label(t, Math.round(x), yy + (big ? Math.round(Math.sin(tm * 4) * 3) : 0), f, c);
      yy -= big ? 26 : 15;
    }
  }
  for (const e of E) {
    const z = """)

# ---- more outfits, NPC roles, real mountains, caves ----
lit('mage: ["Mage", "#6a4a9c", "#2a2a6a"] }',
    'mage: ["Mage", "#6a4a9c", "#2a2a6a"], royal: ["Royal", "#7a1f3d", "#c9a227"], viking: ["Viking", "#6b4a2b", "#4a3a2a"], pirate: ["Pirate", "#9b2d2d", "#1c1c1c"] }')
lit("hd.add(pu.hat);", """hd.add(pu.hat);
pu.crown = new THREE.Group();
part(geo.cyl(0.13, 0.15, 0.09), 0xf2c14e, 0, 0.17, 0, pu.crown);
for (let i = 0; i < 5; i++) part(geo.cone(0.035, 0.1, 4), 0xf2c14e, Math.cos(i * 1.2566) * 0.12, 0.25, Math.sin(i * 1.2566) * 0.12, pu.crown);
part(geo.sph(0.03), 0xd8344a, 0, 0.17, 0.15, pu.crown);
hd.add(pu.crown);
pu.viking = new THREE.Group();
part(geo.hemi(0.175), 0x8a929a, 0, 0.03, 0, pu.viking);
for (const sd of [-1, 1]) part(geo.cone(0.05, 0.24, 6), 0xf0e6c8, sd * 0.19, 0.1, 0, pu.viking).rotation.z = -sd * 0.6;
hd.add(pu.viking);
pu.pirate = new THREE.Group();
part(G("tri", () => new THREE.CylinderGeometry(0.27, 0.27, 0.05, 3)), 0x1c1c1c, 0, 0.15, 0, pu.pirate);
part(geo.cyl(0.14, 0.15, 0.1), 0x1c1c1c, 0, 0.2, 0, pu.pirate);
part(geo.sph(0.03), 0xffffff, 0, 0.2, 0.16, pu.pirate);
part(geo.sph(0.035), 0x111111, 0.05, 0.03, 0.13, pu.pirate);
hd.add(pu.pirate);""")
lit('pu.hat.visible = HERO.style === "mage";', """pu.hat.visible = HERO.style === "mage";
  pu.crown.visible = HERO.style === "royal";
  pu.viking.visible = HERO.style === "viking";
  pu.pirate.visible = HERO.style === "pirate";""")

# more villagers
lit('VROLES = ["Herbalist", "Scout", "Smith"]', 'VROLES = ["Herbalist", "Scout", "Smith", "Guard", "Merchant"]')
rx(r'VSPOTS = \[.*?\],\s*VCOLORS = \[[^\]]*\];',
   'VSPOTS = [[-1, -2], [1, -2], [0, 2], [-2, 0], [2, 1]],\n          VCOLORS = ["#3c9b68", "#c77936", "#8c667d", "#4a6fa5", "#a0522d"];')
lit("const lines = {", 'const lines = {\n              Guard: "Stay on the roads after dark. The creatures grow bolder every day.",\n              Merchant: "Caves in the mountains hide treasure, but guardians sleep inside.",')
lit('lines[person.role] + " Welcome to "', '(lines[person.role] || "Safe travels.") + " Welcome to "')
lit("function mkNPC(p) {", """function mkNPC(p) {
  const base = { Guard: "Smith", Merchant: "Herbalist" }[p.role];
  if (!base) return mkNPC0(p);
  const gp = mkNPC0(Object.assign({}, p, { role: base })), u = gp.userData;
  if (p.role === "Guard") {
    part(geo.hemi(0.17), 0x9aa0a6, 0, 0.03, 0, u.head);
    part(geo.box(0.04, 0.08, 0.04), 0xc0392b, 0, 0.2, 0, u.head);
    part(geo.cyl(0.015, 0.015, 1.3), 0x6b4423, 0, 0.1, 0.08, u.arms[0]);
    part(geo.cone(0.04, 0.16, 6), 0xd8dee6, 0, 0.83, 0.08, u.arms[0]);
  } else {
    part(geo.box(0.28, 0.34, 0.15), 0x8a5a2b, 0, 0.7, -0.17, u.body);
    part(geo.sph(0.07), 0xf2c14e, 0.1, 0.45, 0.13, u.body);
  }
  return gp;
}
function mkNPC0(p) {""")

# real mountains: height grows with elevation, so peaks rise in steps
lit("function mkChunk(i, j) {", """function th(tx, ty) {
  const t = tile(tx, ty);
  return t === 6 || t === 7 ? 0.8 + Math.max(0, rawE(tx, ty) - 0.665) * 14 : HT[t];
}
function mkChunk(i, j) {""")
lit("h = HT[t],", "h = th(tx, ty),")
lit("const nh = HT[tile(tx + dx, ty + dy)];", "const nh = th(tx + dx, ty + dy);")
lit("gy = HT[tile(tx, ty)];", "gy = th(tx, ty);")
lit("HT[tile(Math.floor(x / T), Math.floor(y / T))]", "th(Math.floor(x / T), Math.floor(y / T))")

# caves on mountains
lit("const OB = {};", "SOLID.cave = 1;\n        USE.cave = 1;\n        const OB = {};")
lit("const HOBJ = HOUSES.map(", "OB.cave = { t: \"cave\" };\n        const HOBJ = HOUSES.map(")
lit("return r < 0.13 ? OB.rock : r < 0.17 ? OB.pine : null;",
    "return r < 0.13 ? OB.rock : r < 0.17 ? OB.pine : r < 0.19 ? OB.cave : null;")
rx(r'case "chest":\s*part\(geo\.box\(0\.62',
   """case "cave":
      part(geo.dod(0.9), 0x6e7378, 0, 0.55, 0, gp).scale.set(1.3, 0.9, 1.1);
      part(geo.dod(0.6), 0x80868c, -0.75, 0.35, 0.1, gp);
      part(geo.dod(0.55), 0x7a8086, 0.78, 0.3, 0, gp);
      part(geo.cyl(0.32, 0.32, 0.1, 12), 0, 0, 0.32, 0.93, gp, bas(0x05060a)).rotation.x = 1.5708;
      for (let i = 0; i < 3; i++) part(geo.cone(0.06, 0.28, 5), 0, -0.45 + i * 0.3, 0.2, 0.96, gp, bas(0x66e0ff));
      break;
    case "chest":
      part(geo.box(0.62""")
lit('if (o.t === "bush") {', """if (o.t === "cave") {
            S.caves = S.caves || {};
            if (S.caves[k]) { toast("You already cleared this cave"); return true; }
            S.caves[k] = 1;
            const tr0 = 1 + Math.floor(Math.hypot(tx - 10, ty - 10) / 110),
              gd = 30 * tr0 + ((Math.random() * 40) | 0),
              tr = tr0 + 2 + Math.floor((S.day - 1) / 3);
            S.gold += gd;
            S.inv.stone += 4;
            gainXP(30);
            toast("Cave explored! +" + gd + " gold. Guardians awake!");
            float(x, y - 30, "+" + gd + " gold", "#f2c14e");
            pop(x, y - 10, "#9fd8ff", 20);
            for (let i = 0; i < 3; i++) {
              const el = i === 1, hp = Math.round((10 + tr * 10) * (el ? 2.2 : 1));
              E.push({ x: (tx + 0.5 + (i - 1) * 0.9) * T, y: (ty + 1.6) * T, hp, max: hp, tier: tr, elite: el,
                power: tr * (el ? 2 : 1), dmg: Math.round((4 + tr * 3) * (el ? 1.5 : 1)), col: "#8b63d9",
                vx: 0, vy: 0, cd: 0, hurt: 0, ph: Math.random() * 6, wx: 0, wy: 0, wt: 0 });
            }
            return true;
          }
          if (o.t === "bush") {""")

# ---- water, building your own house and walls ----
lit("inv: { wood: 0, stone: 0, berries: 3 },", "inv: { wood: 0, stone: 0, berries: 3, water: 0 },")
lit("if (typeof s.mana !== \"number\") s.mana = 100;",
    "if (typeof s.mana !== \"number\") s.mana = 100;\n          if (!s.builds) s.builds = [];\n          if (typeof s.inv.water !== \"number\") s.inv.water = 0;")
lit("SEED = s.seed;", "SEED = s.seed;\n          BM = null;")
lit("USE.cave = 1;", "USE.cave = 1;\n        SOLID.bhouse = SOLID.bblock = SOLID.bwall = 1;\n        USE.bhouse = USE.bblock = 1;")
lit('OB.cave = { t: "cave" };', 'OB.cave = { t: "cave" };\n        OB.bhouse = { t: "bhouse" };\n        OB.bblock = { t: "bblock" };\n        OB.bwall = { t: "bwall" };')
lit("function obj(tx, ty) {", """let BM = null;
        function bget(tx, ty) {
          if (!BM) {
            BM = new Map();
            for (const b of S.builds || []) {
              if (b.t === "house") {
                BM.set(b.x + "," + b.y, OB.bhouse);
                for (const [dx, dy] of [[1, 0], [0, 1], [1, 1]]) BM.set(b.x + dx + "," + (b.y + dy), OB.bblock);
              } else BM.set(b.x + "," + b.y, OB.bwall);
            }
          }
          return BM.get(tx + "," + ty);
        }
        function place(kind) {
          const tx = Math.floor((S.x + P.fx * 44) / T), ty = Math.floor((S.y - 8 + P.fy * 44) / T),
            w = kind === "house" ? 2 : 1, ptx = Math.floor(S.x / T), pty = Math.floor(S.y / T);
          const clr = [];
          for (let j = 0; j < w; j++)
            for (let i = 0; i < w; i++) {
              const x = tx + i, y = ty + j, t = tile(x, y), n = vNear(x, y), o = obj(x, y);
              if (t < 2 || t > 5 || (n && n.d < 11) || (x === ptx && y === pty)) return false;
              if (o) {
                if (!["flower", "bush", "tree", "pine", "palm", "rock", "cactus"].includes(o.t)) return false;
                clr.push(x + "," + y);
              }
            }
          for (const k of clr) S.removed[k] = 1;
          S.builds.push({ t: kind, x: tx, y: ty });
          BM = null;
          return true;
        }
        function collectWater() {
          const t = tile(Math.floor((S.x + P.fx * 30) / T), Math.floor((S.y - 4 + P.fy * 30) / T)),
            h = tile(Math.floor(S.x / T), Math.floor(S.y / T));
          if (t > 1 && h > 1) return false;
          const now = performance.now();
          if (now - (P.wt || 0) < 450) return true;
          P.wt = now;
          P.swing = 0.22;
          S.inv.water = (S.inv.water || 0) + 1;
          float(S.x, S.y - 44, "+1 water", "#8fd0ef");
          pop(S.x + P.fx * 24, S.y - 6, "#8fd0ef", 8);
          return true;
        }
        function drink() {
          if (paused || state !== "play") return;
          if (!S.inv.water) return toast("No water. Face the sea and press E");
          S.inv.water--;
          S.food = Math.min(100, S.food + 8);
          S.hp = Math.min(maxHP(), S.hp + 2);
          float(S.x, S.y - 44, "+refreshed", "#8fd0ef");
        }
        function obj(tx, ty) {""")
lit('if (S.removed[tx + "," + ty]) return null;', 'if (S.removed[tx + "," + ty]) return null;\n          const bb = bget(tx, ty);\n          if (bb) return bb;')
lit("if (!b) return false;", "if (!b) return collectWater();")
lit('else if (e.code === "KeyF") eat();', 'else if (e.code === "KeyF") eat();\n          else if (e.code === "KeyG") drink();')
lit("· V auto-cam", "· V auto-cam · G drink")
lit("</style>", ".ic.water{background:#4aa8e8;border-radius:0}\n    </style>")
lit('<span class="it"><i class="ic gold"></i><span id="ig">0</span></span>',
    '<span class="it"><i class="ic gold"></i><span id="ig">0</span></span>\n        <span class="it"><i class="ic water"></i><span id="iwa">0</span></span>')
lit('$("ig").textContent = S.gold;', '$("ig").textContent = S.gold;\n          $("iwa").textContent = S.inv.water || 0;')
rx(r'\{\s*id: "fire",',
   """{
            id: "house",
            name: "House",
            desc: "Build a 2x2 home on clear land in front of you. Press E at it to sleep and heal",
            cost: { wood: 20, stone: 15, water: 5 },
            place: "house",
          },
          {
            id: "wall",
            name: "Stone wall",
            desc: "A solid wall block to fence your base",
            cost: { wood: 2, stone: 3 },
            place: "wall",
          },
          {
            id: "fire",""")
lit('if (r.id === "fire") {', """if (r.place) {
            if (!place(r.place)) {
              for (const k in r.cost) S.inv[k] += r.cost[k];
              toast("Can't build here. Face beach, grass or forest land, away from water, mountains and villages");
              renderC();
              return;
            }
            toast(r.name + " built");
            closeC();
          } else if (r.id === "fire") {""")
lit('if (o.t === "cave") {', """if (o.t === "bhouse" || o.t === "bblock") {
            S.hp = maxHP();
            S.mana = 100;
            S.food = Math.max(S.food, 60);
            E = [];
            if (light() < 0.4) {
              S.time = 0.28;
              S.day++;
              toast("You slept until morning. Day " + S.day);
            } else toast("You rested at home. Health restored");
            save();
            return true;
          }
          if (o.t === "cave") {""")
lit('["house", "lamp", "chest"]', '["house", "lamp", "chest", "bhouse", "bwall", "bblock"]')
rx(r'case "cave":\s*part\(geo\.dod\(0\.9\)',
   """case "bhouse":
      gp.position.set(tx + 1, gy, ty + 1);
      part(geo.box(1.9, 1.0, 1.9), 0xc9a36b, 0, 0.5, 0, gp);
      part(geo.box(1.96, 0.08, 1.96), 0x8a6a3a, 0, 0.04, 0, gp);
      part(geo.cone(1.55, 0.9, 4), 0x8a3f2a, 0, 1.45, 0, gp).rotation.y = 0.785;
      part(geo.box(0.36, 0.62, 0.05), 0x6b4423, 0, 0.31, 0.96, gp);
      part(geo.box(0.3, 0.3, 0.05), 0, -0.6, 0.6, 0.96, gp, bas(0xffe9a8));
      part(geo.box(0.3, 0.3, 0.05), 0, 0.6, 0.6, 0.96, gp, bas(0xffe9a8));
      part(geo.box(0.25, 0.6, 0.25), 0x6e6a64, 0.55, 1.75, -0.4, gp);
      break;
    case "bwall":
      part(geo.box(0.95, 0.55, 0.95), 0x9aa0a6, 0, 0.275, 0, gp);
      part(geo.box(1, 0.1, 1), 0x7d8389, 0, 0.6, 0, gp);
      break;
    case "cave":
      part(geo.dod(0.9)""")

out = path.rsplit(".", 1)[0] + "-final.html"
open(out, "w", encoding="utf-8").write(src)
print("Done ->", out)
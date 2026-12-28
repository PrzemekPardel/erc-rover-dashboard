// Wizualizacja łazika: model z dokumentacji CAD jedzie po terenie, a części
// podsystemów wypełniają się w miarę postępu prac.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/loaders/GLTFLoader.js';
import { OrbitControls } from '../vendor/three/controls/OrbitControls.js';
import { toCreasedNormals } from '../vendor/three/utils/BufferGeometryUtils.js';

const MATERIALY = {
  'PA-CF': [0x6d7076, .62, .1], 'TPU 95A': [0x2b2c2f, .9, 0], 'ASA': [0xe0561f, .55, 0], 'CFRP': [0x3a3c40, .35, .3],
  'stal': [0xc5c9ce, .3, .8], 'aluminium': [0xd5d9de, .3, .75], 'zakup': [0x9aa0a8, .4, .5], 'elektronika': [0x3f9a63, .5, .1], 'PETG': [0xd8dde2, .45, 0], 'sonda': [0xe6b422, .4, .3], 'akumulator': [0xd0402f, .5, .1]
};
const RDZA = 0xff6a3a;

// Wymiary z modelu rover.py [mm]
const KOLO = { r: 138, y: 400, x: [450, 0, -450] };
const OS_ROCKER = [40, 470], OS_BOGIE = [-225, 455];
const PREDKOSC = 500;              // prędkość robocza 0,5 m/s
const DRON = [-450, 1050, 780];     // położenie drona względem łazika [mm]
const OKRES = 24000;               // długość powtarzalnego odcinka terenu

// ---------------------------------------------------------------- teren

function los(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
function szum(x, y, siatka) {      // szum gradientowy, okresowy wzdłuż osi x
  const n = Math.round(OKRES / siatka), fx = x / siatka, fy = y / siatka, ix = Math.floor(fx), iy = Math.floor(fy);
  const u = fx - ix, v = fy - iy, g = t => t * t * (3 - 2 * t), h = (i, j) => los((((i % n) + n) % n) + j * 57.31 + siatka);
  const a = h(ix, iy), b = h(ix + 1, iy), c = h(ix, iy + 1), d = h(ix + 1, iy + 1), p = g(u), q = g(v);
  return (a + (b - a) * p) * (1 - q) + (c + (d - c) * p) * q - .5;
}
export function wysokosc(x, y) {
  const bok = Math.min(1, Math.max(0, (Math.abs(y) - 900) / 3500));
  return szum(x, y, 800) * 95 + szum(x, y, 300) * 32 + szum(x, y, 120) * 9 * (1 - bok)
    + bok * bok * (szum(x, y, 3000) * 1500 + 420);
}

function teren() {
  const nx = 300, ny = 150, sz = 15000, geo = new THREE.PlaneGeometry(OKRES, sz, nx, ny), p = geo.attributes.position;
  const kol = new Float32Array(p.count * 3), c = new THREE.Color(), a = new THREE.Color(0x3a231b), b = new THREE.Color(0x7d4f3a);
  for (let i = 0; i < p.count; i++) {
    let y = p.getY(i); y = Math.sign(y) * Math.pow(Math.abs(y) / (sz / 2), 1.6) * (sz / 2);
    const x = p.getX(i) + OKRES / 2, h = wysokosc(x, y);
    p.setXYZ(i, x, y, h);
    c.copy(a).lerp(b, Math.min(1, Math.max(0, .5 + szum(x, y, 480) * .7 + szum(x, y, 120) * .4)));
    kol.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(kol, 3)); geo.computeVertexNormals();
  // zszycie normalnych na granicy odcinków
  const n = geo.attributes.normal;
  for (let j = 0; j <= ny; j++) {
    const l = j * (nx + 1), r = l + nx, v = new THREE.Vector3(n.getX(l) + n.getX(r), n.getY(l) + n.getY(r), n.getZ(l) + n.getZ(r)).normalize();
    n.setXYZ(l, v.x, v.y, v.z); n.setXYZ(r, v.x, v.y, v.z);
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const grupa = new THREE.Group();
  const kamien = new THREE.IcosahedronGeometry(1, 1), kp = kamien.attributes.position;
  for (let i = 0; i < kp.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(kp, i), s = .78 + .4 * los(Math.round(v.x * 50) + Math.round(v.y * 50) * 3 + Math.round(v.z * 50) * 7); kp.setXYZ(i, v.x * s, v.y * s, v.z * s); }
  kamien.computeVertexNormals();
  const matK = new THREE.MeshStandardMaterial({ color: 0x5f3d30, roughness: .95, flatShading: true });
  const N = 260, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const k of [-1, 0, 1]) {
    const plat = new THREE.Mesh(geo, mat); plat.position.x = k * OKRES; plat.receiveShadow = true; grupa.add(plat);
    const kam = new THREE.InstancedMesh(kamien, matK, N);
    for (let i = 0; i < N; i++) {
      const x = los(i) * OKRES, strona = los(i + 500) < .5 ? -1 : 1, y = strona * (820 + Math.pow(los(i + 900), 1.7) * 5600);
      const r = 14 + Math.pow(los(i + 1300), 5) * (Math.abs(y) > 1900 ? 330 : 85);
      e.set(los(i + 1) * 6, los(i + 2) * 6, los(i + 3) * 6); q.setFromEuler(e);
      m.compose(new THREE.Vector3(x + k * OKRES, y, wysokosc(x, y) + r * .25), q, new THREE.Vector3(r * 1.25, r, r * .8)); kam.setMatrixAt(i, m);
    }
    kam.castShadow = kam.receiveShadow = true; kam.frustumCulled = false; grupa.add(kam);
  }
  return grupa;
}

function niebo() {
  const geo = new THREE.SphereGeometry(30000, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;void main(){vec3 d=normalize(p);float h=clamp(d.z,0.,1.);
      vec3 dol=vec3(.30,.165,.115),gora=vec3(.05,.05,.056);vec3 c=mix(dol,gora,pow(h,.42));
      float s=max(dot(d,normalize(vec3(.55,.75,.2))),0.);c+=vec3(.75,.42,.24)*pow(s,14.)*.35;gl_FragColor=vec4(c,1.);}`
  });
  return new THREE.Mesh(geo, mat);
}

// ---------------------------------------------------------------- łazik

// Krawędzie bryły; gładkie rury dostają dodatkowo tworzące, bo same końce nie pokazują ich przebiegu
function linieBryly(geometria, rura) {
  const krawedzie = new THREE.EdgesGeometry(geometria, 32); if (!rura) return krawedzie;
  geometria.computeBoundingBox();
  const prog = geometria.boundingBox.getSize(new THREE.Vector3()).length() * .6;
  const p = new THREE.EdgesGeometry(geometria, 1).attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3(), tworzace = [];
  for (let i = 0; i < p.count; i += 2) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); if (a.distanceTo(b) > prog) tworzace.push([...a, ...b]); }
  const krok = Math.max(1, Math.floor(tworzace.length / 12));
  const punkty = [...krawedzie.attributes.position.array, ...tworzace.filter((_, i) => i % krok === 0).flat()];
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(punkty, 3));
}

function zbudujLazik(gltf, czesci) {
  const opis = Object.fromEntries(czesci.map(c => [c.id, c]));
  const lazik = new THREE.Group(), kadlub = new THREE.Group(); lazik.add(kadlub);
  const strony = {};
  for (const [s, y] of [['L', 1], ['P', -1]]) {
    const rocker = new THREE.Group(), bogie = new THREE.Group(); rocker.add(bogie); lazik.add(rocker);
    bogie.position.set(OS_BOGIE[0] - OS_ROCKER[0], 0, OS_BOGIE[1] - OS_ROCKER[1]);
    const kola = KOLO.x.map((x, i) => {
      const k = new THREE.Group(), o = i === 0 ? OS_ROCKER : OS_BOGIE;
      k.position.set(x - o[0], y * KOLO.y, KOLO.r - o[1]); (i === 0 ? rocker : bogie).add(k); return k;
    });
    strony[s] = { rocker, bogie, kola, y };
  }
  const elementy = [], dron = new THREE.Group(), smigla = []; lazik.add(dron);
  gltf.scene.updateMatrixWorld(true);
  const siatki = []; gltf.scene.traverse(o => { if (o.isMesh) siatki.push(o); });
  for (const o of siatki) {
    const d = opis[o.name] || opis[o.parent?.name]; if (!d) continue;
    const baza = o.geometry.clone().applyMatrix4(o.matrixWorld), geo = toCreasedNormals(baza, .6), krawedzie = linieBryly(baza, d.m === 'CFRP');
    const [x, y, z] = d.c, s = strony[y > 0 ? 'L' : 'P'];
    let grupa = kadlub, srodek = [0, 0, 0];
    const naRocker = () => { grupa = s.rocker; srodek = [OS_ROCKER[0], 0, OS_ROCKER[1]]; }, naBogie = () => { grupa = s.bogie; srodek = [OS_BOGIE[0], 0, OS_BOGIE[1]]; };
    const przyKole = Math.abs(y) > 300 && z < 420;
    if (d.id[0] === 'D') {
      grupa = dron;
      if (/^D07/.test(d.id)) { grupa = new THREE.Group(); grupa.position.set(x, y, 0); srodek = [x, y, 0]; dron.add(grupa); smigla.push(grupa); }
    } else if (/^(M0[126-9]|M1[01])/.test(d.id) && przyKole) { const i = KOLO.x.reduce((n, v, j) => Math.abs(v - x) < Math.abs(KOLO.x[n] - x) ? j : n, 0); grupa = s.kola[i]; srodek = [KOLO.x[i], s.y * KOLO.y, KOLO.r]; }
    else if (/^M/.test(d.id) && przyKole) (x > 225 ? naRocker : naBogie)();
    else if (/^(Z01|Z04|Z06_rura_R|Z13)/.test(d.id)) naRocker();
    else if (/^(Z02|Z03|Z05|Z06_rura_B|Z14)/.test(d.id)) naBogie();
    geo.translate(-srodek[0], -srodek[1], -srodek[2]); krawedzie.translate(-srodek[0], -srodek[1], -srodek[2]);
    const bryla = new THREE.Mesh(geo), obrys = new THREE.LineSegments(krawedzie); bryla.castShadow = true;
    grupa.add(bryla, obrys); elementy.push({ d, bryla, obrys });
  }
  return { lazik, kadlub, strony, elementy, dron, smigla };
}

function ustawZawieszenie(m, s) {
  const poz = {};
  for (const k of ['L', 'P']) {
    const st = m.strony[k], h = KOLO.x.map(x => {   // najwyższy punkt pod kołem
      let w = -1e9; for (const dx of [-70, 0, 70]) for (const dy of [-30, 30]) { const gh = wysokosc(s + x + dx, st.y * KOLO.y + dy) - (KOLO.r - Math.sqrt(KOLO.r ** 2 - dx * dx)); w = Math.max(w, gh); } return w;
    });
    const hB = (h[1] + h[2]) / 2, katB = Math.atan2(h[1] - h[2], 450), katR = Math.atan2(h[0] - hB, 675), hR = hB + 265 * Math.tan(katR);
    st.rocker.position.set(OS_ROCKER[0], 0, OS_ROCKER[1] + hR); st.rocker.rotation.y = -katR; st.bogie.rotation.y = -(katB - katR);
    st.kola.forEach(o => { o.rotation.y = s / KOLO.r; });
    poz[k] = { hR, katR };
  }
  const pochylenie = (poz.L.katR + poz.P.katR) / 2, przechyl = Math.atan2(poz.L.hR - poz.P.hR, 740);
  m.kadlub.rotation.set(przechyl, -pochylenie, 0);
  const os = new THREE.Vector3(OS_ROCKER[0], 0, OS_ROCKER[1]).applyEuler(m.kadlub.rotation);
  m.kadlub.position.set(OS_ROCKER[0] - os.x, -os.y, OS_ROCKER[1] + (poz.L.hR + poz.P.hR) / 2 - os.z);
}

// ---------------------------------------------------------------- scena

const UJECIA = {
  'Napęd i koła': [[80, 0, 330], 2550, -1.15, .16], 'Zawieszenie': [[0, 380, 350], 2100, 1.45, .12],
  'Kadłub': [[0, 0, 430], 2300, .75, .42], 'Zasilanie i elektronika': [[0, 0, 430], 2100, -2.3, .62], 'Maszt i czujniki': [[290, -110, 820], 1800, -.35, .16],
  'Manipulator': [[80, -60, 480], 2500, -1.2, .22], 'Wyposażenie naukowe': [[-200, 60, 520], 2300, 2.5, .3], 'Dron': [[-420, 850, 780], 2300, 1.15, .2]
};
const OGOLNE = [[0, 0, 430], 3150, -.7, .24];

const p0 = ujecie => (ujecie === OGOLNE ? 1.2 : 1.42);   // odsunięcie, aby łazik nie wchodził pod napisy

export async function utworzScene(el, { ruch = true } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  el.append(renderer.domElement);
  const scena = new THREE.Scene(); scena.fog = new THREE.Fog(0x4f3024, 4500, 13500); scena.add(niebo());
  const kamera = new THREE.PerspectiveCamera(33, 1, 50, 40000); kamera.up.set(0, 0, 1);
  scena.add(new THREE.HemisphereLight(0xffe2cf, 0x7a3f28, 1.5));
  const slonce = new THREE.DirectionalLight(0xffd9b8, 3.4); slonce.position.set(1500, 2100, 1900); slonce.castShadow = true;
  slonce.shadow.mapSize.set(2048, 2048); Object.assign(slonce.shadow.camera, { left: -1300, right: 1300, top: 1300, bottom: -1300, near: 500, far: 6000 }); slonce.shadow.bias = -.0006; slonce.shadow.normalBias = 6; scena.add(slonce);
  const kontra = new THREE.DirectionalLight(0xb9cbe6, 1.1); kontra.position.set(-1800, -1600, 1300); scena.add(kontra);
  const grunt = teren(); scena.add(grunt);

  const [gltf, czesci] = await Promise.all([
    new GLTFLoader().loadAsync(new URL('../model/lazik.glb?v=ced9276f', import.meta.url).href),
    fetch(new URL('../model/czesci.json?v=ced9276f', import.meta.url)).then(r => r.json())
  ]);
  const m = zbudujLazik(gltf, czesci); scena.add(m.lazik);

  const pelne = Object.fromEntries(Object.entries(MATERIALY).map(([k, [color, roughness, metalness]]) => [k, new THREE.MeshStandardMaterial({ color, roughness, metalness })]));
  const pelneAkt = Object.fromEntries(Object.entries(pelne).map(([k, v]) => { const n = v.clone(); n.emissive.set(RDZA); n.emissiveIntensity = .22; return [k, n]; }));
  const duch = new THREE.MeshStandardMaterial({ color: 0xe9ded4, transparent: true, opacity: .085, depthWrite: false, roughness: .8 });
  const duchAkt = new THREE.MeshStandardMaterial({ color: RDZA, transparent: true, opacity: .42, depthWrite: false, emissive: RDZA, emissiveIntensity: .75 });
  const praca = new THREE.MeshStandardMaterial({ color: RDZA, transparent: true, opacity: .4, depthWrite: false, emissive: RDZA, emissiveIntensity: .5 });
  const linia = new THREE.LineBasicMaterial({ color: 0xf6ece2, transparent: true, opacity: .42 });
  const liniaAkt = new THREE.LineBasicMaterial({ color: 0xffc4a8, transparent: true, opacity: 1, toneMapped: false });

  let stan = {}, aktywny = null;
  function maluj() {
    const licz = {}; m.elementy.forEach(e => { (licz[e.d.p] ||= []).push(e); });
    for (const [p, lista] of Object.entries(licz)) {
      const s = stan[p] || { udzial: 0, udzialWToku: 0 }, g = Math.floor(s.udzial * lista.length + 1e-6), w = s.udzialWToku > 0 ? Math.max(1, Math.round(s.udzialWToku * lista.length)) : 0, akt = p === aktywny;
      lista.forEach((e, i) => {
        const pelny = i < g; e.obrys.visible = !pelny;
        e.bryla.material = pelny ? (akt ? pelneAkt : pelne)[e.d.m] || pelne['PA-CF'] : i < g + w ? praca : akt ? duchAkt : duch;
        e.obrys.material = akt ? liniaAkt : linia;
      });
    }
  }
  maluj();

  const ster = new OrbitControls(kamera, renderer.domElement); ster.enablePan = false; ster.minDistance = 900; ster.maxDistance = 6000; ster.maxPolarAngle = 1.5; ster.enableDamping = true; ster.enableZoom = false;
  let recznie = 0; ster.addEventListener('start', () => { recznie = Infinity; }); ster.addEventListener('end', () => { recznie = performance.now() + 15000; });

  let przesuniecie = [0, 0], w = 1, h = 1;
  function rozmiar() {
    w = el.clientWidth || 1; h = el.clientHeight || 1; renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(w, h, false);
    kamera.aspect = w / h; kamera.fov = w < h ? 44 : 33; kamera.setViewOffset(w, h, przesuniecie[0] * w, przesuniecie[1] * h, w, h); kamera.updateProjectionMatrix();
  }
  new ResizeObserver(rozmiar).observe(el); rozmiar();

  // płynne przejścia kamery między ujęciami
  const kam = { c: new THREE.Vector3(...OGOLNE[0]), r: OGOLNE[1], a: OGOLNE[2], e: OGOLNE[3] }; let cel = OGOLNE, obrot = 0;
  const najblizszy = (z, d) => { while (d - z > Math.PI) d -= 2 * Math.PI; while (d - z < -Math.PI) d += 2 * Math.PI; return d; };
  let droga = 3000, ostatnio = null;
  function krok(dt) {
    if (ruch) droga += PREDKOSC * dt;
    const s = ((droga % OKRES) + OKRES) % OKRES;
    grunt.position.x = -s; ustawZawieszenie(m, droga);
    const t = droga / PREDKOSC;                     // dron leci obok łazika
    m.dron.position.set(DRON[0] + 90 * Math.sin(t * .31), DRON[1] + 60 * Math.sin(t * .23 + 1), DRON[2] + 45 * Math.sin(t * .7));
    m.dron.rotation.set(.03 * Math.sin(t * .23 + 2), .05, 0); m.smigla.forEach((o, i) => { o.rotation.z = (i % 2 ? 1 : -1) * t * 23; });
    praca.opacity = .4 + .18 * Math.sin(performance.now() / 420);
    if (performance.now() > recznie || recznie === 0) {
      if (ruch) obrot += dt * .035;
      const k = 1 - Math.exp(-dt * .9), a = najblizszy(kam.a, cel[2] + obrot);
      kam.c.lerp(new THREE.Vector3(...cel[0]), k); kam.r += (cel[1] - kam.r) * k; kam.a += (a - kam.a) * k; kam.e += (cel[3] - kam.e) * k;
      const mn = w < h ? 1.45 : p0(cel);
      kamera.position.set(kam.c.x + Math.cos(kam.a) * Math.cos(kam.e) * kam.r * mn, kam.c.y + Math.sin(kam.a) * Math.cos(kam.e) * kam.r * mn, kam.c.z + Math.sin(kam.e) * kam.r * mn);
      const g = wysokosc(s + kamera.position.x, kamera.position.y) + 150; if (kamera.position.z < g) kamera.position.z = g;
      ster.target.copy(kam.c); kamera.lookAt(kam.c);
    } else ster.update();
    renderer.render(scena, kamera);
  }
  function petla(t) { requestAnimationFrame(petla); if (ostatnio !== null && t - ostatnio < 30) return; const dt = Math.min(.1, ostatnio === null ? 0 : (t - ostatnio) / 1000); ostatnio = t; krok(dt); }
  if (!new URLSearchParams(location.search).has('test')) requestAnimationFrame(petla);
  renderer.domElement.addEventListener('webglcontextlost', () => setTimeout(() => location.reload(), 3000));

  return {
    podsystemy: Object.keys(UJECIA),
    ustawPostep(s) { stan = s; maluj(); },
    pokaz(p) { aktywny = p; m.dron.visible = !p || p === 'Dron'; cel = UJECIA[p] || OGOLNE; obrot = 0; maluj(); },
    przesun(x, y) { przesuniecie = [x, y]; rozmiar(); },
    krok
  };
}

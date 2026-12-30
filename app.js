import * as THREE from "three";
import { XRHandModelFactory } from "three/addons/webxr/XRHandModelFactory.js";

const grid = document.querySelector("#game-grid");
const status = document.querySelector("#connection-status");
const toast = document.querySelector("#toast");
const sceneHost = document.querySelector("#scene");
const enterVrButton = document.querySelector("#enter-vr");
const vrHint = document.querySelector("#vr-hint");
let toastTimer;
let games = [];

const palette = [
  { color: "#a895ff", icon: "✦" },
  { color: "#70e5da", icon: "◈" },
  { color: "#f6b971", icon: "✧" },
  { color: "#f17aa7", icon: "◇" },
  { color: "#88b6ff", icon: "✺" },
];

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3200);
}

function renderGames() {
  if (!games.length) {
    grid.innerHTML = '<div class="game-empty">No games yet. Publish the first world using the form below.</div>';
    return;
  }
  grid.innerHTML = games.map((game, index) => {
    const style = palette[index % palette.length];
    return `<article class="game-card" style="--glow:${style.color}">
      <div>
        <div class="card-top"><span class="game-icon">${style.icon}</span><span class="game-tag">${escapeHtml(game.tag || "Community")}</span></div>
        <h3>${escapeHtml(game.title)}</h3>
        <p>${escapeHtml(game.description)}</p>
      </div>
      <div class="card-bottom"><span class="game-tag">${escapeHtml(game.players || "Web")}</span><a class="launch-link" href="${escapeAttribute(game.url)}" target="_blank" rel="noopener">Open world ↗</a></div>
    </article>`;
  }).join("");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function escapeAttribute(value) {
  return escapeHtml(value);
}

async function loadGames() {
  try {
    const response = await fetch("/api/games", { cache: "no-store" });
    if (!response.ok) throw new Error(`Catalog request failed (${response.status})`);
    const payload = await response.json();
    games = payload.games;
    renderGames();
    status.textContent = "Station online · library synced";
  } catch (error) {
    status.textContent = "Station unavailable · start server.py";
    grid.innerHTML = '<div class="game-empty">Could not load the game library. Start the Python station server and refresh.</div>';
    console.error(error);
  }
}

document.querySelector("#refresh-games").addEventListener("click", loadGames);

document.querySelector("#publish-form").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  const message = document.querySelector("#publish-message");
  const game = Object.fromEntries(new FormData(form));
  button.disabled = true;
  message.textContent = "Publishing...";
  try {
    const response = await fetch("/api/publish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(game),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || `Publish failed (${response.status})`);
    form.reset();
    message.textContent = "Published to this station.";
    await loadGames();
    showToast(`${payload.game.title} is now in the library.`);
  } catch (error) {
    message.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(sceneHost.clientWidth, sceneHost.clientHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;
sceneHost.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x10182d, 7, 18);
const camera = new THREE.PerspectiveCamera(42, sceneHost.clientWidth / sceneHost.clientHeight, 0.1, 50);
camera.position.set(0, 2.25, 7.1);
camera.lookAt(0, 1.35, 0);
scene.add(new THREE.HemisphereLight(0xb9dbff, 0x171a33, 2.1));

const keyLight = new THREE.PointLight(0x9384ff, 38, 13);
keyLight.position.set(-2.5, 4, 1);
scene.add(keyLight);
const tealLight = new THREE.PointLight(0x55ded7, 24, 10);
tealLight.position.set(3.2, 2.5, -2);
scene.add(tealLight);

const room = new THREE.Group();
scene.add(room);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(13, 13),
  new THREE.MeshStandardMaterial({ color: 0x131b30, roughness: 0.82, metalness: 0.08 }),
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.02;
room.add(floor);

const gridFloor = new THREE.GridHelper(12, 24, 0x59689e, 0x26314f);
gridFloor.position.y = 0.012;
room.add(gridFloor);

const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x171f37, roughness: 0.8 });
const backWall = new THREE.Mesh(new THREE.PlaneGeometry(12, 5.8), wallMaterial);
backWall.position.set(0, 2.9, -4.7);
room.add(backWall);
const sideMaterial = new THREE.MeshStandardMaterial({ color: 0x121a2d, roughness: 0.85 });
for (const x of [-5.95, 5.95]) {
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 5.8), sideMaterial);
  wall.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
  wall.position.set(x, 2.9, 0);
  room.add(wall);
}

const stripMaterial = new THREE.MeshBasicMaterial({ color: 0x5d5eff });
for (const x of [-4.7, 4.7]) {
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 4.5, 0.04), stripMaterial);
  strip.position.set(x, 2.8, -4.64);
  room.add(strip);
}

const signCanvas = document.createElement("canvas");
signCanvas.width = 512;
signCanvas.height = 128;
const context = signCanvas.getContext("2d");
context.clearRect(0, 0, 512, 128);
context.fillStyle = "#d9ddff";
context.font = "700 43px Manrope, Arial";
context.textAlign = "center";
context.fillText("CRYSTAL  /  STATION 01", 256, 79);
const signTexture = new THREE.CanvasTexture(signCanvas);
const sign = new THREE.Mesh(
  new THREE.PlaneGeometry(4.2, 1.05),
  new THREE.MeshBasicMaterial({ map: signTexture, transparent: true }),
);
sign.position.set(0, 3.7, -4.57);
room.add(sign);

const portal = new THREE.Group();
portal.position.set(0, 1.75, -2.35);
scene.add(portal);
const portalFrame = new THREE.Mesh(
  new THREE.TorusGeometry(1.23, 0.045, 12, 72),
  new THREE.MeshStandardMaterial({ color: 0x9183ff, emissive: 0x5545c4, emissiveIntensity: 1.5, metalness: 0.65, roughness: 0.25 }),
);
portal.add(portalFrame);
const portalCore = new THREE.Mesh(
  new THREE.CircleGeometry(1.18, 64),
  new THREE.MeshBasicMaterial({ color: 0x344981, transparent: true, opacity: 0.42, side: THREE.DoubleSide }),
);
portal.add(portalCore);

const stars = new THREE.Group();
const starGeometry = new THREE.SphereGeometry(0.025, 8, 8);
const starMaterial = new THREE.MeshBasicMaterial({ color: 0xa2e9ff });
for (let i = 0; i < 45; i++) {
  const star = new THREE.Mesh(starGeometry, starMaterial);
  const angle = i * 2.399;
  const radius = 1.45 + (i % 5) * 0.19;
  star.position.set(Math.cos(angle) * radius, 1.8 + Math.sin(angle * 1.7) * 1.05, -2.2 + Math.sin(angle) * 0.6);
  stars.add(star);
}
scene.add(stars);

const floatingCards = [];
function makePortalCard(index, title) {
  const group = new THREE.Group();
  const colors = [0x9e8cff, 0x70e5da, 0xf6b971];
  const color = colors[index % colors.length];
  const material = new THREE.MeshStandardMaterial({ color: 0x1b2440, emissive: color, emissiveIntensity: 0.12, metalness: 0.3, roughness: 0.45 });
  const tile = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.82, 0.09), material);
  group.add(tile);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 8, 32), new THREE.MeshBasicMaterial({ color }));
  ring.position.z = 0.06;
  group.add(ring);
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#f4f3ff";
  ctx.font = "600 39px Manrope, Arial";
  ctx.textAlign = "center";
  ctx.fillText(title.slice(0, 20), 256, 79);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true }));
  label.position.set(0, -0.51, 0.06);
  group.add(label);
  group.position.set((index - 1) * 1.15, 1.25, -2.1);
  group.userData.gameIndex = index;
  scene.add(group);
  floatingCards.push(group);
}

function syncPortalCards() {
  for (const card of floatingCards) scene.remove(card);
  floatingCards.length = 0;
  games.slice(0, 3).forEach((game, index) => makePortalCard(index, game.title));
}

const controllerRaycaster = new THREE.Raycaster();
const tempMatrix = new THREE.Matrix4();
const handFactory = new XRHandModelFactory();
const controllers = [];
const hands = [];

for (let i = 0; i < 2; i++) {
  const controller = renderer.xr.getController(i);
  controller.addEventListener("select", () => selectPortalCard(controller));
  scene.add(controller);
  controllers.push(controller);
  const hand = renderer.xr.getHand(i);
  hand.add(handFactory.createHandModel(hand, "mesh"));
  scene.add(hand);
  hands.push(hand);
}

function selectPortalCard(controller) {
  tempMatrix.identity().extractRotation(controller.matrixWorld);
  controllerRaycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
  controllerRaycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);
  const hits = controllerRaycaster.intersectObjects(floatingCards, true);
  if (hits.length) {
    const card = hits[0].object.parent;
    const selected = games[card.userData.gameIndex];
    if (selected) showToast(`Selected ${selected.title}. Open it from the library after leaving VR.`);
  }
}

function checkHandPinches() {
  const frame = renderer.xr.getFrame();
  const referenceSpace = renderer.xr.getReferenceSpace();
  if (!frame || !referenceSpace) return;
  for (const source of renderer.xr.getSession()?.inputSources || []) {
    if (!source.hand) continue;
    const thumb = source.hand.get("thumb-tip");
    const index = source.hand.get("index-finger-tip");
    const thumbPose = frame.getJointPose(thumb, referenceSpace);
    const indexPose = frame.getJointPose(index, referenceSpace);
    if (!thumbPose || !indexPose) continue;
    const gap = Math.hypot(
      thumbPose.transform.position.x - indexPose.transform.position.x,
      thumbPose.transform.position.y - indexPose.transform.position.y,
      thumbPose.transform.position.z - indexPose.transform.position.z,
    );
    const pinching = gap < 0.035;
    if (!pinching || source.__pinching) {
      source.__pinching = pinching;
      continue;
    }
    source.__pinching = true;
    const pinchPosition = new THREE.Vector3(indexPose.transform.position.x, indexPose.transform.position.y, indexPose.transform.position.z);
    for (const card of floatingCards) {
      if (pinchPosition.distanceTo(card.position) < 0.55) {
        const selected = games[card.userData.gameIndex];
        if (selected) showToast(`Selected ${selected.title}. Open it from the library after leaving VR.`);
        break;
      }
    }
  }
}

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const elapsed = clock.getElapsedTime();
  portal.rotation.z = Math.sin(elapsed * 0.35) * 0.035;
  portalCore.material.opacity = 0.34 + Math.sin(elapsed * 1.3) * 0.08;
  floatingCards.forEach((card, index) => {
    card.position.y = 1.25 + Math.sin(elapsed * 1.1 + index * 1.5) * 0.07;
    card.rotation.y = Math.sin(elapsed * 0.45 + index) * 0.1;
  });
  if (renderer.xr.isPresenting) checkHandPinches();
  if (!renderer.xr.isPresenting) {
    room.rotation.y = Math.sin(elapsed * 0.12) * 0.035;
    stars.rotation.y = elapsed * 0.04;
  }
  renderer.render(scene, camera);
});

if (!navigator.xr) {
  enterVrButton.disabled = true;
  vrHint.textContent = "WebXR is unavailable in this browser. Try a supported headset browser over HTTPS.";
} else {
  navigator.xr.isSessionSupported("immersive-vr").then(supported => {
    if (!supported) {
      enterVrButton.disabled = true;
      vrHint.textContent = "Immersive VR is not supported here. Open this page in your headset browser.";
    } else {
      vrHint.textContent = "Hand tracking works on compatible headsets; controllers are supported too.";
    }
  }).catch(error => {
    enterVrButton.disabled = true;
    vrHint.textContent = "Could not check WebXR support in this browser.";
    console.error(error);
  });
  enterVrButton.addEventListener("click", async () => {
    try {
      const session = await navigator.xr.requestSession("immersive-vr", {
        optionalFeatures: ["local-floor", "hand-tracking"],
      });
      await renderer.xr.setSession(session);
    } catch (error) {
      showToast(`Could not enter VR: ${error.message}`);
    }
  });
}

const resizeObserver = new ResizeObserver(() => {
  const width = sceneHost.clientWidth;
  const height = sceneHost.clientHeight;
  if (!width || !height) return;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
});
resizeObserver.observe(sceneHost);

const originalLoadGames = loadGames;
loadGames = async function () {
  await originalLoadGames();
  syncPortalCards();
};

loadGames();

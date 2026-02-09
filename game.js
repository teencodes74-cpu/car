import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.162.0/build/three.module.js";

const canvas = document.getElementById("gameCanvas");
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x070a14, 50, 220);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 600);

const hemiLight = new THREE.HemisphereLight(0xa8c8ff, 0x1d1f24, 0.8);
scene.add(hemiLight);

const sun = new THREE.DirectionalLight(0xffffff, 0.9);
sun.position.set(80, 120, 60);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(500, 500),
  new THREE.MeshStandardMaterial({ color: 0x1b3d1c, roughness: 0.92 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const car = new THREE.Group();
const body = new THREE.Mesh(
  new THREE.BoxGeometry(4, 1.2, 7),
  new THREE.MeshStandardMaterial({ color: 0xe53b44, metalness: 0.2, roughness: 0.35 })
);
body.position.y = 1.4;
body.castShadow = true;
car.add(body);

const cabin = new THREE.Mesh(
  new THREE.BoxGeometry(2.8, 1.1, 3),
  new THREE.MeshStandardMaterial({ color: 0x9ec5ff, transparent: true, opacity: 0.75 })
);
cabin.position.set(0, 2.2, 0.2);
cabin.castShadow = true;
car.add(cabin);

const wheelGeometry = new THREE.CylinderGeometry(0.9, 0.9, 0.8, 18);
const wheelMaterial = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.8 });
[
  [-1.8, 0.9, 2.4],
  [1.8, 0.9, 2.4],
  [-1.8, 0.9, -2.4],
  [1.8, 0.9, -2.4],
].forEach(([x, y, z]) => {
  const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
  wheel.rotation.z = Math.PI / 2;
  wheel.position.set(x, y, z);
  wheel.castShadow = true;
  car.add(wheel);
});
scene.add(car);

const roadMaterial = new THREE.MeshStandardMaterial({ color: 0x303338, roughness: 0.85 });
let trackMeshes = [];
let obstacleMeshes = [];
let starMeshes = [];
let finishRing;

const levels = [
  {
    name: "Training Sprint",
    time: 55,
    challenge: "Collect all stars",
    start: new THREE.Vector3(0, 0, 0),
    finish: new THREE.Vector3(0, 0.5, -95),
    roads: [
      { x: 0, z: -45, w: 16, h: 110 },
      { x: -25, z: -75, w: 44, h: 16 },
    ],
    obstacles: [
      { x: -16, z: -45, w: 8, h: 8 },
      { x: 7, z: -60, w: 6, h: 6 },
    ],
    stars: [
      [0, -20],
      [-25, -72],
      [0, -89],
    ],
  },
  {
    name: "Harbor Hairpins",
    time: 62,
    challenge: "Beat the clock and avoid barriers",
    start: new THREE.Vector3(-45, 0, 35),
    finish: new THREE.Vector3(45, 0.5, -48),
    roads: [
      { x: -45, z: 5, w: 16, h: 66 },
      { x: -8, z: -28, w: 90, h: 16 },
      { x: 45, z: -10, w: 16, h: 90 },
    ],
    obstacles: [
      { x: -20, z: -28, w: 6, h: 6 },
      { x: 8, z: -28, w: 6, h: 6 },
      { x: 30, z: -10, w: 6, h: 6 },
    ],
    stars: [
      [-45, -24],
      [0, -28],
      [45, -36],
    ],
  },
  {
    name: "Neon Canyon",
    time: 70,
    challenge: "Collect stars and drift through turns",
    start: new THREE.Vector3(-70, 0, 50),
    finish: new THREE.Vector3(72, 0.5, -68),
    roads: [
      { x: -70, z: 6, w: 16, h: 94 },
      { x: -20, z: -40, w: 116, h: 16 },
      { x: 72, z: -20, w: 16, h: 112 },
      { x: 22, z: -68, w: 116, h: 16 },
    ],
    obstacles: [
      { x: -40, z: -40, w: 8, h: 8 },
      { x: 20, z: -40, w: 8, h: 8 },
      { x: 52, z: -68, w: 8, h: 8 },
    ],
    stars: [
      [-70, -25],
      [-5, -40],
      [72, -52],
      [22, -68],
    ],
  },
];

const levelLabel = document.getElementById("level");
const timeLabel = document.getElementById("time");
const challengeLabel = document.getElementById("challenge");
const messageLabel = document.getElementById("message");

let currentLevel = 0;
let timer = levels[0].time;
let collectedStars = 0;
let speed = 0;
let steer = 0;
let keys = {};
let raceState = "playing";
let lastTime = performance.now();

function removeMeshes(list) {
  list.forEach((mesh) => scene.remove(mesh));
}

function inRoadArea(position, level) {
  return level.roads.some((segment) => {
    return (
      position.x > segment.x - segment.w / 2 &&
      position.x < segment.x + segment.w / 2 &&
      position.z > segment.z - segment.h / 2 &&
      position.z < segment.z + segment.h / 2
    );
  });
}

function collidesWithObstacle(position, level) {
  return level.obstacles.some((obstacle) => {
    return (
      Math.abs(position.x - obstacle.x) < obstacle.w / 2 + 1.8 &&
      Math.abs(position.z - obstacle.z) < obstacle.h / 2 + 2.8
    );
  });
}

function loadLevel(index) {
  currentLevel = index;
  const level = levels[currentLevel];

  removeMeshes(trackMeshes);
  removeMeshes(obstacleMeshes);
  removeMeshes(starMeshes);
  if (finishRing) {
    scene.remove(finishRing);
  }

  trackMeshes = level.roads.map((road) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(road.w, 0.3, road.h), roadMaterial);
    mesh.position.set(road.x, 0.15, road.z);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  });

  obstacleMeshes = level.obstacles.map((obstacle) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(obstacle.w, 3.5, obstacle.h),
      new THREE.MeshStandardMaterial({ color: 0x8f5f34, roughness: 0.75 })
    );
    mesh.position.set(obstacle.x, 1.75, obstacle.z);
    mesh.castShadow = true;
    scene.add(mesh);
    return mesh;
  });

  starMeshes = level.stars.map(([x, z]) => {
    const mesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ emissive: 0xffd24c, color: 0xffb703, roughness: 0.2 })
    );
    mesh.position.set(x, 2.5, z);
    scene.add(mesh);
    return mesh;
  });

  finishRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.5, 0.4, 12, 32),
    new THREE.MeshStandardMaterial({ color: 0x65f7ff, emissive: 0x2ad7dd })
  );
  finishRing.position.copy(level.finish);
  finishRing.rotation.x = Math.PI / 2;
  scene.add(finishRing);

  car.position.copy(level.start);
  car.position.y = 0;
  car.rotation.set(0, Math.PI, 0);

  timer = level.time;
  collectedStars = 0;
  speed = 0;
  steer = 0;
  raceState = "playing";

  levelLabel.textContent = `Level: ${currentLevel + 1} - ${level.name}`;
  challengeLabel.textContent = `Challenge: ${level.challenge}`;
  messageLabel.textContent = "Stay on the road and hit every checkpoint star.";
}

function resetLevel() {
  loadLevel(currentLevel);
}

window.addEventListener("keydown", (event) => {
  keys[event.key.toLowerCase()] = true;
  if (event.key.toLowerCase() === "r") {
    resetLevel();
  }
});
window.addEventListener("keyup", (event) => {
  keys[event.key.toLowerCase()] = false;
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function updateCar(delta) {
  const level = levels[currentLevel];

  const accel = keys["w"] || keys["arrowup"] ? 30 : 0;
  const braking = keys["s"] || keys["arrowdown"] ? 35 : 0;
  speed += accel * delta;
  speed -= braking * delta;
  speed *= keys[" "] ? 0.982 : 0.988;

  const maxSpeed = keys[" "] ? 36 : 28;
  speed = THREE.MathUtils.clamp(speed, -12, maxSpeed);

  const turnInput = (keys["a"] || keys["arrowleft"] ? 1 : 0) - (keys["d"] || keys["arrowright"] ? 1 : 0);
  steer = THREE.MathUtils.lerp(steer, turnInput, 0.14);

  car.rotation.y += steer * speed * 0.0018;
  const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), car.rotation.y);
  car.position.addScaledVector(forward, speed * delta);

  if (!inRoadArea(car.position, level)) {
    speed *= 0.93;
  }

  if (collidesWithObstacle(car.position, level)) {
    speed *= -0.4;
    messageLabel.textContent = "You slammed a barrier!";
  }

  starMeshes = starMeshes.filter((star) => {
    star.rotation.y += delta * 2.2;
    if (star.position.distanceTo(car.position) < 4.5) {
      collectedStars += 1;
      scene.remove(star);
      messageLabel.textContent = `Star collected! ${collectedStars}/${level.stars.length}`;
      return false;
    }
    return true;
  });

  if (car.position.distanceTo(level.finish) < 5.5) {
    if (collectedStars < level.stars.length) {
      messageLabel.textContent = "Finish unlocked only after all stars are collected.";
    } else if (currentLevel < levels.length - 1) {
      messageLabel.textContent = "Level complete! Advancing...";
      loadLevel(currentLevel + 1);
    } else {
      raceState = "won";
      messageLabel.textContent = "Champion! You beat every level and challenge.";
      speed = 0;
    }
  }

  if (raceState === "playing") {
    timer -= delta;
    if (timer <= 0) {
      timer = 0;
      raceState = "failed";
      speed = 0;
      messageLabel.textContent = "Time up! Press R to retry the level.";
    }
  }

  const camOffset = new THREE.Vector3(0, 9, 17).applyAxisAngle(new THREE.Vector3(0, 1, 0), car.rotation.y);
  camera.position.lerp(car.position.clone().add(camOffset), 0.07);
  camera.lookAt(car.position.x, car.position.y + 2, car.position.z);

  timeLabel.textContent = `Time: ${timer.toFixed(1)}s  Stars: ${collectedStars}/${level.stars.length}`;
}

function animate(now) {
  const delta = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  if (raceState !== "won") {
    updateCar(delta);
  }

  if (finishRing) {
    finishRing.rotation.z += delta * 2;
  }

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

loadLevel(0);
requestAnimationFrame(animate);

// Coin Pusher 365 — True 3D Rigid-Body Physics Prototype (Three.js + cannon-es)
import * as THREE from "three";
import * as CANNON from "cannon-es";
import { sound } from "./audio.js";

const COIN_RADIUS = 0.36;
const COIN_HEIGHT = 0.085;
const DECK_WIDTH = 5.2;
const DECK_FRONT_Z = 2.35;
const DECK_BACK_Z = -2.85;
const SLOT_XS = [-1.8, -0.9, 0, 0.9, 1.8];

function makeCoinTexture(isGold = false) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");

  // Glossy metallic sunburst radial gradient
  const g = ctx.createRadialGradient(96, 86, 14, 128, 128, 124);
  if (isGold) {
    g.addColorStop(0, "#fffbeb");
    g.addColorStop(0.35, "#fde047");
    g.addColorStop(0.75, "#f59e0b");
    g.addColorStop(1, "#b45309");
  } else {
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.4, "#e2e8f0");
    g.addColorStop(0.78, "#94a3b8");
    g.addColorStop(1, "#475569");
  }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  // Milled coin edge notches
  ctx.strokeStyle = isGold ? "#fef08a" : "#ffffff";
  ctx.lineWidth = 4;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Embossed inner ring
  ctx.strokeStyle = isGold ? "#92400e" : "#334155";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 128, 96, 0, Math.PI * 2);
  ctx.stroke();

  // Star emblem + "365"
  ctx.fillStyle = isGold ? "#78350f" : "#1e293b";
  ctx.font = "900 76px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("★", 128, 132);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePokeballTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#ef4444";
  ctx.fillRect(0, 0, 256, 60);
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 58, 256, 12);
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 70, 256, 58);

  // Center button
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.arc(128, 64, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(128, 64, 11, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

class CoinPusher3D {
  constructor() {
    this.container = document.getElementById("viewport-3d");
    this.ui = {
      coins: document.getElementById("hud-coins"),
      target: document.getElementById("hud-target"),
      payout: document.getElementById("hud-payout"),
      toast: document.getElementById("toast"),
      modalResult: document.getElementById("modal-result"),
      resBadge: document.getElementById("res-badge"),
      resTitle: document.getElementById("res-title"),
      resDesc: document.getElementById("res-desc"),
      resCoins: document.getElementById("res-coins"),
      resPayout: document.getElementById("res-payout"),
      btnRestart: document.getElementById("btn-restart"),
      btnMute: document.getElementById("btn-mute"),
      btnPlayAgain: document.getElementById("btn-play-again"),
      slotBtns: [...document.querySelectorAll(".slot-btn")]
    };

    this._initThree();
    this._bindEvents();
    this.resetLevel();

    this._lastTs = performance.now();
    requestAnimationFrame(ts => this._loop(ts));
  }

  _initThree() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060a14);

    const w = this.container.clientWidth || 400;
    const h = this.container.clientHeight || 620;
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 60);
    this.camera.position.set(0, 6.9, 6.7);
    this.camera.lookAt(0, 0.65, -0.35);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // Coin Pusher 365 Arcade Lighting: cool cyan interior LEDs + warm amber chute glow!
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 0.85);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.25);
    key.position.set(3.5, 9, 5.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 22;
    const d = 5;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    this.scene.add(key);

    const cyanLed = new THREE.PointLight(0x22d3ee, 2.2, 12);
    cyanLed.position.set(0, 3.8, -1.6);
    this.scene.add(cyanLed);

    const chuteWarm = new THREE.PointLight(0xfbbf24, 1.5, 8);
    chuteWarm.position.set(0, -0.4, 3.0);
    this.scene.add(chuteWarm);

    // Shared geometries & high-gloss coin materials (Gleaming Gold & Silver Arcade Tokens!)
    this.coinGeo = new THREE.CylinderGeometry(COIN_RADIUS, COIN_RADIUS, COIN_HEIGHT, 24);
    const goldTex = makeCoinTexture(true);
    const silverTex = makeCoinTexture(false);
    const goldFace = new THREE.MeshPhysicalMaterial({ map: goldTex, metalness: 0.85, roughness: 0.16, clearcoat: 0.65 });
    const goldRim = new THREE.MeshPhysicalMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.18, clearcoat: 0.5 });
    this.goldCoinMats = [goldRim, goldFace, goldFace];

    const silverFace = new THREE.MeshPhysicalMaterial({ map: silverTex, metalness: 0.82, roughness: 0.18, clearcoat: 0.6 });
    const silverRim = new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.2, clearcoat: 0.5 });
    this.coinMats = [silverRim, silverFace, silverFace];

    this.pokeballGeo = new THREE.SphereGeometry(0.46, 28, 28);
    this.pokeballMat = new THREE.MeshPhysicalMaterial({
      map: makePokeballTexture(),
      roughness: 0.18,
      metalness: 0.12,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1
    });

    this.dynamicGroup = new THREE.Group();
    this.scene.add(this.dynamicGroup);

    this._buildStaticCabinetVisuals();
  }

  _buildStaticCabinetVisuals() {
    // Chunky molded-plastic 3D arcade cabinet materials (clearcoat glossy ABS plastic!)
    const blackPlastic = new THREE.MeshPhysicalMaterial({ color: 0x111827, roughness: 0.28, metalness: 0.08, clearcoat: 0.7, clearcoatRoughness: 0.2 });
    const bluePlastic = new THREE.MeshPhysicalMaterial({ color: 0x0284c7, roughness: 0.24, metalness: 0.1, clearcoat: 0.85 });
    const redPlastic = new THREE.MeshPhysicalMaterial({ color: 0xe11d48, roughness: 0.24, metalness: 0.1, clearcoat: 0.85 });
    const steelMat = new THREE.MeshPhysicalMaterial({ color: 0x94a3b8, roughness: 0.22, metalness: 0.85, clearcoat: 0.4 });
    const neonCyan = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const neonRed = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const brassMat = new THREE.MeshPhysicalMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.18, clearcoat: 0.6 });

    // Lower stainless-steel coin deck + thick molded-plastic base skirt
    const deck = new THREE.Mesh(new THREE.BoxGeometry(DECK_WIDTH, 0.34, DECK_FRONT_Z - DECK_BACK_Z), steelMat);
    deck.position.set(0, -0.17, (DECK_FRONT_Z + DECK_BACK_Z) / 2);
    deck.receiveShadow = true;
    this.scene.add(deck);

    // Chunky molded blue-red arcade front trim under the deck
    const frontSkirt = new THREE.Mesh(new THREE.BoxGeometry(DECK_WIDTH + 0.7, 0.9, 0.36), bluePlastic);
    frontSkirt.position.set(0, -0.72, DECK_FRONT_Z - 0.12);
    this.scene.add(frontSkirt);

    // Glowing front lip edge indicator
    const lip = new THREE.Mesh(new THREE.BoxGeometry(DECK_WIDTH, 0.08, 0.1), neonCyan);
    lip.position.set(0, 0.01, DECK_FRONT_Z);
    this.scene.add(lip);

    // Matte-glossy molded plastic back wall with neon cyan & red chevron strips
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(DECK_WIDTH + 0.9, 5.4, 0.36), blackPlastic);
    backWall.position.set(0, 2.35, DECK_BACK_Z - 0.18);
    this.scene.add(backWall);

    // Chunky top plastic marquee hood over the 5 coin slots!
    const marquee = new THREE.Mesh(new THREE.BoxGeometry(DECK_WIDTH + 1.0, 0.55, 1.1), redPlastic);
    marquee.position.set(0, 5.0, DECK_BACK_Z + 0.25);
    this.scene.add(marquee);

    for (let i = 0; i < 3; i++) {
      const stripL = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.08), i % 2 === 0 ? neonCyan : neonRed);
      stripL.position.set(-1.1, 1.8 + i * 0.85, DECK_BACK_Z + 0.03);
      stripL.rotation.z = 0.22;
      this.scene.add(stripL);

      const stripR = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.08), i % 2 === 0 ? neonCyan : neonRed);
      stripR.position.set(1.1, 1.8 + i * 0.85, DECK_BACK_Z + 0.03);
      stripR.rotation.z = -0.22;
      this.scene.add(stripR);
    }

    // Thick chunky molded-plastic side pillars with neon bumper ribs
    const wallGeo = new THREE.BoxGeometry(0.42, 5.3, 4.4);
    const leftWall = new THREE.Mesh(wallGeo, blackPlastic);
    leftWall.position.set(-DECK_WIDTH / 2 - 0.21, 2.25, -0.8);
    this.scene.add(leftWall);

    const rightWall = new THREE.Mesh(wallGeo, blackPlastic);
    rightWall.position.set(DECK_WIDTH / 2 + 0.21, 2.25, -0.8);
    this.scene.add(rightWall);

    const pillarTrimGeo = new THREE.CylinderGeometry(0.16, 0.16, 5.3, 14);
    const leftTrim = new THREE.Mesh(pillarTrimGeo, bluePlastic);
    leftTrim.position.set(-DECK_WIDTH / 2 - 0.22, 2.25, 1.42);
    this.scene.add(leftTrim);

    const rightTrim = new THREE.Mesh(pillarTrimGeo, bluePlastic);
    rightTrim.position.set(DECK_WIDTH / 2 + 0.22, 2.25, 1.42);
    this.scene.add(rightTrim);

    // 5 Chunky 3D Stainless-steel & molded-plastic slot housings across the top bezel
    SLOT_XS.forEach(sx => {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.38), steelMat);
      plate.position.set(sx, 4.65, DECK_BACK_Z + 0.35);
      this.scene.add(plate);
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.42), neonCyan);
      slit.position.set(sx, 4.65, DECK_BACK_Z + 0.35);
      this.scene.add(slit);
    });

    // Staggered Brass Plinko Bounce Pins with chunky collar caps!
    const pinGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.68, 14);
    this.pinPositions = [
      [-1.5, 3.65], [-0.5, 3.65], [0.5, 3.65], [1.5, 3.65],
      [-2.0, 2.85], [-1.0, 2.85], [0.0, 2.85], [1.0, 2.85], [2.0, 2.85],
      [-1.5, 2.05], [-0.5, 2.05], [0.5, 2.05], [1.5, 2.05]
    ];
    for (const [px, py] of this.pinPositions) {
      const pin = new THREE.Mesh(pinGeo, brassMat);
      pin.rotation.x = Math.PI / 2;
      pin.position.set(px, py, DECK_BACK_Z + 0.32);
      this.scene.add(pin);
    }

    // Translucent glass guide pane in front of the Plinko pins
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.14,
      roughness: 0.06,
      metalness: 0.1
    });
    const glass = new THREE.Mesh(new THREE.BoxGeometry(DECK_WIDTH, 3.2, 0.05), glassMat);
    glass.position.set(0, 3.25, DECK_BACK_Z + 0.68);
    this.scene.add(glass);

    // Lower Payout Chute tray below front lip
    const chute = new THREE.Mesh(new THREE.BoxGeometry(DECK_WIDTH + 0.7, 0.28, 1.4), blackPlastic);
    chute.position.set(0, -1.2, DECK_FRONT_Z + 0.65);
    chute.rotation.x = 0.25;
    this.scene.add(chute);

    // Chunky molded-plastic & brushed-steel Moving Upper Pusher Shelf
    this.pusherMesh = new THREE.Mesh(new THREE.BoxGeometry(DECK_WIDTH - 0.08, 0.56, 2.2), steelMat);
    this.pusherMesh.castShadow = true;
    this.pusherMesh.receiveShadow = true;
    this.scene.add(this.pusherMesh);

    const pusherBumper = new THREE.Mesh(new THREE.BoxGeometry(DECK_WIDTH - 0.06, 0.18, 0.14), redPlastic);
    pusherBumper.position.set(0, 0.18, 1.08);
    this.pusherMesh.add(pusherBumper);

    const pusherFrontGlow = new THREE.Mesh(new THREE.BoxGeometry(DECK_WIDTH - 0.12, 0.06, 0.06), neonCyan);
    pusherFrontGlow.position.set(0, 0.26, 1.14);
    this.pusherMesh.add(pusherFrontGlow);
  }

  _initPhysicsWorld() {
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -15.5, 0)
    });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;
    this.world.solver.iterations = 12;

    // Realistic metal-on-metal materials
    this.matCoin = new CANNON.Material("coin");
    this.matDeck = new CANNON.Material("deck");
    this.matPusher = new CANNON.Material("pusher");
    this.matPin = new CANNON.Material("pin");
    this.matTarget = new CANNON.Material("target");

    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matCoin, this.matCoin, { friction: 0.30, restitution: 0.12 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matCoin, this.matDeck, { friction: 0.26, restitution: 0.10 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matCoin, this.matPusher, { friction: 0.58, restitution: 0.06 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matCoin, this.matPin, { friction: 0.12, restitution: 0.42 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matTarget, this.matDeck, { friction: 0.35, restitution: 0.18 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matTarget, this.matCoin, { friction: 0.45, restitution: 0.15 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matTarget, this.matPusher, { friction: 0.55, restitution: 0.10 }));

    // Static Lower Coin Deck
    const deckLen = DECK_FRONT_Z - DECK_BACK_Z;
    const deckBody = new CANNON.Body({ mass: 0, material: this.matDeck });
    deckBody.addShape(new CANNON.Box(new CANNON.Vec3(DECK_WIDTH / 2, 0.15, deckLen / 2)));
    deckBody.position.set(0, -0.15, (DECK_FRONT_Z + DECK_BACK_Z) / 2);
    this.world.addBody(deckBody);

    // Back wall
    const backBody = new CANNON.Body({ mass: 0, material: this.matDeck });
    backBody.addShape(new CANNON.Box(new CANNON.Vec3(DECK_WIDTH / 2 + 0.3, 2.6, 0.15)));
    backBody.position.set(0, 2.3, DECK_BACK_Z - 0.15);
    this.world.addBody(backBody);

    // Front Plinko Glass Guide (keeps falling coins in the Plinko chute until they hit the upper pusher)
    const glassBody = new CANNON.Body({ mass: 0, material: this.matDeck });
    glassBody.addShape(new CANNON.Box(new CANNON.Vec3(DECK_WIDTH / 2, 1.6, 0.05)));
    glassBody.position.set(0, 3.25, DECK_BACK_Z + 0.68);
    this.world.addBody(glassBody);

    // Side walls (open near front z > 1.4 so coins pushed sideways can fall into side gutters!)
    const sideShape = new CANNON.Box(new CANNON.Vec3(0.15, 2.5, 2.15));
    const leftWall = new CANNON.Body({ mass: 0, material: this.matDeck });
    leftWall.addShape(sideShape);
    leftWall.position.set(-DECK_WIDTH / 2 - 0.15, 2.2, -0.8);
    this.world.addBody(leftWall);

    const rightWall = new CANNON.Body({ mass: 0, material: this.matDeck });
    rightWall.addShape(sideShape);
    rightWall.position.set(DECK_WIDTH / 2 + 0.15, 2.2, -0.8);
    this.world.addBody(rightWall);

    // Brass Plinko Bounce Pins (real cylindrical colliders!)
    const pinShape = new CANNON.Cylinder(0.08, 0.08, 0.65, 10);
    const pinQuat = new CANNON.Quaternion();
    pinQuat.setFromEuler(Math.PI / 2, 0, 0);
    for (const [px, py] of this.pinPositions) {
      const pinBody = new CANNON.Body({ mass: 0, material: this.matPin });
      pinBody.addShape(pinShape, new CANNON.Vec3(0, 0, 0), pinQuat);
      pinBody.position.set(px, py, DECK_BACK_Z + 0.32);
      this.world.addBody(pinBody);
    }

    // Reciprocating Upper Pusher Shelf (KINEMATIC RIGID BODY!)
    this.pusherBody = new CANNON.Body({
      type: CANNON.Body.KINEMATIC,
      mass: 0,
      material: this.matPusher
    });
    this.pusherBody.addShape(new CANNON.Box(new CANNON.Vec3((DECK_WIDTH - 0.08) / 2, 0.28, 1.1)));
    this.pusherBody.position.set(0, 0.285, -1.7);
    this.world.addBody(this.pusherBody);
  }

  _spawnCoin(x, y, z, isDropped = false) {
    const body = new CANNON.Body({
      mass: 1.0,
      material: this.matCoin,
      linearDamping: 0.08,
      angularDamping: 0.22,
      sleepSpeedLimit: 0.14,
      sleepTimeLimit: 0.6
    });
    // Cannon Cylinder aligns along Y axis natively (matches Three.js CylinderGeometry!)
    body.addShape(new CANNON.Cylinder(COIN_RADIUS, COIN_RADIUS, COIN_HEIGHT, 12));
    body.position.set(x, y, z);

    if (isDropped) {
      // Standing upright like inserting a real coin into a vertical arcade slot!
      body.quaternion.setFromEuler(Math.PI / 2, 0, (Math.random() - 0.5) * 0.2);
      body.velocity.set((Math.random() - 0.5) * 0.35, -1.2, 0);
      body.addEventListener("collide", e => {
        const impact = Math.abs(e.contact.getImpactVelocityAlongNormal());
        if (impact > 1.8) {
          if (e.body.material === this.matPin) sound.playPinPing();
          else sound.playClink(Math.min(1, impact / 8));
        }
      });
    } else {
      body.quaternion.setFromEuler(0, Math.random() * Math.PI * 2, 0);
    }

    this.world.addBody(body);
    const mats = isDropped || Math.random() < 0.45 ? this.goldCoinMats : this.coinMats;
    const mesh = new THREE.Mesh(this.coinGeo, mats);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.copy(body.position);
    mesh.quaternion.copy(body.quaternion);
    this.dynamicGroup.add(mesh);

    const coin = { body, mesh };
    this.coins.push(coin);
    return coin;
  }

  _spawnTargetPokeball() {
    // Weighted 3D Poké Ball resting on top of the front coin bed!
    const body = new CANNON.Body({
      mass: 2.8,
      material: this.matTarget,
      linearDamping: 0.32,
      angularDamping: 0.45
    });
    body.addShape(new CANNON.Sphere(0.46));
    body.position.set(0.05, 0.72, 1.02);
    this.world.addBody(body);

    const mesh = new THREE.Mesh(this.pokeballGeo, this.pokeballMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.dynamicGroup.add(mesh);

    this.target = { body, mesh, won: false };
  }

  resetLevel() {
    while (this.dynamicGroup.children.length) {
      this.dynamicGroup.remove(this.dynamicGroup.children[0]);
    }
    this.coins = [];
    this.target = null;
    this._initPhysicsWorld();

    this.state = {
      coinsLeft: 25,
      payoutCoins: 0,
      status: "playing", // playing | won | lost
      time: 0,
      settleTimer: 0,
      toastTimer: 0,
      dropCooldown: 0
    };

    // Pre-populate realistic layered coin bed across lower deck + upper pusher shelf!
    // Lower deck layer 1 (front & middle)
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 6; col++) {
        const x = -1.95 + col * 0.78 + (row % 2 ? 0.16 : -0.1) + (Math.random() - 0.5) * 0.08;
        const z = -0.35 + row * 0.78 + (Math.random() - 0.5) * 0.08;
        this._spawnCoin(x, 0.06, z, false);
      }
    }
    // Lower deck layer 2 (overlapping coins for real pushing chain reaction!)
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 5; col++) {
        const x = -1.55 + col * 0.78 + (Math.random() - 0.5) * 0.12;
        const z = 0.05 + row * 0.76 + (Math.random() - 0.5) * 0.1;
        this._spawnCoin(x, 0.18, z, false);
      }
    }
    // Upper pusher shelf starter coins
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 5; col++) {
        const x = -1.6 + col * 0.8 + (Math.random() - 0.5) * 0.1;
        const z = -2.0 + row * 0.72;
        this._spawnCoin(x, 0.65, z, false);
      }
    }

    // Spawn the Poké Ball Target Object right on top of the coin bed!
    this._spawnTargetPokeball();

    // Pre-settle physics for 30 sub-steps so coins start cleanly resting
    for (let i = 0; i < 30; i++) this.world.step(1 / 60);
    this._syncMeshes();

    this.ui.modalResult.classList.add("hidden");
    this._updateHud();
    this._showToast("🪙 Chọn khe 1–5 để thả xu đẩy Poké Ball rơi xuống!");
  }

  _dropInSlot(slotIdx) {
    sound.init();
    const s = this.state;
    if (s.status !== "playing") return;
    if (s.dropCooldown > 0) return;
    if (s.coinsLeft <= 0) {
      this._showToast("⚠️ Đã hết xu — chờ bàn xu đẩy xong...");
      return;
    }

    const sx = SLOT_XS[Math.max(0, Math.min(SLOT_XS.length - 1, slotIdx))];
    s.coinsLeft--;
    s.dropCooldown = 0.22;
    s.settleTimer = 0;
    sound.playInsert();

    // Wake up nearby coins & spawn upright coin inside the top Plinko slot!
    this._spawnCoin(sx + (Math.random() - 0.5) * 0.06, 4.45, DECK_BACK_Z + 0.34, true);
    this._updateHud();
  }

  _bindEvents() {
    window.addEventListener("resize", () => this._resize());

    this.ui.slotBtns.forEach(btn => {
      btn.addEventListener("click", () => {
        this._dropInSlot(Number(btn.dataset.slot));
      });
    });

    // Also allow tapping directly anywhere on the 3D cabinet to pick the nearest of the 5 slots!
    this.renderer.domElement.addEventListener("pointerdown", e => {
      const rect = this.renderer.domElement.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const slotIdx = Math.max(0, Math.min(4, Math.floor(nx * 5)));
      this._dropInSlot(slotIdx);
    });

    this.ui.btnRestart.addEventListener("click", () => { sound.init(); this.resetLevel(); });
    this.ui.btnPlayAgain.addEventListener("click", () => { sound.init(); this.resetLevel(); });
    this.ui.btnMute.addEventListener("click", () => {
      sound.setMuted(!sound.muted);
      this.ui.btnMute.textContent = sound.muted ? "🔇" : "🔊";
    });
  }

  _resize() {
    const w = this.container.clientWidth || 400;
    const h = this.container.clientHeight || 620;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _showToast(msg) {
    this.ui.toast.textContent = msg;
    this.ui.toast.classList.remove("hidden");
    this.state.toastTimer = 2.0;
  }

  _updateHud() {
    const s = this.state;
    this.ui.coins.textContent = String(s.coinsLeft);
    this.ui.payout.textContent = String(s.payoutCoins);
    this.ui.target.textContent = this.target && this.target.won ? "🔴 Poké Ball 1/1 ✅" : "🔴 Poké Ball 0/1";
  }

  _syncMeshes() {
    this.pusherMesh.position.copy(this.pusherBody.position);
    this.pusherMesh.quaternion.copy(this.pusherBody.quaternion);

    for (const c of this.coins) {
      c.mesh.position.copy(c.body.position);
      c.mesh.quaternion.copy(c.body.quaternion);
    }
    if (this.target) {
      this.target.mesh.position.copy(this.target.body.position);
      this.target.mesh.quaternion.copy(this.target.body.quaternion);
    }
  }

  _endLevel(won) {
    const s = this.state;
    if (s.status !== "playing") return;
    s.status = won ? "won" : "lost";
    if (won) sound.playWin();
    else sound.playLose();

    this.ui.resBadge.textContent = won ? "LEVEL 1 HOÀN THÀNH!" : "HẾT XU RỒI!";
    this.ui.resTitle.textContent = won ? "🏆 ĐẨY RƠI POKÉ BALL!" : "💸 CHƯA ĐẨY ĐƯỢC MỤC TIÊU";
    this.ui.resDesc.textContent = won
      ? "Chúc mừng! Bạn đã tính toán slot thả xu chuẩn xác để đẩy Poké Ball xuống máng trả thưởng!"
      : "Bạn đã hết xu mà Poké Ball vẫn chưa rơi qua mép bàn. Thử căn nhịp thanh đẩy lại nhé!";
    this.ui.resCoins.textContent = String(s.coinsLeft);
    this.ui.resPayout.textContent = String(s.payoutCoins);
    this.ui.modalResult.classList.remove("hidden");
  }

  _loop(ts) {
    const dt = Math.min(0.04, Math.max(0.001, (ts - this._lastTs) / 1000));
    this._lastTs = ts;
    this._update(dt);
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(n => this._loop(n));
  }

  _update(dt) {
    const s = this.state;
    s.time += dt;
    if (s.dropCooldown > 0) s.dropCooldown = Math.max(0, s.dropCooldown - dt);
    if (s.toastTimer > 0) {
      s.toastTimer -= dt;
      if (s.toastTimer <= 0) this.ui.toast.classList.add("hidden");
    }

    // Smooth real-life reciprocating pusher motion with true kinematic velocity!
    const omega = 1.65;
    const amp = 0.72;
    const centerZ = -1.62;
    const targetZ = centerZ + Math.sin(s.time * omega) * amp;
    const velZ = Math.cos(s.time * omega) * amp * omega;
    this.pusherBody.velocity.set(0, 0, velZ);
    this.pusherBody.position.z = targetZ;

    // Wake sleeping coins near the moving pusher edge so friction pushes them realistically
    for (const c of this.coins) {
      if (c.body.sleepState === CANNON.Body.SLEEPING && c.body.position.z < targetZ + 1.55) {
        c.body.wakeUp();
      }
    }
    if (this.target && this.target.body.sleepState === CANNON.Body.SLEEPING) {
      this.target.body.wakeUp();
    }

    this.world.step(1 / 60, dt, 4);
    this._syncMeshes();

    // Check coins falling off front payout lip vs lost side gutters!
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      const pos = c.body.position;
      if (pos.y < -0.65) {
        const isFrontPayout = pos.z > DECK_FRONT_Z - 0.1 && Math.abs(pos.x) < DECK_WIDTH / 2 + 0.15;
        if (isFrontPayout && s.status === "playing") {
          s.payoutCoins++;
          s.coinsLeft++; // Real coin pusher: front payout refunds +1 coin!
          s.settleTimer = 0;
          sound.playPayout();
          this._showToast("💰 +1 XU RƠI XUỐNG MÁNG!");
          this._updateHud();
        }
        this.world.removeBody(c.body);
        this.dynamicGroup.remove(c.mesh);
        this.coins.splice(i, 1);
      }
    }

    // Check Target Poké Ball falling off the front lip -> WIN!
    if (this.target && !this.target.won && s.status === "playing") {
      const tp = this.target.body.position;
      if (tp.y < -0.55 && tp.z > DECK_FRONT_Z - 0.2) {
        this.target.won = true;
        this._updateHud();
        this._endLevel(true);
      } else if (tp.y < -1.5) {
        // Dropped off side gutter by freak roll -> respawn gently or lose
        this._endLevel(false);
      }
    }

    // Check Out-of-Coins Loss after pusher completes a full cycle (~4.5s) with 0 coins left
    if (s.status === "playing" && s.coinsLeft <= 0) {
      s.settleTimer += dt;
      if (s.settleTimer >= 4.8) {
        this._endLevel(false);
      }
    }
  }
}

new CoinPusher3D();

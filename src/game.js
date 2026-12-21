// Coin Pusher 365 — 10-Level True 3D Rigid-Body Physics Arcade (Three.js + cannon-es)
import * as THREE from "three";
import * as CANNON from "cannon-es";
import { COIN_LEVELS } from "./levels.js?v=18";
import { sound } from "./audio.js?v=18";

const COIN_RADIUS = 0.35;
const COIN_HEIGHT = 0.085;
const DECK_FRONT_Z = 2.35;
const DECK_BACK_Z = -2.85;
const CHUTE_TILT = (10 * Math.PI) / 180; // 80° from horizontal = 10° tilted from vertical!
const CHUTE_GAP = COIN_HEIGHT * 2.15;    // ~0.18: keeps coins upright (<< 0.70 diam) with ZERO glass pinching!
const CHUTE_BASE_Y = 1.55;
const CHUTE_BASE_Z = DECK_BACK_Z + 0.45;
const STORAGE_CLEARED = "coin_pusher_365_cleared_v1";

function makeCoinTexture(isGold = false) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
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

  ctx.strokeStyle = isGold ? "#fef08a" : "#ffffff";
  ctx.lineWidth = 4;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = isGold ? "#92400e" : "#334155";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 128, 96, 0, Math.PI * 2);
  ctx.stroke();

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

function makeRubikFaceTexture(bgHex) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = bgHex;
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 3; col++) {
      ctx.fillRect(8 + col * 39, 8 + r * 39, 34, 34);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

class CoinPusher3D {
  constructor() {
    this.container = document.getElementById("viewport-3d");
    this.ui = {
      levelBadge: document.getElementById("hud-level-badge"),
      levelName: document.getElementById("hud-level-name"),
      coins: document.getElementById("hud-coins"),
      target: document.getElementById("hud-target"),
      payout: document.getElementById("hud-payout"),
      toast: document.getElementById("toast"),
      slotsHint: document.querySelector(".slots-hint"),
      modalLevels: document.getElementById("modal-levels"),
      levelList: document.getElementById("level-list"),
      modalResult: document.getElementById("modal-result"),
      resBadge: document.getElementById("res-badge"),
      resTitle: document.getElementById("res-title"),
      resDesc: document.getElementById("res-desc"),
      resCoins: document.getElementById("res-coins"),
      resPayout: document.getElementById("res-payout"),
      btnLevels: document.getElementById("btn-levels"),
      btnCloseLevels: document.getElementById("btn-close-levels"),
      btnRestart: document.getElementById("btn-restart"),
      btnMute: document.getElementById("btn-mute"),
      btnNextLevel: document.getElementById("btn-next-level"),
      btnPlayAgain: document.getElementById("btn-play-again"),
      slotBtns: [...document.querySelectorAll(".slot-btn")]
    };

    this.cleared = new Set(JSON.parse(localStorage.getItem(STORAGE_CLEARED) || "[]"));
    this.levelIdx = 0;

    this._initThree();
    this._bindEvents();
    this.loadLevel(0);

    this._lastTs = performance.now();
    requestAnimationFrame(ts => this._loop(ts));
  }

  _initThree() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060a14);

    const w = this.container.clientWidth || 400;
    const h = this.container.clientHeight || 620;
    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 60);
    this.camera.position.set(0, 6.7, 6.85);
    this.camera.lookAt(0, 0.9, -0.45);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // Rich 3-point arcade lighting
    this.scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 0.9));

    const key = new THREE.DirectionalLight(0xffffff, 1.3);
    key.position.set(3.5, 9.5, 5.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    const d = 5.5;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    this.scene.add(key);

    this.ledLight = new THREE.PointLight(0x22d3ee, 2.3, 13);
    this.ledLight.position.set(0, 3.8, -1.5);
    this.scene.add(this.ledLight);

    const chuteWarm = new THREE.PointLight(0xfbbf24, 1.6, 8);
    chuteWarm.position.set(0, -0.35, 3.1);
    this.scene.add(chuteWarm);

    // Gleaming Gold & Silver Coin Materials
    this.coinGeo = new THREE.CylinderGeometry(COIN_RADIUS, COIN_RADIUS, COIN_HEIGHT, 24);
    const goldFace = new THREE.MeshPhysicalMaterial({ map: makeCoinTexture(true), metalness: 0.85, roughness: 0.16, clearcoat: 0.65 });
    const goldRim = new THREE.MeshPhysicalMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.18, clearcoat: 0.5 });
    this.goldCoinMats = [goldRim, goldFace, goldFace];

    const silverFace = new THREE.MeshPhysicalMaterial({ map: makeCoinTexture(false), metalness: 0.82, roughness: 0.18, clearcoat: 0.6 });
    const silverRim = new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.2, clearcoat: 0.5 });
    this.silverCoinMats = [silverRim, silverFace, silverFace];

    this.pokeballMat = new THREE.MeshPhysicalMaterial({ map: makePokeballTexture(), roughness: 0.16, metalness: 0.12, clearcoat: 0.85 });
    this.rubikMats = [
      new THREE.MeshStandardMaterial({ map: makeRubikFaceTexture("#ef4444") }),
      new THREE.MeshStandardMaterial({ map: makeRubikFaceTexture("#f97316") }),
      new THREE.MeshStandardMaterial({ map: makeRubikFaceTexture("#f8fafc") }),
      new THREE.MeshStandardMaterial({ map: makeRubikFaceTexture("#facc15") }),
      new THREE.MeshStandardMaterial({ map: makeRubikFaceTexture("#22c55e") }),
      new THREE.MeshStandardMaterial({ map: makeRubikFaceTexture("#3b82f6") })
    ];

    this.cabinetGroup = new THREE.Group();
    this.dynamicGroup = new THREE.Group();
    this.scene.add(this.cabinetGroup, this.dynamicGroup);
  }

  _clearGroup(grp) {
    while (grp.children.length) grp.remove(grp.children[0]);
  }

  loadLevel(idx) {
    this.levelIdx = Math.max(0, Math.min(COIN_LEVELS.length - 1, idx));
    const cfg = COIN_LEVELS[this.levelIdx];
    this.cfg = cfg;
    this.deckW = cfg.deckWidth;
    const span = this.deckW * 0.36;
    this.slotXs = [-span, -span * 0.5, 0, span * 0.5, span];

    this._clearGroup(this.cabinetGroup);
    this._clearGroup(this.dynamicGroup);
    this.coins = [];
    this.targets = [];

    this._buildCabinetAndPhysics(cfg);

    this.state = {
      coinsLeft: cfg.coins,
      payoutCoins: 0,
      status: "playing",
      time: 0,
      settleTimer: 0,
      toastTimer: 0,
      dropCooldown: 0
    };

    // Populate lush multi-layer coin bed!
    const cols = Math.floor((this.deckW - 0.8) / 0.78);
    for (let layer = 0; layer < cfg.coinLayers; layer++) {
      const rows = layer === 0 ? 4 : 3;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = -((cols - 1) * 0.78) / 2 + c * 0.78 + (r % 2 ? 0.14 : -0.1) + (Math.random() - 0.5) * 0.08;
          const z = -0.35 + r * 0.74 + (layer * 0.12) + (Math.random() - 0.5) * 0.06;
          // Skip coins directly inside center pillar / bumper obstacles
          if (this._isBlockedObstacle(x, z, cfg.structure)) continue;
          this._spawnCoin(x, 0.06 + layer * 0.11, z, false);
        }
      }
    }

    // Neat, dense FLAT carpet of coins on the Upper Pusher Shelf (plenty of clearance from back-stop wall!)
    const upperCols = Math.max(5, Math.floor((this.deckW - 0.5) / 0.78));
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < upperCols; c++) {
        const x = -((upperCols - 1) * 0.78) / 2 + c * 0.78 + (r % 2 ? 0.08 : -0.08);
        const z = -1.55 + r * 0.76;
        this._spawnCoin(x, 0.605, z, false);
      }
    }

    // Build TALL WOBBLY COIN TOWERS (Angry Birds Coin Pusher style!)
    for (const tw of cfg.towers) {
      for (let k = 0; k < tw.count; k++) {
        const jx = (Math.random() - 0.5) * 0.025;
        const jz = (Math.random() - 0.5) * 0.025;
        this._spawnCoin(tw.x + jx, 0.24 + k * (COIN_HEIGHT + 0.015), tw.z + jz, false, k === tw.count - 1);
      }
    }

    // Spawn Stable Target Prize(s)
    for (const tDef of cfg.targets) {
      this._spawnTarget(tDef);
    }

    // Settle physics gently so coins & towers start neatly balanced (no premature drop!)
    for (let i = 0; i < 24; i++) this.world.step(1 / 60);
    this._syncMeshes();

    this.ui.levelBadge.textContent = `LEVEL ${cfg.level}/10 • REAL 3D PHYSICS`;
    this.ui.levelName.textContent = cfg.name;
    this.ui.slotsHint.innerHTML = cfg.tip;
    this.ui.modalLevels.classList.add("hidden");
    this.ui.modalResult.classList.add("hidden");
    this._updateHud();
    this._showToast(`🎮 Level ${cfg.level}: ${cfg.name}`);
  }

  _isBlockedObstacle(x, z, structure) {
    if (structure === "center_pillar" && Math.hypot(x, z - 0.65) < 0.75) return true;
    if (structure === "bumpers") {
      const bpos = [[-1.15, 0.95], [1.15, 0.95], [0, 1.55]];
      for (const [bx, bz] of bpos) {
        if (Math.hypot(x - bx, z - bz) < 0.58) return true;
      }
    }
    return false;
  }

  _buildCabinetAndPhysics(cfg) {
    const W = this.deckW;
    const th = cfg.theme;
    this.ledLight.color.setHex(th.ledA);

    // Chunky molded glossy plastic materials
    const bodyMat = new THREE.MeshPhysicalMaterial({ color: th.body, roughness: 0.28, metalness: 0.08, clearcoat: 0.7 });
    const trimMat = new THREE.MeshPhysicalMaterial({ color: th.trim, roughness: 0.22, metalness: 0.1, clearcoat: 0.85 });
    const hoodMat = new THREE.MeshPhysicalMaterial({ color: th.hood, roughness: 0.22, metalness: 0.1, clearcoat: 0.85 });
    const steelMat = new THREE.MeshPhysicalMaterial({ color: 0x94a3b8, roughness: 0.22, metalness: 0.86, clearcoat: 0.4 });
    const neonA = new THREE.MeshBasicMaterial({ color: th.ledA });
    const neonB = new THREE.MeshBasicMaterial({ color: th.ledB });
    const brassMat = new THREE.MeshPhysicalMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.18, clearcoat: 0.6 });

    // Physics World — crisp gravity + stiff solver so flat coins push horizontally instead of popping up!
    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -18.5, 0) });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;
    this.world.solver.iterations = 16;
    this.world.defaultContactMaterial.contactEquationStiffness = 1e7;
    this.world.defaultContactMaterial.contactEquationRelaxation = 4;

    this.matCoin = new CANNON.Material("coin");
    this.matDeck = new CANNON.Material("deck");
    this.matWall = new CANNON.Material("wall");
    this.matPusher = new CANNON.Material("pusher");
    this.matPin = new CANNON.Material("pin");
    this.matTarget = new CANNON.Material("target");

    // Zero vertical bounce on coin-to-coin & coin-to-deck so flat coins shove cleanly horizontally!
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matCoin, this.matCoin, { friction: 0.22, restitution: 0.0 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matCoin, this.matDeck, { friction: 0.22, restitution: 0.0 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matCoin, this.matWall, { friction: 0.02, restitution: 0.15 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matCoin, this.matPusher, { friction: 0.65, restitution: 0.0 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matCoin, this.matPin, { friction: 0.0, restitution: 0.35 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matTarget, this.matDeck, { friction: 0.38, restitution: 0.0 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matTarget, this.matWall, { friction: 0.02, restitution: 0.1 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matTarget, this.matCoin, { friction: 0.45, restitution: 0.0 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matTarget, this.matPusher, { friction: 0.62, restitution: 0.0 }));

    const addStaticBox = (w, h, d, x, y, z, mat3, matPhys = this.matDeck, rotY = 0) => {
      if (mat3) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat3);
        m.position.set(x, y, z);
        m.rotation.y = rotY;
        m.receiveShadow = true;
        m.castShadow = true;
        this.cabinetGroup.add(m);
      }
      if (matPhys) {
        const b = new CANNON.Body({ mass: 0, material: matPhys });
        b.addShape(new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)));
        b.position.set(x, y, z);
        if (rotY) b.quaternion.setFromEuler(0, rotY, 0);
        this.world.addBody(b);
      }
    };

    // Lower stainless-steel deck + molded plastic front trim + glowing lip
    const deckLen = DECK_FRONT_Z - DECK_BACK_Z;
    addStaticBox(W, 0.34, deckLen, 0, -0.17, (DECK_FRONT_Z + DECK_BACK_Z) / 2, steelMat, this.matDeck);
    addStaticBox(W + 0.7, 0.9, 0.36, 0, -0.72, DECK_FRONT_Z - 0.14, trimMat, null);
    addStaticBox(W, 0.08, 0.1, 0, 0.01, DECK_FRONT_Z, neonA, null);

    // Back wall + top plastic marquee hood
    addStaticBox(W + 0.9, 5.4, 0.36, 0, 2.35, DECK_BACK_Z - 0.18, bodyMat, this.matDeck);
    addStaticBox(W + 1.0, 0.55, 1.25, 0, 4.7, DECK_BACK_Z + 0.32, hoodMat, null);

    // Neon chevron strips on back wall
    for (let i = 0; i < 3; i++) {
      const sL = new THREE.Mesh(new THREE.BoxGeometry(W * 0.38, 0.1, 0.06), i % 2 === 0 ? neonA : neonB);
      sL.position.set(-W * 0.21, 1.6 + i * 0.8, DECK_BACK_Z + 0.03);
      sL.rotation.z = 0.2;
      this.cabinetGroup.add(sL);
      const sR = new THREE.Mesh(new THREE.BoxGeometry(W * 0.38, 0.1, 0.06), i % 2 === 0 ? neonA : neonB);
      sR.position.set(W * 0.21, 1.6 + i * 0.8, DECK_BACK_Z + 0.03);
      sR.rotation.z = -0.2;
      this.cabinetGroup.add(sR);
    }

    // Chunky molded side walls with ultra-low friction (matWall = 0.02) so falling coins never drag on side walls!
    addStaticBox(0.42, 5.2, 4.3, -W / 2 - 0.21, 2.2, -0.85, bodyMat, this.matWall);
    addStaticBox(0.42, 5.2, 4.3, W / 2 + 0.21, 2.2, -0.85, bodyMat, this.matWall);

    const colGeo = new THREE.CylinderGeometry(0.17, 0.17, 5.2, 14);
    [-W / 2 - 0.22, W / 2 + 0.22].forEach(cx => {
      const col = new THREE.Mesh(colGeo, trimMat);
      col.position.set(cx, 2.2, 1.32);
      this.cabinetGroup.add(col);
    });

    // 80° INCLINED PLINKO RAMP + PARALLEL FRONT GLASS (spaced by ~1 coin thickness!)
    // Local helper: convert (x, s = distance up the 80° ramp, n = normal offset off ramp) to world (x, y, z)
    const rampPoint = (x, s, n) => ({
      x,
      y: CHUTE_BASE_Y + s * Math.cos(CHUTE_TILT) + n * Math.sin(CHUTE_TILT),
      z: CHUTE_BASE_Z - s * Math.sin(CHUTE_TILT) + n * Math.cos(CHUTE_TILT)
    });
    const rampLen = 2.95;
    const rampQuat = new CANNON.Quaternion();
    rampQuat.setFromEuler(-CHUTE_TILT, 0, 0);

    // 1. Back 80° inclined sliding board (visual; coins in chute smoothly track the 80° plane with zero glass pinch!)
    const rampMid = rampPoint(0, rampLen / 2, -0.05);
    const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(W, rampLen, 0.1), bodyMat);
    rampMesh.position.set(rampMid.x, rampMid.y, rampMid.z);
    rampMesh.rotation.x = -CHUTE_TILT;
    rampMesh.receiveShadow = true;
    this.cabinetGroup.add(rampMesh);

    // 2. Parallel front glass pane spaced by CHUTE_GAP (visual only -> ZERO pinching between two static planes!)
    const glassMid = rampPoint(0, rampLen / 2, CHUTE_GAP + 0.03);
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.16, roughness: 0.06 });
    const glassMesh = new THREE.Mesh(new THREE.BoxGeometry(W, rampLen, 0.06), glassMat);
    glassMesh.position.set(glassMid.x, glassMid.y, glassMid.z);
    glassMesh.rotation.x = -CHUTE_TILT;
    this.cabinetGroup.add(glassMesh);

    // 3. 5 Chunky slot plates aligned at top of the 80° ramp
    const slotTop = rampPoint(0, rampLen + 0.08, CHUTE_GAP * 0.5);
    this.slotXs.forEach(sx => {
      addStaticBox(0.62, 0.34, 0.28, sx, slotTop.y, slotTop.z, steelMat, null);
      addStaticBox(0.1, 0.2, 0.32, sx, slotTop.y, slotTop.z, neonA, null);
    });

    // 4. Perfectly symmetrical staggered Brass Plinko Pegs:
    // Every pin-to-pin gap (0.96) AND outermost pin-to-wall gap (>= 0.88) is STRICTLY wider than coin diameter (0.70)!
    const pitch = 1.10;
    const row3 = [-pitch, 0, pitch];
    const row4 = [-1.5 * pitch, -0.5 * pitch, 0.5 * pitch, 1.5 * pitch];
    const pinRows = cfg.structure === "dense_plinko"
      ? [
          { s: 2.35, xs: row4 },
          { s: 1.70, xs: row3 },
          { s: 1.05, xs: row4 },
          { s: 0.45, xs: row3 }
        ]
      : [
          { s: 2.20, xs: row4 },
          { s: 1.40, xs: row3 },
          { s: 0.60, xs: row4 }
        ];

    const pinLen = CHUTE_GAP + 0.04;
    const pinGeo = new THREE.CylinderGeometry(0.07, 0.07, pinLen, 14);
    const pinQuat = new CANNON.Quaternion();
    pinQuat.setFromEuler(Math.PI / 2 - CHUTE_TILT, 0, 0);
    const maxPinX = W / 2 - (COIN_RADIUS * 2 + 0.22); // Guarantees >= 0.92 clearance to side walls!
    this.chutePins = [];
    for (const row of pinRows) {
      for (const px of row.xs) {
        if (Math.abs(px) > maxPinX) continue;
        const pt = rampPoint(px, row.s, CHUTE_GAP * 0.5);
        const pm = new THREE.Mesh(pinGeo, brassMat);
        pm.position.set(pt.x, pt.y, pt.z);
        pm.quaternion.copy(pinQuat);
        this.cabinetGroup.add(pm);
        // Store exact 2D ramp coordinates (x, s) for mathematically jam-proof analytical pin bounce!
        this.chutePins.push({ x: px, s: row.s, r: 0.07 });
      }
    }

    // SPECIAL CABINET STRUCTURES (Funnel, Center Pillar, Pinball Bumpers!)
    if (cfg.structure === "funnel") {
      addStaticBox(1.5, 0.42, 0.22, -W / 2 + 0.65, 0.21, 1.15, trimMat, this.matDeck, -0.45);
      addStaticBox(1.5, 0.42, 0.22, W / 2 - 0.65, 0.21, 1.15, trimMat, this.matDeck, 0.45);
    } else if (cfg.structure === "center_pillar") {
      const pMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.48, 0.65, 18), hoodMat);
      pMesh.position.set(0, 0.32, 0.65);
      pMesh.castShadow = true;
      this.cabinetGroup.add(pMesh);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.05, 8, 20), neonA);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0.62, 0.65);
      this.cabinetGroup.add(ring);

      const pb = new CANNON.Body({ mass: 0, material: this.matPin });
      pb.addShape(new CANNON.Cylinder(0.46, 0.48, 0.65, 14));
      pb.position.set(0, 0.32, 0.65);
      this.world.addBody(pb);
    } else if (cfg.structure === "bumpers") {
      const bpos = [[-1.15, 0.95], [1.15, 0.95], [0, 1.55]];
      for (const [bx, bz] of bpos) {
        const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.48, 16), hoodMat);
        bm.position.set(bx, 0.24, bz);
        bm.castShadow = true;
        this.cabinetGroup.add(bm);
        const cap = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.05, 8, 18), neonA);
        cap.rotation.x = Math.PI / 2;
        cap.position.set(bx, 0.46, bz);
        this.cabinetGroup.add(cap);

        const bb = new CANNON.Body({ mass: 0, material: this.matPin });
        bb.addShape(new CANNON.Cylinder(0.34, 0.36, 0.48, 12));
        bb.position.set(bx, 0.24, bz);
        this.world.addBody(bb);
      }
    }

    // Lower payout chute tray
    const chute = new THREE.Mesh(new THREE.BoxGeometry(W + 0.7, 0.26, 1.4), bodyMat);
    chute.position.set(0, -1.2, DECK_FRONT_Z + 0.65);
    chute.rotation.x = 0.24;
    this.cabinetGroup.add(chute);

    // Solid 90°-perpendicular Back-Stop Wall flush with upper pusher top (y = 0.56) -> sweeps coins cleanly forward!
    addStaticBox(W + 0.1, 1.12, 0.22, 0, 1.12, CHUTE_BASE_Z - 0.18, bodyMat, this.matWall);

    // Kinematic Moving Upper Pusher Shelf — dead-flush with lower floor (bottom = 0.000, height = 0.56)
    // and clean 90°-perpendicular vertical push face (no overhanging lip!) so coins NEVER wedge or pop up!
    const pusherDepth = 3.4;
    this.pusherMesh = new THREE.Mesh(new THREE.BoxGeometry(W - 0.08, 0.56, pusherDepth), steelMat);
    this.pusherMesh.castShadow = true;
    this.pusherMesh.receiveShadow = true;
    this.cabinetGroup.add(this.pusherMesh);

    // Flush decorative trim strip embedded flat on the vertical front face (zero overhang!)
    const frontStrip = new THREE.Mesh(new THREE.BoxGeometry(W - 0.08, 0.12, 0.02), hoodMat);
    frontStrip.position.set(0, 0.2, pusherDepth / 2 + 0.005);
    this.pusherMesh.add(frontStrip);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.04, 0.02), neonA);
    glow.position.set(0, 0.26, pusherDepth / 2 + 0.008);
    this.pusherMesh.add(glow);

    this.pusherBody = new CANNON.Body({ type: CANNON.Body.KINEMATIC, mass: 0, material: this.matPusher });
    this.pusherBody.addShape(new CANNON.Box(new CANNON.Vec3((W - 0.08) / 2, 0.28, pusherDepth / 2)));
    this.pusherBody.position.set(0, 0.28, -2.22); // Exact bottom y = 0.000 flush with floor!
    this.world.addBody(this.pusherBody);
  }

  _spawnCoin(x, y, z, isDropped = false, forceGold = false) {
    const isGold = isDropped || forceGold || Math.random() < 0.45;
    // Heavier realistic coin weights: Gold = 5.5 (stronger pushing punch!), Silver = 3.5
    const body = new CANNON.Body({
      mass: isGold ? 6.0 : 3.2,
      material: this.matCoin,
      linearDamping: 0.04,
      angularDamping: isGold ? 0.8 : 0.62,
      sleepSpeedLimit: 0.12,
      sleepTimeLimit: 0.55
    });
    body.addShape(new CANNON.Cylinder(COIN_RADIUS, COIN_RADIUS, COIN_HEIGHT, 12));
    body.position.set(x, y, z);

    if (isDropped) {
      // Align coin flat onto the 80° inclined plane inside the 1-coin-thickness glass gap!
      body.quaternion.setFromEuler(Math.PI / 2 - CHUTE_TILT, 0, 0);
      body.velocity.set(
        (Math.random() - 0.5) * 0.45,
        -2.6 * Math.cos(CHUTE_TILT),
        2.6 * Math.sin(CHUTE_TILT)
      );
      body.addEventListener("collide", e => {
        const impact = Math.abs(e.contact.getImpactVelocityAlongNormal());
        if (impact > 1.6) {
          if (e.body.material === this.matPin) sound.playPinPing();
          else sound.playClink(Math.min(1, impact / 8));
        }
      });
    } else {
      body.quaternion.setFromEuler(0, Math.random() * Math.PI * 2, 0);
    }

    this.world.addBody(body);
    const mats = isGold ? this.goldCoinMats : this.silverCoinMats;
    const mesh = new THREE.Mesh(this.coinGeo, mats);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.copy(body.position);
    mesh.quaternion.copy(body.quaternion);
    this.dynamicGroup.add(mesh);

    const coin = { body, mesh, inChute: isDropped, isGold };
    this.coins.push(coin);
    return coin;
  }

  _spawnTarget(tDef) {
    // Every Target uses a FLAT-BOTTOM Box collider so it NEVER spontaneously rolls off on its own!
    const body = new CANNON.Body({
      mass: tDef.mass || 2.5,
      material: this.matTarget,
      linearDamping: 0.35,
      angularDamping: 0.55
    });

    const group = new THREE.Group();
    if (tDef.kind === "pokeball") {
      body.addShape(new CANNON.Box(new CANNON.Vec3(0.4, 0.42, 0.4)));
      const stand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.42, 0.12, 20),
        new THREE.MeshPhysicalMaterial({ color: 0x0f172a, clearcoat: 0.8 })
      );
      stand.position.y = -0.36;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 24), this.pokeballMat);
      ball.position.y = 0.02;
      ball.castShadow = true;
      group.add(stand, ball);
    } else if (tDef.kind === "gacha") {
      body.addShape(new CANNON.Box(new CANNON.Vec3(0.38, 0.4, 0.38)));
      const top = new THREE.Mesh(
        new THREE.SphereGeometry(0.4, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshPhysicalMaterial({ color: 0xf472b6, clearcoat: 0.9, roughness: 0.12 })
      );
      const bot = new THREE.Mesh(
        new THREE.SphereGeometry(0.4, 20, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
        new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, clearcoat: 0.9, roughness: 0.15 })
      );
      const stand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.4, 0.12, 18),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.6 })
      );
      stand.position.y = -0.34;
      group.add(stand, top, bot);
    } else if (tDef.kind === "rubik") {
      body.addShape(new CANNON.Box(new CANNON.Vec3(0.38, 0.38, 0.38)));
      const cube = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.76, 0.76), this.rubikMats);
      cube.castShadow = true;
      group.add(cube);
    } else if (tDef.kind === "goldbar") {
      body.addShape(new CANNON.Box(new CANNON.Vec3(0.55, 0.24, 0.34)));
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.48, 0.68),
        new THREE.MeshPhysicalMaterial({ color: 0xfacc15, metalness: 0.92, roughness: 0.15, clearcoat: 0.7 })
      );
      bar.castShadow = true;
      group.add(bar);
    } else {
      // Treasure Chest
      body.addShape(new CANNON.Box(new CANNON.Vec3(0.48, 0.38, 0.36)));
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.96, 0.76, 0.72),
        new THREE.MeshPhysicalMaterial({ color: 0x92400e, roughness: 0.4, clearcoat: 0.5 })
      );
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(1.0, 0.18, 0.76),
        new THREE.MeshPhysicalMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.18 })
      );
      box.castShadow = true;
      group.add(box, band);
    }

    body.position.set(tDef.x, 0.72, tDef.z);
    this.world.addBody(body);
    this.dynamicGroup.add(group);
    this.targets.push({ body, mesh: group, kind: tDef.kind, won: false, lost: false });
  }

  _dropInSlot(slotIdx) {
    sound.init();
    const s = this.state;
    if (s.status !== "playing" || s.dropCooldown > 0) return;
    if (s.coinsLeft <= 0) {
      this._showToast("⚠️ Đã hết xu — chờ bàn xu đẩy xong...");
      return;
    }

    const sx = this.slotXs[Math.max(0, Math.min(this.slotXs.length - 1, slotIdx))];
    s.coinsLeft--;
    s.dropCooldown = 0.12;
    s.settleTimer = 0;
    sound.playInsert();

    // Spawn coin flat inside the 80° inclined glass gap right below the chosen slot!
    const sSpawn = 2.68;
    const sy = CHUTE_BASE_Y + sSpawn * Math.cos(CHUTE_TILT) + (CHUTE_GAP * 0.5) * Math.sin(CHUTE_TILT);
    const sz = CHUTE_BASE_Z - sSpawn * Math.sin(CHUTE_TILT) + (CHUTE_GAP * 0.5) * Math.cos(CHUTE_TILT);
    this._spawnCoin(sx + (Math.random() - 0.5) * 0.06, sy, sz, true, true);
    this._updateHud();
  }

  _bindEvents() {
    window.addEventListener("resize", () => this._resize());

    this.ui.slotBtns.forEach(btn => {
      btn.addEventListener("click", () => this._dropInSlot(Number(btn.dataset.slot)));
    });

    this.renderer.domElement.addEventListener("pointerdown", e => {
      const rect = this.renderer.domElement.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const slotIdx = Math.max(0, Math.min(4, Math.floor(nx * 5)));
      this._dropInSlot(slotIdx);
    });

    this.ui.btnLevels.addEventListener("click", () => this._openLevelsModal());
    this.ui.btnCloseLevels.addEventListener("click", () => this.ui.modalLevels.classList.add("hidden"));
    this.ui.btnRestart.addEventListener("click", () => { sound.init(); this.loadLevel(this.levelIdx); });
    this.ui.btnPlayAgain.addEventListener("click", () => { sound.init(); this.loadLevel(this.levelIdx); });
    this.ui.btnNextLevel.addEventListener("click", () => {
      sound.init();
      this.loadLevel(this.levelIdx + 1 < COIN_LEVELS.length ? this.levelIdx + 1 : 0);
    });
    this.ui.btnMute.addEventListener("click", () => {
      sound.setMuted(!sound.muted);
      this.ui.btnMute.textContent = sound.muted ? "🔇" : "🔊";
    });
  }

  _openLevelsModal() {
    const list = this.ui.levelList;
    list.innerHTML = "";
    COIN_LEVELS.forEach((lv, i) => {
      const btn = document.createElement("button");
      btn.className = "level-item" + (i === this.levelIdx ? " active" : "");
      const ok = this.cleared.has(lv.level) ? "✅" : "—";
      btn.innerHTML = `
        <div>
          <div class="li-title">Lv ${lv.level}: ${lv.name}</div>
          <div class="li-sub">${lv.coins} xu • ${lv.towers.length} tháp xu • ${lv.targets.length} mục tiêu</div>
        </div>
        <div style="font-size:18px">${ok}</div>
      `;
      btn.addEventListener("click", () => this.loadLevel(i));
      list.appendChild(btn);
    });
    this.ui.modalLevels.classList.remove("hidden");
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
    const done = this.targets.filter(t => t.won).length;
    const total = this.targets.length;
    this.ui.coins.textContent = String(s.coinsLeft);
    this.ui.payout.textContent = String(s.payoutCoins);
    this.ui.target.textContent = `🎁 Mục tiêu ${done}/${total}${done === total ? " ✅" : ""}`;
  }

  _syncMeshes() {
    this.pusherMesh.position.copy(this.pusherBody.position);
    this.pusherMesh.quaternion.copy(this.pusherBody.quaternion);
    for (const c of this.coins) {
      c.mesh.position.copy(c.body.position);
      c.mesh.quaternion.copy(c.body.quaternion);
    }
    for (const t of this.targets) {
      t.mesh.position.copy(t.body.position);
      t.mesh.quaternion.copy(t.body.quaternion);
    }
  }

  _endLevel(won) {
    const s = this.state;
    if (s.status !== "playing") return;
    s.status = won ? "won" : "lost";
    if (won) {
      sound.playWin();
      this.cleared.add(this.cfg.level);
      localStorage.setItem(STORAGE_CLEARED, JSON.stringify([...this.cleared]));
    } else {
      sound.playLose();
    }

    this.ui.resBadge.textContent = won ? `LEVEL ${this.cfg.level}/10 HOÀN THÀNH!` : `LEVEL ${this.cfg.level} — THẤT BẠI`;
    this.ui.resTitle.textContent = won ? "🏆 ĐẨY RƠI KHO BÁU!" : "💸 HẾT XU RỒI!";
    this.ui.resDesc.textContent = won
      ? "Tuyệt vời! Bạn đã đẩy toàn bộ mục tiêu xuống máng trả thưởng!"
      : "Bạn đã hết xu mà chưa đẩy hết mục tiêu qua mép trước. Thử căn lại slot thả nhé!";
    this.ui.resCoins.textContent = String(s.coinsLeft);
    this.ui.resPayout.textContent = String(s.payoutCoins);
    this.ui.btnNextLevel.classList.toggle("hidden", !won);
    this.ui.btnNextLevel.textContent = this.levelIdx + 1 < COIN_LEVELS.length ? "LEVEL TIẾP THEO ▶" : "CHƠI LẠI TỪ LEVEL 1";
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

    // Reciprocating kinematic pusher motion (extra-long 3.4 shelf -> front oscillates -1.24..+0.20, back ALWAYS sealed behind back-stop wall!)
    const omega = this.cfg.pusherSpeed;
    const amp = this.cfg.pusherAmp;
    const centerZ = -2.22;
    const targetZ = centerZ + Math.sin(s.time * omega) * amp;
    const velZ = Math.cos(s.time * omega) * amp * omega;
    this.pusherBody.velocity.set(0, 0, velZ);
    this.pusherBody.position.z = targetZ;

    // Silky-smooth 80° inclined plane constraint while coin is inside the glass Plinko chute!
    // Keeps coin gliding flat on the 80° ramp (zero glass pinching, real brass peg bounces!),
    // then releases to 100% unconstrained 3D rigid-body physics as soon as it exits the chute bottom!
    const chuteQuat = new CANNON.Quaternion();
    chuteQuat.setFromEuler(Math.PI / 2 - CHUTE_TILT, 0, 0);
    for (const c of this.coins) {
      if (c.inChute) {
        c.body.wakeUp();
        const sPos = (c.body.position.y - CHUTE_BASE_Y) / Math.cos(CHUTE_TILT);
        if (sPos <= 0) {
          // Exited bottom of 80° chute -> release into full 3D physics with gentle forward tip so it lays flat on the pusher!
          c.inChute = false;
          c.body.velocity.z = Math.max(c.body.velocity.z, 0.85);
          c.body.angularVelocity.set(3.2, 0, 0);
        } else {
          // Constrain cleanly onto the 80° ramp plane (smooth glide, zero Z-pinch!)
          const planeZ = CHUTE_BASE_Z - sPos * Math.sin(CHUTE_TILT) + (CHUTE_GAP * 0.5) * Math.cos(CHUTE_TILT);
          c.body.position.z = planeZ;
          c.body.velocity.z = -c.body.velocity.y * Math.tan(CHUTE_TILT);
          c.body.quaternion.copy(chuteQuat);
          c.body.angularVelocity.set(0, 0, c.body.angularVelocity.z * 0.85);
          // Clamp X inside side walls with clean elastic bounce
          const maxX = this.deckW / 2 - COIN_RADIUS - 0.05;
          if (c.body.position.x < -maxX) { c.body.position.x = -maxX; c.body.velocity.x = Math.abs(c.body.velocity.x) * 0.55; }
          if (c.body.position.x > maxX) { c.body.position.x = maxX; c.body.velocity.x = -Math.abs(c.body.velocity.x) * 0.55; }

          // Exact analytical 2D disk-vs-pin bounce on the 80° ramp (mathematically IMPOSSIBLE to stick!)
          for (const pin of this.chutePins) {
            const dx = c.body.position.x - pin.x;
            const ds = sPos - pin.s;
            const minD = COIN_RADIUS + pin.r;
            const dist = Math.hypot(dx, ds);
            if (dist < minD) {
              // If dead-center on apex, deflect cleanly sideways
              const nx = dist < 0.02 || Math.abs(dx) < 0.03 ? (Math.random() < 0.5 ? -0.85 : 0.85) : dx / dist;
              const ns = dist < 0.02 ? 0.52 : ds / dist;
              const len = Math.hypot(nx, ns);
              const unx = nx / len;
              const uns = ns / len;

              c.body.position.x = pin.x + unx * (minD + 0.008);
              const newS = pin.s + uns * (minD + 0.008);
              c.body.position.y = CHUTE_BASE_Y + newS * Math.cos(CHUTE_TILT);

              const vs = c.body.velocity.y / Math.cos(CHUTE_TILT);
              const vn = c.body.velocity.x * unx + vs * uns;
              if (vn < 0) {
                const bounce = 1.48; // Crisp metallic ping off brass peg!
                c.body.velocity.x -= bounce * vn * unx;
                const newVs = vs - bounce * vn * uns;
                c.body.velocity.y = newVs * Math.cos(CHUTE_TILT);
                if (Math.abs(dx) < 0.05 && ds > 0) {
                  c.body.velocity.x += (unx >= 0 ? 1 : -1) * 1.1;
                }
                if (-vn > 0.8) sound.playPinPing();
              }
            }
          }
        }
      } else {
        if (c.body.sleepState === CANNON.Body.SLEEPING && c.body.position.z < targetZ + 1.6) {
          c.body.wakeUp();
        }
        // Physical Bottom-Layer Flat Lock:
        // Coins sitting flat on the lower deck (or upper pusher bed) stay 100% flat (angularFactor = 0,1,0)
        // and push horizontally — ONLY unlocking pitch/roll tilt when:
        //   (a) reaching a tipping edge (front lip, upper shelf drop-off, side gutters), OR
        //   (b) squeezed against a massive >=6x heavier pile/target directly in front!
        const p = c.body.position;
        const pusherFrontZ = targetZ + 1.7;
        const onLowerFloor = (p.y > -0.02 && p.y < 0.13 && p.z < DECK_FRONT_Z - 0.28 && Math.abs(p.x) < this.deckW / 2 - 0.26);
        const onUpperFloor = (p.y > 0.54 && p.y < 0.67 && p.z < pusherFrontZ - 0.26 && Math.abs(p.x) < this.deckW / 2 - 0.26);

        if (onLowerFloor || onUpperFloor) {
          // Check if blocked directly ahead by a massive heavy pile (>= 6x coin mass)
          let frontLoadMass = 0;
          for (const t of this.targets) {
            if (!t.won && Math.abs(t.body.position.x - p.x) < 0.7 && t.body.position.z > p.z && t.body.position.z - p.z < 0.9) {
              frontLoadMass += t.body.mass;
            }
          }
          const buckleThreshold = c.isGold ? 12.0 : 6.0;
          if (frontLoadMass < buckleThreshold) {
            // Keep strictly flat on the steel floor (only Y-spin allowed, zero upward popping!)
            c.body.angularFactor.set(0, 1, 0);
            c.body.angularVelocity.x = 0;
            c.body.angularVelocity.z = 0;
            if (c.body.velocity.y > 0) c.body.velocity.y = 0;
            // Gently level quaternion to stay flush with the floor
            const e = new THREE.Euler().setFromQuaternion(
              new THREE.Quaternion(c.body.quaternion.x, c.body.quaternion.y, c.body.quaternion.z, c.body.quaternion.w),
              "YXZ"
            );
            const flatQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, e.y, 0, "YXZ"));
            c.body.quaternion.set(flatQ.x, flatQ.y, flatQ.z, flatQ.w);
          } else {
            // Massive >=6x heavy obstacle ahead -> allow natural buckling/riding up!
            c.body.angularFactor.set(1, 1, 1);
          }
        } else {
          // Over a tipping lip, falling, or stacked on top -> full 3D rigid-body tumbling!
          c.body.angularFactor.set(1, 1, 1);
        }
      }
    }
    for (const t of this.targets) {
      if (!t.won && t.body.sleepState === CANNON.Body.SLEEPING) t.body.wakeUp();
    }

    this.world.step(1 / 60, dt, 4);

    // Post-step flat-floor anti-lift clamp: bottom-layer coins on the flat floor cannot be lifted
    // upward by rim-to-rim solver jitter when pushing 2-5 coins ahead!
    const postPusherFrontZ = targetZ + 1.7;
    for (const c of this.coins) {
      if (c.inChute) continue;
      const p = c.body.position;
      if (c.body.angularFactor.x === 0) {
        if (p.y > -0.02 && p.y < 0.12 && p.z < DECK_FRONT_Z - 0.28 && Math.abs(p.x) < this.deckW / 2 - 0.26) {
          p.y = Math.min(p.y, 0.045);
          if (c.body.velocity.y > 0) c.body.velocity.y = 0;
        } else if (p.y > 0.54 && p.y < 0.66 && p.z < postPusherFrontZ - 0.26 && Math.abs(p.x) < this.deckW / 2 - 0.26) {
          p.y = Math.min(p.y, 0.605);
          if (c.body.velocity.y > 0) c.body.velocity.y = 0;
        }
      }
    }

    // Exact non-overlapping elastic disk-vs-disk collision for coins inside the slim 80° chute!
    // Guarantees coins physically knock & push each other apart and NEVER overlap in the glass slot!
    const chuteCoins = this.coins.filter(c => c.inChute);
    const minDist = COIN_RADIUS * 2 + 0.01;
    for (let i = 0; i < chuteCoins.length; i++) {
      for (let j = i + 1; j < chuteCoins.length; j++) {
        const a = chuteCoins[i].body;
        const b = chuteCoins[j].body;
        const dx = b.position.x - a.position.x;
        const dy = (b.position.y - a.position.y) / Math.cos(CHUTE_TILT);
        const dist = Math.hypot(dx, dy);
        if (dist > 0.0001 && dist < minDist) {
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.52;
          a.position.x -= nx * overlap;
          a.position.y -= ny * overlap * Math.cos(CHUTE_TILT);
          b.position.x += nx * overlap;
          b.position.y += ny * overlap * Math.cos(CHUTE_TILT);

          // Elastic impulse transfer so coins visibly knock each other away!
          const rvx = b.velocity.x - a.velocity.x;
          const rvy = (b.velocity.y - a.velocity.y) / Math.cos(CHUTE_TILT);
          const vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            const jImp = -0.72 * vn;
            a.velocity.x -= nx * jImp;
            a.velocity.y -= ny * jImp * Math.cos(CHUTE_TILT);
            b.velocity.x += nx * jImp;
            b.velocity.y += ny * jImp * Math.cos(CHUTE_TILT);
            if (-vn > 1.0) sound.playClink(Math.min(1, -vn / 6));
          }
        }
      }
    }

    this._syncMeshes();

    // Check coins dropping off front lip (+1 coin refund!) vs lost side gutters
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      const pos = c.body.position;
      if (pos.y < -0.65) {
        const isFront = pos.z > DECK_FRONT_Z - 0.15 && Math.abs(pos.x) < this.deckW / 2 + 0.15;
        if (isFront && s.status === "playing") {
          s.payoutCoins++;
          s.coinsLeft++;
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

    // Check Target Prizes dropping off the front lip!
    if (s.status === "playing") {
      let allWon = true;
      for (const t of this.targets) {
        if (t.won) continue;
        allWon = false;
        const tp = t.body.position;
        if (tp.y < -0.55 && tp.z > DECK_FRONT_Z - 0.25 && Math.abs(tp.x) < this.deckW / 2 + 0.25) {
          t.won = true;
          sound.playPayout();
          this._showToast("🎁 ĐÃ ĐẨY RƠI 1 MỤC TIÊU!");
          this._updateHud();
        } else if (tp.y < -1.6) {
          // Fell off side gutter -> respawn on center back or lose
          this._endLevel(false);
          return;
        }
      }
      if (this.targets.length > 0 && this.targets.every(t => t.won)) {
        this._endLevel(true);
        return;
      }

      if (s.coinsLeft <= 0) {
        s.settleTimer += dt;
        if (s.settleTimer >= 5.0) this._endLevel(false);
      }
    }
  }
}

new CoinPusher3D();

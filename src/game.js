// Coin Pusher 365 — 10-Level True 3D Rigid-Body Physics Arcade (Three.js + cannon-es)
import * as THREE from "three";
import * as CANNON from "cannon-es";
import { COIN_LEVELS } from "./levels.js?v=32";
import { sound } from "./audio.js?v=32";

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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = false; // Zero shadow-pass overhead -> locked 60 FPS with 100+ coins!
    this.container.appendChild(this.renderer.domElement);

    // Clean, even 3-point studio lighting (no close PointLight glare dots on backboard or coins!)
    this.scene.add(new THREE.HemisphereLight(0xf1f5f9, 0x1e293b, 1.15));

    const key = new THREE.DirectionalLight(0xffffff, 1.35);
    key.position.set(3.5, 10, 6);
    this.scene.add(key);

    this.fillLight = new THREE.DirectionalLight(0xbae6fd, 0.55);
    this.fillLight.position.set(-4, 6, 4);
    this.scene.add(this.fillLight);

    // Gleaming Gold & Silver Coin Materials (fast MeshStandardMaterial -> 4x faster GPU, super shiny!)
    this.coinGeo = new THREE.CylinderGeometry(COIN_RADIUS, COIN_RADIUS, COIN_HEIGHT, 20);
    const goldFace = new THREE.MeshStandardMaterial({ map: makeCoinTexture(true), metalness: 0.85, roughness: 0.18 });
    const goldRim = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.2 });
    this.goldCoinMats = [goldRim, goldFace, goldFace];

    const silverFace = new THREE.MeshStandardMaterial({ map: makeCoinTexture(false), metalness: 0.82, roughness: 0.2 });
    const silverRim = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.22 });
    this.silverCoinMats = [silverRim, silverFace, silverFace];

    this.pokeballMat = new THREE.MeshStandardMaterial({ map: makePokeballTexture(), roughness: 0.2, metalness: 0.18 });
    // Reusable scratch objects (zero per-frame GC stutter!)
    this._tmpQuat = new THREE.Quaternion();
    this._tmpEuler = new THREE.Euler(0, 0, 0, "YXZ");
    this._chuteQuat = new CANNON.Quaternion();
    this._chuteQuat.setFromEuler(Math.PI / 2 - CHUTE_TILT, 0, 0);
    this._coinShape = new CANNON.Cylinder(COIN_RADIUS, COIN_RADIUS, COIN_HEIGHT, 8);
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
    this.megaTowers = [];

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

    // Populate lush multi-layer coin bed! (Skip footprints of Mega Coin Towers so towers stand flush on the steel deck!)
    const cols = Math.floor((this.deckW - 0.8) / 0.78);
    const megaDefs = cfg.megaTowers || [];
    for (let layer = 0; layer < cfg.coinLayers; layer++) {
      const rows = layer === 0 ? 4 : 3;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = -((cols - 1) * 0.78) / 2 + c * 0.78 + (r % 2 ? 0.14 : -0.1) + (Math.random() - 0.5) * 0.08;
          const z = -0.35 + r * 0.74 + (layer * 0.12) + (Math.random() - 0.5) * 0.06;
          // Skip coins directly inside center pillar / bumper obstacles / mega tower base
          if (this._isBlockedObstacle(x, z, cfg.structure)) continue;
          let inMegaBase = false;
          for (const mt of megaDefs) {
            if (Math.hypot(x - mt.x, z - mt.z) < (mt.ringR || 0.72) + COIN_RADIUS + 0.14) {
              inMegaBase = true;
              break;
            }
          }
          if (inMegaBase) continue;
          this._spawnCoin(x, 0.06 + layer * 0.11, z, false);
        }
      }
    }

    // Neat, dense FLAT carpet of coins on the Upper Pusher Shelf (top of pusher is y = 0.585)
    const upperCols = Math.max(5, Math.floor((this.deckW - 0.5) / 0.78));
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < upperCols; c++) {
        const x = -((upperCols - 1) * 0.78) / 2 + c * 0.78 + (r % 2 ? 0.08 : -0.08);
        const z = -1.55 + r * 0.76;
        this._spawnCoin(x, 0.63, z, false);
      }
    }

    // Build MASSIVE INTERLOCKING MEGA COIN TOWERS (390-coin skyscraper ring style!)
    for (const mtDef of megaDefs) {
      this._spawnMegaTower(mtDef);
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
    this.fillLight.color.setHex(th.ledA);

    // Fast glossy plastic materials (MeshStandardMaterial -> silky 60 FPS!)
    const bodyMat = new THREE.MeshStandardMaterial({ color: th.body, roughness: 0.28, metalness: 0.14 });
    const trimMat = new THREE.MeshStandardMaterial({ color: th.trim, roughness: 0.22, metalness: 0.18 });
    const hoodMat = new THREE.MeshStandardMaterial({ color: th.hood, roughness: 0.22, metalness: 0.18 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.22, metalness: 0.86 });
    const neonA = new THREE.MeshBasicMaterial({ color: th.ledA });
    const neonB = new THREE.MeshBasicMaterial({ color: th.ledB });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.2 });

    // Snappy arcade gravity (-26) + fast 6-iteration solver (locked 60 FPS even with 120+ coins!)
    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -26.0, 0) });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;
    this.world.solver.iterations = 6;
    this.world.defaultContactMaterial.contactEquationStiffness = 1e7;
    this.world.defaultContactMaterial.contactEquationRelaxation = 4;

    this.matCoin = new CANNON.Material("coin");
    this.matDeck = new CANNON.Material("deck");
    this.matWall = new CANNON.Material("wall");
    this.matPusher = new CANNON.Material("pusher");
    this.matPin = new CANNON.Material("pin");
    this.matTarget = new CANNON.Material("target");

    // Zero vertical bounce on coin-to-coin & coin-to-deck so flat coins shove cleanly horizontally!
    // Realistic metal-on-metal coin friction (0.36) transfers horizontal drag to stacked upper coins!
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matCoin, this.matCoin, { friction: 0.36, restitution: 0.0 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matCoin, this.matDeck, { friction: 0.22, restitution: 0.0 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matCoin, this.matWall, { friction: 0.02, restitution: 0.15 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matCoin, this.matPusher, { friction: 0.65, restitution: 0.0 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matCoin, this.matPin, { friction: 0.0, restitution: 0.35 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matTarget, this.matDeck, { friction: 0.38, restitution: 0.0 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matTarget, this.matWall, { friction: 0.02, restitution: 0.1 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.matTarget, this.matCoin, { friction: 0.55, restitution: 0.0 }));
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

    // Back decorative wall (visual only — never interferes with the 80° inclined Plinko ramp! Back-Stop Wall below seals the pusher.)
    addStaticBox(W + 0.9, 5.4, 0.36, 0, 2.35, DECK_BACK_Z - 0.45, bodyMat, null);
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
    // Horizontal gap (0.96), wall gap (>= 0.92), AND diagonal row-to-row gap (>= 0.93) are ALL strictly > coin diameter (0.70)!
    const pitch = 1.12;
    const row3 = [-pitch, 0, pitch];
    const row4 = [-1.5 * pitch, -0.5 * pitch, 0.5 * pitch, 1.5 * pitch];
    const pinRows = cfg.structure === "dense_plinko"
      ? [
          { s: 2.38, xs: row4 },
          { s: 1.46, xs: row3 },
          { s: 0.54, xs: row4 }
        ]
      : [
          { s: 2.24, xs: row4 },
          { s: 1.32, xs: row3 },
          { s: 0.40, xs: row4 }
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

    // Solid 90°-perpendicular Back-Stop Wall flush with upper pusher top (y = 0.585)
    addStaticBox(W + 0.1, 1.12, 0.22, 0, 1.145, CHUTE_BASE_Z - 0.18, bodyMat, this.matWall);

    // Kinematic Moving Upper Pusher Shelf with narrow bottom clearance (0.025 < 0.085 coin height) -> pushes ALL floor coins forward!
    const pusherDepth = 3.4;
    this.pusherMesh = new THREE.Mesh(new THREE.BoxGeometry(W - 0.08, 0.56, pusherDepth), steelMat);
    this.pusherMesh.castShadow = true;
    this.pusherMesh.receiveShadow = true;
    this.cabinetGroup.add(this.pusherMesh);

    const frontStrip = new THREE.Mesh(new THREE.BoxGeometry(W - 0.08, 0.12, 0.02), hoodMat);
    frontStrip.position.set(0, 0.2, pusherDepth / 2 + 0.005);
    this.pusherMesh.add(frontStrip);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.04, 0.02), neonA);
    glow.position.set(0, 0.26, pusherDepth / 2 + 0.008);
    this.pusherMesh.add(glow);

    this.pusherBody = new CANNON.Body({ type: CANNON.Body.KINEMATIC, mass: 0, material: this.matPusher });
    this.pusherBody.addShape(new CANNON.Box(new CANNON.Vec3((W - 0.08) / 2, 0.28, pusherDepth / 2)));
    this.pusherBody.position.set(0, 0.305, -2.22); // Bottom = 0.025 (narrow gap -> pushes every coin!), Top = 0.585!
    this.world.addBody(this.pusherBody);
  }

  _spawnCoin(x, y, z, isDropped = false, forceGold = false) {
    const isGold = isDropped || forceGold || Math.random() < 0.45;
    const coinMass = isGold ? 6.0 : 3.2;
    const body = new CANNON.Body({
      type: isDropped ? CANNON.Body.KINEMATIC : CANNON.Body.DYNAMIC,
      mass: isDropped ? 0 : coinMass,
      material: this.matCoin,
      linearDamping: 0.12,
      angularDamping: isGold ? 0.85 : 0.72,
      sleepSpeedLimit: 0.24,
      sleepTimeLimit: 0.32
    });
    body.collisionResponse = !isDropped;
    body.addShape(this._coinShape);
    body.position.set(x, y, z);

    if (isDropped) {
      body.quaternion.copy(this._chuteQuat);
      body.addEventListener("collide", e => {
        const impact = Math.abs(e.contact.getImpactVelocityAlongNormal());
        if (impact > 1.6) sound.playClink(Math.min(1, impact / 8));
      });
    } else {
      body.quaternion.setFromEuler(0, Math.random() * Math.PI * 2, 0);
    }

    this.world.addBody(body);
    const mats = isGold ? this.goldCoinMats : this.silverCoinMats;
    const mesh = new THREE.Mesh(this.coinGeo, mats);
    mesh.position.copy(body.position);
    mesh.quaternion.copy(body.quaternion);
    this.dynamicGroup.add(mesh);

    const s0 = isDropped ? (y - CHUTE_BASE_Y) / Math.cos(CHUTE_TILT) : 0;
    const coin = {
      body,
      mesh,
      inChute: isDropped,
      isGold,
      coinMass,
      cx: x,
      cs: s0,
      cvx: (Math.random() - 0.5) * 0.7,
      cvs: -4.2 // Crisp initial drop speed down the 80° ramp!
    };
    this.coins.push(coin);
    return coin;
  }

  _spawnMegaTower(mtDef) {
    const layers = mtDef.layers || 20;
    const ringR = mtDef.ringR || 0.72;
    const mt = {
      x: mtDef.x,
      z: mtDef.z,
      ringR,
      layers,
      leanX: 0,
      leanZ: 0,
      vLeanX: 0,
      vLeanZ: 0,
      collapsed: false,
      releaseLayer: layers - 1,
      coins: []
    };
    for (let layer = 0; layer < layers; layer++) {
      const isGoldBand = (layer === layers - 1) || (layer % 5 === 4);
      const offsetAngle = (layer % 2) * (Math.PI / 6);
      const ly = COIN_HEIGHT * 0.5 + layer * COIN_HEIGHT;
      for (let k = 0; k < 6; k++) {
        const ang = offsetAngle + (k / 6) * Math.PI * 2;
        const lx = Math.cos(ang) * ringR;
        const lz = Math.sin(ang) * ringR;
        const coinMass = isGoldBand ? 6.0 : 3.2;
        const body = new CANNON.Body({
          type: CANNON.Body.KINEMATIC,
          mass: 0,
          material: this.matCoin,
          linearDamping: 0.12,
          angularDamping: isGoldBand ? 0.85 : 0.72,
          sleepSpeedLimit: 0.24,
          sleepTimeLimit: 0.32
        });
        body.collisionResponse = false; // Handled cleanly as a cohesive sliding/leaning cylinder until fracture!
        body.addShape(this._coinShape);
        body.position.set(mt.x + lx, ly, mt.z + lz);
        body.quaternion.setFromEuler(0, ang, 0);
        this.world.addBody(body);

        const mesh = new THREE.Mesh(this.coinGeo, isGoldBand ? this.goldCoinMats : this.silverCoinMats);
        mesh.position.copy(body.position);
        mesh.quaternion.copy(body.quaternion);
        this.dynamicGroup.add(mesh);

        const coin = {
          body,
          mesh,
          inChute: false,
          isGold: isGoldBand,
          coinMass,
          megaTower: mt,
          mtLayer: layer,
          mtLx: lx,
          mtLz: lz,
          mtLy: ly,
          mtAng: ang
        };
        mt.coins.push(coin);
        this.coins.push(coin);
      }
    }
    this.megaTowers.push(mt);
  }

  _updateMegaTowers(dt, deckCoins) {
    if (!this.megaTowers || this.megaTowers.length === 0) return;
    for (const mt of this.megaTowers) {
      if (!mt.collapsed) {
        const outerR = mt.ringR + COIN_RADIUS;
        const hitR = outerR + COIN_RADIUS + 0.01;
        let pushX = 0, pushZ = 0;

        // Surrounding lower-deck coins ramming into the Mega Tower base slide & tilt the whole skyscraper!
        for (const c of deckCoins) {
          const p = c.body.position;
          if (p.y > 0.45 || p.y < -0.05) continue;
          const dx = mt.x - p.x;
          const dz = mt.z - p.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.001 && d < hitR) {
            const ov = hitR - d;
            const nx = dx / d;
            const nz = dz / d;
            // Push coin slightly back while transferring momentum into the heavy Mega Tower base
            p.x -= nx * ov * 0.72;
            p.z -= nz * ov * 0.72;
            pushX += nx * ov;
            pushZ += nz * ov;
          }
        }

        // Slide tower forward/sideways & accumulate wobble lean
        mt.x += pushX * 0.34;
        mt.z += pushZ * 0.34;
        const maxMtX = this.deckW / 2 - outerR - 0.04;
        if (mt.x < -maxMtX) mt.x = -maxMtX;
        if (mt.x > maxMtX) mt.x = maxMtX;

        // Base shove + front-lip overhang torque
        mt.vLeanX += pushX * 2.1;
        mt.vLeanZ += pushZ * 2.1;
        const overhang = (mt.z + outerR) - (DECK_FRONT_Z - 0.12);
        if (overhang > 0) {
          mt.vLeanZ += (1.8 + overhang * 9.0) * dt;
        }

        // Restoring spring for small nudges; runaway gravity lean past ~5.5 deg
        const leanMag = Math.hypot(mt.leanX, mt.leanZ);
        if (leanMag < 0.095) {
          mt.vLeanX -= mt.leanX * 4.2 * dt;
          mt.vLeanZ -= mt.leanZ * 4.2 * dt;
        } else {
          mt.vLeanX += mt.leanX * 3.8 * dt;
          mt.vLeanZ += mt.leanZ * 3.8 * dt;
        }
        const damp = Math.pow(0.88, dt * 60);
        mt.vLeanX *= damp;
        mt.vLeanZ *= damp;
        mt.leanX += mt.vLeanX * dt;
        mt.leanZ += mt.vLeanZ * dt;

        const newLeanMag = Math.hypot(mt.leanX, mt.leanZ);
        const cosLean = Math.cos(Math.min(0.45, newLeanMag));
        const sinLX = Math.sin(mt.leanX);
        const sinLZ = Math.sin(mt.leanZ);
        for (const c of mt.coins) {
          if (c.megaTower !== mt) continue;
          const wx = mt.x + c.mtLx + sinLX * c.mtLy;
          const wz = mt.z + c.mtLz + sinLZ * c.mtLy;
          const wy = c.mtLy * cosLean;
          c.body.position.set(wx, wy, wz);
          c.body.quaternion.setFromEuler(mt.leanZ, c.mtAng, -mt.leanX);
        }

        // Collapse into an EPIC 120-coin avalanche once it leans past ~8.5 deg or overhangs the lip!
        if (newLeanMag > 0.15 || (mt.z + outerR) > DECK_FRONT_Z + 0.12) {
          mt.collapsed = true;
          mt.releaseLayer = mt.layers - 1;
          this._showToast("💥 THÁP XU KHỔNG LỒ ĐỔ SẬP!!");
          sound.playPayout();
        }
      } else if (mt.releaseLayer >= 0) {
        // Cascade top-to-bottom release (3 layers per frame -> smooth 60 FPS waterfall crash!)
        const minRel = Math.max(0, mt.releaseLayer - 2);
        const fallDirX = mt.leanX * 5.2;
        const fallDirZ = Math.max(1.35, mt.leanZ * 6.5);
        for (const c of mt.coins) {
          if (c.megaTower !== mt) continue;
          if (c.mtLayer >= minRel && c.mtLayer <= mt.releaseLayer) {
            c.megaTower = null;
            c.body.type = CANNON.Body.DYNAMIC;
            c.body.mass = c.coinMass;
            c.body.updateMassProperties();
            c.body.collisionResponse = true;
            c.body.wakeUp();
            c.body.velocity.set(
              fallDirX + (Math.random() - 0.5) * 1.4,
              0.25 + Math.random() * 0.6,
              fallDirZ + (Math.random() - 0.5) * 1.1
            );
            c.body.angularVelocity.set(
              (Math.random() - 0.5) * 8,
              (Math.random() - 0.5) * 5,
              (Math.random() - 0.5) * 8
            );
          }
        }
        mt.releaseLayer = minRel - 1;
      }
    }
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
    s.dropCooldown = 0.07;
    s.settleTimer = 0;
    sound.playInsert();

    // Spawn coin visibly right at the top of the 80° chute so you see it drop IMMEDIATELY on tap!
    const sSpawn = 2.38;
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

    // Pure 60 FPS analytical 2D physics on the 80° inclined Plinko ramp (ZERO hidden collider drag/snags!)
    // Releases instantaneously to full 3D cannon-es rigid-body physics at the bottom exit of the chute!
    const chuteQuat = this._chuteQuat;
    const maxX = this.deckW / 2 - COIN_RADIUS - 0.05;
    const gRamp = 26.0 * Math.cos(CHUTE_TILT);

    for (const c of this.coins) {
      if (c.inChute) {
        c.cvs -= gRamp * dt;
        c.cx += c.cvx * dt;
        c.cs += c.cvs * dt;

        // Clean elastic bounce off side walls
        if (c.cx < -maxX) { c.cx = -maxX; c.cvx = Math.abs(c.cvx) * 0.6; }
        if (c.cx > maxX) { c.cx = maxX; c.cvx = -Math.abs(c.cvx) * 0.6; }

        // Exact analytical 2D disk-vs-pin bounce
        for (const pin of this.chutePins) {
          const dx = c.cx - pin.x;
          const ds = c.cs - pin.s;
          const minD = COIN_RADIUS + pin.r;
          const dist = Math.hypot(dx, ds);
          if (dist < minD) {
            const nx = dist < 0.02 || Math.abs(dx) < 0.04 ? (Math.random() < 0.5 ? -0.85 : 0.85) : dx / dist;
            const ns = dist < 0.02 ? 0.52 : ds / dist;
            const len = Math.hypot(nx, ns);
            const unx = nx / len;
            const uns = ns / len;

            c.cx = pin.x + unx * (minD + 0.005);
            c.cs = pin.s + uns * (minD + 0.005);

            const vn = c.cvx * unx + c.cvs * uns;
            if (vn < 0) {
              const bounce = 1.42;
              c.cvx -= bounce * vn * unx;
              c.cvs = Math.min(-1.8, c.cvs - bounce * vn * uns);
              if (Math.abs(dx) < 0.08 && ds > 0) c.cvx += (unx >= 0 ? 1 : -1) * 1.6;
              if (-vn > 0.8) sound.playPinPing();
            }
          }
        }

        // Write exact 80° ramp position to Three.js & Cannon body
        const wy = CHUTE_BASE_Y + c.cs * Math.cos(CHUTE_TILT) + (CHUTE_GAP * 0.5) * Math.sin(CHUTE_TILT);
        const wz = CHUTE_BASE_Z - c.cs * Math.sin(CHUTE_TILT) + (CHUTE_GAP * 0.5) * Math.cos(CHUTE_TILT);
        c.body.position.set(c.cx, wy, wz);
        c.body.quaternion.copy(chuteQuat);

        if (c.cs <= 0) {
          // Exited bottom of 80° chute -> switch to FULL 3D DYNAMIC RIGID BODY onto the moving pusher!
          c.inChute = false;
          c.body.type = CANNON.Body.DYNAMIC;
          c.body.mass = c.coinMass;
          c.body.updateMassProperties();
          c.body.collisionResponse = true;
          c.body.wakeUp();
          c.body.velocity.set(
            c.cvx,
            c.cvs * Math.cos(CHUTE_TILT),
            Math.max(1.0, -c.cvs * Math.sin(CHUTE_TILT))
          );
          c.body.angularVelocity.set(3.4, 0, 0);
        }
      } else if (!c.megaTower) {
        if (c._popTimer > 0) c._popTimer = Math.max(0, c._popTimer - dt);
        if (c._popCooldown > 0) c._popCooldown = Math.max(0, c._popCooldown - dt);
        if (c.body.sleepState === CANNON.Body.SLEEPING && c.body.position.z < targetZ + 1.6) {
          c.body.wakeUp();
        }
        // Physical Bottom-Layer Flat Lock:
        // Coins sitting flat on the lower deck (or upper pusher bed) stay 100% flat (angularFactor = 0,1,0)
        // and push horizontally — unlocking full 3D flip/tilt when:
        //   (a) reaching a tipping edge (front lip, upper shelf drop-off, side gutters), OR
        //   (b) squeezed against a massive >=6x heavier pile/target directly in front, OR
        //   (c) popped/flipped out of a tight multi-coin pinch ("kẹp zíp", c._popTimer > 0)!
        const p = c.body.position;
        const pusherFrontZ = targetZ + 1.7;
        // STRICT Layer-1-only height window (0.072 lower, 0.585..0.66 upper)
        const onLowerFloor = (p.y > 0.0 && p.y < 0.072 && p.z < DECK_FRONT_Z - 0.28 && Math.abs(p.x) < this.deckW / 2 - 0.26);
        const onUpperFloor = (p.y > 0.58 && p.y < 0.66 && p.z < pusherFrontZ - 0.26 && Math.abs(p.x) < this.deckW / 2 - 0.26);

        if ((onLowerFloor || onUpperFloor) && !(c._popTimer > 0)) {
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
            // Zero-allocation quaternion leveling so coins stay flush with zero GC stutter!
            this._tmpQuat.set(c.body.quaternion.x, c.body.quaternion.y, c.body.quaternion.z, c.body.quaternion.w);
            this._tmpEuler.setFromQuaternion(this._tmpQuat, "YXZ");
            this._tmpEuler.x = 0;
            this._tmpEuler.z = 0;
            this._tmpQuat.setFromEuler(this._tmpEuler);
            c.body.quaternion.set(this._tmpQuat.x, this._tmpQuat.y, this._tmpQuat.z, this._tmpQuat.w);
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

    this.world.step(1 / 60, dt, 2);

    // Snapshot post-Cannon positions & reset squeeze/pinch telemetry
    for (const c of this.coins) {
      if (!c.inChute && !c.megaTower) {
        c._preX = c.body.position.x;
        c._preZ = c.body.position.z;
        c._squeeze = 0;
        c._pinchCount = 0;
        c._hitPusher = false;
        c._escX = 0;
        c._escZ = 0;
      }
    }

    // 1. Hard-clamp against Upper Pusher Shelf surface, Back-Stop Wall & Moving Pusher Front Face!
    // NEVER teleport a coin sitting on the upper shelf (z < pusherFrontZ - 0.15) forward to minLowerZ!
    const pusherFrontZ = targetZ + 1.7;
    const minUpperZ = CHUTE_BASE_Z - 0.06 + COIN_RADIUS;
    const minLowerZ = pusherFrontZ + COIN_RADIUS;
    const upperTopY = 0.585 + COIN_HEIGHT * 0.5;
    for (const c of this.coins) {
      if (c.inChute || c.megaTower) continue;
      const p = c.body.position;
      if (c.body.angularFactor.x === 0 && c.body.velocity.y > 0) {
        c.body.velocity.y = 0;
      }
      if (p.z < pusherFrontZ - 0.15) {
        // Coin is OVER the upper pusher shelf -> keep it resting cleanly on top of the shelf & in front of back-stop wall!
        if (p.y < upperTopY) {
          p.y = upperTopY;
          if (c.body.velocity.y < 0) c.body.velocity.y = 0;
        }
        if (p.z < minUpperZ) {
          c._squeeze += (minUpperZ - p.z);
          if (velZ < -0.08) c._hitPusher = true;
          p.z = minUpperZ;
          if (c.body.velocity.z < 0) c.body.velocity.z = 0;
        }
      } else if (p.y > -0.05 && p.y <= 0.56 && p.z < minLowerZ) {
        // Coin is genuinely on the lower deck right in front of the advancing pusher face!
        c._squeeze += (minLowerZ - p.z);
        if (velZ > 0.08) c._hitPusher = true;
        p.z = minLowerZ;
        if (c.body.velocity.z < velZ) c.body.velocity.z = Math.max(0, velZ);
      }
    }

    // 2. Two-pass exact mass-weighted same-layer XZ disk separation -> ZERO coin overlap & crisp chain-reaction pushing!
    const deckCoins = this.coins.filter(c => !c.inChute && !c.megaTower && c.body.position.y > -0.1);
    this._updateMegaTowers(dt, deckCoins);
    const coinDiam = COIN_RADIUS * 2 + 0.005;
    const wallMaxX = this.deckW / 2 - COIN_RADIUS - 0.02;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < deckCoins.length; i++) {
        const ca = deckCoins[i];
        const a = ca.body;
        for (let j = i + 1; j < deckCoins.length; j++) {
          const cb = deckCoins[j];
          const b = cb.body;
          if (Math.abs(a.position.y - b.position.y) > COIN_HEIGHT * 0.65) continue;
          const dx = b.position.x - a.position.x;
          const dz = b.position.z - a.position.z;
          const d2 = dx * dx + dz * dz;
          if (d2 > 0.00001 && d2 < coinDiam * coinDiam) {
            const d = Math.sqrt(d2);
            const overlap = coinDiam - d;
            const invA = a.invMass || 0.2;
            const invB = b.invMass || 0.2;
            const invSum = invA + invB;
            const nx = dx / d;
            const nz = dz / d;
            a.position.x -= nx * overlap * (invA / invSum);
            a.position.z -= nz * overlap * (invA / invSum);
            b.position.x += nx * overlap * (invB / invSum);
            b.position.z += nz * overlap * (invB / invSum);
            if (pass === 0 && overlap > 0.008) {
              ca._pinchCount++;
              cb._pinchCount++;
              ca._squeeze += overlap;
              cb._squeeze += overlap;
              ca._escX -= nx * overlap;
              ca._escZ -= nz * overlap;
              cb._escX += nx * overlap;
              cb._escZ += nz * overlap;
            }
          }
        }
        // Re-enforce upper shelf / pusher front & side walls after separation (never teleport upper-corner coins!)
        if (a.position.z < pusherFrontZ - 0.15) {
          if (a.position.y < upperTopY) a.position.y = upperTopY;
          if (a.position.z < minUpperZ) a.position.z = minUpperZ;
        } else if (a.position.y <= 0.56 && a.position.z < minLowerZ) {
          if (pass === 0 && velZ > 0.08) ca._hitPusher = true;
          a.position.z = minLowerZ;
        }
        if (a.position.z < 1.3) {
          if (a.position.x < -wallMaxX) a.position.x = -wallMaxX;
          if (a.position.x > wallMaxX) a.position.x = wallMaxX;
        }
      }
    }

    // 2b. Multi-Coin Clutch Pinch ("Kẹp Zíp") Pop & 3D Flip:
    // When a coin is tightly squeezed between 3+ coins (or pinched between the advancing pusher & a tight clutch),
    // it snaps upward & shoots out with realistic 3D flip spin instead of staying artificially glued flat!
    for (const c of deckCoins) {
      if ((c._popCooldown || 0) > 0) continue;
      const p = c.body.position;
      if (p.y < -0.02 || p.y > 0.85) continue;
      const goldResist = c.isGold ? 1.22 : 1.0;
      const multiPinch = c._pinchCount >= 3 && c._squeeze > 0.068 * goldResist;
      const pusherPinch = c._hitPusher && c._pinchCount >= 2 && c._squeeze > 0.055 * goldResist;
      if (multiPinch || pusherPinch) {
        c._popTimer = 0.52;
        c._popCooldown = 0.9;
        c.body.angularFactor.set(1, 1, 1);
        c.body.wakeUp();
        p.y += 0.035;
        const popY = Math.min(4.5, 1.85 + c._squeeze * 21.0);
        const escLen = Math.hypot(c._escX, c._escZ) || 1;
        const ex = c._escX / escLen;
        const ez = c._escZ / escLen;
        const snap = Math.min(3.3, 1.05 + c._squeeze * 13.5);
        c.body.velocity.set(
          c.body.velocity.x + ex * snap + (Math.random() - 0.5) * 0.45,
          Math.max(c.body.velocity.y, popY),
          c.body.velocity.z + Math.max(0.65, ez * snap)
        );
        // Realistic 3D flip spin out of the pinch!
        c.body.angularVelocity.set(
          (6.5 + Math.random() * 5.5) * (Math.random() < 0.8 ? 1 : -1),
          (Math.random() - 0.5) * 6.0,
          (Math.random() - 0.5) * 9.0
        );
        sound.playClink(Math.min(0.85, 0.35 + c._squeeze * 3.0));
      }
    }

    // 3. Inter-Layer Static/Kinetic Friction Carry with Inertia:
    // When lower-layer coins are shoved forward, upper-layer coins & targets resting on them
    // are dragged along by friction — lagging realistically behind due to inertia (~58-68% carry per layer)!
    deckCoins.sort((a, b) => a.body.position.y - b.body.position.y);
    for (const c of deckCoins) {
      c._dx = c.body.position.x - c._preX;
      c._dz = c.body.position.z - c._preZ;
    }
    const supportReach = COIN_RADIUS * 1.85;
    for (let i = 0; i < deckCoins.length; i++) {
      const u = deckCoins[i];
      const up = u.body.position;
      if (up.y < 0.075) continue; // Base layer has no coins beneath it
      let wSum = 0, sumDx = 0, sumDz = 0, sumVx = 0, sumVz = 0;
      for (let j = 0; j < i; j++) {
        const l = deckCoins[j];
        const lp = l.body.position;
        const dy = up.y - lp.y;
        if (dy < COIN_HEIGHT * 0.55 || dy > COIN_HEIGHT * 1.55) continue;
        const distXZ = Math.hypot(up.x - lp.x, up.z - lp.z);
        if (distXZ >= supportReach) continue;
        const w = (1 - distXZ / supportReach) * (l.isGold ? 1.15 : 1.0);
        wSum += w;
        sumDx += l._dx * w;
        sumDz += l._dz * w;
        sumVx += l.body.velocity.x * w;
        sumVz += l.body.velocity.z * w;
      }
      if (wSum > 0.01) {
        const avgDx = sumDx / wSum;
        const avgDz = sumDz / wSum;
        const avgVx = sumVx / wSum;
        const avgVz = sumVz / wSum;
        // Heavier gold coins have slightly higher inertia than lighter silver coins
        const carry = u.isGold ? 0.58 : 0.68;
        const moveDx = avgDx * carry;
        const moveDz = avgDz * carry;
        if (Math.abs(moveDx) > 0.00005 || Math.abs(moveDz) > 0.00005) {
          u.body.wakeUp();
          up.x += moveDx;
          up.z += moveDz;
          u._dx += moveDx;
          u._dz += moveDz;
        }
        // Subtle kinetic velocity coupling & inertial tilt torque so upper stacks lean/tip naturally!
        const velGrip = u.isGold ? 0.14 : 0.2;
        u.body.velocity.x += (avgVx - u.body.velocity.x) * velGrip;
        u.body.velocity.z += (avgVz - u.body.velocity.z) * velGrip;
        u.body.angularVelocity.x -= moveDz * 10.0;
        u.body.angularVelocity.z += moveDx * 10.0;
        if (up.z < 1.3) {
          if (up.x < -wallMaxX) up.x = -wallMaxX;
          if (up.x > wallMaxX) up.x = wallMaxX;
        }
      }
    }

    // Carry Target Prizes resting on moving coins (higher inertia -> ~52% carry)
    for (const t of this.targets) {
      if (t.won) continue;
      const tp = t.body.position;
      let wSum = 0, sumDx = 0, sumDz = 0, sumVx = 0, sumVz = 0;
      for (const l of deckCoins) {
        const lp = l.body.position;
        const dy = tp.y - lp.y;
        if (dy < 0.12 || dy > 0.62) continue;
        const distXZ = Math.hypot(tp.x - lp.x, tp.z - lp.z);
        if (distXZ >= 0.78) continue;
        const w = 1 - distXZ / 0.78;
        wSum += w;
        sumDx += l._dx * w;
        sumDz += l._dz * w;
        sumVx += l.body.velocity.x * w;
        sumVz += l.body.velocity.z * w;
      }
      if (wSum > 0.01) {
        const carryT = 0.52;
        const mdx = (sumDx / wSum) * carryT;
        const mdz = (sumDz / wSum) * carryT;
        if (Math.abs(mdx) > 0.00005 || Math.abs(mdz) > 0.00005) {
          t.body.wakeUp();
          tp.x += mdx;
          tp.z += mdz;
        }
        t.body.velocity.x += ((sumVx / wSum) - t.body.velocity.x) * 0.12;
        t.body.velocity.z += ((sumVz / wSum) - t.body.velocity.z) * 0.12;
      }
    }

    // 4. Quick final same-layer separation pass after upper-layer carry -> keeps upper coins crisp with zero overlap!
    for (let i = 0; i < deckCoins.length; i++) {
      const a = deckCoins[i].body;
      if (a.position.y < 0.075) continue;
      for (let j = i + 1; j < deckCoins.length; j++) {
        const b = deckCoins[j].body;
        if (Math.abs(a.position.y - b.position.y) > COIN_HEIGHT * 0.65) continue;
        const dx = b.position.x - a.position.x;
        const dz = b.position.z - a.position.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 0.00001 && d2 < coinDiam * coinDiam) {
          const d = Math.sqrt(d2);
          const overlap = coinDiam - d;
          const invA = a.invMass || 0.2;
          const invB = b.invMass || 0.2;
          const invSum = invA + invB;
          const nx = dx / d;
          const nz = dz / d;
          a.position.x -= nx * overlap * (invA / invSum);
          a.position.z -= nz * overlap * (invA / invSum);
          b.position.x += nx * overlap * (invB / invSum);
          b.position.z += nz * overlap * (invB / invSum);
        }
      }
      if (a.position.z < pusherFrontZ - 0.15) {
        if (a.position.y < upperTopY) a.position.y = upperTopY;
        if (a.position.z < minUpperZ) a.position.z = minUpperZ;
      } else if (a.position.y <= 0.56 && a.position.z < minLowerZ) {
        a.position.z = minLowerZ;
      }
      if (a.position.z < 1.3) {
        if (a.position.x < -wallMaxX) a.position.x = -wallMaxX;
        if (a.position.x > wallMaxX) a.position.x = wallMaxX;
      }
    }

    // Exact non-overlapping elastic disk-vs-disk collision for coins inside the slim 80° chute!
    const chuteCoins = this.coins.filter(c => c.inChute);
    const minDist = COIN_RADIUS * 2 + 0.01;
    for (let i = 0; i < chuteCoins.length; i++) {
      for (let j = i + 1; j < chuteCoins.length; j++) {
        const a = chuteCoins[i];
        const b = chuteCoins[j];
        const dx = b.cx - a.cx;
        const ds = b.cs - a.cs;
        const dist = Math.hypot(dx, ds);
        if (dist > 0.0001 && dist < minDist) {
          const nx = dx / dist;
          const ns = ds / dist;
          const overlap = (minDist - dist) * 0.52;
          a.cx -= nx * overlap;
          a.cs -= ns * overlap;
          b.cx += nx * overlap;
          b.cs += ns * overlap;

          const rvx = b.cvx - a.cvx;
          const rvs = b.cvs - a.cvs;
          const vn = rvx * nx + rvs * ns;
          if (vn < 0) {
            const jImp = -0.72 * vn;
            a.cvx -= nx * jImp;
            a.cvs -= ns * jImp;
            b.cvx += nx * jImp;
            b.cvs += ns * jImp;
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

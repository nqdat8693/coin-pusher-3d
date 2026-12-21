// 10 Distinct Coin Pusher 365 Levels — unique cabinet structures, glossy plastic themes, coin towers & target prizes!

export const COIN_LEVELS = [
  {
    level: 1,
    name: "Classic Neon 365",
    coins: 100,
    pusherSpeed: 1.6,
    pusherAmp: 0.72,
    deckWidth: 5.2,
    theme: { body: 0x111827, trim: 0x0284c7, hood: 0xe11d48, ledA: 0x22d3ee, ledB: 0xf43f5e },
    structure: "classic",
    coinLayers: 2,
    towers: [{ x: -1.3, z: 0.5, count: 5 }],
    targets: [{ kind: "pokeball", x: 0.2, z: 0.45, mass: 2.4 }],
    tip: "🪙 Chọn Slot 1–5 thả xu! Đẩy rơi Poké Ball qua mép phát sáng phía trước để thắng!"
  },
  {
    level: 2,
    name: "Tháp Xu Đôi (Angry Birds)",
    coins: 100,
    pusherSpeed: 1.7,
    pusherAmp: 0.74,
    deckWidth: 5.2,
    theme: { body: 0x14532d, trim: 0x84cc16, hood: 0xf97316, ledA: 0xa3e635, ledB: 0xfacc15 },
    structure: "classic",
    coinLayers: 2,
    towers: [
      { x: -1.35, z: 0.8, count: 7 },
      { x: 1.35, z: 0.8, count: 7 }
    ],
    targets: [{ kind: "goldbar", x: 0, z: 0.35, mass: 3.0 }],
    tip: "🏗️ 2 Tháp Xu cao 7 tầng! Đẩy đổ tháp xu để tạo sóng đẩy Thỏi Vàng xuống máng!"
  },
  {
    level: 3,
    name: "Tháp Xu Khổng Lồ 390",
    coins: 100,
    pusherSpeed: 1.75,
    pusherAmp: 0.76,
    deckWidth: 5.4,
    theme: { body: 0x1e1b4b, trim: 0x8b5cf6, hood: 0xec4899, ledA: 0xe879f9, ledB: 0x38bdf8 },
    structure: "classic",
    coinLayers: 2,
    megaTowers: [{ x: -0.35, z: 1.08, layers: 20, ringR: 0.72 }],
    towers: [{ x: 1.35, z: 0.85, count: 9 }],
    targets: [{ kind: "rubik", x: 1.1, z: 0.28, mass: 2.6 }],
    tip: "🗼 MEGA THÁP XU 20 TẦNG! Đẩy chân tháp trượt ra mép để làm đổ sập cả cơn thác xu!"
  },
  {
    level: 4,
    name: "Phễu Ép Trung Tâm",
    coins: 100,
    pusherSpeed: 1.8,
    pusherAmp: 0.76,
    deckWidth: 5.2,
    theme: { body: 0x172554, trim: 0x38bdf8, hood: 0x0ea5e9, ledA: 0x7dd3fc, ledB: 0xfbbf24 },
    structure: "funnel",
    coinLayers: 2,
    towers: [
      { x: -0.9, z: 0.7, count: 6 },
      { x: 0.9, z: 0.7, count: 6 }
    ],
    targets: [{ kind: "goldbar", x: 0, z: 0.25, mass: 3.4 }],
    tip: "🔻 Hai thanh vát phễu ép toàn bộ xu dồn vào làn giữa để húc Thỏi Vàng nặng!"
  },
  {
    level: 5,
    name: "Tháp Xu Ba & Gacha Đôi",
    coins: 100,
    pusherSpeed: 2.0,
    pusherAmp: 0.78,
    deckWidth: 5.4,
    theme: { body: 0x3b0764, trim: 0xf472b6, hood: 0xf59e0b, ledA: 0xf472b6, ledB: 0x22d3ee },
    structure: "classic",
    coinLayers: 2,
    towers: [
      { x: -1.6, z: 0.75, count: 6 },
      { x: 0, z: 1.0, count: 7 },
      { x: 1.6, z: 0.75, count: 6 }
    ],
    targets: [
      { kind: "pokeball", x: -0.85, z: 0.35, mass: 2.4 },
      { kind: "gacha", x: 0.85, z: 0.35, mass: 2.4 }
    ],
    tip: "🎁 2 Mục tiêu (Poké Ball + Gacha)! Chia xu thả đều 2 bên để đẩy cả hai rơi xuống!"
  },
  {
    level: 6,
    name: "Trụ Chia Đôi Làn Xu",
    coins: 100,
    pusherSpeed: 1.85,
    pusherAmp: 0.76,
    deckWidth: 5.4,
    theme: { body: 0x1c1917, trim: 0xef4444, hood: 0xfacc15, ledA: 0xfef08a, ledB: 0xef4444 },
    structure: "center_pillar",
    coinLayers: 2,
    towers: [
      { x: -1.4, z: 0.9, count: 6 },
      { x: 1.4, z: 0.9, count: 6 }
    ],
    targets: [
      { kind: "rubik", x: -1.25, z: 0.2, mass: 2.6 },
      { kind: "pokeball", x: 1.25, z: 0.2, mass: 2.5 }
    ],
    tip: "🚧 Trụ chặn giữa bàn tách luồng xu ra 2 làn Trái & Phải — dùng Slot 1–2 và 4–5!"
  },
  {
    level: 7,
    name: "Cầu Hẹp Rãnh Sâu",
    coins: 100,
    pusherSpeed: 1.9,
    pusherAmp: 0.78,
    deckWidth: 4.3,
    theme: { body: 0x0f172a, trim: 0x06b6d4, hood: 0x6366f1, ledA: 0x22d3ee, ledB: 0x818cf8 },
    structure: "narrow",
    coinLayers: 2,
    towers: [{ x: 0, z: 0.85, count: 8 }],
    targets: [{ kind: "chest", x: 0, z: 0.15, mass: 3.6 }],
    tip: "🌉 Bàn hẹp dễ rơi xu sang 2 bên! Thả chuẩn vào khe giữa để đẩy Rương Kho Báu!"
  },
  {
    level: 8,
    name: "Thác Xu Khổng Lồ",
    coins: 100,
    pusherSpeed: 1.95,
    pusherAmp: 0.8,
    deckWidth: 5.6,
    theme: { body: 0x064e3b, trim: 0x10b981, hood: 0xfacc15, ledA: 0x34d399, ledB: 0xfde047 },
    structure: "classic",
    coinLayers: 3,
    towers: [
      { x: -1.8, z: 0.95, count: 7 },
      { x: -0.6, z: 1.1, count: 8 },
      { x: 0.6, z: 1.1, count: 8 },
      { x: 1.8, z: 0.95, count: 7 }
    ],
    targets: [
      { kind: "rubik", x: -1.1, z: 0.3, mass: 2.7 },
      { kind: "goldbar", x: 1.1, z: 0.3, mass: 3.0 }
    ],
    tip: "🌊 4 THÁP XU KHỔNG LỒ! Đẩy đổ cả 4 tháp để tạo cơn thác xu cực đã mắt!"
  },
  {
    level: 9,
    name: "Máy Đẩy Xu Pinball",
    coins: 100,
    pusherSpeed: 2.0,
    pusherAmp: 0.78,
    deckWidth: 5.4,
    theme: { body: 0x31102f, trim: 0xd946ef, hood: 0x06b6d4, ledA: 0xf0abfc, ledB: 0x22d3ee },
    structure: "bumpers",
    coinLayers: 2,
    towers: [
      { x: -1.45, z: 0.85, count: 7 },
      { x: 1.45, z: 0.85, count: 7 }
    ],
    targets: [{ kind: "chest", x: 0, z: 0.2, mass: 3.8 }],
    tip: "🔴 3 Ụ Pinball chặn trước mặt — thả xu luồn qua khe để đẩy Rương Kho Báu!"
  },
  {
    level: 10,
    name: "JACKPOT 365 FINALE",
    coins: 100,
    pusherSpeed: 2.1,
    pusherAmp: 0.82,
    deckWidth: 5.6,
    theme: { body: 0x1e1035, trim: 0xfacc15, hood: 0xe11d48, ledA: 0xfde047, ledB: 0xf43f5e },
    structure: "funnel",
    coinLayers: 3,
    towers: [
      { x: -1.8, z: 0.9, count: 8 },
      { x: -0.6, z: 1.15, count: 8 },
      { x: 0.6, z: 1.15, count: 8 },
      { x: 1.8, z: 0.9, count: 8 }
    ],
    targets: [
      { kind: "pokeball", x: -1.25, z: 0.35, mass: 2.5 },
      { kind: "chest", x: 0, z: 0.15, mass: 3.6 },
      { kind: "rubik", x: 1.25, z: 0.35, mass: 2.6 }
    ],
    tip: "👑 MÀN CUỐI JACKPOT: 4 tháp xu cao 8 tầng + 3 kho báu! Chinh phục toàn bộ để vô địch!"
  }
];

/* Terminal games that take over the window like Snake: Dash, Typefall (type the falling words) and Minesweeper. */
(() => {
  const Site = window.Site, T = Site.terminal, cv = document.getElementById("arena");
  if (!T || !cv) return;
  const { root, body, input, print } = T;
  const g = cv.getContext("2d");
  const hint = root.querySelector(".term-bar em"), hintText = hint ? hint.textContent : "";
  const MONO = "'JetBrains Mono', monospace";
  const rand = (n) => Math.floor(Math.random() * n);
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pad2 = (n) => String(n).padStart(2, "0");
  const clock = (s) => `${pad2(Math.floor(s / 60))}:${pad2(Math.floor(s % 60))}`;
  const C = { bg: "#06130b", ink: "#e4efe6", dim: "#8fa595", green: "#3ddc84", lime: "#b5e655", gold: "#e8c97a", red: "#ff6b6b" };

  let W = 0, H = 0, game = null, raf = 0;
  const fit = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = body.clientWidth; H = body.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + "px"; cv.style.height = H + "px";
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  const text = (s, x, y, size = 12, color = C.ink, align = "left", weight = 600) => {
    g.font = `${weight} ${size}px ${MONO}`; g.textAlign = align; g.fillStyle = color; g.fillText(s, x, y, Math.max(40, W - 14)); // squeeze long lines on a phone
  };
  const veil = (title, sub, sub2) => {
    g.fillStyle = "rgba(3,10,6,.74)"; g.fillRect(0, 0, W, H);
    text(title, W / 2, H / 2 - 8, 18, C.ink, "center", 700);
    text(sub, W / 2, H / 2 + 16, 12, C.dim, "center", 500);
    if (sub2) text(sub2, W / 2, H / 2 + 34, 12, C.dim, "center", 500);
  };

  /* A hidden input so touch screens can raise their keyboard for Typefall. */
  const kb = document.createElement("input");
  kb.setAttribute("autocomplete", "off"); kb.setAttribute("autocapitalize", "off"); kb.setAttribute("autocorrect", "off");
  kb.setAttribute("aria-hidden", "true"); kb.tabIndex = -1; kb.spellcheck = false;
  kb.style.cssText = "position:fixed;left:-200px;top:0;width:1px;height:1px;opacity:0;border:0;padding:0";
  root.appendChild(kb);
  kb.addEventListener("input", () => { const v = kb.value; kb.value = ""; if (game) [...v].forEach((ch) => game.key({ key: ch, preventDefault() {} })); });

  function onKey(e) {
    if (!game || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if ((/^(input|textarea|select)$/i.test(t.tagName) || t.isContentEditable) && t !== kb) return; // never steal typing
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    if (game.key(e)) e.preventDefault();
  }
  const frame = (t) => { raf = requestAnimationFrame(frame); if (game && game.frame) game.frame(t); };

  function open(next) {
    if (T.busy) { print('<span class="o">Finish (or Esc out of) the current game first.</span>'); return false; }
    root.classList.add("playing"); Site.arcade?.enter();
    cv.hidden = false; input.blur(); fit();
    if (hint) hint.textContent = "Esc to exit";
    game = next; addEventListener("keydown", onKey, true);
    cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
    game.start(); Site.sfx?.preload(); Site.sfx?.play("start"); return true;
  }
  function close() {
    if (!game) return;
    const msg = game.stop ? game.stop() : "";
    game = null; cancelAnimationFrame(raf); kb.blur();
    cv.hidden = true; root.classList.remove("playing"); Site.arcade?.exit();
    if (hint) hint.textContent = hintText;
    removeEventListener("keydown", onKey, true);
    if (msg) print(`<span class="o">${msg}</span>`);
    input.focus({ preventScroll: true });
  }

  const point = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * (W / r.width), (e.clientY - r.top) * (H / r.height)]; };
  let down = null, hold = 0;
  cv.addEventListener("pointerdown", (e) => {
    if (!game || e.button !== 0) return;
    const [x, y] = point(e);
    if (game.wantsKeyboard && window.matchMedia("(pointer: coarse)").matches) kb.focus({ preventScroll: true });
    if (game.context) { // a tap reveals on release; holding (touch) flags instead
      down = { x, y }; clearTimeout(hold);
      hold = setTimeout(() => { if (down) { game.context(x, y); down = null; } }, 450);
      return;
    }
    if (game.click) game.click(x, y);
  });
  cv.addEventListener("pointerup", () => { clearTimeout(hold); if (game && game.context && down) { const d = down; down = null; game.click(d.x, d.y); } });
  cv.addEventListener("pointercancel", () => { clearTimeout(hold); down = null; });
  cv.addEventListener("contextmenu", (e) => { if (game && game.context) { e.preventDefault(); clearTimeout(hold); down = null; game.context(...point(e)); } });
  // Scrolled away: pause and give the keyboard back so typing works everywhere else.
  new IntersectionObserver(([e]) => {
    if (!game) return;
    if (e.isIntersecting) addEventListener("keydown", onKey, true);
    else { game.pause && game.pause(); removeEventListener("keydown", onKey, true); }
  }).observe(cv);
  addEventListener("keyup", () => game?.release?.());
  ["pointerup", "pointercancel", "pointerleave"].forEach((n) => cv.addEventListener(n, () => game?.release?.()));
  addEventListener("resize", () => { if (game) { fit(); game.resize && game.resize(); } });

  /* DASH icons: a cube wearing the chosen expression, coloured to match the mood. Coordinates run from -0.5 to 0.5. */
  // id, name, then the cube's top and bottom colour
  const FACES = [
    ["blush", "Blush", "#ffffff", "#e7ecee"],   // white
    ["smile", "Smile", "#ffe978", "#ffc928"],   // sunny yellow
    ["grin", "Grin", "#ffbd66", "#ff8a1f"],     // excited orange
    ["wink", "Wink", "#8ff5e4", "#2ccfc0"],     // playful turquoise
    ["cool", "Cool", "#8fd0ff", "#3b8df0"],     // cool blue
    ["wow", "Wow", "#d9b8ff", "#a06cf0"],       // surprised purple
    ["love", "Love", "#ffc6dc", "#ff80ad"],     // pink
    ["fierce", "Fierce", "#ff7a66", "#d92b22"]  // angry red
  ];
  const faceInfo = (id) => FACES.find((f) => f[0] === id) || FACES[0];
  const INK = "#14231d";
  const paintFace = (c, face) => {
    const line = (pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
    const dot = (x, y, r, fill = INK) => { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill(); };
    const arc = (x, y, r, from, to) => { c.beginPath(); c.arc(x, y, r, from * Math.PI, to * Math.PI); c.stroke(); };
    const eyes = () => { dot(-0.17, -0.09, 0.072); dot(0.17, -0.09, 0.072); };
    const smile = () => arc(0, 0.06, 0.15, 0.15, 0.85);
    const cheeks = (alpha) => {
      c.globalAlpha = alpha; c.fillStyle = "#ff7fa0";
      for (const x of [-0.27, 0.27]) { c.beginPath(); c.ellipse(x, 0.09, 0.12, 0.075, 0, 0, 6.283); c.fill(); }
      c.globalAlpha = 1;
    };
    const body = c.createLinearGradient(0, -0.5, 0, 0.5);
    body.addColorStop(0, faceInfo(face)[2]); body.addColorStop(1, faceInfo(face)[3]);
    c.fillStyle = body; c.fillRect(-0.5, -0.5, 1, 1);
    c.lineWidth = 0.075; c.strokeStyle = INK; c.strokeRect(-0.4625, -0.4625, 0.925, 0.925);
    c.lineCap = "round"; c.lineJoin = "round";
    if (face === "blush") { cheeks(0.85); arc(-0.18, -0.05, 0.095, 1.12, 1.88); arc(0.18, -0.05, 0.095, 1.12, 1.88); smile(); }
    else if (face === "smile") { cheeks(0.35); eyes(); smile(); }
    else if (face === "grin") { eyes(); c.fillStyle = INK; c.beginPath(); c.arc(0, 0.08, 0.2, 0, Math.PI); c.closePath(); c.fill(); c.fillStyle = "#ff7fa0"; c.beginPath(); c.arc(0, 0.2, 0.09, 0, 6.283); c.fill(); }
    else if (face === "wink") { cheeks(0.45); dot(-0.17, -0.09, 0.072); line([[0.09, -0.12], [0.24, -0.08], [0.09, -0.04]]); smile(); }
    else if (face === "cool") { c.fillStyle = INK; c.fillRect(-0.38, -0.19, 0.76, 0.05); c.fillRect(-0.33, -0.18, 0.26, 0.17); c.fillRect(0.07, -0.18, 0.26, 0.17); arc(0.02, 0.07, 0.15, 0.12, 0.62); }
    else if (face === "wow") { cheeks(0.4); dot(-0.18, -0.12, 0.085); dot(0.18, -0.12, 0.085); dot(-0.155, -0.145, 0.028, "#fff"); dot(0.205, -0.145, 0.028, "#fff"); dot(0, 0.19, 0.095); }
    else if (face === "love") {
      cheeks(0.5); smile(); c.fillStyle = "#e8315f";
      for (const x of [-0.18, 0.18]) { c.beginPath(); c.moveTo(x, 0.03); c.bezierCurveTo(x - 0.2, -0.11, x - 0.07, -0.24, x, -0.13); c.bezierCurveTo(x + 0.07, -0.24, x + 0.2, -0.11, x, 0.03); c.fill(); }
    } else { eyes(); line([[-0.3, -0.27], [-0.08, -0.18]]); line([[0.3, -0.27], [0.08, -0.18]]); arc(0, 0.3, 0.17, 1.2, 1.8); }
  };

  /* DASH: a one-button runner in five levels. Spikes and blocks, then ship flight, jump pads, orbs and gravity. */
  const Dash = (first = 0) => {
    const L = window.DashLevel;
    const TURN = Math.PI / (2 * L.JUMP / L.GRAVITY);   // half a turn over one flat jump
    const QUARTER = Math.PI / 2;
    const PULL_TIME = 2;
    let lv = 0, level, bests = Site.store.get("dashBests", []);
    if (!Array.isArray(bests)) bests = [];

    let pull, s, prev, state, held, buffer, acc, last, attempts, jumps, time, deadFor, wonFor, cleared, spin, trail, shards, hits = [];
    let face = Site.store.get("dashFace", "blush");
    if (!FACES.some(([id]) => id === face)) face = "blush";

    const reset = () => {
      s = L.start(); prev = { x: 0, y: 0, spin: 0 }; state = "ready"; held = false; buffer = 0; acc = 0; last = 0;
      deadFor = 0; wonFor = 0; cleared = 0; spin = 0; trail = []; shards = [];
    };
    const newRun = () => { attempts = 1; jumps = 0; time = 0; reset(); };  // attempts, jumps and time add up until the level is beaten
    const load = (n) => { lv = Math.max(0, Math.min(L.levels.length - 1, n)); level = L.levels[lv]; newRun(); };
    const best = () => bests[lv] || 0;
    const keep = (value) => { if (value > best()) { bests[lv] = value; for (let i = 0; i < lv; i++) bests[i] = bests[i] || 0; Site.store.set("dashBests", bests); } };
    const percent = () => Math.min(100, Math.floor((s.x / level.END) * 100));
    const record = () => keep(percent());
    const picking = () => state === "ready" || (state === "won" && wonFor > 0.7);
    const choose = (id) => { face = id; Site.store.set("dashFace", id); };
    const cycle = (dir) => { const i = FACES.findIndex(([id]) => id === face); choose(FACES[(i + dir + FACES.length) % FACES.length][0]); };
    const press = () => {
      if (state === "won") { if (wonFor > 0.7) load(lv < L.levels.length - 1 ? lv + 1 : lv); return; }   // so a late jump can't skip the results
      if (state === "paused") { state = "run"; last = 0; return; }
      if (state === "ready") { state = "run"; last = 0; return; }    // the first press only starts the run
      held = true; buffer = 0.1;                                     // a press just before landing still counts
      s.was = false;                                                 // each press is a new one (orbs need that)
    };
    const die = () => {
      record(); state = "dead"; deadFor = 0; Site.sfx?.play("die");
      for (let i = 0; i < 22; i++) { const a = Math.random() * 6.283, v = 3 + Math.random() * 10; shards.push({ x: s.x + 0.5, y: s.y + 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35 + Math.random() * 0.25 }); }
    };

    // The end wall is a magnet: the cube sails up, hangs for a moment, then is drawn into the wall, spinning faster and shrinking.
    const magnet = () => {
      const top = Math.max(2.5, Math.min(6, (Math.round(H * 0.76) - H * 0.4) / tile()));   // aim a little above the middle
      pull = { t: 0, x: s.x, y: s.y, ty: top };
      state = "finishing"; held = false; buffer = 0; s.ship = false; s.g = 1;
    };
    const pulling = (dt) => {
      pull.t = Math.min(1, pull.t + dt / PULL_TIME);
      const e = pull.t, i = 1 - e;
      // one smooth curve: leaves at about running speed, slows in the air, and speeds up again into the wall
      const curve = (a, b, c, d) => i * i * i * a + 3 * i * i * e * b + 3 * i * e * e * c + e * e * e * d;
      s.x = curve(pull.x, pull.x + 7, level.END - 6, level.END);
      s.y = curve(pull.y, pull.y + 5, pull.ty + 1.5, pull.ty);
      spin += TURN * (1 + 2.5 * pull.t) * dt;
      if (pull.t < 1) trail.push({ x: s.x + 0.5, y: s.y + 0.5, a: 1 });
      else finish();
    };
    const finish = () => {
      s.x = level.END; state = "won"; wonFor = 0; keep(100); Site.sfx?.play("win");
      for (let i = 0; i < 36; i++) { const a = Math.PI * (0.55 + Math.random() * 0.9), v = 4 + Math.random() * 14; shards.push({ x: level.END, y: s.y + 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.4 + Math.random() * 0.5 }); }
      const r = cv.getBoundingClientRect(); Site.confetti && Site.confetti(r.left + r.width / 2, r.top + r.height / 2, 60);
    };
    const tick = () => {
      prev.x = s.x; prev.y = s.y; prev.spin = spin;
      // the ship must stop climbing the moment you let go, so it only borrows enough of the buffer to feel a quick tap
      const result = L.step(level, s, held || buffer > (s.ship ? 0.08 : 0));
      buffer = Math.max(0, buffer - L.STEP); time += L.STEP;
      if (s.jumped) { jumps++; buffer = 0; }
      if (s.ship) { const d = -Math.atan2(s.vy, L.SPEED) - spin; spin += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, L.STEP * 20); }   // the ship noses up and down, turning the short way
      else if (s.ground) spin += (Math.round(spin / QUARTER) * QUARTER - spin) * Math.min(1, L.STEP * 36); // settle flat, without a snap
      else spin += TURN * L.STEP * s.g;
      if (result === "dead") return die();
      while (cleared < level.ends.length && level.ends[cleared] < s.x) { cleared++; if (cleared === 5) Site.achv.unlock("dash"); } // five earns the achievement
      if (s.x >= level.END - 12) magnet();   // the end wall takes hold (levels are clear there)
    };

    // Each icon is painted once per size and then stamped, which keeps frames cheap.
    const icons = {};
    const icon = (id, size) => {
      const dpr = Math.min(2, window.devicePixelRatio || 1), px = Math.max(1, Math.round(size * dpr)), key = id + px;
      if (!icons[key]) {
        const c = document.createElement("canvas"); c.width = c.height = px;
        const x = c.getContext("2d"); x.translate(px / 2, px / 2); x.scale(px, px); paintFace(x, id);
        icons[key] = c;
      }
      return icons[key];
    };
    let sky = null, skyH = 0;
    const tile = () => Math.max(18, Math.min(34, H / 13, W / 20));

    // The end wall runs from the ground to the top of the screen, with sparks being drawn into it.
    const wall = (x, floor, u) => {
      if (x > W + u * 5) return;
      const now = performance.now() / 1000, glow = g.createLinearGradient(x - u * 4, 0, x, 0);
      glow.addColorStop(0, "rgba(232,201,122,0)"); glow.addColorStop(1, "rgba(255,240,190,.45)");
      g.fillStyle = glow; g.fillRect(x - u * 4, 0, u * 4, floor);
      const brick = u * 0.5;
      for (let n = 0; n * brick < floor; n++) { g.fillStyle = n % 2 ? "#e8c97a" : "#fff6d5"; g.fillRect(x, floor - (n + 1) * brick, u * 0.35, brick); }
      const beyond = g.createLinearGradient(x, 0, x + u * 5, 0);
      beyond.addColorStop(0, "rgba(255,246,213,.55)"); beyond.addColorStop(1, "rgba(255,246,213,.08)");
      g.fillStyle = beyond; g.fillRect(x + u * 0.35, 0, Math.max(0, W - x - u * 0.35), floor);
      g.fillStyle = "#fff6d5";
      for (let n = 0; n < 18; n++) {
        const t = (now * (0.7 + (n % 4) * 0.15) + n * 0.37) % 1, len = u * (0.2 + t * 0.7);
        g.globalAlpha = t * 0.8; g.fillRect(x - u * 4.5 * (1 - t) * (1 - t) - len, ((n * 0.618) % 1) * (floor - 4), len, 2);
      }
      g.globalAlpha = 1;
    };

    const picker = (y) => {
      const size = Math.max(18, Math.min(30, (W - 20) / FACES.length - 7)), gap = size + 7;
      text(`ICON: ${faceInfo(face)[1].toUpperCase()}   click one, or ← →`, W / 2, y - size / 2 - 9, 11, C.dim, "center", 500);
      FACES.forEach(([id], i) => {
        const x = W / 2 + (i - (FACES.length - 1) / 2) * gap;
        g.drawImage(icon(id, size), x - size / 2, y - size / 2, size, size);
        if (id === face) { g.strokeStyle = C.gold; g.lineWidth = 2; g.strokeRect(x - size / 2 - 3, y - size / 2 - 3, size + 6, size + 6); }
        hits.push({ pick: () => choose(id), x: x - gap / 2, y: y - size / 2 - 5, w: gap, h: size + 10 });
      });
    };
    // one button per level, showing its best distance
    const levelRow = (y) => {
      const n = L.levels.length, w = Math.min(64, (W - 16) / n - 6), h = 30, gap = w + 6;
      L.levels.forEach((_, i) => {
        const x = W / 2 + (i - (n - 1) / 2) * gap - w / 2, on = i === lv;
        g.fillStyle = on ? "rgba(232,201,122,.22)" : "rgba(255,255,255,.06)"; g.fillRect(x, y - h / 2, w, h);
        g.strokeStyle = on ? C.gold : "rgba(255,255,255,.25)"; g.lineWidth = on ? 2 : 1; g.strokeRect(x, y - h / 2, w, h);
        text(String(i + 1), x + w / 2, y - 1, 13, on ? C.gold : C.ink, "center", 700);
        text(`${bests[i] || 0}%`, x + w / 2, y + 11, 9, bests[i] === 100 ? C.green : C.dim, "center", 500);
        hits.push({ pick: () => load(i), x: x - 3, y: y - h / 2 - 3, w: gap, h: h + 6 });
      });
    };
    const overlay = () => {
      const mid = H / 2;
      g.fillStyle = "rgba(3,10,6,.78)"; g.fillRect(0, 0, W, H);
      if (state === "ready") {
        text(`LEVEL ${lv + 1}: ${level.name.toUpperCase()}`, W / 2, mid - 92, 20, C.gold, "center", 700);
        text(level.hint, W / 2, mid - 68, 12, C.ink, "center", 500);
        levelRow(mid - 34);
        text("click a level, or keys 1-5", W / 2, mid - 6, 10, C.dim, "center", 500);
        picker(mid + 42);
        text("Space, Up or tap to start and jump · hold to repeat · Esc exits", W / 2, mid + 88, 11, C.dim, "center", 500);
        return;
      }
      const final = lv === L.levels.length - 1;
      text("LEVEL COMPLETE!", W / 2, mid - 108, 24, C.gold, "center", 700);
      text(level.name, W / 2, mid - 88, 12, C.dim, "center", 500);
      [`Attempts: ${attempts}`, `Jumps: ${jumps}`, `Time: ${clock(time)}`].forEach((line, i) => text(line, W / 2, mid - 66 + i * 19, 14, C.ink, "center", 700));
      if (wonFor <= 0.7) return;
      levelRow(mid + 12);
      picker(mid + 68);
      text(final ? "That was the last level! Press to play it again · Esc exits" : "Press for the next level · Esc exits", W / 2, mid + 112, 11, C.dim, "center", 500);
    };

    // Pads, orbs and portals
    const gadget = (o, px, py, u) => {
      const x = px(o.x), now = performance.now() / 1000;
      if (o.t === "pad") {
        const y = py(o.y), dir = o.down ? 1 : -1;
        g.fillStyle = "#ffe14d"; g.beginPath(); g.ellipse(x + u / 2, y, u * 0.46, u * 0.24, 0, o.down ? 0 : Math.PI, o.down ? Math.PI : 6.283); g.fill();
        g.globalAlpha = 0.5; g.fillRect(x + u * 0.2, y + dir * u * (0.4 + (now * 2 % 1) * 0.5), u * 0.6, 2); g.globalAlpha = 1;
      } else if (o.t === "orb") {
        const cx = x + u / 2, cy = py(o.y + 0.5), r = u * (0.34 + Math.sin(now * 8) * 0.03);
        g.strokeStyle = "#fff6c2"; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, r + u * 0.16, 0, 6.283); g.stroke();
        g.fillStyle = "#ffd21f"; g.beginPath(); g.arc(cx, cy, r, 0, 6.283); g.fill();
      } else {
        const color = { ship: "#ff7ad1", cube: "#6ee7b7", flip: "#ffd21f", normal: "#5cc8ff" }[o.to];
        const cx = x + u / 2, cy = py(L.CEIL / 2);
        g.strokeStyle = color; g.lineWidth = Math.max(3, u * 0.18);
        g.beginPath(); g.ellipse(cx, cy, u * 0.55, u * 3, 0, 0, 6.283); g.stroke();
        g.globalAlpha = 0.25; g.fillStyle = color; g.fill(); g.globalAlpha = 1;
        text({ ship: "SHIP", cube: "CUBE", flip: "FLIP", normal: "FLIP BACK" }[o.to], cx, cy - u * 3.4, 11, color, "center", 700);
      }
    };
    // In ship parts the cube sits in a little hull.
    const vehicle = (u, size) => {
      g.fillStyle = "#e8c97a"; g.strokeStyle = "#14231d"; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(-u * 0.72, u * 0.04); g.lineTo(u * 0.8, u * 0.04); g.lineTo(u * 0.4, u * 0.46); g.lineTo(-u * 0.5, u * 0.46); g.closePath(); g.fill(); g.stroke();
      g.drawImage(icon(face, u), -size * 0.3, -size * 0.56, size * 0.62, size * 0.62);
    };

    function draw() {
      // Draw between the last two physics steps, so motion stays even at any screen refresh rate.
      const k = state === "run" ? acc / L.STEP : 1;
      const vx = prev.x + (s.x - prev.x) * k, vy = prev.y + (s.y - prev.y) * k, va = prev.spin + (spin - prev.spin) * k;
      const u = tile(), floor = Math.round(H * 0.76);
      const follow = vx - (W * 0.26) / u, stop = level.END - (W * 0.82) / u, ease = 3, into = follow - (stop - ease);
      const camera = into <= 0 ? follow : into < 2 * ease ? follow - (into * into) / (4 * ease) : stop;
      const px = (x) => (x - camera) * u, py = (y) => floor - y * u;
      if (!sky || skyH !== H) { sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#04140e"); sky.addColorStop(1, "#0b3526"); skyH = H; }
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      // backdrop squares at a quarter of the speed
      g.strokeStyle = "rgba(61,220,132,.10)"; g.lineWidth = 2;
      const far = u * 6, scroll = camera * u * 0.25;
      for (let i = Math.floor(scroll / far) - 1; i * far - scroll < W; i++) g.strokeRect(i * far - scroll, floor - u * (i & 1 ? 9 : 7), u * 3.4, u * 3.4);
      // ground
      g.fillStyle = "#062017"; g.fillRect(0, floor, W, H - floor);
      g.fillStyle = "#e8c97a"; g.fillRect(0, floor, W, 2);
      g.strokeStyle = "rgba(232,201,122,.18)"; g.lineWidth = 1;
      g.beginPath();
      for (let i = Math.floor(camera / 3) * 3; px(i) - u * 2 < W; i += 3) { g.moveTo(px(i), floor + 4); g.lineTo(px(i) - u * 2, H); }
      g.stroke();
      // attempt counter written into the level, so it scrolls away with the start
      if (state === "run" || state === "dead" || state === "finishing") text(`Attempt ${attempts}`, px(7), floor - u * 5, Math.round(u * 0.8), C.ink, "center", 700);
      // where there is a ceiling (ship and flipped parts)
      for (const [from, to] of level.zones) {
        const a = Math.max(0, px(from)), b = Math.min(W, px(to)), y = py(L.CEIL);
        if (b <= a) continue;
        g.fillStyle = "#062017"; g.fillRect(a, 0, b - a, y);
        g.fillStyle = "#e8c97a"; g.fillRect(a, y - 2, b - a, 2);
      }
      for (const o of level.objects) {
        const x = px(o.x);
        if (x > W + u * 2 || x + o.w * u < -u * 2) continue;
        if (o.t === "block") {
          const y = py(o.y + o.h);
          g.fillStyle = "#0f5a40"; g.fillRect(x, y, o.w * u, o.h * u);
          g.strokeStyle = "#6ee7b7"; g.lineWidth = 1.5; g.strokeRect(x + 0.75, y + 0.75, o.w * u - 1.5, o.h * u - 1.5);
          g.fillStyle = "#e8c97a"; g.fillRect(x, y, o.w * u, 2);
        } else if (o.t === "spike") {
          g.fillStyle = "#ff5c7f"; g.strokeStyle = "#ffe1e8"; g.lineWidth = 1.2;
          g.beginPath(); g.moveTo(x + u * 0.06, py(o.y)); g.lineTo(x + u * 0.5, py(o.y + (o.down ? -0.9 : 0.9))); g.lineTo(x + u * 0.94, py(o.y)); g.closePath(); g.fill(); g.stroke();
        } else gadget(o, px, py, u);
      }
      wall(px(level.END), floor, u);
      // the cube and its trail
      g.fillStyle = face === "blush" ? "#ffd3df" : faceInfo(face)[3];
      for (const t of trail) { g.globalAlpha = t.a * 0.4; const d = u * 0.3 * t.a; g.fillRect(px(t.x) - d / 2, py(t.y) - d / 2, d, d); }
      g.globalAlpha = 1;
      if (state !== "dead" && state !== "won") {   // once won, the wall has swallowed it
        const size = state === "finishing" ? u * (1 - 0.7 * Math.max(0, (pull.t - 0.75) / 0.25)) : u;
        g.save(); g.translate(px(vx + 0.5), py(vy + 0.5)); g.scale(1, s.g); g.rotate(va * s.g);   // upside down when gravity is
        if (s.ship) vehicle(u, size); else g.drawImage(icon(face, u), -size / 2, -size / 2, size, size);
        g.restore();
      }
      for (const p of shards) { g.globalAlpha = Math.max(0, Math.min(1, p.life * 3)); g.fillStyle = faceInfo(face)[3]; g.fillRect(px(p.x), py(p.y), u * 0.18, u * 0.18); }
      g.globalAlpha = 1;
      // progress bar
      const bw = Math.min(420, W * 0.6), bx = (W - bw) / 2;
      g.fillStyle = "rgba(255,255,255,.14)"; g.fillRect(bx, 12, bw, 6);
      g.fillStyle = "#e8c97a"; g.fillRect(bx, 12, (bw * Math.min(100, (vx / level.END) * 100)) / 100, 6);
      text(`${percent()}%`, W / 2, 36, 12, C.ink, "center", 700);
      text(`LEVEL ${lv + 1}`, 10, 18, 11, C.dim, "left", 700);
      hits = [];
      if (state === "paused") veil("Paused", "Press to carry on");
      else if (state === "ready" || state === "won") overlay();
      if (state === "won" && wonFor < 0.35) { g.globalAlpha = 1 - wonFor / 0.35; g.fillStyle = "#fffaf0"; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }   // the flash on impact
      Site.arcade?.hud({ title: "DASH", max: 1, hearts: state === "dead" ? 0 : 1, stats: [["LEVEL", lv + 1], ["DISTANCE", percent() + "%"], ["BEST", Math.max(best(), percent()) + "%"]] });
    }

    const JUMPS = [" ", "ArrowUp", "w", "W", "Enter"];
    return {
      name: "dash",
      start() { load(first); },
      key(e) {
        if (/^[1-9]$/.test(e.key) && picking()) { if (+e.key <= L.levels.length) load(+e.key - 1); return true; }
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") { if (picking()) cycle(e.key === "ArrowLeft" ? -1 : 1); return true; }
        if (!JUMPS.includes(e.key)) return false;
        if (!e.repeat) press();
        return true;
      },
      release() { held = false; },
      click(x, y) {
        const hit = picking() && hits.find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
        if (hit) hit.pick(); else press();
      },
      frame(t) {
        const dt = last ? Math.max(0, Math.min(0.1, (t - last) / 1000)) : 0; last = t;
        if (state === "run") {
          acc += dt;
          while (acc >= L.STEP && state === "run") { tick(); acc -= L.STEP; }
          if (state === "run") trail.push({ x: s.x + 0.1, y: s.y + 0.25, a: 1 });
        } else if (state === "finishing") pulling(dt);
        else if (state === "dead") {
          deadFor += dt;
          if (deadFor > 0.6) { reset(); attempts++; state = "run"; last = t; }
        } else if (state === "won") wonFor += dt;
        for (const p of trail) p.a -= dt * 5;
        trail = trail.filter((p) => p.a > 0);
        for (const p of shards) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 24 * dt; p.life -= dt; }
        shards = shards.filter((p) => p.life > 0);
        draw();
      },
      pause() { held = false; if (state === "run") state = "paused"; },
      resize() { if (state === "run") state = "paused"; },
      stop() { record(); return `Dash over. Level ${lv + 1} best ${best()}% after ${attempts} attempt${attempts === 1 ? "" : "s"}.`; }
    };
  };

  /* TYPEFALL: words fall, type them before they land */
  const extras = (
    "commit merge branch rebase clone fetch push pull diff stash tag release debug build compile deploy refactor linter syntax script module package " +
    "import export function method class object array string integer boolean float null void const static public private return loop recursion closure " +
    "callback promise async await thread mutex lambda generic interface abstract inherit pointer reference scope yield iterator exception variable " +
    "operator constant parameter argument compiler runtime bytecode framework library query schema table column index cursor trigger view join select " +
    "insert update delete rollback database replica shard backup migration record primary foreign sorting hashing tuple vector graph tree node queue stack " +
    "heap buffer cache binary bytes server client router socket proxy gateway firewall packet protocol domain request response header payload session " +
    "cookie token webhook endpoint frontend backend browser render hosting latency bandwidth network subnet ethernet wireless https oauth json yaml html " +
    "markup cipher encrypt decrypt hash salt malware phishing exploit patch sandbox audit breach firmware kernel daemon password keychain signature " +
    "checksum spoofing botnet ransomware trojan docker container cluster pipeline artifact monitor logging metrics alert uptime rollout scaling serverless " +
    "terminal console shell command process memory storage volume instance region cloud devops agile sprint backlog ticket review model prompt dataset " +
    "training inference embedding neural layer agent retrieval context pixel regex"
  ).split(" ");
  const bank = [...new Set([...T.skills.map((s) => s.toLowerCase()).filter((s) => /^[a-z]{3,10}$/.test(s)), ...extras])];

  const Typefall = () => {
    let words, target, particles, pellets, stars, score, lives, level, kills, combo, hits, misses, state, best = Site.store.get("typefall", 0);
    let spawnIn, last = 0, flash = 0, banner = "", bannerT = 0;
    const FONT = 21;

    const reset = () => {
      words = []; target = null; particles = []; pellets = []; score = 0; lives = 5; level = 1; kills = 0; combo = 0; hits = 0; misses = 0;
      spawnIn = 0.4; state = "ready"; flash = 0; last = 0;
      stars = Array.from({ length: 46 }, () => ({ x: Math.random() * W, y: Math.random() * H, z: 0.3 + Math.random() }));
    };
    const speedBase = () => H * (0.085 + level * 0.014);
    const spawn = () => {
      let w = "";
      for (let tries = 0; tries < 30; tries++) { w = bank[rand(bank.length)]; if (!words.some((o) => o.text[0] === w[0] || o.text === w)) break; }
      g.font = `700 ${FONT}px ${MONO}`;
      const wd = g.measureText(w).width, x = 14 + wd / 2 + Math.random() * Math.max(1, W - 28 - wd);
      words.push({ text: w, typed: 0, x, y: -10, w: wd, v: speedBase() * (0.85 + Math.random() * 0.4) });
    };
    const burst = (x, y, color, n) => {
      if (Site.reduced) n = Math.ceil(n / 3);
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = 40 + Math.random() * 150; particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 + Math.random() * 0.4, color }); }
    };
    const finish = () => {
      state = "over"; Site.sfx?.play("over");
      if (score > best) { best = score; Site.store.set("typefall", best); }
    };
    // The word is beaten on the last keystroke; it stops falling and bursts when that pellet lands.
    const kill = (w) => {
      score += w.text.length * 10 + combo * 2; kills++; w.dead = true; target = null;
      if (kills === 20) Site.achv.unlock("typist");
      if (kills % 8 === 0) { Site.sfx?.play("level"); level++; banner = `LEVEL ${level}`; bannerT = performance.now(); }
    };
    const key = (e) => {
      const k = e.key;
      if (state === "over") { if (k === "Enter") { reset(); state = "run"; return true; } return false; }
      if (state === "paused") { state = "run"; last = 0; return true; }
      if (state === "ready") { state = "run"; last = 0; return true; }
      if (k === "Backspace" || k === "Tab") { if (target) { target.typed = 0; target = null; } return true; } // let go of a lock
      if (!/^[a-z]$/i.test(k)) return false;
      const ch = k.toLowerCase();
      if (!target) {
        const pick = words.filter((w) => !w.dead && w.text[0] === ch).sort((a, b) => b.y - a.y)[0];
        if (pick) target = pick;
      }
      if (target && target.text[target.typed] === ch) {
        target.typed++; hits++; combo++; Site.sfx?.play("key");
        const final = target.typed === target.text.length;
        pellets.push({ x: W / 2, y: H - 36, w: target, last: final });   // one pellet per letter, from the ship's nose
        if (final) kill(target);
      } else { misses++; combo = 0; flash = 0.18; Site.sfx?.play("bad"); }
      return true;
    };
    const update = (dt) => {
      spawnIn -= dt;
      if (spawnIn <= 0) { spawn(); spawnIn = Math.max(0.55, 2.1 - level * 0.16) * (0.8 + Math.random() * 0.5); }
      const floor = H - 44;
      for (const w of [...words]) {
        if (w.dead) continue;
        w.y += w.v * dt;
        if (w.y >= floor) {
          words.splice(words.indexOf(w), 1); if (target === w) target = null;
          lives--; combo = 0; flash = 0.35; Site.sfx?.play("hit"); burst(w.x, floor, C.red, 18);
          if (lives <= 0) { finish(); break; }
        }
      }
    };
    // Pellets chase their word (it is still falling) and chip it where they hit.
    const fly = (dt) => {
      const step = Math.max(900, H * 2.2) * dt;
      pellets = pellets.filter((p) => {
        const tx = p.w.x, ty = p.w.y - FONT * 0.3, dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
        if (d > step + 4) { p.x += (dx / d) * step; p.y += (dy / d) * step; return true; }
        if (p.last) {
          words.splice(words.indexOf(p.w), 1); Site.sfx?.play("zap");
          burst(tx, ty, C.green, 16); burst(tx, ty, C.gold, 8);
        } else burst(tx, ty, C.lime, 4);
        return false;
      });
    };
    function draw() {
      g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
      g.fillStyle = "rgba(180,230,200,.55)";
      for (const s of stars) g.fillRect(s.x, s.y, s.z * 1.6, s.z * 1.6);
      if (flash > 0) { g.fillStyle = `rgba(255,107,107,${Math.min(0.22, flash)})`; g.fillRect(0, 0, W, H); }
      // ground line + ship
      g.strokeStyle = "rgba(61,220,132,.25)"; g.setLineDash([4, 6]); g.beginPath(); g.moveTo(0, H - 44); g.lineTo(W, H - 44); g.stroke(); g.setLineDash([]);
      const sx = W / 2, sy = H - 22, ang = target ? Math.atan2(target.y - sy, target.x - sx) + Math.PI / 2 : 0;
      g.save(); g.translate(sx, sy); g.rotate(ang); g.fillStyle = C.green; g.beginPath(); g.moveTo(0, -14); g.lineTo(11, 11); g.lineTo(0, 6); g.lineTo(-11, 11); g.closePath(); g.fill(); g.restore();
      // words
      g.font = `700 ${FONT}px ${MONO}`; g.textAlign = "left";
      for (const w of words) {
        const x = w.x - w.w / 2, lock = w === target;
        if (lock) { g.fillStyle = "rgba(61,220,132,.16)"; g.beginPath(); g.roundRect(x - 6, w.y - FONT + 2, w.w + 12, FONT + 8, 6); g.fill(); g.strokeStyle = C.green; g.lineWidth = 1; g.stroke(); }
        const done = w.text.slice(0, w.typed), rest = w.text.slice(w.typed);
        g.fillStyle = C.green; g.fillText(done, x, w.y);
        g.fillStyle = lock ? C.ink : "#cfe3d3"; g.fillText(rest, x + g.measureText(done).width, w.y);
      }
      g.fillStyle = C.lime;
      for (const p of pellets) { g.beginPath(); g.arc(p.x, p.y, 3.4, 0, 6.283); g.fill(); }
      for (const p of particles) { g.globalAlpha = Math.max(0, p.life * 1.6); g.fillStyle = p.color; g.fillRect(p.x, p.y, 3, 3); }
      g.globalAlpha = 1;
      // HUD
      const acc = hits + misses ? Math.round((hits / (hits + misses)) * 100) : 100;
      if (combo > 4) text(`COMBO x${combo}`, W / 2, 24, 14, C.gold, "center", 700);
      Site.arcade?.hud({ title: "TYPEFALL", max: 5, hearts: Math.max(0, lives), stats: [["SCORE", score], ["BEST", Math.max(best, score)], ["LEVEL", level], ["ACC", acc + "%"]] });
      if (banner && performance.now() - bannerT < 1400) text(banner, W / 2, H / 2, 26, "rgba(232,201,122,.85)", "center", 700);
      if (state === "ready") veil("TYPEFALL", "Type any key to start. Type a word's letters to shoot it down.", "Backspace releases a lock · Esc exits");
      else if (state === "paused") veil("Paused", "Press any key to carry on");
      else if (state === "over") veil(`Overrun. ${kills} word${kills === 1 ? "" : "s"} · ${score} pts`, `best ${best} · accuracy ${acc}%`, "Enter to retry · Esc to exit");
    }
    return {
      name: "typefall", wantsKeyboard: true,
      start() { reset(); },
      key,
      frame(t) {
        const dt = last ? Math.min(0.05, (t - last) / 1000) : 0; last = t;
        if (state === "run") {
          update(dt);
          fly(dt);
          for (const s of stars) { s.y += s.z * 14 * dt; if (s.y > H) { s.y = 0; s.x = Math.random() * W; } }
        }
        for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
        particles = particles.filter((p) => p.life > 0); flash = Math.max(0, flash - dt);
        draw();
      },
      pause() { if (state === "run") state = "paused"; },
      resize() { if (state === "run") state = "paused"; words.forEach((w) => { w.x = Math.min(W - 14 - w.w / 2, w.x); }); },
      stop() { if (score > best) Site.store.set("typefall", score); return `Typefall over. ${kills} words, ${score} pts.`; }
    };
  };


  /* MINESWEEPER (the achievement pops on the second safe click, not on finishing) */
  const SWEEP = { easy: [9, 9, 10], medium: [16, 16, 40], hard: [16, 30, 99] }; // rows, cols, mines
  const NUM = [null, "#6ab0ff", "#5fe08a", "#ff6b6b", "#b08cff", "#ff9a6b", "#4de0d0", "#e4efe6", "#8fa595"];

  const Minesweeper = (level) => {
    const [ROWS, COLS, MINES_N] = SWEEP[level], N = ROWS * COLS;
    let mine, adj, rev, flag, placed, over, won, safe, t0, elapsed, cur, flagMode, hits = [], dirty = true, lastShown = -1, boomAt = -1;

    const near = (i) => {
      const r = Math.floor(i / COLS), c = i % COLS, out = [];
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS) out.push(rr * COLS + cc);
      }
      return out;
    };
    const fresh = () => {
      mine = new Uint8Array(N); adj = new Uint8Array(N); rev = new Uint8Array(N); flag = new Uint8Array(N);
      placed = over = won = false; safe = 0; t0 = 0; elapsed = 0; cur = Math.floor(N / 2); boomAt = -1; flagMode = flagMode || false; dirty = true; lastShown = -1;
    };
    // Mines go down after the first click, never on it or beside it, so the first reveal always opens up.
    const place = (first) => {
      const banned = new Set([first, ...near(first)]);
      const spots = shuffle([...Array(N).keys()].filter((i) => !banned.has(i)));
      spots.slice(0, MINES_N).forEach((i) => { mine[i] = 1; });
      for (let i = 0; i < N; i++) adj[i] = near(i).reduce((n, j) => n + mine[j], 0);
      placed = true; t0 = performance.now();
    };
    const flood = (start) => {
      const q = [start];
      while (q.length) {
        const i = q.pop();
        if (rev[i] || flag[i]) continue;
        rev[i] = 1;
        if (!adj[i]) near(i).forEach((j) => { if (!rev[j] && !flag[j]) q.push(j); });
      }
    };
    const lose = (i) => {
      over = true; boomAt = i; Site.sfx?.play("boom"); elapsed = (performance.now() - t0) / 1000;
      for (let k = 0; k < N; k++) if (mine[k]) rev[k] = 1;
      dirty = true;
    };
    const checkWin = () => {
      let left = 0; for (let i = 0; i < N; i++) if (!mine[i] && !rev[i]) left++;
      if (left) return;
      over = won = true; Site.sfx?.play("win"); elapsed = (performance.now() - t0) / 1000;
      for (let i = 0; i < N; i++) if (mine[i]) flag[i] = 1;
      const r = cv.getBoundingClientRect();
      Site.confetti && Site.confetti(r.left + r.width / 2, r.top + r.height / 2, 60);
      const key = "mines_" + level, best = Site.store.get(key, 0), t = Math.round(elapsed);
      if (!best || t < best) Site.store.set(key, t);
    };
    // One player click = one "safe click" if it did not blow up. The second one unlocks Long John Silver.
    const countSafe = () => { safe++; if (safe >= 2) Site.achv.unlock("silver"); };

    const reveal = (i) => {
      if (over) return;
      if (rev[i]) return chord(i);
      if (flag[i]) return;
      if (!placed) place(i);
      if (mine[i]) return lose(i);
      flood(i); Site.sfx?.play("open"); countSafe(); checkWin(); dirty = true;
    };
    const chord = (i) => {
      if (!adj[i]) return;
      const ns = near(i);
      if (ns.filter((j) => flag[j]).length !== adj[i]) return;
      let opened = false;
      for (const j of ns) {
        if (flag[j] || rev[j]) continue;
        if (mine[j]) return lose(j);
        flood(j); opened = true;
      }
      if (opened) { countSafe(); checkWin(); dirty = true; }
    };
    const toggleFlag = (i) => { if (over || rev[i]) return; Site.sfx?.play("flag"); flag[i] ^= 1; dirty = true; };
    const flags = () => flag.reduce((n, v) => n + v, 0);

    const geo = () => {
      const top = 40, cell = Math.max(16, Math.min(46, Math.floor((H - top - 10) / ROWS), Math.floor((W - 16) / COLS)));
      const bw = cell * COLS, bh = cell * ROWS;
      return { cell, bw, bh, bx: Math.round((W - bw) / 2), by: top + Math.max(0, Math.round((H - top - bh) / 2)) };
    };
    const secs = () => (placed ? Math.min(999, Math.floor(over ? elapsed : (performance.now() - t0) / 1000)) : 0);

    function draw() {
      const { cell, bx, by } = geo(); hits = [];
      g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
      // HUD
      Site.arcade?.hud({ title: "MINESWEEPER", max: 1, hearts: over && !won ? 0 : 1, stats: [["MINES", MINES_N - flags()], ["TIME", secs()], ["BEST", Site.store.get("mines_" + level, 0) || "--"], ["MODE", level.toUpperCase()]] });
      const face = won ? "B)" : over ? "X(" : ":)", fx = W / 2 - 22;
      g.fillStyle = "rgba(255,255,255,.07)"; g.beginPath(); g.roundRect(fx, 7, 44, 26, 8); g.fill();
      g.strokeStyle = "rgba(61,220,132,.35)"; g.lineWidth = 1; g.stroke();
      text(face, W / 2, 25, 14, C.ink, "center", 700);
      hits.push({ x: fx, y: 7, w: 44, h: 26, act: fresh });
      const fw = 74, flx = Math.max(bx + 86, Math.min(fx - fw - 10, W / 2 - 22 - fw - 10));
      g.fillStyle = flagMode ? "rgba(232,201,122,.28)" : "rgba(255,255,255,.07)"; g.beginPath(); g.roundRect(flx, 7, fw, 26, 8); g.fill();
      g.strokeStyle = flagMode ? C.gold : "rgba(61,220,132,.35)"; g.stroke();
      text(flagMode ? "Flag: on" : "Flag", flx + fw / 2, 24, 11, C.ink, "center", 600);
      hits.push({ x: flx, y: 7, w: fw, h: 26, act: () => { flagMode = !flagMode; } });
      // board
      for (let i = 0; i < N; i++) {
        const x = bx + (i % COLS) * cell, y = by + Math.floor(i / COLS) * cell, s = cell - 2;
        if (rev[i]) {
          g.fillStyle = i === boomAt ? "rgba(255,107,107,.55)" : "#0d1f15"; g.fillRect(x + 1, y + 1, s, s);
          if (mine[i]) {
            const cx = x + cell / 2, cy = y + cell / 2, r = cell * 0.22;
            g.fillStyle = "#e4efe6"; g.beginPath(); g.arc(cx, cy, r, 0, 6.283); g.fill();
            g.strokeStyle = "#e4efe6"; g.lineWidth = 2; g.beginPath();
            for (let k = 0; k < 4; k++) { const a = k * Math.PI / 4; g.moveTo(cx - Math.cos(a) * r * 1.7, cy - Math.sin(a) * r * 1.7); g.lineTo(cx + Math.cos(a) * r * 1.7, cy + Math.sin(a) * r * 1.7); }
            g.stroke();
          } else if (adj[i]) text(String(adj[i]), x + cell / 2, y + cell / 2 + cell * 0.17, Math.round(cell * 0.55), NUM[adj[i]], "center", 700);
        } else {
          const grad = g.createLinearGradient(x, y, x, y + cell); grad.addColorStop(0, "#2f6a47"); grad.addColorStop(1, "#1f4a31");
          g.fillStyle = grad; g.beginPath(); g.roundRect(x + 1, y + 1, s, s, 3); g.fill();
          if (flag[i]) {
            const px = x + cell * 0.42, top = y + cell * 0.2, bot = y + cell * 0.78;
            g.strokeStyle = "#e4efe6"; g.lineWidth = 2; g.beginPath(); g.moveTo(px, top); g.lineTo(px, bot); g.stroke();
            g.fillStyle = C.gold; g.beginPath(); g.moveTo(px, top); g.lineTo(px + cell * 0.38, top + cell * 0.18); g.lineTo(px, top + cell * 0.36); g.closePath(); g.fill();
          }
        }
        if (i === cur && !over) { g.strokeStyle = C.lime; g.lineWidth = 2; g.strokeRect(x + 1.5, y + 1.5, s - 1, s - 1); }
        hits.push({ x, y, w: cell, h: cell, cell: i });
      }
      if (over) text(won ? "Cleared! Enter for a new board" : "Boom. Enter for a new board", W / 2, by + ROWS * cell + 16 > H - 4 ? H - 4 : by + ROWS * cell + 16, 11, won ? C.green : C.red, "center", 600);
      else if (!placed) text("Click a square to start. Right-click (or long-press) to flag.", W / 2, Math.min(H - 4, by + ROWS * cell + 16), 11, C.dim, "center", 500);
      lastShown = secs(); dirty = false;
    }

    const cellAt = (x, y) => { const h = hits.find((q) => q.cell !== undefined && x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h); return h ? h.cell : -1; };
    return {
      name: "minesweeper", wantsContext: true,
      start() { fresh(); },
      key(e) {
        const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        if (k === "Enter" && over) { fresh(); return true; }
        const mv = { ArrowUp: [-1, 0], w: [-1, 0], ArrowDown: [1, 0], s: [1, 0], ArrowLeft: [0, -1], a: [0, -1], ArrowRight: [0, 1], d: [0, 1] }[k];
        if (mv) { cur = Math.min(ROWS - 1, Math.max(0, Math.floor(cur / COLS) + mv[0])) * COLS + Math.min(COLS - 1, Math.max(0, (cur % COLS) + mv[1])); dirty = true; return true; }
        if (k === " " || k === "Enter") { flagMode ? toggleFlag(cur) : reveal(cur); dirty = true; return true; }
        if (k === "f") { toggleFlag(cur); return true; }
        if (k === "n") { fresh(); return true; }
        return false;
      },
      click(x, y) {
        for (let i = hits.length - 1; i >= 0; i--) { const h = hits[i]; if (h.act && x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h) { h.act(); dirty = true; return; } }
        const c = cellAt(x, y); if (c < 0) return;
        cur = c; flagMode ? toggleFlag(c) : reveal(c); dirty = true;
      },
      context(x, y) { const c = cellAt(x, y); if (c >= 0) { cur = c; toggleFlag(c); } },
      frame() { if (dirty || (placed && !over && secs() !== lastShown)) draw(); },
      pause() { dirty = true; },
      resize() { dirty = true; },
      stop() { return won ? "Minesweeper cleared." : "Minesweeper closed."; }
    };
  };

  /*  commands  */
  T.add(["dash", "geometry"], (a) => { open(Dash((parseInt(a && a[0], 10) || 1) - 1)); });   // "dash 3" opens level 3
  T.add(["minesweeper", "mines", "sweeper"], (a) => {
    const level = (a && a[0] || "easy").toLowerCase();
    if (!SWEEP[level]) { print('<span class="o">minesweeper what? try: minesweeper easy | medium | hard</span>'); return; }
    if (level === "hard" && body.clientWidth < 560) { print('<span class="o">Hard needs a wider window. Try medium.</span>'); return; }
    open(Minesweeper(level));
  });
  T.add(["typefall", "type"], () => { open(Typefall()); });

  /* ARCADE: the "arcade" command lists every game in a pop-up; picking one starts it. */
  const MENU = [
    ["snake", "Snake", "Eat my skills.", "🐍"],
    ["dash", "Dash", "Five levels of spikes, pads, orbs and gravity.", ""],
    ["minesweeper", "Minesweeper", "Clear the board without hitting a mine.", "💣"],
    ["typefall", "Typefall", "Type the falling words before they land.", "⌨️"],
    ["defend", "Network Defender", "Patch the infected nodes on the page.", "🛡️"]
  ];
  const menu = document.createElement("div");
  menu.className = "am"; menu.hidden = true;
  menu.innerHTML = '<div class="am-box" role="dialog" aria-modal="true" aria-labelledby="amTitle">' +
    '<div class="am-head"><b id="amTitle">ARCADE</b><button type="button" class="am-close" aria-label="Close">✕</button></div>' +
    '<div class="am-grid">' + MENU.map(([cmd, name, about, mark]) =>
      `<button type="button" class="am-game" data-cmd="${cmd}"><span class="am-icon" aria-hidden="true">${mark}</span><b>${name}</b><small>${about}</small></button>`).join("") +
    '</div><p class="am-foot">Pick a game · arrows to move · Esc closes</p></div>';
  document.body.appendChild(menu);
  const cards = [...menu.querySelectorAll(".am-game")];
  // Dash wears whichever face the player has chosen
  const dashIcon = document.createElement("canvas"); dashIcon.width = dashIcon.height = 80;
  menu.querySelector('[data-cmd="dash"] .am-icon').appendChild(dashIcon);
  let before = null;

  const hideMenu = (refocus) => {
    if (menu.hidden) return;
    menu.hidden = true; document.documentElement.classList.remove("am-open");
    removeEventListener("keydown", menuKey, true);
    if (refocus && before && before.focus) before.focus({ preventScroll: true });
  };
  function menuKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    e.stopPropagation();   // nothing behind the pop-up should react to these keys
    const close = menu.querySelector(".am-close"), all = [close, ...cards], at = all.indexOf(document.activeElement);
    if (e.key === "Escape") { e.preventDefault(); hideMenu(true); }
    else if (e.key === "Tab") { e.preventDefault(); all[(at + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus(); }
    else if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      const dir = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1, i = cards.indexOf(document.activeElement);
      cards[i < 0 ? 0 : (i + dir + cards.length) % cards.length].focus();
    }
  }
  const showMenu = () => {
    if (T.busy) { print('<span class="o">Finish (or Esc out of) the current game first.</span>'); return; }
    const c = dashIcon.getContext("2d");
    c.setTransform(80, 0, 0, 80, 40, 40); paintFace(c, faceInfo(Site.store.get("dashFace", "blush"))[0]);
    before = document.activeElement;
    menu.hidden = false; document.documentElement.classList.add("am-open");
    addEventListener("keydown", menuKey, true);
    setTimeout(() => cards[0].focus(), 0);   // later, so the Enter that typed the command doesn't also press a card
  };
  menu.addEventListener("click", (e) => {
    const card = e.target.closest(".am-game");
    if (card) { hideMenu(false); T.run(card.dataset.cmd); }
    else if (e.target === menu || e.target.closest(".am-close")) hideMenu(true);
  });
  T.add(["arcade", "games"], showMenu);
  Site.cmds.push({ n: "Open the arcade (all games)", k: "game", run: showMenu });

  Site.cmds.push(
    { n: "Play Dash (terminal)", k: "game", run: () => { Site.go("#terminal")(); setTimeout(() => T.run("dash"), Site.reduced ? 0 : 600); } },
    { n: "Play Minesweeper (terminal)", k: "game", run: () => { Site.go("#terminal")(); setTimeout(() => T.run("minesweeper"), Site.reduced ? 0 : 600); } },
    { n: "Play Typefall (terminal)", k: "game", run: () => { Site.go("#terminal")(); setTimeout(() => T.run("typefall"), Site.reduced ? 0 : 600); } }
  );
})();

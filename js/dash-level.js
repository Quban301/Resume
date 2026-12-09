/* The Dash levels and physics, kept apart from the drawing so they can be checked (node can require this file).
   Units are tiles: x runs right, y up from the ground. Levels are fixed, so players can learn them. */
(() => {
  // A little over Geometry Dash pace: PACE speeds everything up together, so jumps keep the same shape and reach
  // (about two tiles high) and a level plays the same, only quicker.
  const PACE = 1.1, SPEED = 10.4 * PACE, GRAVITY = 91 * PACE * PACE, JUMP = 19.5 * PACE, STEP = 1 / 240;
  const PAD = JUMP * 1.4;                                   // a jump pad throws you about four tiles high
  const THRUST = 46 * PACE * PACE, CLIMB = 8.5 * PACE;      // ship: how hard it accelerates, and its top climb speed
  const CEIL = 8;                                           // ceiling height where there is one (ship and flipped parts)

  /* Level building. A cursor walks to the right; each helper places something and moves it on by `gap`. */
  const build = (name, hint, draw) => {
    const objects = [], ends = [], zones = [];
    let x = 16, piece = 0, open = null;
    const add = (o) => { o.id = objects.length; objects.push(o); return o; };
    const solid = (o) => { o.piece = piece; ends[piece - 1] = Math.max(ends[piece - 1] || 0, o.x + o.w); return add(o); };
    const k = {
      go: (n) => { x += n; },
      spikes: (n, gap, y = 0) => { piece++; for (let i = 0; i < n; i++) solid({ t: "spike", x: x + i, y, w: 1 }); x += n + gap; },
      hang: (n, gap, y = CEIL) => { piece++; for (let i = 0; i < n; i++) solid({ t: "spike", x: x + i, y, w: 1, down: true }); x += n + gap; },
      block: (w, h, gap, y = 0) => { piece++; solid({ t: "block", x, y, w, h }); x += w + gap; },
      // the next ones place relative to the cursor without moving it
      slab: (dx, w, h, y = 0) => { piece++; solid({ t: "block", x: x + dx, y, w, h }); },
      thorns: (dx, n, y = 0, down = false) => { piece++; for (let i = 0; i < n; i++) solid({ t: "spike", x: x + dx + i, y, w: 1, down }); },
      pad: (dx, y = 0, down = false) => add({ t: "pad", x: x + dx, y, w: 1, down }),
      orb: (dx, y) => add({ t: "orb", x: x + dx, y, w: 1 }),
      // portals change how you move from here on: "ship", "cube", "flip" (gravity up), "normal" (gravity down)
      portal: (to, gap) => {
        add({ t: "portal", x, w: 1, to });
        const special = to === "ship" || to === "flip";
        if (special && open === null) open = x;
        if (!special && open !== null) { zones.push([open, x + 1]); open = null; }
        x += gap;
      },
      // a ship gate: pillars from the floor and ceiling with an opening between them
      gate: (low, high, gap, w = 2) => {
        piece++;
        if (low > 0) solid({ t: "block", x, y: 0, w, h: low });
        if (high < CEIL) solid({ t: "block", x, y: high, w, h: CEIL - high });
        x += w + gap;
      }
    };
    draw(k);
    const END = x + 4;
    return { name, hint, objects, ends, zones, END };
  };

  const levels = [
    /* 1: the classic opening: single and double spikes, blocks, a first triple and a gentle ship flight */
    build("Emerald Steps", "Jump the spikes, then hold to fly the ship.", (k) => {
      k.spikes(1, 9); k.spikes(1, 9); k.spikes(2, 9); k.spikes(1, 8);
      k.block(1, 1, 8); k.block(4, 1, 7); k.spikes(2, 8);
      k.block(5, 1, 3); k.block(3, 1, 0); k.block(3, 2, 8); k.spikes(1, 7); k.spikes(2, 8);
      k.block(1, 1, 5); k.block(1, 1, 5); k.block(1, 1, 7); k.spikes(2, 8);
      k.block(6, 1, 0); k.block(6, 2, 7); k.spikes(1, 6); k.spikes(1, 7); k.spikes(3, 10);
      k.portal("ship", 12);
      k.gate(1, 7, 9); k.gate(2, 8, 9); k.gate(0, 6, 9); k.gate(2, 7, 9); k.gate(1, 6, 8);
      k.portal("cube", 12);
      k.spikes(1, 7); k.block(1, 1, 6); k.spikes(2, 7); k.block(3, 1, 0); k.block(3, 2, 7); k.spikes(3, 12);
    }),

    /* 2: jump pads, and platforms you can only reach with them */
    build("Springboard", "New: yellow pads throw you high without pressing.", (k) => {
      k.spikes(1, 8); k.spikes(2, 9);
      k.pad(0); k.thorns(1, 4); k.go(13);
      k.block(2, 1, 7); k.spikes(2, 8);
      k.pad(0); k.slab(3, 7, 3); k.go(17);
      k.spikes(1, 7);
      k.pad(0); k.thorns(1, 5); k.go(14);
      k.block(3, 1, 0); k.block(3, 2, 7); k.spikes(3, 9);
      k.pad(0); k.slab(3, 4, 3); k.go(7); k.pad(-1, 3); k.thorns(0, 5); k.slab(3, 6, 3); k.go(18);
      k.spikes(2, 7); k.spikes(2, 7);
      k.block(5, 1, 0); k.pad(-1, 1); k.thorns(0, 4); k.go(13);
      k.block(1, 1, 5); k.spikes(2, 6); k.spikes(3, 8);
      k.pad(0); k.thorns(1, 5); k.go(15); k.spikes(3, 12);
    }),

    /* 3: jump orbs: press again in mid-air as you pass through the ring */
    build("Orbit", "New: tap again in mid-air as you pass through a ring.", (k) => {
      k.spikes(1, 8); k.spikes(2, 10);
      k.thorns(0, 6); k.orb(2, 1.6); k.go(15);
      k.spikes(3, 8);
      k.thorns(0, 7); k.orb(2.6, 1.6); k.go(16);
      k.block(2, 1, 6);
      k.thorns(0, 10); k.orb(2.2, 1.6); k.orb(6, 1.9); k.go(19);
      k.spikes(2, 7);
      k.pad(0); k.thorns(1, 9); k.orb(4.6, 2.8); k.go(19);
      k.block(1, 1, 5); k.block(1, 1, 6); k.spikes(3, 9);
      k.slab(0, 3, 1); k.thorns(3, 10); k.orb(5, 2.4); k.orb(9, 2.7); k.go(22);
      k.spikes(2, 6); k.spikes(3, 8);
      k.thorns(0, 11); k.orb(2.2, 1.6); k.orb(6.4, 1.9); k.go(20); k.spikes(3, 12);
    }),

    /* 4: gravity portals: run on the ceiling and back */
    build("Upside Down", "New: gravity portals flip you onto the ceiling.", (k) => {
      k.spikes(2, 8); k.block(3, 1, 7); k.spikes(3, 9);
      k.portal("flip", 12);
      k.hang(1, 8); k.hang(2, 8); k.block(2, 1, 7, CEIL - 1); k.hang(2, 8); k.hang(3, 9);
      k.block(5, 1, 3, CEIL - 1); k.block(3, 1, 0, CEIL - 1); k.block(3, 2, 8, CEIL - 2); k.hang(2, 8);
      k.portal("normal", 12);
      k.spikes(2, 7); k.pad(0); k.thorns(1, 5); k.go(14); k.thorns(0, 6); k.orb(2, 1.6); k.go(14);
      k.portal("flip", 12);
      k.hang(3, 7); k.pad(0, CEIL, true); k.thorns(1, 5, CEIL, true); k.go(14);
      k.thorns(0, 6, CEIL, true); k.orb(2, CEIL - 2.6); k.go(14); k.hang(2, 6); k.hang(3, 8);
      k.portal("normal", 12);
      k.block(1, 1, 5); k.spikes(2, 6); k.spikes(3, 12);
    }),

    /* 5: everything at once, with tighter timing */
    build("Crown Jewel", "Everything together. Precision matters.", (k) => {
      k.spikes(3, 6); k.spikes(3, 6); k.block(1, 1, 4); k.block(1, 1, 4); k.spikes(2, 6);
      k.block(4, 1, 0); k.block(4, 2, 0); k.block(4, 3, 5); k.spikes(3, 7);
      k.pad(0); k.thorns(1, 5); k.go(9); k.spikes(3, 8);
      k.thorns(0, 11); k.orb(2.2, 1.6); k.orb(6.4, 1.9); k.go(15); k.spikes(3, 9);
      k.portal("ship", 11);
      k.gate(2, 6, 7); k.gate(3, 7, 7); k.gate(1, 5, 7); k.gate(3, 6.5, 7); k.gate(1.5, 4.5, 7); k.gate(3.5, 6.5, 7); k.gate(2, 5, 6);
      k.portal("cube", 12);
      k.spikes(2, 5);
      k.portal("flip", 11);
      k.hang(3, 5); k.hang(3, 6); k.pad(0, CEIL, true); k.thorns(1, 5, CEIL, true); k.go(9);
      k.thorns(0, 10, CEIL, true); k.orb(2.2, CEIL - 2.6); k.orb(6, CEIL - 2.9); k.go(15); k.hang(3, 8);
      k.portal("normal", 12);
      k.spikes(3, 5); k.block(1, 1, 4); k.block(1, 2, 4); k.spikes(3, 5); k.spikes(3, 12);
    })
  ];

  const start = () => ({ x: 0, y: 0, vy: 0, ground: true, g: 1, ship: false, was: false, armed: false, jumped: false, pad: -1, orb: -1 });

  // Advances one fixed step with the button held or not. Returns "dead", "done" or "".
  const step = (level, s, held) => {
    // a fresh press arms one mid-air action (an orb); it stays armed while the button stays down
    if (held && !s.was) s.armed = true;
    if (!held) s.armed = false;
    s.was = held; s.jumped = false;
    if (!s.ship && held && s.ground) { s.vy = JUMP * s.g; s.ground = false; s.armed = false; s.jumped = true; }

    const prevY = s.y;
    if (s.ship) s.vy = Math.max(-CLIMB, Math.min(CLIMB, s.vy + (held ? THRUST : -THRUST) * s.g * STEP));
    else s.vy -= GRAVITY * s.g * STEP;
    s.x += SPEED * STEP; s.y += s.vy * STEP; s.ground = false;
    if (s.y <= 0) { s.y = 0; s.vy = 0; s.ground = s.g === 1; }
    if ((s.ship || s.g === -1) && s.y >= CEIL - 1) { s.y = CEIL - 1; s.vy = 0; s.ground = s.g === -1; }

    for (const o of level.objects) {
      if (o.x > s.x + 2 || o.x + o.w < s.x - 1) continue;
      if (o.t === "block") {
        const top = o.y + o.h;
        if (s.x + 0.95 > o.x && s.x + 0.05 < o.x + o.w && s.y < top && s.y + 1 > o.y) {
          if (s.vy <= 0 && prevY >= top - 0.35 && (s.g === 1 || s.ship)) { s.y = top; s.vy = 0; s.ground = s.g === 1; }               // came down onto it
          else if (s.vy >= 0 && prevY + 1 <= o.y + 0.35 && (s.g === -1 || s.ship)) { s.y = o.y - 1; s.vy = 0; s.ground = s.g === -1; } // rose up onto it
          else return "dead";
        }
      } else if (o.t === "spike") {
        if (s.x + 0.88 > o.x + 0.3 && s.x + 0.12 < o.x + 0.7) {
          const hit = o.down ? s.y + 0.95 > o.y - 0.5 && s.y + 0.05 < o.y : s.y + 0.05 < o.y + 0.5 && s.y + 0.95 > o.y;
          if (hit) return "dead";
        }
      } else if (o.t === "pad") {
        const near = o.down ? Math.abs(s.y + 1 - o.y) < 0.3 : Math.abs(s.y - o.y) < 0.3;
        if (near && s.pad !== o.id && s.x + 0.9 > o.x && s.x + 0.1 < o.x + 1) { s.vy = PAD * s.g; s.ground = false; s.pad = o.id; }
      } else if (o.t === "orb") {
        if (s.armed && s.orb !== o.id && s.x + 1 > o.x - 0.25 && s.x < o.x + 1.25 && s.y + 1 > o.y - 0.25 && s.y < o.y + 1.25) {
          s.vy = JUMP * s.g; s.ground = false; s.armed = false; s.jumped = true; s.orb = o.id;
        }
      } else if (s.x >= o.x && s.x - SPEED * STEP < o.x) { // crossing a portal
        if (o.to === "ship") { s.ship = true; s.vy *= 0.4; }
        else if (o.to === "cube") { s.ship = false; s.g = 1; }
        else s.g = o.to === "flip" ? -1 : 1;
        s.ground = false;
      }
    }
    return s.x >= level.END ? "done" : "";
  };

  const api = { SPEED, GRAVITY, JUMP, STEP, CEIL, levels, start, step };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else window.DashLevel = api;
})();

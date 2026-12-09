/* Game sound effects: Kenney "Interface Sounds" and jingles (CC0, see assets/sfx/License.txt).
   Files are fetched the first time a game needs them. The Sound on/off switch (achievements panel or game bar)
   mutes them. A browser that can't decode .ogg simply stays quiet. */
(() => {
  const Site = window.Site;
  if (!Site) return;
  const FILES = {
    start: "confirmation_002", over: "lowThreeTone", win: "jingles_NES00",      // every game
    eat: "pepSound3",                                                           // Snake
    key: "click_001", zap: "laser1", bad: "error_004", hit: "phaserDown2", level: "powerUp7", // Typefall
    open: "drop_001", flag: "pluck_001", boom: "spaceTrash1",                   // Minesweeper
    die: "minimize_003",                                                        // Dash (jumps are silent)
    patch: "glass_002"                                                          // Network Defender
  };
  const VOLUME = { key: 0.5, open: 0.7, start: 0.6, zap: 0.6 };
  let ctx = null;
  const buffers = {}, last = {};
  const audio = () => {
    try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === "suspended") ctx.resume(); return ctx; }
    catch { return null; }
  };
  const load = (name) => buffers[name] || (buffers[name] = fetch(`assets/sfx/${FILES[name]}.ogg`)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
    .then((data) => audio().decodeAudioData(data))
    .catch(() => null));

  const muted = () => !!Site.store.get("mute", false);
  const play = (name) => {
    if (!FILES[name] || muted()) return;
    const now = performance.now();
    if (now - (last[name] || 0) < 45) return; // don't stack the same sound on itself
    last[name] = now;
    const c = audio();
    if (!c) return;
    load(name).then((buffer) => {
      if (!buffer) return;
      const source = c.createBufferSource(), gain = c.createGain();
      source.buffer = buffer; gain.gain.value = 0.225 * (VOLUME[name] || 1);
      source.connect(gain); gain.connect(c.destination); source.start();
    });
  };
  Site.sfx = { play, files: FILES, preload: () => { if (!muted()) Object.keys(FILES).forEach(load); } };
})();

/* Arcade pop-out: while a terminal game runs, the terminal lifts out of the page into a large cabinet with a
   score bar and pixel hearts. Games call Site.arcade.enter() before sizing their canvas, hud() as things change,
   and exit() when they stop. */
(() => {
  const Site = window.Site, term = document.getElementById("terminal");
  if (!Site || !term) return;

  const HEART = ["0110110", "1111111", "1111111", "1111111", "0111110", "0011100", "0001000"];
  const pixels = HEART.map((row, y) => [...row].map((c, x) => (c === "1" ? `<rect x="${x}" y="${y}" width="1" height="1"/>` : "")).join("")).join("");
  const heart = (full) => `<svg class="px-heart${full ? "" : " lost"}" viewBox="0 0 7 7" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true">${pixels}${full ? '<rect x="1" y="1" width="1" height="1" fill="#ffd6df"/>' : ""}</svg>`;

  const bar = document.createElement("div");
  bar.className = "arcade-hud";
  bar.innerHTML = '<b class="ah-title"></b><span class="ah-hearts" role="img"></span><span class="ah-stats"></span><button type="button" class="ah-sound"></button><button type="button" class="ah-exit">✕ Exit</button>';
  term.querySelector(".term-bar").after(bar);
  const title = bar.querySelector(".ah-title"), hearts = bar.querySelector(".ah-hearts"), stats = bar.querySelector(".ah-stats");
  // Every game already quits on Escape, so the button just presses it (touch screens have no Esc key).
  bar.querySelector(".ah-exit").addEventListener("click", () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));

  const sound = bar.querySelector(".ah-sound");
  const muted = () => !!Site.store.get("mute", false);
  const label = () => { sound.textContent = muted() ? "Sound off" : "Sound on"; sound.setAttribute("aria-pressed", String(!muted())); };
  sound.addEventListener("click", () => { Site.store.set("mute", !muted()); label(); sound.blur(); }); // blur so Space stays a game key

  const backdrop = document.createElement("div");
  backdrop.className = "arcade-backdrop";
  let spacer = null, shown = "";

  Site.arcade = {
    enter() {
      if (spacer) return;
      spacer = document.createElement("div");           // holds the terminal's place so the page does not jump
      spacer.style.cssText = `grid-column:1 / -1;height:${term.offsetHeight}px`;
      term.before(spacer);
      document.body.append(backdrop, term);            // out of <main>, so it can sit above the nav
      term.classList.add("arcade", "in");
      document.documentElement.classList.add("arcade-open");
      label();
      shown = ""; title.textContent = ""; hearts.innerHTML = ""; stats.innerHTML = "";
    },
    exit() {
      if (!spacer) return;
      spacer.replaceWith(term); spacer = null;
      backdrop.remove();
      term.classList.remove("arcade");
      document.documentElement.classList.remove("arcade-open");
    },
    // info: { title, hearts, max, stats: [[label, value], ...] }. Only touches the DOM when something changed.
    hud(info) {
      const key = JSON.stringify(info);
      if (!spacer || key === shown) return;
      shown = key;
      title.textContent = info.title;
      const max = info.max || 0;
      hearts.hidden = !max;
      hearts.setAttribute("aria-label", `${info.hearts} of ${max} lives`);
      hearts.innerHTML = Array.from({ length: max }, (_, i) => heart(i < info.hearts)).join("");
      stats.innerHTML = (info.stats || []).map(([l, v]) => `<span class="ah-stat"><small>${Site.esc(String(l))}</small><b>${Site.esc(String(v))}</b></span>`).join("");
    }
  };
})();

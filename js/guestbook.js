/* Guestbook: sign it, and your note is pinned up. With a Firebase endpoint configured, a note that passes the word
   filter (js/profanity.js) goes up straight away; one that trips it stays "pending" (visible only to its author)
   until the owner approves it on /guestbook/. */
(() => {
  const Site = window.Site, S = Site.S, say = Site.say, esc = Site.esc, store = Site.store;
  const host = document.getElementById("guestbook");
  if (!host) return;

  const endpoint = ((S.guestbook && S.guestbook.endpoint) || "").replace(/\/$/, "");
  const MOODS = ["😍", "🤏", "👌","🤍", "🤩", "🔥", "🫶","🫡","❤️","⭐","🌈","😎"];
  const MAX_NAME = 42, MAX_MSG = 240, COOLDOWN = 60000;
  const form = host.querySelector("#gbForm"), list = host.querySelector("#gbList"), meta = host.querySelector("#gbMeta");
  const name = form.elements.name, msg = form.elements.msg, count = host.querySelector("#gbCount"), moods = host.querySelector("#gbMoods");
  let mood = 0, approved = [], mine = store.get("gb.mine", []), lastPost = store.get("gb.last", 0);

  moods.innerHTML = MOODS.map((m, i) => `<button type="button" role="radio" aria-checked="${i === 0}" data-m="${i}" aria-label="mood ${m}">${m}</button>`).join("");
  moods.addEventListener("click", (e) => {
    const b = e.target.closest("[data-m]"); if (!b) return;
    mood = +b.dataset.m; moods.querySelectorAll("button").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
  });
  msg.addEventListener("input", () => { count.textContent = `${msg.value.length}/${MAX_MSG}`; });

  // Everything read back from storage is untrusted: rebuild each entry from clamped strings/numbers.
  // A hand-picked emoji (set on the moderation page) is only honoured if it really is emoji and nothing else.
  const onlyEmoji = (v) => typeof v === "string" && v.length > 0 && v.length <= 16 && !/[\x20-\x7e]/.test(v) &&
    /^[\p{Extended_Pictographic}\p{Emoji_Component}\u200d\ufe0f]+$/u.test(v) && /[\p{Extended_Pictographic}\p{Regional_Indicator}]/u.test(v) ? v : "";
  const clean = (e, key) => {
    if (!e || typeof e !== "object") return null;
    const strip = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
    const n = strip(e.name, MAX_NAME), m = strip(e.msg, MAX_MSG), md = Math.floor(+e.mood);
    if (!n || !m) return null;
    return { k: key || "", name: n, msg: m, mood: md >= 0 && md < MOODS.length ? md : 0, emoji: onlyEmoji(e.emoji), t: Number.isFinite(+e.t) ? +e.t : 0 };
  };

  const local = {
    async list() { return store.get("gb.local", []).map((e) => ({ ...e, ok: true })); },
    async add(entry) { store.set("gb.local", [...store.get("gb.local", []), entry].slice(-100)); return { key: "local-" + entry.t, ok: true }; }
  };
  // Some networks reset the connection to the database now and then, so a read gets a few tries before giving up.
  const fetchRetry = async (url, tries = 3) => {
    for (let i = 1; ; i++) {
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined });
        if (r.status < 500 || i === tries) return r;
      } catch (err) { if (i === tries) throw err; }
      await new Promise((res) => setTimeout(res, 500 * i * i)); // 0.5s, then 2s
    }
  };
  const remote = {
    async list() {
      const r = await fetchRetry(`${endpoint}/guestbook.json?orderBy="$key"&limitToLast=100`);
      if (!r.ok) throw new Error("HTTP " + r.status + " from " + endpoint); // 401/403 = database rules, 404 = wrong URL
      const o = await r.json();
      return o ? Object.entries(o).filter(([, v]) => v && v.ok === true).map(([k, v]) => clean(v, k)).filter(Boolean) : [];
    },
    async add(entry) {
      const post = (ok) => fetch(`${endpoint}/guestbook.json`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...entry, ok }) });
      // Publish at once only if the filter loaded and finds nothing; otherwise hold the note for review.
      const filter = window.Profanity;
      let ok = !!filter && !filter.flagged(entry.name) && !filter.flagged(entry.msg);
      let r = await post(ok);
      // The database rules have the last word: if they refuse to publish it, submit it for review instead.
      if (ok && (r.status === 401 || r.status === 403)) { ok = false; r = await post(false); }
      if (!r.ok) throw new Error("post failed");
      return { key: (await r.json()).name, ok };
    }
  };
  const db = endpoint ? remote : local;

  const fmt = (t) => (t ? new Date(t).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "");
  const rot = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return ((Math.abs(h) % 50) - 25) / 10; }; // -2.5deg..2.5deg, stable per entry

  let failed = false; // the last read did not get through
  function render() {
    const seen = new Set(approved.map((a) => a.k));
    const pending = endpoint ? mine.filter((m) => !seen.has(m.k)).map((m) => ({ ...m, pending: true })) : [];
    const all = [...pending, ...approved.slice().sort((a, b) => b.t - a.t)];
    list.innerHTML = all.length ? all.map((e) => `<li class="note${e.pending ? " pending" : ""}" style="--rot:${rot(e.k + e.name + e.t)}deg">
        <span class="note-mood" aria-hidden="true">${e.emoji || MOODS[e.mood]}</span>
        <p class="note-msg">${esc(e.msg)}</p>
        <p class="note-by"><b>${esc(e.name)}</b> <time>${fmt(e.t)}</time>${e.pending ? ' <em>awaiting approval</em>' : ""}</p></li>`).join("")
      : `<li class="note-empty">${failed ? "The notes could not load just now. Reload to try again." : "No signatures yet. Be the first to sign."}</li>`;
    meta.textContent = endpoint
      ? `${approved.length} note${approved.length === 1 ? "" : "s"} pinned up · New notes coming soon`
      : `${approved.length} note${approved.length === 1 ? "" : "s"} · saved in this browser`;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (form.elements.site.value) return; // honeypot: real visitors never see this field
    const entry = clean({ name: name.value, msg: msg.value, mood, t: Date.now() });
    if (!entry) return say("Add your name and a message first.");
    if (/https?:\/\/|www\./i.test(entry.msg + " " + entry.name)) return say("Links aren't allowed in the guestbook, sorry.");
    const wait = COOLDOWN - (Date.now() - lastPost);
    if (wait > 0) return say(`One note a minute, please. ${Math.ceil(wait / 1000)}s to go.`);
    const btn = form.querySelector("button[type=submit]"); btn.disabled = true;
    try {
      const { key, ok } = await db.add({ name: entry.name, msg: entry.msg, mood: entry.mood, t: entry.t });
      lastPost = Date.now(); store.set("gb.last", lastPost);
      entry.k = key;
      if (ok) approved.push(entry); else { mine = [...mine, entry].slice(-10); store.set("gb.mine", mine); }
      render(); form.reset(); count.textContent = `0/${MAX_MSG}`; mood = 0;
      moods.querySelectorAll("button").forEach((x, i) => x.setAttribute("aria-checked", String(i === 0)));
      Site.achv.unlock("signed"); Site.confetti(innerWidth / 2, innerHeight / 2, 28);
      say(ok ? "📖 Signed. Your note is up, thanks for stopping by!" : "📖 Thanks! Your note will appear once it's approved.");
    } catch { say("Couldn't reach the guestbook. Try again in a bit."); }
    btn.disabled = false;
  });

  // Toasts raised while the preloader is still up would hide behind it, so they wait until it is gone.
  const later = (msg) => (window.Preload ? Preload.ready : Promise.resolve()).then(() => say(msg));

  // A note I posted stays "awaiting approval" on my side only. If the owner denied it (deleted it), stop showing it.
  // Only a clear "this note no longer exists" answer removes it; a failed request keeps it.
  async function prune() {
    if (!endpoint || !mine.length) return;
    const seen = new Set(approved.map((a) => a.k));
    const checked = await Promise.all(mine.map(async (m) => {
      if (seen.has(m.k)) return { m, keep: false }; // now public, nothing left to track
      try {
        const r = await fetch(`${endpoint}/guestbook/${encodeURIComponent(m.k)}.json`);
        if (!r.ok) return { m, keep: true };
        return (await r.json()) === null ? { m, keep: false, denied: true } : { m, keep: true };
      } catch { return { m, keep: true }; }
    }));
    mine = checked.filter((c) => c.keep).map((c) => c.m); store.set("gb.mine", mine);
    if (checked.some((c) => c.denied)) later("A note you left wasn't approved, so it has been removed.");
  }

  // Load the notes, falling back to the ones saved from this browser's last good visit.
  async function refresh() {
    try {
      approved = (await db.list()).map((x) => clean(x, x.k)).filter(Boolean);
      if (endpoint) store.set("gb.cache", approved);
      failed = false;
      await prune(); // only after a good load, so being offline never wipes anyone's pending note
      render();
      return true;
    } catch (err) {
      console.warn("Guestbook could not load:", err.message || err);
      failed = true;
      approved = (endpoint ? store.get("gb.cache", []) : []).map((x) => clean(x, x && x.k)).filter(Boolean);
      render();
      return false;
    }
  }

  // Load straight away rather than when scrolled into view, and tell the preloader, so the notes are already
  // on the page when the visitor gets here.
  const loading = refresh().then((ok) => {
    if (ok) return;
    if (!approved.length) later("The guestbook is offline right now.");
    // One more go when the visitor actually reaches the guestbook.
    new IntersectionObserver(([e], io) => { if (!e.isIntersecting) return; io.disconnect(); refresh(); }).observe(host);
  });
  if (window.Preload) Preload.track("guestbook", loading);
  render();

  Site.cmds.push({ n: "Sign the guestbook", k: "fun", run: Site.go("#guestbook") });
})();

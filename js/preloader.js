/* Preloader: an animated loading screen. The site opens only when BOTH the loading (page, fonts, guestbook data) and the
   whole animation (intro, then explosion) have finished. It deliberately says nothing about what it is waiting for.
   Loading never holds it for more than MAX ms: the guestbook then finishes in the background.
   It plays once per visit (a flag in sessionStorage, read by the inline script in index.html), not on every refresh.
   Other scripts use window.Preload:  Preload.track("guestbook", promise)  and  Preload.ready (resolves once it is gone). */
(() => {
  const root = document.documentElement, el = document.getElementById("preloader");
  const MIN = 600, MAX = 3000, t0 = performance.now(); // MIN is only used when there is no moving animation to wait for
  let release;
  const ready = new Promise((r) => (release = r));
  window.Preload = { ready, track() {} };
  if (!el || root.classList.contains("no-preloader")) { el?.remove(); root.classList.remove("preloading"); release(); return; }

  // One slot per thing we wait for. track() fills a slot whether the promise resolves or fails.
  const slots = {}, wanted = ["page", "fonts", "guestbook"];
  wanted.forEach((name) => { slots[name] = new Promise((res) => { slots[name + "_done"] = res; }); });
  const track = (name, promise) => { const done = slots[name + "_done"]; if (done) Promise.resolve(promise).then(done, done); };
  window.Preload.track = track;

  track("page", new Promise((r) => (document.readyState === "complete" ? r() : addEventListener("load", r, { once: true }))));
  track("fonts", (document.fonts && document.fonts.ready) || Promise.resolve());

  const wait = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
  (async () => {
    await Promise.race([Promise.all(wanted.map((n) => slots[n])), wait(MAX - (performance.now() - t0))]);
    const fx = window.Preload.fx; // set by preloader-fx.js; absent for reduced motion or if it failed to load
    if (fx) {
      // The timeouts only matter if frames stop coming (a background tab): animation callbacks pause there.
      await Promise.race([fx.intro, wait(5000)]);
      await Promise.race([fx.explode(), wait(2500)]);
    } else {
      await wait(MIN - (performance.now() - t0));
    }
    el.classList.add("done"); // the explosion has played out: now fade the screen away
    await wait(380);
    try { sessionStorage.setItem("qm.booted", "1"); } catch {}
    el.remove(); root.classList.remove("preloading"); release();
    window.dispatchEvent(new Event("preloaded"));
  })();
})();

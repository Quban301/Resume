/* Profanity check for the guestbook. A note that trips it is not thrown away: it is held for the owner to review.
   No word list catches everything; this one aims at the common cases (English plus some South African words),
   including simple disguises like f*u*c*k, sh1t, fuuuck and "f u c k". Edit the two lists to taste. */
(() => {
  // Matched anywhere, even inside a longer word.
  const ANYWHERE = ["fuck", "motherf", "cunt", "nigger", "nigga", "faggot", "kaffir", "asshole", "arsehole", "bullshit", "blowjob", "dickhead"];
  // Matched only as a whole word (with common endings), so "class", "Dickson" or "kakhulu" stay fine.
  const WORDS = ["shit", "bitch", "ass", "arse", "bastard", "dick", "cock", "pussy", "whore", "slut", "wank", "twat", "prick",
    "piss", "retard", "rape", "porn", "kys", "poes", "naai", "fok", "kak", "msunu", "masende", "nyoko", "voetsek"];

  const LEET = { "@": "a", "4": "a", "3": "e", "1": "i", "!": "i", "|": "i", "0": "o", "$": "s", "5": "s", "7": "t" };
  const stretch = (w) => w.split("").map((c) => c + "+").join(""); // "shit" also matches "shiiit"
  const anywhere = new RegExp(ANYWHERE.map(stretch).join("|"));
  const whole = new RegExp("(^| )(" + WORDS.map(stretch).join("|") + ")(s|es|ed|er|ers|ing|y)?($| )");

  const flagged = (text) => {
    let s = String(text || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
    s = s.replace(/(?<=[a-z])[*_.\-]+(?=[a-z])/g, "");                      // f*u*c*k, s.h.i.t
    s = s.replace(/[@431!|0$57](?=[a-z])|(?<=[a-z])[@431!|0$57]/g, (c) => LEET[c]); // sh1t, @ss (not lone numbers)
    s = s.replace(/[^a-z]+/g, " ").trim();
    s = s.replace(/\b([a-z] ){2,}[a-z]\b/g, (m) => m.replace(/ /g, ""));    // "f u c k"
    return anywhere.test(s) || whole.test(s);
  };

  const api = { flagged };
  if (typeof module !== "undefined" && module.exports) module.exports = api; // for testing with node
  else window.Profanity = api;
})();

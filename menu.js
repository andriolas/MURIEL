// Flyout menu shared by index.html and edit.html.
// Call setupMenu(db) once the page has a Supabase client (or null if not set up).
// Pages can listen for the "pet:signedout" event to react to Sign out.
(function () {
  const ICONS = { paw: "pets", key: "key", edit: "edit", out: "logout" };   // Material Symbols names
  const svg = (name) => `<span class="ms ms-${name}" aria-hidden="true">${ICONS[name]}</span>`;

  window.setupMenu = function (db) {
    const btn = document.getElementById("menuBtn");
    const drawer = document.getElementById("drawer");
    const scrim = document.getElementById("menuScrim");
    if (!btn || !drawer || !scrim) return;

    const page = () => document.querySelector("main");
    const open = () => {
      scrim.hidden = false; drawer.classList.add("open");
      btn.setAttribute("aria-expanded", "true");
      if (page()) page().inert = true;          // keep keyboard and screen readers inside the menu
      (drawer.querySelector("a, button") || drawer).focus();
    };
    const close = () => {
      if (!drawer.classList.contains("open")) return;
      scrim.hidden = true; drawer.classList.remove("open");
      btn.setAttribute("aria-expanded", "false");
      if (page()) page().inert = false;
      btn.focus();
    };
    btn.addEventListener("click", () => (drawer.classList.contains("open") ? close() : open()));
    scrim.addEventListener("click", close);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });

    const render = (session) => {
      const email = session && session.user && session.user.email;
      drawer.innerHTML =
        `<h2>Menu</h2>` +
        (email ? `<p class="who"></p>` : `<p class="who">For ${"pet owners"}</p>`) +
        `<a href="./">${svg("paw")}Pet profile</a>` +
        (email
          ? `<a href="edit.html">${svg("edit")}Edit profile</a><button class="item" id="menuSignOut" type="button">${svg("out")}Sign out</button>`
          : `<a href="edit.html">${svg("key")}Owner login</a>`);
      if (email) drawer.querySelector(".who").textContent = `Signed in as ${email}`;
      const so = document.getElementById("menuSignOut");
      if (so) so.addEventListener("click", async () => {
        await db.auth.signOut();
        close();
        document.dispatchEvent(new CustomEvent("pet:signedout"));
      });
    };

    render(null);
    if (db) {
      db.auth.getSession().then(({ data }) => render(data.session));
      db.auth.onAuthStateChange((_event, session) => setTimeout(() => render(session), 0));
    }
  };
})();

// No orphans: joins the last two words of each text block with a non-breaking space, so a word
// never sits alone on the last line. Runs in every browser: CSS `text-wrap: pretty` (styles.css)
// is not applied in all browsers and Chrome skips some short blocks. Re-runs when text changes.
(function () {
  const SEL = "p, li, h1, h2, h3, legend, label, .breed, .desc, .kv b, .kv span, .help, .status, .notice, .small, .btn-main, .btn-line, .who";
  const NBSP = " ";
  const fix = (el) => {
    if (el.closest("input, textarea, script, style, .ms")) return;
    // Last text node with real words in it.
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement.closest(".ms") || !n.textContent.trim() ? NodeFilter.FILTER_SKIP : NodeFilter.FILTER_ACCEPT),
    });
    let last = null;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) last = n;
    if (!last) return;
    const t = last.textContent;
    const m = t.match(/^([\s\S]*\S)[ \t]+(\S+\s*)$/);       // "...word1 word2" -> join the last space
    if (m && m[2].trim().length <= 14) {                       // don't glue very long words (could overflow)
      const joined = m[1] + NBSP + m[2];
      if (joined === t) return;
      last.textContent = joined;
      // If the two joined words don't fit side by side in this box, put the normal space back.
      // (Measured with word-breaking off, or the browser would split a word to make it "fit".)
      const box = last.parentElement;
      const boxes = [box, el].filter((b, i, a) => a.indexOf(b) === i);
      boxes.forEach((b) => (b.style.overflowWrap = "normal"));
      const tooWide = boxes.some((b) => b.scrollWidth > b.clientWidth + 1);
      boxes.forEach((b) => (b.style.overflowWrap = ""));
      if (tooWide) last.textContent = t;
      else joinedNodes.set(last, t);
    }
  };
  const joinedNodes = new Map();   // text node -> original text, so joins can be re-checked on resize
  const run = (root) => {
    if (root.nodeType !== 1) root = root.parentElement;
    if (!root) return;
    if (root.matches(SEL)) fix(root);
    root.querySelectorAll(SEL).forEach(fix);
    const up = root.closest(SEL);
    if (up && up !== root) fix(up);
  };
  let resizeTimer, observer;
  // Our own text edits also count as page changes; drop those so the script doesn't re-trigger itself.
  const quiet = (fn) => { fn(); if (observer) observer.takeRecords(); };
  const recheck = () => quiet(() => {
    joinedNodes.forEach((orig, node) => { if (node.isConnected) node.textContent = orig; });
    joinedNodes.clear();
    run(document.body);
  });
  const start = () => {
    observer = new MutationObserver((list) => quiet(() => list.forEach((m) => { m.addedNodes.forEach(run); run(m.target); })));
    quiet(() => run(document.body));
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(recheck, 150); });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();

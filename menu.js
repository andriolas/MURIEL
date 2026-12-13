// Flyout menu shared by index.html and edit.html.
// Call setupMenu(db) once the page has a Supabase client (or null if not set up).
// Pages can listen for the "pet:signedout" event to react to Sign out.
(function () {
  const ICONS = {
    paw:  '<path d="M12 13c2.5 0 5.5 3.5 5.5 5.7 0 1.5-1.2 2.3-2.7 2.3-1.2 0-1.9-.6-2.8-.6s-1.6.6-2.8.6c-1.5 0-2.7-.8-2.7-2.3C6.5 16.5 9.5 13 12 13Z"/><circle cx="6" cy="10" r="1.6"/><circle cx="9.5" cy="6.5" r="1.6"/><circle cx="14.5" cy="6.5" r="1.6"/><circle cx="18" cy="10" r="1.6"/>',
    key:  '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="M13.5 6.5l4 4"/>',
    out:  '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 16l-4-4 4-4M6 12h10"/>',
  };
  const svg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

  window.setupMenu = function (db) {
    const btn = document.getElementById("menuBtn");
    const drawer = document.getElementById("drawer");
    const scrim = document.getElementById("menuScrim");
    if (!btn || !drawer || !scrim) return;

    const open = () => {
      scrim.hidden = false; drawer.classList.add("open");
      btn.setAttribute("aria-expanded", "true");
      (drawer.querySelector("a, button") || drawer).focus();
    };
    const close = () => {
      scrim.hidden = true; drawer.classList.remove("open");
      btn.setAttribute("aria-expanded", "false");
    };
    btn.addEventListener("click", () => (drawer.classList.contains("open") ? close() : open()));
    scrim.addEventListener("click", close);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && drawer.classList.contains("open")) { close(); btn.focus(); } });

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

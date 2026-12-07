/* Shared App Shell Utilities + Docked Theme Switcher + Opt-in Draft Text Editor (?edit=1).
 *
 * 1. Docked Light/Dark Theme Switcher: mounts cleanly inside .app-bar .right, .ob-bar .right,
 *    .nav-right, or #authTopRight so it never overlaps page buttons or map controls.
 * 2. Keyboard & ARIA Popover Helpers: closes open dropdowns on Escape, keeps aria-expanded synced,
 *    and adds the <dialog closedby="any"> fallback for browsers without native closedBy.
 * 3. Live Auth & Cart Sync: syncs #profileMenu with /api/me (showing real signed-in account / shop
 *    dashboard + Sign out) and syncs cart badge counts from localStorage across screens.
 * 4. Draft "Edit text" Tool: gated behind ?edit=1 (or localStorage bazar-edit-tools=1) so live
 *    user pages stay clean and the 'E' key is never hijacked during normal browsing.
 */
(function () {
  var THEME_KEY = "bazar-theme";
  var PALETTE_KEY = "bazar-palette";   // "lime" (on light) or "contrast" (on dark)
  var AVATAR_KEY = "bazar-avatar";     // preview-mode profile picture (signed out)
  var CART_KEY = "bazar-cart";

  // The four brand themes offered in Account → Preferences.
  var VARIANTS = {
    cream:    { theme: "light", palette: null },
    night:    { theme: "dark",  palette: null },
    lime:     { theme: "light", palette: "lime" },
    contrast: { theme: "dark",  palette: "contrast" }
  };
  var THEME_COLORS = { cream: "#f4f0e6", night: "#10120e", lime: "#eef4cf", contrast: "#050505" };

  function readKey(k) { try { return localStorage.getItem(k); } catch { return null; } }
  function writeKey(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch {} }

  /** Palette only counts when it matches its base (lime needs light, contrast needs dark). */
  function paletteFor(resolved) {
    var p = readKey(PALETTE_KEY);
    if (p === "lime" && resolved === "light") return "lime";
    if (p === "contrast" && resolved === "dark") return "contrast";
    return null;
  }

  function ensureMeta(name, defaultContent) {
    var meta = document.querySelector('meta[name="' + name + '"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = name;
      meta.content = defaultContent;
      document.head.appendChild(meta);
    }
    return meta;
  }

  // Opt every screen into OS-level accessibility text scaling.
  ensureMeta("text-scale", "scale");

  function systemPrefersDark() {
    return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  }

  function currentResolvedTheme() {
    var stored = null;
    try { stored = localStorage.getItem(THEME_KEY); } catch {}
    if (stored === "dark" || stored === "light") return stored;
    return "light";
  }

  function applyTheme(storedOrNull) {
    var meta = ensureMeta("color-scheme", "light dark");
    var resolved = storedOrNull === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", resolved);
    meta.content = storedOrNull ? storedOrNull : "light dark";

    var palette = paletteFor(resolved);
    if (palette) document.documentElement.setAttribute("data-palette", palette);
    else document.documentElement.removeAttribute("data-palette");

    var themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.content = THEME_COLORS[palette || (resolved === "dark" ? "night" : "cream")];

    var btn = document.getElementById("themeToggleBtn");
    if (btn) {
      var label = resolved === "dark" ? "Switch to light mode" : "Switch to dark mode";
      btn.setAttribute("aria-label", label);
      btn.setAttribute("aria-pressed", String(resolved === "dark"));
      btn.innerHTML = resolved === "dark"
        ? '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>'
        : '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
    }

    // Propagate theme into any same-origin preview iframes (e.g. preview.html on Safari)
    document.querySelectorAll("iframe").forEach(function (frame) {
      try {
        if (frame.contentDocument && frame.contentDocument.documentElement) {
          var fr = frame.contentDocument.documentElement;
          fr.setAttribute("data-theme", resolved);
          if (palette) fr.setAttribute("data-palette", palette); else fr.removeAttribute("data-palette");
        }
      } catch {}
    });

    window.dispatchEvent(new CustomEvent("bazar-theme-change", { detail: { theme: resolved, palette: palette, variant: currentVariant() } }));
  }

  /** Which of the four themes is showing now ("cream", "night", "lime", "contrast"). */
  function currentVariant() {
    var resolved = currentResolvedTheme();
    return paletteFor(resolved) || (resolved === "dark" ? "night" : "cream");
  }

  /** True when the person has never picked a theme (it follows the device). */
  function followsDevice() {
    var t = readKey(THEME_KEY);
    return t !== "dark" && t !== "light";
  }

  /** Pick one of the four themes, or "system" to follow the device again. */
  function setThemeVariant(name) {
    if (name === "system") {
      writeKey(THEME_KEY, null);
      writeKey(PALETTE_KEY, null);
      applyTheme(null);
      return;
    }
    var v = VARIANTS[name];
    if (!v) return;
    writeKey(THEME_KEY, v.theme);
    writeKey(PALETTE_KEY, v.palette);
    applyTheme(v.theme);
  }

  var initialStored = null;
  try {
    var qTheme = new URLSearchParams(window.location.search).get("theme");
    if (qTheme === "dark" || qTheme === "light") initialStored = qTheme;
    else initialStored = localStorage.getItem(THEME_KEY);
  } catch {}
  if (initialStored !== "dark" && initialStored !== "light") initialStored = null;

  // Theme toggle button removed from top bar for a cleaner, noise-free light UI.
  var existingThemeBtn = document.getElementById("themeToggleBtn");
  if (existingThemeBtn && existingThemeBtn.parentNode) existingThemeBtn.parentNode.removeChild(existingThemeBtn);
  applyTheme(initialStored || "light");

  window.addEventListener("storage", function (ev) {
    if (ev.key === THEME_KEY || ev.key === PALETTE_KEY) {
      var t = readKey(THEME_KEY);
      applyTheme(t === "dark" || t === "light" ? t : null);
    }
    if (ev.key === AVATAR_KEY) paintLocalAvatar();
    if (ev.key === CART_KEY) syncSharedCartBadge();
  });
  if (window.matchMedia) {
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () {
      var st = null;
      try { st = localStorage.getItem(THEME_KEY); } catch {}
      if (!st) applyTheme(null);
    });
  }

  /* ───── Escape-to-close for all dropdowns + <dialog closedby="any"> fallback ───── */
  document.addEventListener("keydown", function (ev) {
    if (ev.key !== "Escape") return;
    document.querySelectorAll(".pop-menu.open, .lang-menu.open").forEach(function (menu) {
      menu.classList.remove("open");
      var wrap = menu.parentElement;
      var trigger = wrap && wrap.querySelector("button[aria-expanded]");
      if (trigger) trigger.setAttribute("aria-expanded", "false");
    });
  });

  if (typeof HTMLDialogElement !== "undefined" && !("closedBy" in HTMLDialogElement.prototype)) {
    var isOutsideDialog = function (event, dialog) {
      var rect = dialog.getBoundingClientRect();
      return event.clientX < rect.left || event.clientX > rect.right ||
             event.clientY < rect.top || event.clientY > rect.bottom;
    };
    document.querySelectorAll("dialog[closedby='any']").forEach(function (dialog) {
      if (dialog.__bazarClosedByBound) return;
      dialog.__bazarClosedByBound = true;
      var pressedOutside = false;
      dialog.addEventListener("pointerdown", function (event) {
        pressedOutside = isOutsideDialog(event, dialog);
      });
      dialog.addEventListener("pointerup", function (event) {
        if (pressedOutside && isOutsideDialog(event, dialog)) dialog.close();
      });
    });
  }

  /* ───── Shared Cart Count Badge Sync across screens ───── */
  function syncSharedCartBadge() {
    try {
      if (!localStorage.getItem("bazar-cart-v2")) {
        var legacy = JSON.parse(localStorage.getItem(CART_KEY) || "null");
        if (
          Array.isArray(legacy) &&
          legacy.length === 2 &&
          !legacy[0].shopSlug &&
          !legacy[1].shopSlug &&
          /chocolate fudge cake/i.test(legacy[0].title || "") &&
          /roasted beans/i.test(legacy[1].title || "")
        ) {
          localStorage.removeItem(CART_KEY);
        }
        localStorage.setItem("bazar-cart-v2", "1");
      }
    } catch {}
    var badge = document.getElementById("sharedCartBadge");
    if (!badge) return;
    try {
      var raw = localStorage.getItem(CART_KEY);
      var list = raw ? JSON.parse(raw) : null;
      var count = Array.isArray(list)
        ? list.reduce(function (s, it) { return s + (Number(it && it.qty) || 0); }, 0)
        : 0;
      badge.textContent = String(count);
      badge.style.display = count > 0 ? "grid" : "none";
    } catch {}
  }
  syncSharedCartBadge();

  /* ───── Shared Account Menu (#profileMenu): profile picture, clickable Account header ───── */
  function safeImg(url) {
    return typeof url === "string" &&
      /^(https:\/\/|data:image\/(png|jpeg|webp);base64,)/.test(url) &&
      !/["'<>\s]/.test(url) ? url : "";
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[<>&"]/g, ""); }
  function initialsOf(name) {
    return String(name || "").trim().split(/\s+/).map(function (w) { return w.charAt(0); }).join("").slice(0, 2).toUpperCase();
  }
  function paintAvatar(btn, url, fallbackText) {
    if (!btn) return;
    if (btn.__bazarOrig == null) btn.__bazarOrig = btn.innerHTML;
    var src = safeImg(url);
    if (src) btn.innerHTML = '<img alt="" src="' + src + '">';
    else if (fallbackText) btn.textContent = fallbackText;
    else btn.innerHTML = btn.__bazarOrig;
  }

  var signedInMe = null;
  /** Signed out (preview mode): show the picture saved on this device, if any. */
  function paintLocalAvatar() {
    if (signedInMe) return;
    var local = readKey(AVATAR_KEY);
    document.querySelectorAll(".profile-btn").forEach(function (b) { paintAvatar(b, local, ""); });
  }
  paintLocalAvatar();

  var profileMenu = document.getElementById("profileMenu");
  if (profileMenu) {
    fetch("/api/me")
      .then(function (r) { return r.json(); })
      .then(function (me) {
        if (!me || !me.signedIn) {
          try { localStorage.removeItem("bazar-signed-in"); } catch (e) {}
          return;
        }
        try { localStorage.setItem("bazar-signed-in", "1"); } catch (e) {}
        signedInMe = me;
        var email = (me.user && me.user.email) || me.email || "";
        var btn = profileMenu.parentElement && profileMenu.parentElement.querySelector(".profile-btn");
        // Just the customer's name: profile name, then the Google/sign-in name, then the part before "@".
        var displayName = (me.profile && me.profile.full_name) || (me.user && me.user.name) ||
          (me.shop && me.shop.name) || (email ? email.split("@")[0] : "") || "My account";
        var initials = initialsOf(displayName);
        var avatar = safeImg(me.profile && me.profile.avatar_url);
        if (btn) {
          paintAvatar(btn, avatar, initials);
          btn.setAttribute("aria-label", "Account menu (" + displayName + ")");
        }
        var extra = "";
        if (me.shop) {
          extra += '<a href="/dashboard">My Shop Dashboard</a>';
          extra += '<a href="/s/' + encodeURIComponent(me.shop.slug) + '">View Public Shop ↗</a>';
        } else {
          extra += '<a href="/onboarding">Open a Shop on BizKonet</a>';
        }
        profileMenu.innerHTML =
          // The header is a real link: tap your name to manage your account.
          '<a href="/account" style="gap:10px;padding:8px 10px;border-bottom:1px solid var(--line);border-radius:10px 10px 4px 4px;margin-bottom:4px;">' +
            '<span style="width:36px;height:36px;border-radius:999px;background:var(--black);color:var(--lime);display:grid;place-items:center;font-size:12px;font-weight:700;flex:none;overflow:hidden;">' +
              (avatar ? '<img alt="" src="' + avatar + '" style="width:100%;height:100%;object-fit:cover;">' : esc(initials)) +
            '</span>' +
            '<span style="min-width:0;display:block;">' +
              '<b style="display:block;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(displayName) + '</b>' +
              '<span style="font-size:11px;font-weight:700;color:var(--lime-ink);display:block;">Manage account →</span>' +
            '</span>' +
          '</a>' +
          '<a href="/account">Account &amp; Settings</a>' +
          extra +
          '<a href="/index.html?filter=saved#pickedProducts">Saved Items</a>' +
          '<a href="/index.html?drawer=orders">My Orders &amp; Cart</a>' +
          '<a href="/resell?view=escrow">My Resell &amp; Escrow</a>' +
          '<div class="pop-sep"></div>' +
          '<button type="button" id="sharedSignOutBtn" style="color:#b83232;">Sign out</button>';
        var so = document.getElementById("sharedSignOutBtn");
        if (so) {
          so.onclick = function () {
            try { localStorage.removeItem("bazar-signed-in"); } catch (e) {}
            fetch("/api/auth/sign-out", { method: "POST" }).finally(function () {
              window.location.reload();
            });
          };
        }
      })
      .catch(function () {});
  }

  /* ───── Installable app (PWA): service worker + "Install Bazar" prompt ─────
     Android/desktop Chrome & Edge: our own banner, then the browser's install dialog.
     iPhone/iPad Safari: a short "Share → Add to Home Screen" tip (Safari has no install button).
     "Not now" hides it for 14 days. Never shown inside the installed app or preview frames. */
  var INSTALL_DISMISS_KEY = "bazar-install-dismissed";
  var deferredInstall = null;
  var isTopWindow = window.self === window.top;
  var isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

  function isStandalone() {
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
  }
  function isIosSafari() {
    var ua = navigator.userAgent || "";
    var ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  }
  function installSnoozed() {
    var at = Number(readKey(INSTALL_DISMISS_KEY) || 0);
    return at && Date.now() - at < 14 * 24 * 60 * 60 * 1000;
  }
  function tr(s) { return window.bazarT ? window.bazarT(s) : s; }

  // Service worker: register on HTTPS and localhost so PWA installability works everywhere.
  if ("serviceWorker" in navigator && isTopWindow && (location.protocol === "https:" || isLocal)) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/sw.js").catch(function () {});
    });
  }

  function hideInstallBanner() {
    var el = document.getElementById("installBanner");
    if (!el) return;
    el.classList.remove("show");
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
  }
  function snoozeInstall() { writeKey(INSTALL_DISMISS_KEY, String(Date.now())); hideInstallBanner(); }

  function showInstallBanner(mode) {
    if (!isTopWindow || isStandalone() || document.getElementById("installBanner")) return;
    var el = document.createElement("div");
    el.id = "installBanner";
    el.className = "install-banner";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-labelledby", "installTitle");
    el.setAttribute("data-editor", "");
    var body = mode === "ios"
      ? tr("Tap the Share button, then “Add to Home Screen”.")
      : tr("Faster shopping, works on a weak connection, opens full screen.");
    el.innerHTML =
      '<div class="install-brand-row">' +
        '<img class="install-wordmark" src="/icons/bizkonet-logo-dark.png?v=7" alt="BizKonet">' +
      '</div>' +
      '<span class="install-copy"><b id="installTitle">' + tr("Install the BizKonet app") + '</b><span>' + body + '</span></span>' +
      '<span class="install-actions">' +
        (mode === "ios"
          ? '<button type="button" class="install-yes" data-act="ok">' + tr("Got it") + '</button>'
          : '<button type="button" class="install-yes" data-act="install">' + tr("Install") + '</button>' +
            '<button type="button" class="install-no" data-act="later">' + tr("Not now") + '</button>') +
      '</span>' +
      '<button type="button" class="install-x" data-act="later" aria-label="' + tr("Close") + '">✕</button>';
    el.addEventListener("click", function (e) {
      var act = e.target.closest("[data-act]");
      if (!act) return;
      var a = act.getAttribute("data-act");
      if (a === "install") promptInstall();
      else snoozeInstall();
    });
    document.body.appendChild(el);
    requestAnimationFrame(function () { el.classList.add("show"); });
  }

  /** Opens the browser's install dialog. Returns a promise of true when installed. */
  function promptInstall() {
    if (!deferredInstall) {
      if (isIosSafari() && !isStandalone()) { showInstallBanner("ios"); }
      return Promise.resolve(false);
    }
    var ev = deferredInstall;
    deferredInstall = null;
    hideInstallBanner();
    ev.prompt();
    return ev.userChoice.then(function (choice) {
      if (choice && choice.outcome !== "accepted") writeKey(INSTALL_DISMISS_KEY, String(Date.now()));
      window.dispatchEvent(new CustomEvent("bazar-install-change"));
      return !!(choice && choice.outcome === "accepted");
    }).catch(function () { return false; });
  }

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();               // we show our own branded banner instead
    deferredInstall = e;
    window.dispatchEvent(new CustomEvent("bazar-install-change"));
    if (!installSnoozed()) setTimeout(function () { showInstallBanner("prompt"); }, 2000);
  });
  window.addEventListener("appinstalled", function () {
    deferredInstall = null;
    hideInstallBanner();
    window.dispatchEvent(new CustomEvent("bazar-install-change"));
  });
  if (isIosSafari() && !isStandalone() && !installSnoozed() && isTopWindow) {
    setTimeout(function () { showInstallBanner("ios"); }, 4500);
  }

  window.BazarShell = {
    canInstall: function () { return !!deferredInstall || (isIosSafari() && !isStandalone()); },
    isInstalled: isStandalone,
    promptInstall: promptInstall,
    currentTheme: currentResolvedTheme,
    applyTheme: applyTheme,
    currentVariant: currentVariant,
    followsDevice: followsDevice,
    setThemeVariant: setThemeVariant,
    localAvatar: function () { return safeImg(readKey(AVATAR_KEY)); },
    setLocalAvatar: function (dataUrl) { writeKey(AVATAR_KEY, safeImg(dataUrl) || null); paintLocalAvatar(); },
    paintAvatar: function (url, name) {
      document.querySelectorAll(".profile-btn").forEach(function (b) { paintAvatar(b, url, initialsOf(name)); });
    },
    syncCartBadge: syncSharedCartBadge
  };

  /* ───── Official BizKonet. Brand Lockup across every .logo / .auth-logo ───── */
  function hasDarkSurface(el) {
    try {
      var bg = window.getComputedStyle(el).backgroundColor || "";
      var m = bg.match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)/);
      if (!m) return false;
      var alpha = m[4] === undefined ? 1 : parseFloat(m[4]);
      if (alpha < 0.4) return false;
      var lum = 0.299 * parseInt(m[1], 10) + 0.587 * parseInt(m[2], 10) + 0.114 * parseInt(m[3], 10);
      return lum < 80;
    } catch { return false; }
  }
  function syncBrandLogoImgs() {
    var isDark = document.documentElement.getAttribute("data-theme") === "dark";
    document.querySelectorAll('a.logo, .auth-logo, [data-text="bar.logo"]').forEach(function (el) {
      el.removeAttribute("data-text");
      el.setAttribute("aria-label", "BizKonet Home");
      var useDarkLogo = isDark || hasDarkSurface(el);
      var src = useDarkLogo ? "/icons/bizkonet-logo-dark.png?v=7" : "/icons/bizkonet-logo-light.png?v=7";
      var h = el.classList.contains("auth-logo") ? "40px" : "34px";
      var img = el.querySelector("img");
      if (img) {
        if (img.getAttribute("src") !== src) img.setAttribute("src", src);
        img.style.height = h;
      } else {
        el.innerHTML = '<img src="' + src + '" alt="BizKonet" style="height:' + h + ';width:auto;display:block;">';
      }
    });
  }
  syncBrandLogoImgs();
  window.addEventListener("bazar-theme-change", syncBrandLogoImgs);

  /* ───── Saved Copy Overrides (always applied if previously saved) ───── */
  function KEY() {
    var l = "en";
    try { l = localStorage.getItem("bazar-lang") || "en"; } catch {}
    return "bazar-text:" + location.pathname + (l === "en" ? "" : ":" + l);
  }
  var nodes = Array.prototype.slice.call(document.querySelectorAll("[data-text]"));
  var saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY()) || "{}"); } catch {}
  nodes.forEach(function (n) {
    var k = n.getAttribute("data-text");
    if (saved[k] != null) n.innerHTML = saved[k];
  });

  /* ───── Opt-in Draft "Edit text" Tool (only when ?edit=1 or bazar-edit-tools=1) ───── */
  var editEnabled = false;
  try {
    var params = new URLSearchParams(window.location.search);
    if (params.get("edit") === "1") editEnabled = true;
    else if (params.get("edit") === "0") {
      localStorage.removeItem("bazar-edit-tools");
      editEnabled = false;
    } else if (localStorage.getItem("bazar-edit-tools") === "1") {
      editEnabled = true;
    }
  } catch {}

  if (!editEnabled) return;

  var style = document.createElement("style");
  style.textContent =
    "body.editing [data-text]{outline:2px dashed #d4f53c;outline-offset:3px;border-radius:4px;position:relative;cursor:text}" +
    "body.editing [data-text]:focus{outline-style:solid;background:rgb(212 245 60/.15)}" +
    "body.editing [data-text]::after{content:attr(data-text);position:absolute;left:-2px;top:-22px;font:600 10px/14px Inter,sans-serif;" +
    "background:#d4f53c;color:#0e0e0c;padding:2px 6px;border-radius:4px;white-space:nowrap;pointer-events:none;z-index:50;letter-spacing:0;text-transform:none}" +
    "#edit-bar{position:fixed;left:16px;bottom:calc(var(--tab-bar,0px) + env(safe-area-inset-bottom) + 12px);z-index:100;display:flex;gap:8px;font:600 13px/16px Inter,sans-serif}" +
    "#edit-bar button{border:0;border-radius:999px;padding:12px 16px;cursor:pointer;box-shadow:0 4px 12px rgb(14 14 12/.25)}" +
    "#edit-bar .on{background:#d4f53c;color:#0e0e0c}#edit-bar .off{background:#0e0e0c;color:#d4f53c;border:1px solid rgba(212,245,60,.35)}" +
    "#edit-bar .ghost{background:#fbf8f1;color:#0e0e0c}#edit-bar .hide{display:none}";
  document.head.appendChild(style);

  var bar = document.createElement("div");
  bar.id = "edit-bar";
  bar.setAttribute("data-editor", "");
  bar.innerHTML =
    '<button type="button" class="ghost hide" data-act="reset">Reset</button>' +
    '<button type="button" class="ghost hide" data-act="save">Save page</button>' +
    '<button type="button" class="off" data-act="toggle">Edit text</button>';
  document.body.appendChild(bar);

  var toggleBtn = bar.querySelector('[data-act="toggle"]');
  var extra = bar.querySelectorAll(".ghost");
  var on = false;

  function setMode(next) {
    on = next;
    document.body.classList.toggle("editing", on);
    nodes.forEach(function (n) { n.contentEditable = on ? "true" : "false"; n.spellcheck = on; });
    toggleBtn.textContent = on ? "Done" : "Edit text";
    toggleBtn.className = on ? "on" : "off";
    extra.forEach(function (b) { b.classList.toggle("hide", !on); });
  }

  function remember() {
    var out = {};
    nodes.forEach(function (n) { out[n.getAttribute("data-text")] = n.innerHTML; });
    try { localStorage.setItem(KEY(), JSON.stringify(out)); } catch {}
  }

  document.addEventListener("click", function (e) {
    if (on && e.target.closest("a,button") && !e.target.closest("[data-editor]")) e.preventDefault();
  }, true);
  document.addEventListener("input", function (e) {
    if (e.target.closest && e.target.closest("[data-text]")) remember();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && on && e.target.closest("[data-text]")) { e.preventDefault(); e.target.blur(); }
    if ((e.key === "e" || e.key === "E") && !on && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) setMode(true);
    if (e.key === "Escape" && on) setMode(false);
  });

  bar.addEventListener("click", function (e) {
    var act = e.target.getAttribute("data-act");
    if (act === "toggle") setMode(!on);
    if (act === "reset" && confirm("Put back the original words on this page?")) {
      try { localStorage.removeItem(KEY()); } catch {}
      location.reload();
    }
    if (act === "save") {
      setMode(false);
      var copy = document.documentElement.cloneNode(true);
      copy.querySelectorAll("[data-editor]").forEach(function (n) { n.remove(); });
      copy.querySelectorAll("[contenteditable]").forEach(function (n) {
        n.removeAttribute("contenteditable"); n.removeAttribute("spellcheck");
      });
      copy.querySelector("body").classList.remove("editing");
      copy.querySelectorAll("style").forEach(function (s) { if (s.textContent.indexOf("#edit-bar") > -1) s.remove(); });
      var html = "<!doctype html>\n" + copy.outerHTML;
      var a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([html], { type: "text/html" }));
      a.download = (location.pathname.split("/").pop() || "index.html");
      a.click();
    }
  });
})();

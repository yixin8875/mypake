// Light Back / Forward / Home bar for `navigation_buttons`.
//
// Injected only when the packaged app sets `navigation_buttons: true`, so an
// app that does not ask for it never parses this file. The buttons call the
// same native history step as the macOS Navigation menu, which keeps working
// on a blank error page where `history.back()` cannot run.
//
// Four light presentations share one icon bar:
//   tab     a 5px hairline at the page edge; hovering it opens the bar
//   hot     no pixels at rest; a 48x48 corner zone opens the bar
//   ghost   faint icons always visible, ink or white by the page's surface
//   reveal  hidden until a navigation, then shown for 2.4s
// `classic` keeps the original dark pill for apps that prefer it.
// `navigation_bar_position` moves the whole thing to a corner or bottom center.
(function () {
  if (window.top !== window) return;
  if (window.__pakeNavBarInstalled) return;
  window.__pakeNavBarInstalled = true;

  var config = window.pakeConfig || {};
  var STYLES = ["tab", "hot", "ghost", "reveal", "classic"];
  var POSITIONS = [
    "bottom_left",
    "bottom_right",
    "top_left",
    "top_right",
    "bottom_center",
  ];
  var style = STYLES.indexOf(config.navigation_bar_style) >= 0
    ? config.navigation_bar_style
    : "tab";
  var position = POSITIONS.indexOf(config.navigation_bar_position) >= 0
    ? config.navigation_bar_position
    : "bottom_left";
  var revealStyle = style === "reveal";
  var interactive = style === "tab" || style === "hot" || revealStyle;

  function nativeInvoke(action) {
    var invoke = window.__PAKE_NATIVE__ && window.__PAKE_NATIVE__.core
      ? window.__PAKE_NATIVE__.core.invoke
      : null;
    if (!invoke) {
      fallback(action);
      return;
    }
    invoke("webview_navigate", { action: action }).catch(function () {
      fallback(action);
    });
  }

  function fallback(action) {
    if (action === "back") {
      window.history.back();
    } else if (action === "forward") {
      window.history.forward();
    } else if (action === "home") {
      var url = window.pakeConfig && window.pakeConfig.url;
      if (url) window.location.href = url;
    }
  }

  var CSS =
    ":host{position:fixed;z-index:2147483647;width:0;height:0;display:block;" +
    "pointer-events:none;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI'," +
    "'PingFang SC','Microsoft YaHei',sans-serif;--fg:rgba(43,34,29,.82);" +
    "--fg-strong:rgba(43,34,29,.94);--fg-off:rgba(43,34,29,.26);" +
    "--ghost:rgba(43,34,29,.32);--ghost-off:rgba(43,34,29,.14);" +
    "--bar-bg:rgba(250,247,240,.55);--bar-border:rgba(43,34,29,.08);" +
    "--bar-shadow:0 2px 10px rgba(43,34,29,.07);--divider:rgba(43,34,29,.14);" +
    "--hover:rgba(43,34,29,.07);--tab:rgba(43,34,29,.16);}" +
    ":host([data-theme='dark']){--fg:rgba(255,255,255,.84);" +
    "--fg-strong:rgba(255,255,255,.96);--fg-off:rgba(255,255,255,.3);" +
    "--ghost:rgba(255,255,255,.35);--ghost-off:rgba(255,255,255,.16);" +
    "--bar-bg:rgba(18,18,20,.35);--bar-border:rgba(255,255,255,.1);" +
    "--bar-shadow:0 2px 10px rgba(0,0,0,.18);--divider:rgba(255,255,255,.16);" +
    "--hover:rgba(255,255,255,.1);--tab:rgba(255,255,255,.18);}" +
    "*,*::before,*::after{box-sizing:border-box;}" +
    ".bar{position:absolute;display:flex;align-items:center;gap:2px;padding:3px;" +
    "border-radius:10px;background:var(--bar-bg);border:1px solid var(--bar-border);" +
    "box-shadow:var(--bar-shadow);backdrop-filter:blur(10px);" +
    "-webkit-backdrop-filter:blur(10px);opacity:0;pointer-events:none;" +
    "transform:translateY(3px);transition:opacity .16s ease,transform .16s ease;}" +
    ":host([data-pos='bottom_left']) .bar{left:0;bottom:0;}" +
    ":host([data-pos='bottom_right']) .bar{right:0;bottom:0;}" +
    ":host([data-pos='top_left']) .bar{left:0;top:0;transform:translateY(-3px);}" +
    ":host([data-pos='top_right']) .bar{right:0;top:0;transform:translateY(-3px);}" +
    ":host([data-pos='bottom_center']) .bar{left:0;bottom:0;" +
    "transform:translate(-50%,3px);}" +
    ":host(.open) .bar,:host(:focus-within) .bar,.bar.always{opacity:1;" +
    "pointer-events:auto;transform:translateY(0);}" +
    ":host(.open[data-pos='bottom_center']) .bar," +
    ":host(:focus-within[data-pos='bottom_center']) .bar," +
    ":host([data-pos='bottom_center']) .bar.always{transform:translate(-50%,0);}" +
    ".bar button{appearance:none;width:28px;height:28px;display:grid;" +
    "place-items:center;padding:0;border:0;border-radius:7px;background:transparent;" +
    "color:var(--fg);cursor:pointer;-webkit-tap-highlight-color:transparent;" +
    "transition:background .14s ease,color .14s ease;}" +
    ".bar button svg{width:16px;height:16px;display:block;}" +
    ".bar button.is-disabled{color:var(--fg-off);cursor:default;}" +
    ".bar button:not(.is-disabled):hover{background:var(--hover);}" +
    ".bar button:focus-visible,.tab:focus-visible{outline:2px solid #2FAE84;" +
    "outline-offset:2px;}" +
    ".divider{width:1px;height:14px;margin:0 2px;background:var(--divider);}" +
    ".bar.ghost{background:none;border:0;box-shadow:none;backdrop-filter:none;" +
    "-webkit-backdrop-filter:none;padding:0;gap:6px;}" +
    ".bar.ghost button{color:var(--ghost);}" +
    ".bar.ghost button.is-disabled{color:var(--ghost-off);}" +
    ".bar.ghost:hover button:not(.is-disabled){color:var(--fg-strong);}" +
    ".bar.ghost .divider{opacity:.6;}" +
    ".bar.classic{--fg:rgba(255,255,255,.92);--fg-off:rgba(255,255,255,.3);" +
    "--divider:rgba(255,255,255,.16);--hover:rgba(255,255,255,.12);" +
    "background:rgba(24,24,27,.88);border-color:rgba(255,255,255,.12);" +
    "box-shadow:0 6px 20px rgba(0,0,0,.25);opacity:.9;}" +
    ".bar.classic button{width:30px;height:26px;}" +
    ".bar.classic:hover{opacity:1;}" +
    ".tab{appearance:none;padding:0;border:0;position:absolute;background:var(--tab);" +
    "pointer-events:auto;cursor:pointer;transition:opacity .14s ease;}" +
    ":host([data-pos='bottom_left']) .tab{left:-14px;bottom:6px;width:5px;" +
    "height:34px;border-radius:0 3px 3px 0;}" +
    ":host([data-pos='bottom_right']) .tab{right:-14px;bottom:6px;width:5px;" +
    "height:34px;border-radius:3px 0 0 3px;}" +
    ":host([data-pos='top_left']) .tab{left:-14px;top:6px;width:5px;" +
    "height:34px;border-radius:0 3px 3px 0;}" +
    ":host([data-pos='top_right']) .tab{right:-14px;top:6px;width:5px;" +
    "height:34px;border-radius:3px 0 0 3px;}" +
    ":host([data-pos='bottom_center']) .tab{left:0;bottom:-14px;width:34px;" +
    "height:5px;border-radius:3px 3px 0 0;transform:translateX(-50%);}" +
    ":host(.open) .tab,:host(:focus-within) .tab{opacity:0;pointer-events:none;}" +
    ":host([data-style='hot']) .tab,:host([data-style='ghost']) .tab," +
    ":host([data-style='reveal']) .tab,:host([data-style='classic']) .tab{" +
    "display:none;}" +
    ".hit{position:absolute;pointer-events:auto;background:transparent;}" +
    ":host([data-pos='bottom_left']) .hit{left:-14px;bottom:-14px;" +
    "width:38px;height:46px;}" +
    ":host([data-pos='bottom_right']) .hit{right:-14px;bottom:-14px;" +
    "width:38px;height:46px;}" +
    ":host([data-pos='top_left']) .hit{left:-14px;top:-14px;width:38px;height:46px;}" +
    ":host([data-pos='top_right']) .hit{right:-14px;top:-14px;" +
    "width:38px;height:46px;}" +
    ":host([data-pos='bottom_center']) .hit{left:0;bottom:-14px;width:150px;" +
    "height:46px;transform:translateX(-50%);}" +
    ":host([data-style='ghost']) .hit,:host([data-style='classic']) .hit{" +
    "display:none;}";

  var host = document.createElement("div");
  host.id = "pake-nav-bar";
  host.setAttribute("data-pos", position);
  host.setAttribute("data-style", style);
  host.setAttribute("data-theme", "light");
  // `all:initial` resets every property inline, and inline beats a `:host`
  // rule, so the anchored corner has to be written inline as well.
  var INSETS = {
    bottom_left: "left:14px;bottom:14px;",
    bottom_right: "right:14px;bottom:14px;",
    top_left: "left:14px;top:14px;",
    top_right: "right:14px;top:14px;",
    bottom_center: "left:50%;bottom:14px;",
  };
  host.style.cssText =
    "all:initial;display:block;position:fixed;z-index:2147483647;width:0;" +
    "height:0;margin:0;padding:0;border:0;background:transparent;" +
    "pointer-events:none;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI'," +
    "'PingFang SC','Microsoft YaHei',sans-serif;" +
    INSETS[position];

  var shadow = host.attachShadow({ mode: "open" });
  var sheet = null;
  try {
    if (typeof CSSStyleSheet === "function") {
      sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      shadow.adoptedStyleSheets = [sheet];
    }
  } catch (error) {
    sheet = null;
  }
  if (!sheet) {
    var styleTag = document.createElement("style");
    styleTag.textContent = CSS;
    shadow.appendChild(styleTag);
  }

  function makeIcon(path) {
    var namespace = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(namespace, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.6");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    var stroke = document.createElementNS(namespace, "path");
    stroke.setAttribute("d", path);
    svg.appendChild(stroke);
    return svg;
  }

  var tab = document.createElement("button");
  tab.type = "button";
  tab.className = "tab";
  tab.title = "页面导航";
  tab.setAttribute("aria-label", "显示页面导航");
  shadow.appendChild(tab);

  var hit = document.createElement("div");
  hit.className = "hit";
  hit.setAttribute("aria-hidden", "true");
  shadow.appendChild(hit);

  var bar = document.createElement("div");
  bar.className = "bar";
  bar.setAttribute("role", "toolbar");
  bar.setAttribute("aria-label", "页面导航");
  if (style === "ghost") bar.classList.add("ghost", "always");
  if (style === "classic") bar.classList.add("classic", "always");
  shadow.appendChild(bar);

  function makeButton(label, iconPath, action) {
    var button = document.createElement("button");
    button.type = "button";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.appendChild(makeIcon(iconPath));
    button.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      if (button.disabled) return;
      nativeInvoke(action);
    });
    bar.appendChild(button);
    return button;
  }

  var back = makeButton("返回上一页", "M15 18l-6-6 6-6", "back");
  var forward = makeButton("前进下一页", "M9 18l6-6-6-6", "forward");
  var divider = document.createElement("span");
  divider.className = "divider";
  bar.appendChild(divider);
  makeButton("回到首页", "M3 10.5L12 3l9 7.5M5 9.5V21h14V9.5", "home");

  var state = { back: false, forward: false };
  var received = false;
  var settled = false;
  var themeDark = null;
  var closeTimer = 0;
  var hovering = false;

  function setOpen(open) {
    if (open) {
      clearTimeout(closeTimer);
      detectTheme();
    }
    host.classList.toggle("open", open);
  }

  function open() {
    hovering = true;
    setOpen(true);
  }

  function closeSoon(delay) {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(function () {
      if (!hovering) setOpen(false);
    }, delay);
  }

  function revealFor(delay) {
    setOpen(true);
    clearTimeout(closeTimer);
    closeTimer = setTimeout(function () {
      if (!hovering) setOpen(false);
    }, delay);
  }

  function parseColor(value) {
    var match = /^rgba?\(([^)]+)\)$/.exec(value || "");
    if (!match) return null;
    var parts = match[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    if (parts.length < 3) return null;
    return {
      r: parts[0],
      g: parts[1],
      b: parts[2],
      a: parts.length > 3 ? parts[3] : 1,
    };
  }

  function surfaceIsDark() {
    var elements = [document.body, document.documentElement];
    for (var index = 0; index < elements.length; index += 1) {
      var element = elements[index];
      if (!element) continue;
      var color = parseColor(getComputedStyle(element).backgroundColor);
      if (color && color.a >= 0.35) {
        return (
          (0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b) / 255 <
          0.42
        );
      }
    }
    return !!(
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
    );
  }

  function detectTheme(force) {
    var dark = surfaceIsDark();
    if (!force && dark === themeDark) return;
    themeDark = dark;
    host.setAttribute("data-theme", dark ? "dark" : "light");
  }

  function render() {
    back.disabled = !state.back;
    forward.disabled = !state.forward;
    back.classList.toggle("is-disabled", !state.back);
    forward.classList.toggle("is-disabled", !state.forward);
    var visible = state.back || state.forward;
    host.style.display = visible ? "block" : "none";
    if (!visible) setOpen(false);
  }

  function applyState(next) {
    var changed =
      next.back !== state.back || next.forward !== state.forward;
    state.back = next.back === true;
    state.forward = next.forward === true;
    render();
    if (revealStyle && settled && changed && (state.back || state.forward)) {
      revealFor(2400);
    }
    settled = true;
  }

  // Called by nav_overlay.rs with WebView2's CanGoBack / CanGoForward.
  window.__pakeNavState = function (next) {
    if (!next) return;
    received = true;
    applyState(next);
  };

  function hoverTarget(element) {
    element.addEventListener("mouseenter", function () {
      if (interactive) open();
    });
    element.addEventListener("mouseleave", function () {
      if (!interactive) return;
      hovering = false;
      closeSoon(260);
    });
  }

  hoverTarget(hit);
  hoverTarget(tab);
  hoverTarget(bar);

  function toggleFromTouch(event) {
    if (!interactive) return;
    if (event.pointerType === "mouse") return;
    event.preventDefault();
    event.stopPropagation();
    if (host.classList.contains("open")) {
      hovering = false;
      setOpen(false);
    } else {
      open();
    }
  }

  hit.addEventListener("pointerdown", toggleFromTouch);
  tab.addEventListener("pointerdown", toggleFromTouch);

  tab.addEventListener("click", function (event) {
    event.preventDefault();
    setOpen(true);
    if (event.detail === 0) back.focus();
  });

  document.addEventListener(
    "pointerdown",
    function (event) {
      if (!interactive) return;
      var path = event.composedPath ? event.composedPath() : [];
      if (path.indexOf(host) >= 0) return;
      hovering = false;
      setOpen(false);
    },
    true
  );

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      hovering = false;
      setOpen(false);
    }
  });

  function watchTheme() {
    detectTheme(true);
    if (document.body) {
      var timer = 0;
      var observer = new MutationObserver(function () {
        clearTimeout(timer);
        timer = setTimeout(function () {
          detectTheme(true);
        }, 120);
      });
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class", "style", "data-theme"],
      });
      observer.observe(document.body, {
        attributes: true,
        attributeFilter: ["class", "style", "data-theme"],
      });
    }
    if (window.matchMedia) {
      var media = window.matchMedia("(prefers-color-scheme: dark)");
      if (media.addEventListener) {
        media.addEventListener("change", function () {
          detectTheme(true);
        });
      }
    }
  }

  function attach() {
    if (!document.body) return;
    document.body.appendChild(host);
    watchTheme();
    render();
  }

  if (document.body) {
    attach();
  } else {
    document.addEventListener("DOMContentLoaded", attach);
  }

  // Linux has no native history-state event wired up yet, so show the bar and
  // let the buttons report whether the step was possible. Windows always gets
  // a state from the native side, so it never falls back here.
  setTimeout(function () {
    var platform =
      (navigator.userAgentData && navigator.userAgentData.platform) ||
      navigator.platform ||
      "";
    if (!received && !/win|mac/i.test(platform)) {
      window.__pakeNavState({ back: true, forward: true });
    }
  }, 900);
})();

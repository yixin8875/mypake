// Floating Back / Forward / Home bar for `navigation_buttons`.
//
// Injected only when the packaged app sets `navigation_buttons: true`, so an
// app that does not ask for it never parses this file. The buttons call the
// same native history step as the macOS Navigation menu, which keeps working
// on a blank error page where `history.back()` cannot run.
//
// Windows reports whether each direction is available through the WebView2
// `HistoryChanged` event (see nav_overlay.rs). The bar stays hidden until a
// direction is available, so it does not cover the page's own header at home.
(function () {
  if (window.top !== window) return;
  if (window.__pakeNavBarInstalled) return;
  window.__pakeNavBarInstalled = true;

  function nativeInvoke(action) {
    const invoke = window.__PAKE_NATIVE__?.core?.invoke;
    if (!invoke) {
      fallback(action);
      return;
    }
    invoke("webview_navigate", { action }).catch(function () {
      fallback(action);
    });
  }

  function fallback(action) {
    if (action === "back") {
      window.history.back();
    } else if (action === "forward") {
      window.history.forward();
    } else if (action === "home") {
      const url = window.pakeConfig?.url;
      if (url) window.location.href = url;
    }
  }

  function setStyles(element, styles) {
    for (const name in styles) element.style[name] = styles[name];
  }

  function makeIcon(path) {
    const namespace = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(namespace, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    setStyles(svg, { width: "16px", height: "16px", display: "block" });
    const stroke = document.createElementNS(namespace, "path");
    stroke.setAttribute("d", path);
    svg.appendChild(stroke);
    return svg;
  }

  const host = document.createElement("div");
  host.id = "pake-nav-bar";
  setStyles(host, {
    position: "fixed",
    left: "12px",
    bottom: "12px",
    zIndex: "2147483647",
    display: "none",
    pointerEvents: "none",
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
  });

  const shadow = host.attachShadow({ mode: "open" });
  const bar = document.createElement("div");
  setStyles(bar, {
    display: "flex",
    alignItems: "center",
    gap: "2px",
    padding: "3px",
    borderRadius: "10px",
    background: "rgba(24, 24, 27, 0.88)",
    border: "1px solid rgba(255, 255, 255, 0.12)",
    boxShadow: "0 6px 20px rgba(0, 0, 0, 0.25)",
    pointerEvents: "auto",
    opacity: "0.72",
    transition: "opacity 0.15s ease",
  });
  bar.addEventListener("mouseenter", function () {
    bar.style.opacity = "1";
  });
  bar.addEventListener("mouseleave", function () {
    bar.style.opacity = "0.72";
  });
  shadow.appendChild(bar);

  function makeButton(label, iconPath, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.title = label;
    button.setAttribute("aria-label", label);
    setStyles(button, {
      width: "30px",
      height: "26px",
      display: "grid",
      placeItems: "center",
      padding: "0",
      border: "none",
      borderRadius: "7px",
      background: "transparent",
      color: "rgba(255, 255, 255, 0.92)",
      cursor: "pointer",
      transition: "background 0.15s ease, color 0.15s ease",
    });
    button.appendChild(makeIcon(iconPath));
    button.addEventListener("mouseenter", function () {
      if (!button.disabled) button.style.background = "rgba(255, 255, 255, 0.12)";
    });
    button.addEventListener("mouseleave", function () {
      button.style.background = "transparent";
    });
    button.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      if (button.disabled) return;
      nativeInvoke(action);
    });
    bar.appendChild(button);
    return button;
  }

  const back = makeButton("返回上一页", "M15 18l-6-6 6-6", "back");
  const forward = makeButton("前进下一页", "M9 18l6-6-6-6", "forward");
  makeButton("回到首页", "M3 10.5L12 3l9 7.5M5 9.5V21h14V9.5", "home");

  const state = { back: false, forward: false };
  let received = false;

  function render() {
    back.disabled = !state.back;
    forward.disabled = !state.forward;
    back.style.color = state.back ? "rgba(255, 255, 255, 0.92)" : "rgba(255, 255, 255, 0.3)";
    forward.style.color = state.forward
      ? "rgba(255, 255, 255, 0.92)"
      : "rgba(255, 255, 255, 0.3)";
    host.style.display = state.back || state.forward ? "block" : "none";
  }

  // Called by nav_overlay.rs with WebView2's CanGoBack / CanGoForward.
  window.__pakeNavState = function (next) {
    if (!next) return;
    received = true;
    state.back = next.back === true;
    state.forward = next.forward === true;
    render();
  };

  // Linux has no native history-state event wired up yet, so show the bar and
  // let the buttons report whether the step was possible. Windows always gets
  // a state from the native side, so it never falls back here.
  setTimeout(function () {
    const platform = navigator.userAgentData?.platform || navigator.platform || "";
    if (!received && !/win|mac/i.test(platform)) {
      window.__pakeNavState({ back: true, forward: true });
    }
  }, 900);

  function attach() {
    if (document.body) {
      document.body.appendChild(host);
    } else {
      document.addEventListener("DOMContentLoaded", function () {
        if (document.body) document.body.appendChild(host);
      });
    }
  }
  attach();

  render();
})();

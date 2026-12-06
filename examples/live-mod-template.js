/* Live Code starter — a small visible badge that updates once a second.
 * Run it in the Live Code panel. It cleans up after itself, so a soft reload
 * removes the badge, the timer and the style without touching the game. */
(() => {
  "use strict";

  const live = window.NAB_LIVE;
  if (!live) {
    console.warn("This file is meant to run in Live Code.");
    return;
  }

  live.style(`
    #nlcExampleBadge {
      position: fixed;
      right: 14px;
      bottom: 150px;
      z-index: 9998;
      padding: 8px 11px;
      border-radius: 10px;
      background: #11151c;
      color: #f2f4f8;
      border: 1px solid #2a3140;
      box-shadow: 0 8px 24px rgba(0,0,0,.28);
      font: 600 12px/1.3 "Avenir Next", "Mulish", system-ui, sans-serif;
      pointer-events: none;
    }
    #nlcExampleBadge b { color: #ee3d23; }
  `);

  const badge = document.createElement("div");
  badge.id = "nlcExampleBadge";
  live.mount(badge);

  const render = () => {
    const money = typeof state !== "undefined" && state ? Number(state.money) || 0 : 0;
    badge.innerHTML = "LIVE CODE<br><b>$" + money.toLocaleString() + "</b>";
  };

  render();
  live.interval(render, 1000);
  live.log("example badge mounted");
  live.onCleanup(() => live.log("example badge cleaned up"));
})();

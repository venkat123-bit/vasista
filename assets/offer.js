// Christmas offer poster on the home page. Hides itself when the offer ends.
(function () {
  var C = window.VasistaCatalog;
  if (!C || Date.now() >= C.offerEnds) return;
  var seen = {}, cards = "";
  C.products.forEach(function (p) {
    if (!p.was || seen[p.name]) return;
    seen[p.name] = 1;
    cards += '<a href="order.html" style="background:#fbf5e6;border-radius:14px;padding:8px;color:#14503a;text-decoration:none">' +
      '<img src="' + p.img + '" alt="' + p.name + '" style="width:100%;aspect-ratio:1;object-fit:contain;border-radius:10px;background:#fff">' +
      '<b style="display:block;font-size:.9rem">' + p.name + '</b><small>' + p.grams + '</small><br>' +
      '<s style="color:#666">' + C.rupee(p.was) + '</s> <b style="color:#8e1220">' + C.rupee(p.price) + '</b></a>';
  });
  var box = document.createElement("div");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", "Christmas Offer");
  box.style.cssText = "position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;padding:14px";
  box.innerHTML = '<div style="position:relative;width:100%;max-width:560px;max-height:90vh;overflow:auto;background:#8e1220;color:#fff;text-align:center;padding:24px 14px 16px;border-radius:18px;border:3px solid #f2c14e">' +
    '<button type="button" aria-label="Close" style="position:absolute;top:8px;right:8px;width:36px;height:36px;border:0;border-radius:50%;background:#fff;color:#8e1220;font-size:24px;line-height:1;cursor:pointer">&times;</button>' +
    '<h2 style="color:#fff;margin:0 36px">🎄 Christmas Offer</h2>' +
    '<p style="margin:6px 0">Till 30th December. Ends in <b id="offer-time" style="color:#f2c14e"></b></p>' +
    '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px">' + cards + '</div>' +
    '<a href="order.html" style="display:inline-block;margin-top:14px;padding:10px 28px;border-radius:99px;background:#f2c14e;color:#8e1220;font-weight:800;text-decoration:none">Shop Now</a></div>';
  document.body.appendChild(box);
  function close() { box.remove(); document.removeEventListener("keydown", onKey); }
  function onKey(e) { if (e.key === "Escape") close(); }
  box.querySelector("button").onclick = close;
  box.onclick = function (e) { if (e.target === box) close(); };
  document.addEventListener("keydown", onKey);
  box.querySelector("button").focus();
  function tick() {
    var s = Math.floor((C.offerEnds - Date.now()) / 1000);
    if (!box.isConnected) return;
    if (s <= 0) { location.reload(); return; }
    document.getElementById("offer-time").textContent =
      Math.floor(s / 86400) + "d " + Math.floor(s % 86400 / 3600) + "h " +
      Math.floor(s % 3600 / 60) + "m " + (s % 60) + "s";
    setTimeout(tick, 1000);
  }
  tick();
})();

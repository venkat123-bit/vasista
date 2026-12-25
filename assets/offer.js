// Christmas offer poster on the home page. Hides itself when the offer ends.
(function () {
  var C = window.VasistaCatalog, hero = document.getElementById("home");
  if (!C || !hero || Date.now() >= C.offerEnds) return;
  var seen = {}, cards = "";
  C.products.forEach(function (p) {
    if (!p.was || seen[p.name]) return;
    seen[p.name] = 1;
    cards += '<a href="order.html" style="background:#fbf5e6;border-radius:14px;padding:8px;color:#14503a;text-decoration:none">' +
      '<img src="' + p.img + '" alt="' + p.name + '" style="width:100%;aspect-ratio:1;object-fit:contain;border-radius:10px;background:#fff">' +
      '<b style="display:block;font-size:.9rem">' + p.name + '</b><small>' + p.grams + '</small><br>' +
      '<s style="color:#666">' + C.rupee(p.was) + '</s> <b style="color:#8e1220">' + C.rupee(p.price) + '</b></a>';
  });
  var box = document.createElement("section");
  box.style.cssText = "background:#8e1220;color:#fff;text-align:center;padding:24px 16px";
  box.innerHTML = '<h2 style="color:#fff;margin:0">🎄 Christmas Offer</h2>' +
    '<p style="margin:6px 0">Till 30th December. Ends in <b id="offer-time" style="color:#f2c14e"></b></p>' +
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;max-width:960px;margin:12px auto 0">' + cards + '</div>';
  hero.parentNode.insertBefore(box, hero);
  function tick() {
    var s = Math.floor((C.offerEnds - Date.now()) / 1000);
    if (s <= 0) { location.reload(); return; }
    document.getElementById("offer-time").textContent =
      Math.floor(s / 86400) + "d " + Math.floor(s % 86400 / 3600) + "h " +
      Math.floor(s % 3600 / 60) + "m " + (s % 60) + "s";
    setTimeout(tick, 1000);
  }
  tick();
})();

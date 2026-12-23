// Black theme + light, slow snowfall on every page.
(function () {
  try { localStorage.removeItem("vasista-theme"); } catch (e) {}
  document.documentElement.setAttribute("data-theme", "dark");

  // Snow settings: change these numbers to taste.
  var AREA_PER_FLAKE = 6500; // bigger = fewer flakes
  var MAX_FLAKES = 180;
  var MIN_SPEED = 14, MAX_SPEED = 34; // pixels per second
  var PILE_HEIGHT = 11; // snow resting on the phone's bottom bar, in pixels (0 = none)

  function startSnow() {
    // No snow for visitors who turned off animations on their device.
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    var canvas = document.createElement("canvas");
    canvas.id = "snow";
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);
    var ctx = canvas.getContext("2d");
    var w = 0, h = 0, flakes = [], last = 0;

    function rand(a, b) { return a + Math.random() * (b - a); }
    function makeFlake(y) {
      return { x: rand(0, w), y: y, r: rand(1.2, 3.4), speed: rand(MIN_SPEED, MAX_SPEED),
               sway: rand(6, 18), phase: rand(0, 6.28), alpha: rand(0.45, 0.9) };
    }
    function resize() {
      var ratio = window.devicePixelRatio || 1;
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = w * ratio; canvas.height = h * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      var count = Math.min(MAX_FLAKES, Math.round(w * h / AREA_PER_FLAKE));
      while (flakes.length < count) flakes.push(makeFlake(rand(0, h)));
      flakes.length = count;
    }
    // Soft snow layer that floats along the top edge of the bottom bar.
    function drawPile(t) {
      var bar = document.querySelector(".bn"), menu = document.querySelector(".bp");
      if (!PILE_HEIGHT || !bar || (menu && getComputedStyle(menu).display !== "none")) return;
      var box = bar.getBoundingClientRect();
      if (!box.height) return; // bar is hidden on computers
      var top = box.top + 2;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.moveTo(0, top);
      for (var x = 0; x <= w + 6; x += 6) {
        var bumps = 0.65 + 0.22 * Math.sin(x * 0.045 + t * 0.7) + 0.13 * Math.sin(x * 0.11 - t * 0.5);
        ctx.lineTo(x, top - PILE_HEIGHT * bumps);
      }
      ctx.lineTo(w + 6, top);
      ctx.closePath();
      ctx.fill();
    }
    function draw(now) {
      var dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#fff";
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.y += f.speed * dt;
        f.phase += 0.6 * dt;
        if (f.y > h + 4) { f = flakes[i] = makeFlake(-4); }
        ctx.globalAlpha = f.alpha;
        ctx.beginPath();
        ctx.arc(f.x + Math.sin(f.phase) * f.sway, f.y, f.r, 0, 6.28);
        ctx.fill();
      }
      drawPile(now / 1000);
      requestAnimationFrame(draw);
    }
    window.addEventListener("resize", resize);
    resize();
    requestAnimationFrame(draw);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", startSnow);
  else startSnow();
})();

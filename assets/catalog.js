// Shared product catalogue + pricing rules. Used by the Products page (order.js)
// and the Cart page (cart.js), so prices and images are defined in one place.
(function () {
  var P = "assets/products/";
  var CRUNCH = P + "dasa-dinusulu.jpg";
  var MILLET = P + "multi-millet-chips.png";
  var OATS   = P + "oats-chips.png";
  var RAGI   = P + "ragi-chips.png";
  var QUINOA = P + "quinoa-chips.png";

  var products = [
    { name: "Dasa Dinusulu", grams: "150g", price: 180,  cat: "crunch", img: CRUNCH },
    { name: "Dasa Dinusulu", grams: "200g", price: 210,  cat: "crunch", img: CRUNCH },
    { name: "Dasa Dinusulu", grams: "300g", price: 299,  cat: "crunch", img: CRUNCH },
    { name: "Dasa Dinusulu", grams: "500g", price: 550,  cat: "crunch", img: CRUNCH },
    { name: "Dasa Dinusulu", grams: "1kg",  price: 1000, cat: "crunch", img: CRUNCH },
    { name: "Multi Millet Chips", grams: "50g", price: 75, offer: 64, cat: "chips", img: MILLET, imgs: [MILLET, P + "multi-millet-chips-label.jpg"] },
    { name: "Multi Millet Chips", grams: "80g", price: 120, cat: "chips", img: MILLET, imgs: [MILLET, P + "multi-millet-chips-label.jpg"] },
    { name: "Oats Chips",   grams: "50g", price: 75, offer: 64, cat: "chips", img: OATS, imgs: [OATS, P + "oats-chips-label.jpg"] },
    { name: "Oats Chips",   grams: "80g", price: 120, cat: "chips", img: OATS, imgs: [OATS, P + "oats-chips-label.jpg"] },
    { name: "Quinoa Chips", grams: "50g", price: 75, offer: 64, cat: "chips", img: QUINOA, imgs: [QUINOA, P + "quinoa-chips-label.jpg"] },
    { name: "Quinoa Chips", grams: "80g", price: 120, cat: "chips", img: QUINOA, imgs: [QUINOA, P + "quinoa-chips-label.jpg"] },
    { name: "Ragi Chips",   grams: "50g", price: 75, offer: 64, cat: "chips", img: RAGI, imgs: [RAGI, P + "ragi-chips-label.jpg"] },
    { name: "Ragi Chips",   grams: "80g", price: 120, cat: "chips", img: RAGI, imgs: [RAGI, P + "ragi-chips-label.jpg"] },
    { name: "Mexican Bites", grams: "100g", price: 120, offer: 104, cat: "mixes", img: P + "crunch-mix-bowl.jpg", imgs: [P + "crunch-mix-bowl.jpg", P + "mexican-bites-label.jpg"] },
    { name: "Quinoa Flakes Mix", grams: "100g", price: 120, cat: "mixes", img: P + "mexican-bites-bowl.jpg" },
    { name: "Pro Beans",     grams: "100g", price: 120, offer: 104, cat: "nuts",  img: P + "roasted-soy-beans.jpg", imgs: [P + "roasted-soy-beans.jpg", P + "pro-beans-label.jpg"] },
    { name: "Nutri Grain Mix", grams: "200g", price: 150, cat: "mixes", img: P + "pea-millet-mixture.jpg" },
    { name: "Millet Mixture (Puff)", grams: "250g", price: 150, cat: "mixes", img: P + "millet-mixture-puff.jpg" },
    { name: "Mexican Bites", grams: "200g", price: 250, cat: "mixes", img: P + "crunch-mix-bowl.jpg", imgs: [P + "crunch-mix-bowl.jpg", P + "mexican-bites-label.jpg"] },
    { name: "Quinoa Flakes Mix", grams: "250g", price: 250, cat: "mixes", img: P + "mexican-bites-bowl.jpg" },
    { name: "Pro Beans",     grams: "250g", price: 250, cat: "nuts",  img: P + "roasted-soy-beans.jpg", imgs: [P + "roasted-soy-beans.jpg", P + "pro-beans-label.jpg"] },
    { name: "Dry Fruits Laddus", grams: "1kg", price: 900, cat: "sweets", img: P + "dry-fruits-laddus.jpg" }
  ];

  // Christmas offer: runs to the end of 30 December 2026 (India time), then normal prices return.
  var OFFER_ENDS = Date.parse("2026-12-31T00:00:00+05:30");
  if (Date.now() < OFFER_ENDS) {
    products.forEach(function (p) {
      if (p.offer) { p.was = p.price; p.price = p.offer; }
    });
  }

  // Quantity discount: 1 item = full price, each extra item adds 3% off, capped at 30%.
  var DISCOUNT_STEP = 3, DISCOUNT_CAP = 30;
  function discountPercent(q) {
    return q <= 1 ? 0 : Math.min((q - 1) * DISCOUNT_STEP, DISCOUNT_CAP);
  }
  function unitPriceFor(basePrice, q) {
    var pct = discountPercent(q);
    return { unit: Math.round(basePrice * (1 - pct / 100)), pct: pct };
  }
  function rupee(n) { return "\u20b9" + Number(n).toLocaleString("en-IN"); }
  function find(name, grams) {
    for (var i = 0; i < products.length; i++) {
      if (products[i].name === name && products[i].grams === grams) return products[i];
    }
    return null;
  }

  // Red highlight for offer prices on every page.
  if (typeof document !== "undefined") {
    var css = document.createElement("style");
    css.textContent = ".xmas-now{color:#ff3b3b!important;font-weight:800!important}" +
      ".xmas-off{background:#d9141f!important;color:#fff!important;font-weight:700;padding:2px 8px;border-radius:99px;display:inline-block}";
    document.head.appendChild(css);
  }

  window.VasistaCatalog = {
    offerEnds: OFFER_ENDS, products: products, find: find, rupee: rupee,
    discountPercent: discountPercent, unitPriceFor: unitPriceFor
  };
})();

// Cart page: shows what was added on the Products page (or an empty state that
// points back to Products), then collects delivery details and places the order
// (saved on our server with its own order ID, then shown on the order page).
(function () {
  var C = window.VasistaCatalog, Cart = window.VasistaCart;
  var rupee = C.rupee, unitPriceFor = C.unitPriceFor;

  // ---- Delivery / Pickup ----
  // Put your shop address here if you want customers to see it when they choose Pickup.
  // Leave it as "" to show "We will confirm the pickup location when your order is confirmed".
  var PICKUP_ADDRESS = "";
  var fulfilMode = "delivery"; // "delivery" or "pickup"

  // ---- Payment (UPI) config ----
  var UPI_ID = "8712573832@ybl";
  var UPI_PAYEE_NAME = "Vaddi Venkat Nishant Reddy";

  // Orders are now stored by the server (see worker/worker.js); the old Google Sheet log is switched off.
  var ORDER_LOG_URL = "";

  var $ = function (id) { return document.getElementById(id); };
  var emptyBox = $("cart-empty"), filledBox = $("cart-filled");
  var listEl = $("cart-list"), summaryEl = $("cart-summary"), countPill = $("cart-count-pill");
  var shipEl = $("cart-ship"), moreEl = $("cart-more"), moreList = $("cart-more-list");
  var stickyEl = $("cart-sticky"), stickyTotal = $("cart-sticky-total"), stickyBtn = $("cart-sticky-btn");
  var stickyBill = $("cart-sticky-bill"), stickyLabel = $("cart-sticky-label"), billOpen = false;
  var RECEIPT_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/></svg>';
  var TAG_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12.6 12.6 20a2 2 0 0 1-2.8 0L3 13.2V4h9.2L20 11.8a1 1 0 0 1 0 .8z"/><circle cx="8" cy="8.5" r="1.3"/></svg>';
  var couponToggle = $("coupon-toggle"), couponPanel = $("coupon-panel"), couponInput = $("coupon-input");
  var couponApplyBtn = $("coupon-apply"), couponMsg = $("coupon-msg");
  var couponTitle = $("coupon-title"), couponSub = $("coupon-sub");
  var syncing = false;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  /* ---------- cart data ---------- */
  // Each stored line becomes a full row: catalogue product (for base price + image) and qty.
  function lines() {
    return Cart.read().filter(function (it) { return it.qty > 0; }).map(function (it) {
      var p = C.find(it.name, it.grams);
      var base = p ? p.price : (it.price || it.unit);
      var u = unitPriceFor(base, it.qty);
      return { name: it.name, grams: it.grams, qty: it.qty, base: base, unit: u.unit, pct: u.pct, img: p ? p.img : "" };
    });
  }

  function save(rows) {
    syncing = true;
    Cart.write(rows.filter(function (r) { return r.qty > 0; }).map(function (r) {
      return { name: r.name, grams: r.grams, price: r.base, unit: unitPriceFor(r.base, r.qty).unit, qty: r.qty };
    }));
    syncing = false;
  }

  /* delivery: free from FREE_DELIVERY_MIN (after discounts), otherwise a flat charge */
  var FREE_DELIVERY_MIN = 299, DELIVERY_FEE = 40;

  /* coupons (no minimum order). The same codes and rules must also be set in worker/worker.js
     percent: value% off the items total (rounded to the nearest rupee)
     flat:    value rupees off the items total (never more than the items total) */
    var COUPONS = {
    "SAVE20":  { type: "percent", value: 20,  msg: "20% off your items" },
    "FLAT100": { type: "flat",    value: 100, msg: "\u20b9100 off your order" }
  };
  var appliedCoupon = null;

    function couponDiscount(code, total) {
    var c = COUPONS[code];
    if (!c || total <= 0) return 0;
    if (c.type === "total") return Math.max(0, total - c.value);
    var d = c.type === "percent" ? Math.round(total * c.value / 100) : c.value;
    return Math.min(d, total);
  }

  function summary(rows) {
    var total = 0, count = 0, mrp = 0, out = [];
    rows.forEach(function (r) {
      count += r.qty; total += r.qty * r.unit; mrp += r.qty * r.base;
      out.push(r.name + " (" + r.grams + ") x" + r.qty + " @ " + rupee(r.unit) +
        (r.pct > 0 ? " (" + r.pct + "% off)" : ""));
    });
    var discount = appliedCoupon ? couponDiscount(appliedCoupon, total) : 0;
    var after = total - discount;
        var fixedTotal = appliedCoupon && COUPONS[appliedCoupon] && COUPONS[appliedCoupon].type === "total";
    var delivery = (!fixedTotal && fulfilMode === "delivery" && count > 0 && after < FREE_DELIVERY_MIN) ? DELIVERY_FEE : 0;
    return { total: total, discount: discount, after: after, delivery: delivery, grand: after + delivery,
             count: count, mrp: mrp, save: mrp - total, lines: out };
  }

  /* ---------- render ---------- */
  var currentTotal = 0;

  var TRUCK_SVG = '<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 6.5h11v9H2z"/><path d="M13 9.5h4l3 3v3h-7"/><circle cx="6.5" cy="17.2" r="1.8"/><circle cx="16.5" cy="17.2" r="1.8"/></svg>';

  // Free-delivery progress card
  function renderShip(s) {
    if (!shipEl) return;
    if (fulfilMode === "pickup" || s.count === 0) { shipEl.hidden = true; return; }
    shipEl.hidden = false;
    var unlocked = s.after >= FREE_DELIVERY_MIN;
    var pct = Math.max(4, Math.min(100, Math.round(s.after / FREE_DELIVERY_MIN * 100)));
    shipEl.innerHTML =
      '<div class="ship-ico">' + TRUCK_SVG + '</div>' +
      '<div class="ship-body">' +
        '<p class="ship-msg">' + (unlocked
          ? 'You\u2019ve unlocked <b>FREE delivery</b>!'
          : 'Add <b>' + rupee(FREE_DELIVERY_MIN - s.after) + '</b> more to get FREE delivery!') + '</p>' +
        '<div class="ship-row"><div class="ship-track"><i class="ship-fill" style="width:' + pct + '%"></i></div>' +
        '<span class="ship-count">' + (unlocked ? '\u2713' : rupee(s.after) + ' / ' + rupee(FREE_DELIVERY_MIN)) + '</span></div>' +
      '</div>';
  }

  // "You May Also Like": products that are not in the cart yet (cheapest size of each)
  function renderMore(rows) {
    if (!moreEl || !moreList) return;
    var inCart = {};
    rows.forEach(function (r) { inCart[r.name] = true; });
    var best = {}, order = [];
    C.products.forEach(function (p) {
      if (inCart[p.name]) return;
      if (!best[p.name]) { best[p.name] = p; order.push(p.name); }
      else if (p.price < best[p.name].price) { best[p.name] = p; }
    });
    var picks = order.slice(0, 3).map(function (n) { return best[n]; });
    if (!picks.length) { moreEl.hidden = true; return; }
    moreEl.hidden = false;
    moreList.innerHTML = picks.map(function (p) {
      return '<article class="more-card">' +
        '<div class="more-img"><img src="' + esc(p.img) + '" alt="' + esc(p.name) + '" loading="lazy"></div>' +
        '<h4 class="more-name">' + esc(p.name) + '</h4>' +
        '<p class="more-size">' + esc(p.grams) + '</p>' +
        '<div class="more-bottom"><strong>' + rupee(p.price) + '</strong>' +
        '<button type="button" class="more-add" data-name="' + esc(p.name) + '" data-grams="' + esc(p.grams) + '">+ Add</button></div>' +
      '</article>';
    }).join("");
  }

  // "Savings corner": automatic savings shown under the coupon row
  function renderSavings(s) {
    var el = $("sv-auto"); if (!el) return;
    function row(text) {
      return '<div class="sv-row"><span class="sv-ico">' + TAG_SVG + '</span><span class="sv-txt">' + text + '</span><span class="sv-ok">\u2713 Applied</span></div>';
    }
    var h = "";
    if (s.save > 0) h += row(rupee(s.save) + ' saved with quantity discount');
    if (fulfilMode === "pickup") h += row('Pickup is free \u2014 no delivery charge');
    else if (s.after >= FREE_DELIVERY_MIN) h += row('Free delivery \u2014 you save ' + rupee(DELIVERY_FEE));
    else h += '<div class="sv-row"><span class="sv-ico">' + TAG_SVG + '</span><span class="sv-txt">Add <b>' + rupee(FREE_DELIVERY_MIN - s.after) + '</b> more for FREE delivery</span><a class="sv-add" href="/order">Add items</a></div>';
    el.innerHTML = h;
  }

  function renderCoupon() {
    if (!couponToggle) return;
    if (appliedCoupon) {
      couponTitle.textContent = "Coupon " + appliedCoupon + " applied";
      couponSub.textContent = COUPONS[appliedCoupon].msg;
      couponApplyBtn.textContent = "Remove";
      couponInput.value = appliedCoupon;
      couponInput.disabled = true;
      couponToggle.classList.add("on");
    } else {
      couponTitle.textContent = "Apply Coupon";
      couponSub.textContent = "Get extra discounts on this order";
      couponApplyBtn.textContent = "Apply";
      couponInput.disabled = false;
      couponToggle.classList.remove("on");
    }
  }

  function render() {
    var rows = lines(), s = summary(rows);
    currentTotal = s.grand;
    emptyBox.hidden = rows.length > 0;
    filledBox.hidden = rows.length === 0;
    if (!rows.length) { if (countPill) countPill.textContent = ""; return; }

    countPill.textContent = s.count + (s.count === 1 ? " Item" : " Items");
    renderShip(s);

    listEl.innerHTML = rows.map(function (r, i) {
      var img = r.img
        ? '<img src="' + esc(r.img) + '" alt="' + esc(r.name) + '" loading="lazy">'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 20V10l8-6 8 6v10"/><path d="M9 20v-6h6v6"/></svg>';
      var unit = r.unit;
      var cp = window.VasistaCatalog.find(r.name, r.grams), was = cp && cp.was;
      var price = was
        ? '<span class="ci-now xmas-now">' + rupee(unit) + '</span><span class="ci-old">' + rupee(was) + '</span><span class="ci-off xmas-off">' + Math.round((was - unit) * 100 / was) + '% off</span>'
        : r.pct > 0
        ? '<span class="ci-now">' + rupee(unit) + '</span><span class="ci-old">' + rupee(r.base) + '</span><span class="ci-off">' + r.pct + '% off</span>'
        : '<span class="ci-now">' + rupee(unit) + '</span>';
      return '<article class="cart-item" data-i="' + i + '">' +
        '<div class="ci-img">' + img + '</div>' +
        '<div class="ci-main">' +
          '<div class="ci-top"><div><h3 class="ci-name">' + esc(r.name) + '</h3><p class="ci-size">' + esc(r.grams) + '</p></div>' +
            '<button type="button" class="ci-remove" data-act="remove" data-i="' + i + '" aria-label="Remove ' + esc(r.name) + '">' +
              '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>' +
            '</button></div>' +
          '<div class="ci-price">' + price + '</div>' +
          '<div class="ci-bottom">' +
            '<div class="qty-stepper">' +
              '<button type="button" aria-label="Decrease quantity" data-act="dec" data-i="' + i + '">\u2212</button>' +
              '<span>' + r.qty + '</span>' +
              '<button type="button" aria-label="Increase quantity" data-act="inc" data-i="' + i + '">+</button>' +
            '</div>' +
            '<strong class="ci-line">' + rupee(r.qty * unit) + '</strong>' +
          '</div>' +
        '</div></article>';
    }).join("");

    var deliveryRow = fulfilMode === "pickup"
      ? '<div class="cs-row"><span>Pickup</span><span class="cs-free">Free</span></div>'
      : '<div class="cs-row"><span>Delivery Charges</span><span>' + (s.delivery
          ? rupee(s.delivery)
          : '<s class="cs-strike">' + rupee(DELIVERY_FEE) + '</s><b class="cs-free">FREE</b>') + '</span></div>';
    var saved = s.save + s.discount;

    var billRows =
      '' +
      '<div class="cs-row"><span>Subtotal (' + s.count + (s.count === 1 ? ' item' : ' items') + ')</span><span>' + rupee(s.mrp) + '</span></div>' +
      (s.save > 0 ? '<div class="cs-row cs-save"><span>Discount</span><span>\u2212 ' + rupee(s.save) + '</span></div>' : '') +
      (s.discount > 0 ? '<div class="cs-row cs-save"><span>Coupon (' + esc(appliedCoupon) + ')</span><span>\u2212 ' + rupee(s.discount) + '</span></div>' : '') +
      deliveryRow +
      '<div class="cs-row cs-total"><span>Total Amount</span><span>' + rupee(s.grand) + '</span></div>' +
      (saved > 0 ? '<p class="cs-saving">You are saving <b>' + rupee(saved) + '</b> on this order!</p>' : '');
    summaryEl.innerHTML =
      '<button type="button" class="tp-head" id="tp-toggle" aria-expanded="' + billOpen + '">' +
        '<span class="tp-ico">' + RECEIPT_SVG + '</span>' +
        '<span class="tp-main"><b>To Pay ' + (saved > 0 ? '<s>' + rupee(s.grand + saved) + '</s> ' : '') + rupee(s.grand) + '</b>' +
        '<small' + (saved > 0 ? ' class="tp-save"' : '') + '>' + (saved > 0 ? rupee(saved) + ' saved on the total!' : 'Inclusive of all charges') + '</small></span>' +
        '<svg class="tp-chev" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>' +
      '</button>' +
      '<div class="tp-body"' + (billOpen ? '' : ' hidden') + '>' + billRows + '</div>';

    renderMore(rows);
    renderSavings(s);
    renderCoupon();
    if (stickyTotal) stickyTotal.textContent = rupee(s.grand);

    updateOrderButton(s);
    if (currentPayMethod() === "upi") updateUpiQr(currentTotal);
  }

  summaryEl.addEventListener("click", function (e) {
    if (e.target.closest("#tp-toggle")) { billOpen = !billOpen; render(); }
  });

  listEl.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-act]");
    if (!btn) return;
    var rows = lines(), i = Number(btn.dataset.i), r = rows[i];
    if (!r) return;
    if (btn.dataset.act === "inc") r.qty++;
    if (btn.dataset.act === "dec") r.qty--;
    if (btn.dataset.act === "remove") r.qty = 0;
    save(rows);
    render();
  });

  // Quick-add from "You May Also Like"
  if (moreList) moreList.addEventListener("click", function (e) {
    var b = e.target.closest(".more-add");
    if (!b) return;
    var p = C.find(b.getAttribute("data-name"), b.getAttribute("data-grams"));
    if (!p) return;
    var items = Cart.read().filter(function (it) { return it.qty > 0; });
    var hit = items.filter(function (it) { return it.name === p.name && it.grams === p.grams; })[0];
    if (hit) hit.qty++;
    else items.push({ name: p.name, grams: p.grams, price: p.price, unit: p.price, qty: 1 });
    Cart.write(items); // fires "vasista-cart-change", which re-renders the page
  });

  // Coupon row + panel
  function setCouponMsg(text, ok) {
    couponMsg.textContent = text || "";
    couponMsg.className = "coupon-msg" + (text ? (ok ? " ok" : " err") : "");
  }
  if (couponToggle) {
    couponToggle.addEventListener("click", function () {
      var open = couponPanel.hidden;
      couponPanel.hidden = !open;
      couponToggle.setAttribute("aria-expanded", String(open));
      if (open && !appliedCoupon) couponInput.focus();
    });
    couponApplyBtn.addEventListener("click", function () {
      if (appliedCoupon) {
        appliedCoupon = null; couponInput.value = ""; setCouponMsg("");
        render();
        return;
      }
      var code = couponInput.value.trim().toUpperCase();
      if (!code) { setCouponMsg("Please enter a coupon code.", false); return; }
      if (!COUPONS[code]) { setCouponMsg("This coupon code is not valid.", false); return; }
      appliedCoupon = code;
      setCouponMsg("\u2713 " + COUPONS[code].msg, true);
      render();
    });
    couponInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); couponApplyBtn.click(); }
    });
  }

  // Cart changed in another tab or from the nav dropdown
  document.addEventListener("vasista-cart-change", function () { if (!syncing) render(); });
  window.addEventListener("storage", function (e) { if (e.key === "vasista_cart") render(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted) render(); });

  /* ---------- delivery + payment ---------- */
  var orderBtn = $("order-btn"), orderLabel = $("order-label"), ctaNote = $("cta-note");
  var custFields = {
    name: $("cust-name"), phone: $("cust-phone"), address: $("cust-address"),
    city: $("cust-city"), pincode: $("cust-pincode"), landmark: $("cust-landmark")
  };
  var custLat = $("cust-lat"), custLng = $("cust-lng");
  var upiRefInput = $("upi-ref"), upiPanel = $("upi-panel"), upiQrImg = $("upi-qr");
  var upiIdText = $("upi-id-text"), copyUpiBtn = $("copy-upi-btn");
  var deliverySection = $("delivery-section"), deliveryErrorBanner = $("delivery-error-banner");
  var payRadios = document.querySelectorAll('input[name="pay-method"]');
  upiIdText.textContent = UPI_ID;

  // Sticky bottom bar: total + "View Detailed Bill" on the left, "Proceed to Pay" on the right
  if (stickyBtn) stickyBtn.addEventListener("click", function () { orderBtn.click(); });
  if (stickyBill) stickyBill.addEventListener("click", function () {
    billOpen = true; render();
    summaryEl.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  function updateOrderButton(s) {
    orderLabel.textContent = currentPayMethod() === "razorpay"
      ? "Pay " + rupee(s.grand) + " securely"
      : "Place order \u00b7 " + rupee(s.grand);
    if (stickyLabel && !placing) stickyLabel.textContent = currentPayMethod() === "razorpay" ? "Proceed to Pay" : "Place Order";
    ctaNote.textContent = fulfilMode === "pickup"
      ? "Enter your name and phone number above, then place your order."
      : "Fill in your delivery details above, then place your order.";
  }

  function currentPayMethod() {
    var checked = document.querySelector('input[name="pay-method"]:checked');
    return checked ? checked.value : "cod";
  }

  function updateUpiQr(total) {
    var upiUrl = "upi://pay?pa=" + encodeURIComponent(UPI_ID) +
                 "&pn=" + encodeURIComponent(UPI_PAYEE_NAME) +
                 (total > 0 ? "&am=" + total : "") +
                 "&cu=INR&tn=" + encodeURIComponent("Vasista order");
    upiQrImg.src = "https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=" + encodeURIComponent(upiUrl);
    upiQrImg.alt = total > 0 ? "Scan to pay " + rupee(total) + " via UPI" : "Scan to pay via UPI";
  }

  payRadios.forEach(function (r) {
    r.addEventListener("change", function () {
      var isUpi = currentPayMethod() === "upi";
      upiPanel.classList.toggle("hidden", !isUpi);
      if (isUpi) updateUpiQr(currentTotal);
      render(); // refresh the order button label for the chosen payment method
    });
  });

  copyUpiBtn.addEventListener("click", function () {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(UPI_ID).then(function () {
        copyUpiBtn.textContent = window.VasistaI18n ? window.VasistaI18n.t("Copied!") : "Copied!";
        setTimeout(function () { copyUpiBtn.textContent = window.VasistaI18n ? window.VasistaI18n.t("Copy") : "Copy"; }, 1500);
      });
    }
  });

  function setFieldInvalid(fieldId, invalid) {
    var el = $(fieldId);
    if (el) el.classList.toggle("invalid", invalid);
  }

  function readVals() {
    return {
      name: custFields.name.value.trim(), phone: custFields.phone.value.trim(),
      address: custFields.address.value.trim(), city: custFields.city.value.trim(),
      pincode: custFields.pincode.value.trim(), landmark: custFields.landmark.value.trim()
    };
  }

  function validateDelivery() {
    var vals = readVals();
    var phoneOk = /^\d{10}$/.test(vals.phone), pinOk = /^\d{6}$/.test(vals.pincode);
    setFieldInvalid("field-name", !vals.name);
    setFieldInvalid("field-phone", !phoneOk);
    if (fulfilMode === "pickup") {
      // Pickup only needs name + phone; clear any red marks on the hidden address fields
      ["field-address", "field-city", "field-pincode"].forEach(function (id) { setFieldInvalid(id, false); });
      return { valid: !!(vals.name && phoneOk), vals: vals };
    }
    setFieldInvalid("field-address", !vals.address);
    setFieldInvalid("field-city", !vals.city);
    setFieldInvalid("field-pincode", !pinOk);
    return { valid: !!(vals.name && phoneOk && vals.address && vals.city && pinOk), vals: vals };
  }

  function logOrderToSheet(s, paid) {
    if (!ORDER_LOG_URL || ORDER_LOG_URL.indexOf("PASTE_YOUR") === 0) return;
    var vals = readVals(), payMethod = currentPayMethod(), pickup = fulfilMode === "pickup";
    var payload = {
      timestamp: new Date().toISOString(),
      name: vals.name, phone: vals.phone,
      address: pickup ? "PICKUP (customer collects)" : vals.address,
      city: pickup ? "" : vals.city,
      pincode: pickup ? "" : vals.pincode,
      landmark: pickup ? "" : vals.landmark,
      items: s.lines.join(" | ") + (s.discount > 0 ? " | Coupon " + appliedCoupon + " (-" + rupee(s.discount) + ")" : ""),
      delivery: s.delivery, total: s.grand,
      paymentMethod: paid ? "Razorpay (PAID)" : (payMethod === "upi" ? "UPI" : (pickup ? "Pay at pickup" : "Cash on Delivery")),
      upiRef: paid ? paid.paymentId : upiRefInput.value.trim(),
      mapLink: (!pickup && custLat.value && custLng.value) ? ("https://maps.google.com/?q=" + custLat.value + "," + custLng.value) : ""
    };
    try {
      fetch(ORDER_LOG_URL, {
        method: "POST", mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      }).catch(function () { /* best-effort */ });
    } catch (err) { /* ignore */ }
  }

  /* ---------- Place the order (Cash on Delivery / Pay at pickup / Razorpay) ---------- */
  var placing = false;
  function submitOrder() {
    if (placing) return;
    var method = currentPayMethod();
    if (!window.VasistaPay || (method === "razorpay" && typeof window.Razorpay === "undefined")) {
      alert("The page is still loading. Please wait a moment and try again.");
      return;
    }
    var vals = readVals(), pickup = fulfilMode === "pickup";
    var items = lines().map(function (r) { return { name: r.name, grams: r.grams, qty: r.qty }; });
    var customer = pickup
      ? { name: vals.name, phone: vals.phone, address: "", city: "", pincode: "", landmark: "", lat: "", lng: "", pickup: true }
      : { name: vals.name, phone: vals.phone, address: vals.address, city: vals.city,
          pincode: vals.pincode, landmark: vals.landmark, lat: custLat.value, lng: custLng.value, pickup: false };
    var payload = { items: items, customer: customer, coupon: appliedCoupon || "" };
    placing = true;
    orderBtn.disabled = true; orderBtn.style.opacity = ".6";
    orderLabel.textContent = method === "razorpay" ? "Opening secure payment…" : "Placing your order…";
    if (stickyBtn) { stickyBtn.disabled = true; stickyLabel.textContent = orderLabel.textContent; }
    var job = method === "razorpay" ? window.VasistaPay.pay(payload) : window.VasistaPay.place(payload);
    job.then(function (res) {
      syncing = true; Cart.write([]); syncing = false;
      window.location.href = "/order-details?id=" + encodeURIComponent(res.orderId) + "&new=1";
    }).catch(function (err) {
      var msg = err && err.message;
      if (msg === "login") {
        alert("Please log in to place your order. Your cart is saved.");
        window.location.href = "/login";
        return;
      }
      if (msg && msg !== "cancelled") alert(msg);
      placing = false; orderBtn.disabled = false; orderBtn.style.opacity = "";
      if (stickyBtn) stickyBtn.disabled = false;
      render();
    });
  }

  orderBtn.addEventListener("click", function (e) {
    e.preventDefault();
    var s = summary(lines());
    if (s.count === 0) { render(); return; }
    if (!validateDelivery().valid) {
      deliveryErrorBanner.classList.add("show");
      deliverySection.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    deliveryErrorBanner.classList.remove("show");
    if (currentPayMethod() === "razorpay" && s.grand < 1) {
      alert("This order total is ₹0, so online payment isn't needed. Please choose Cash on Delivery / Pay at pickup.");
      return;
    }
    submitOrder();
  });

  [custFields.name, custFields.phone, custFields.address, custFields.city, custFields.pincode].forEach(function (el) {
    el.addEventListener("input", function () {
      var field = el.closest(".d-field");
      if (field) field.classList.remove("invalid");
      if (!document.querySelector(".d-field.invalid")) deliveryErrorBanner.classList.remove("show");
    });
  });

  /* ---------- Map location picker (OpenStreetMap + Leaflet) ----------
     Pin stays in the middle, you move the map. The pincode from the map is checked
     against India Post records (api.postalpincode.in) and fixed or flagged if it looks wrong. */
  var mapPickBtn = $("map-pick-btn"), mapModal = $("map-modal"), mapBackBtn = $("map-back-btn");
  var mapSearchInput = $("map-search-input"), mapSearchBtn = $("map-search-btn");
  var mapCurrentLocBtn = $("map-current-loc-btn"), mapConfirmBtn = $("map-confirm-btn");
  var mapAddressTitle = $("map-address-title"), mapAddressSub = $("map-address-sub");
  var mapApproxNote = $("map-approx-note"), mapSuggest = $("map-suggest"), mapPinRow = $("map-pin-row");

  var DEFAULT_MAP_CENTER = [17.4646, 78.5344]; // approx. Sainikpuri, Secunderabad
  var leafletMap = null, geocodeTimer = null, selectedLocation = null, accCircle = null, geoWatch = null, geoSeq = 0;
  var GEOCODE_CONTACT = "vasistanaturals@gmail.com";

  function fetchJSON(url, ms) {
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, ms || 7000);
    return fetch(url, { signal: controller.signal, headers: { Accept: "application/json" } })
      .then(function (r) { if (!r.ok) throw new Error("bad status " + r.status); return r.json(); })
      .finally(function () { clearTimeout(timer); });
  }
  function norm(s) { return String(s || "").toLowerCase().replace(/[^a-z]/g, ""); }
  function looseMatch(a, b) { a = norm(a); b = norm(b); return !!a && !!b && (a === b || a.indexOf(b) > -1 || b.indexOf(a) > -1); }

  /* ----- India Post lookups (cached; return null if the service is unreachable) ----- */
  var pinCache = {}, poCache = {};
  function lookupPincode(pin) {
    if (pinCache[pin]) return Promise.resolve(pinCache[pin]);
    return fetchJSON("https://api.postalpincode.in/pincode/" + pin, 6000).then(function (d) {
      var r = d && d[0], res;
      if (r && r.Status === "Success" && r.PostOffice && r.PostOffice.length) {
        res = { ok: true, places: r.PostOffice.map(function (p) { return { name: p.Name, district: p.District, state: p.State }; }) };
      } else res = { ok: false };
      pinCache[pin] = res; return res;
    }).catch(function () { return null; });
  }
  function lookupPostOffice(name) {
    if (poCache[name]) return Promise.resolve(poCache[name]);
    return fetchJSON("https://api.postalpincode.in/postoffice/" + encodeURIComponent(name), 6000).then(function (d) {
      var r = d && d[0];
      var list = (r && r.Status === "Success" && r.PostOffice) ? r.PostOffice.map(function (p) {
        return { pin: p.Pincode, name: p.Name, district: p.District, state: p.State };
      }) : [];
      poCache[name] = list; return list;
    }).catch(function () { return []; });
  }

  // info: { postcode, state, city, district, areas[] }  ->  { pin, verified, choices[] }
  function resolvePincode(info) {
    var cand = /^\d{6}$/.test(info.postcode || "") ? info.postcode : "";
    var first = cand ? lookupPincode(cand) : Promise.resolve(null);
    return first.then(function (r) {
      if (r && r.ok && r.places.some(function (pl) { return looseMatch(pl.state, info.state); })) {
        return { pin: cand, verified: true, choices: [] };
      }
      var names = (info.areas || []).filter(Boolean).slice(0, 3);
      return Promise.all(names.map(lookupPostOffice)).then(function (lists) {
        var all = [];
        lists.forEach(function (l) { l.forEach(function (po) { if (looseMatch(po.state, info.state)) all.push(po); }); });
        var near = all.filter(function (po) {
          return looseMatch(po.district, info.city) || looseMatch(po.district, info.district);
        });
        var use = near.length ? near : all, seen = {}, choices = [];
        use.forEach(function (po) { if (!seen[po.pin]) { seen[po.pin] = 1; choices.push(po.pin); } });
        if (choices.length === 1) return { pin: choices[0], verified: true, choices: [] };
        if (choices.length > 1 && choices.length <= 4) {
          return { pin: choices.indexOf(cand) > -1 ? cand : "", verified: false, choices: choices };
        }
        return { pin: cand, verified: false, choices: [] };
      });
    });
  }

  /* ----- map ----- */
  function ensureMap() {
    if (leafletMap || typeof L === "undefined") return;
    leafletMap = L.map("map-canvas", { zoomControl: false, maxZoom: 19 }).setView(DEFAULT_MAP_CENTER, 15);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: "&copy; OpenStreetMap contributors"
    }).addTo(leafletMap);
    L.control.zoom({ position: "bottomright" }).addTo(leafletMap);
    leafletMap.on("movestart", hideSuggest);
    leafletMap.on("moveend", scheduleReverseGeocode);
  }

  function renderPinRow() {
    var loc = selectedLocation;
    mapPinRow.innerHTML = "";
    if (!loc) { mapPinRow.hidden = true; mapApproxNote.classList.remove("show"); return; }
    mapPinRow.hidden = false;
    var label = document.createElement("span");
    label.className = "mp-label";
    if (loc.pincode && loc.verified) {
      label.innerHTML = 'Pincode <b></b> <i class="mp-ok">✓ verified</i>';
      label.querySelector("b").textContent = loc.pincode;
      mapPinRow.appendChild(label);
      mapApproxNote.classList.remove("show");
    } else if (loc.choices && loc.choices.length) {
      label.textContent = "Pick your pincode:";
      mapPinRow.appendChild(label);
      loc.choices.forEach(function (pin) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "mp-chip" + (pin === loc.pincode ? " on" : ""); b.textContent = pin;
        b.addEventListener("click", function () { loc.pincode = pin; loc.verified = true; renderPinRow(); });
        mapPinRow.appendChild(b);
      });
      mapApproxNote.classList.add("show");
    } else {
      label.innerHTML = 'Pincode <b></b>';
      label.querySelector("b").textContent = loc.pincode || "not found";
      mapPinRow.appendChild(label);
      mapApproxNote.classList.add("show");
    }
  }

  function scheduleReverseGeocode() {
    clearTimeout(geocodeTimer);
    selectedLocation = null;
    mapConfirmBtn.disabled = true;
    mapAddressTitle.textContent = "Locating…";
    mapAddressSub.textContent = "";
    renderPinRow();
    geocodeTimer = setTimeout(reverseGeocodeCenter, 600);
  }

  function uniq(arr) { var s = {}; return arr.filter(function (x) { x = (x || "").trim(); if (!x || s[x.toLowerCase()]) return false; s[x.toLowerCase()] = 1; return true; }); }

  function reverseGeocodeCenter() {
    if (!leafletMap) return;
    var center = leafletMap.getCenter(), seq = ++geoSeq;

    function finish(title, sub, info, full) {
      if (seq !== geoSeq) return;
      mapAddressTitle.textContent = title;
      mapAddressSub.textContent = sub;
      selectedLocation = { full: full, city: info.city, pincode: info.postcode || "", verified: false, choices: [], lat: center.lat, lng: center.lng };
      mapConfirmBtn.disabled = false;
      renderPinRow();
      resolvePincode(info).then(function (res) {
        if (seq !== geoSeq || !selectedLocation) return;
        selectedLocation.pincode = res.pin; selectedLocation.verified = res.verified; selectedLocation.choices = res.choices;
        renderPinRow();
      });
    }

    var nomUrl = "https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=" + center.lat + "&lon=" + center.lng +
                 "&zoom=18&addressdetails=1&accept-language=en&email=" + encodeURIComponent(GEOCODE_CONTACT);
    fetchJSON(nomUrl, 7000).then(function (data) {
      var a = data.address || {};
      var city = a.city || a.town || a.municipality || a.village || a.county || a.state_district || "";
      var areaNames = uniq([a.neighbourhood, a.quarter, a.residential, a.suburb, a.city_district, a.village, a.hamlet]);
      var line1 = uniq([a.house_number, (data.name && data.name !== a.road) ? data.name : "", a.road]);
      var full = uniq(line1.concat(areaNames)).join(", ");
      var title = (data.name && data.name !== a.road ? data.name : "") || a.road || areaNames[0] || "Selected location";
      var sub = uniq([a.road !== title ? a.road : ""].concat(areaNames, [city, a.state_district, a.state])).join(", ");
      finish(title, sub, { postcode: a.postcode || "", state: a.state || "", city: city, district: a.state_district || a.county || "", areas: areaNames }, full || data.display_name || title);
    }).catch(function () {
      return fetchJSON("https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=" + center.lat +
                       "&longitude=" + center.lng + "&localityLanguage=en", 7000).then(function (d) {
        var title = d.locality || d.city || d.principalSubdivision || "Selected location";
        var sub = uniq([d.locality, d.city, d.principalSubdivision]).join(", ");
        finish(title, sub, { postcode: d.postcode || "", state: d.principalSubdivision || "", city: d.city || d.locality || "", district: "", areas: uniq([d.locality]) }, uniq([d.locality, d.city]).join(", "));
      });
    }).catch(function () {
      if (seq !== geoSeq) return;
      selectedLocation = { full: "", city: "", pincode: "", verified: false, choices: [], lat: center.lat, lng: center.lng };
      mapAddressTitle.textContent = "Couldn't auto-detect address";
      mapAddressSub.textContent = "That's OK — confirm this pin and type your address below.";
      mapConfirmBtn.disabled = false;
      renderPinRow();
    });
  }

  /* ----- current location: keeps listening for a few seconds and uses the most accurate reading ----- */
  function stopLocating() {
    if (geoWatch !== null) { navigator.geolocation.clearWatch(geoWatch); geoWatch = null; }
    mapCurrentLocBtn.disabled = false;
  }
  function locateMe() {
    if (!navigator.geolocation || !leafletMap) {
      alert("Your browser can't share its location. Please search your area above.");
      return;
    }
    stopLocating();
    mapCurrentLocBtn.disabled = true;
    mapAddressTitle.textContent = "Finding your exact location…";
    mapAddressSub.textContent = "Keep GPS on for the best accuracy";
    var best = null, timer = null;
    function done() {
      clearTimeout(timer); stopLocating();
      if (best) mapAddressSub.textContent = "";
      scheduleReverseGeocode();
    }
    geoWatch = navigator.geolocation.watchPosition(function (pos) {
      if (!best || pos.coords.accuracy < best.coords.accuracy) {
        best = pos;
        var ll = [pos.coords.latitude, pos.coords.longitude];
        leafletMap.setView(ll, 18, { animate: false });
        if (accCircle) accCircle.remove();
        accCircle = L.circle(ll, { radius: pos.coords.accuracy, color: "#2f8a63", weight: 1, fillColor: "#2f8a63", fillOpacity: 0.12 }).addTo(leafletMap);
      }
      if (pos.coords.accuracy <= 25) done();
    }, function () {
      clearTimeout(timer); stopLocating();
      scheduleReverseGeocode();
      alert("Couldn't get your location. Please allow location access, or search your area and move the pin.");
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
    timer = setTimeout(done, 9000);
  }

  function openMapModal() {
    mapModal.classList.add("open");
    document.body.style.overflow = "hidden";
    ensureMap();
    setTimeout(function () {
      if (!leafletMap) return;
      leafletMap.invalidateSize();
      var lat = parseFloat(custLat.value), lng = parseFloat(custLng.value);
      if (!isNaN(lat) && !isNaN(lng)) { leafletMap.setView([lat, lng], 18, { animate: false }); scheduleReverseGeocode(); }
      else if (navigator.geolocation) locateMe();
      else scheduleReverseGeocode();
    }, 60);
  }
  function closeMapModal() {
    stopLocating(); hideSuggest();
    mapModal.classList.remove("open");
    document.body.style.overflow = "";
  }

  /* ----- search with suggestions ----- */
  var suggestTimer = null, suggestSeq = 0;
  function hideSuggest() { mapSuggest.hidden = true; mapSuggest.innerHTML = ""; }
  function pickPlace(item) {
    hideSuggest();
    mapSearchInput.value = item.title;
    leafletMap.setView([item.lat, item.lng], 17, { animate: false });
    scheduleReverseGeocode();
  }
  function showSuggest(list) {
    mapSuggest.innerHTML = "";
    var items = list.map(function (r) {
      var parts = String(r.display_name || "").split(",").map(function (x) { return x.trim(); });
      return { title: r.name || parts[0], sub: parts.slice(1, 4).join(", "), lat: parseFloat(r.lat), lng: parseFloat(r.lon) };
    });
    if (!items.length) {
      var none = document.createElement("div"); none.className = "ms-none"; none.textContent = "No places found. Try a nearby landmark or area name.";
      mapSuggest.appendChild(none); mapSuggest.hidden = false; return items;
    }
    items.forEach(function (it) {
      var b = document.createElement("button"); b.type = "button"; b.className = "ms-item";
      var t = document.createElement("b"); t.textContent = it.title;
      var s = document.createElement("small"); s.textContent = it.sub;
      b.appendChild(t); b.appendChild(s);
      b.addEventListener("click", function () { pickPlace(it); });
      mapSuggest.appendChild(b);
    });
    mapSuggest.hidden = false;
    return items;
  }
  function searchPlaces(q, thenPickFirst) {
    var seq = ++suggestSeq;
    var url = "https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&countrycodes=in&accept-language=en" +
              "&viewbox=77.2,19.6,81.0,15.8&q=" + encodeURIComponent(q) + "&email=" + encodeURIComponent(GEOCODE_CONTACT);
    fetchJSON(url, 8000).then(function (list) {
      if (seq !== suggestSeq) return;
      var items = showSuggest(list || []);
      if (thenPickFirst && items.length) pickPlace(items[0]);
    }).catch(function () { if (seq === suggestSeq) hideSuggest(); });
  }
  mapSearchInput.addEventListener("input", function () {
    clearTimeout(suggestTimer);
    var q = mapSearchInput.value.trim();
    if (q.length < 3) { hideSuggest(); return; }
    suggestTimer = setTimeout(function () { searchPlaces(q, false); }, 450);
  });
  mapSearchInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter") { e.preventDefault(); var q = mapSearchInput.value.trim(); if (q) searchPlaces(q, true); }
  });
  mapSearchBtn.addEventListener("click", function () { var q = mapSearchInput.value.trim(); if (q) searchPlaces(q, true); });

  mapPickBtn.addEventListener("click", openMapModal);
  mapBackBtn.addEventListener("click", closeMapModal);
  mapCurrentLocBtn.addEventListener("click", locateMe);

  mapConfirmBtn.addEventListener("click", function () {
    if (!selectedLocation) return;
    if (selectedLocation.full) custFields.address.value = selectedLocation.full;
    if (selectedLocation.city) custFields.city.value = selectedLocation.city;
    if (selectedLocation.pincode) custFields.pincode.value = selectedLocation.pincode;
    custLat.value = selectedLocation.lat;
    custLng.value = selectedLocation.lng;
    ["field-address", "field-city", "field-pincode"].forEach(function (id) { setFieldInvalid(id, false); });
    if (!document.querySelector(".d-field.invalid")) deliveryErrorBanner.classList.remove("show");
    showPinHint();
    closeMapModal();
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && mapModal.classList.contains("open")) closeMapModal();
  });

  /* ----- pincode box: confirm what was typed and fill the city ----- */
  var pinHint = document.createElement("small");
  pinHint.className = "pin-hint";
  custFields.pincode.insertAdjacentElement("afterend", pinHint);
  function showPinHint() {
    var v = custFields.pincode.value.trim();
    pinHint.className = "pin-hint"; pinHint.textContent = "";
    if (!/^\d{6}$/.test(v)) return;
    lookupPincode(v).then(function (r) {
      if (!r || custFields.pincode.value.trim() !== v) return;
      if (r.ok) {
        var p = r.places[0];
        pinHint.textContent = "✓ " + r.places.slice(0, 2).map(function (x) { return x.name; }).join(", ") + " · " + p.district + ", " + p.state;
        pinHint.className = "pin-hint ok";
        if (!custFields.city.value.trim()) custFields.city.value = p.district;
      } else {
        pinHint.textContent = "We couldn't find this pincode. Please check it.";
        pinHint.className = "pin-hint warn";
      }
    });
  }
  custFields.pincode.addEventListener("input", showPinHint);

  /* ---------- Delivery / Pickup choice + hide "Pay via UPI" ---------- */
  (function setupFulfilment() {
    // Hide the "Pay via UPI" option and its QR panel
    var upiRadio = document.querySelector('input[name="pay-method"][value="upi"]');
    if (upiRadio) {
      var upiLabel = upiRadio.closest("label") || upiRadio.parentElement;
      if (upiLabel) upiLabel.style.display = "none";
      if (upiRadio.checked) {
        var fallback = document.querySelector('input[name="pay-method"][value="razorpay"]') ||
                       document.querySelector('input[name="pay-method"][value="cod"]');
        if (fallback) fallback.checked = true;
      }
    }
    if (upiPanel) { upiPanel.classList.add("hidden"); upiPanel.style.display = "none"; }

    // Delivery / Pickup buttons
    var anchorField = $("field-name");
    if (!anchorField || !anchorField.parentNode) return;
    var wrap = document.createElement("div");
    wrap.id = "fulfil-toggle";
    wrap.className = "dt-card";
    wrap.innerHTML =
      '<p class="dt-title">DELIVERY TYPE</p>' +
      '<button type="button" class="dt-opt" data-mode="delivery" role="radio"><span class="dt-radio"></span>' +
        '<span class="dt-txt"><b>Home Delivery</b><small>Delivered to your address</small></span>' +
        '<span class="dt-side">' + rupee(DELIVERY_FEE) + '<small>Free above ' + rupee(FREE_DELIVERY_MIN) + '</small></span></button>' +
      '<button type="button" class="dt-opt" data-mode="pickup" role="radio"><span class="dt-radio"></span>' +
        '<span class="dt-txt"><b>Pickup</b><small>I\u2019ll collect it myself</small></span>' +
        '<span class="dt-side dt-free">Free</span></button>';
    var note = document.createElement("p");
    note.id = "fulfil-note";
    note.style.cssText = "display:none;margin:0 0 16px;font-size:.9rem;opacity:.85";

    var ref = anchorField, host = anchorField.parentNode;
    if (host !== deliverySection && host.parentNode) { ref = host; host = host.parentNode; }
    host.insertBefore(wrap, ref);
    host.insertBefore(note, ref);

    var codRadio = document.querySelector('input[name="pay-method"][value="cod"]');
    var codLabel = codRadio && (codRadio.closest("label") || codRadio.parentElement);
    function relabelCod(pickup) {
      if (!codLabel) return;
      var nodes = codLabel.querySelectorAll("*");
      for (var i = 0; i < nodes.length; i++) {
        if (nodes[i].children.length === 0) {
          var t = nodes[i].textContent.trim();
          if (t === "Cash on Delivery" || t === "Pay at pickup") {
            nodes[i].textContent = pickup ? "Pay at pickup" : "Cash on Delivery";
          }
        }
      }
    }

    function paint() {
      Array.prototype.forEach.call(wrap.querySelectorAll("button"), function (b) {
        var on = b.getAttribute("data-mode") === fulfilMode;
        b.classList.toggle("on", on);
        b.setAttribute("aria-checked", on ? "true" : "false");
      });
    }

    function setMode(mode) {
      fulfilMode = mode;
      var pickup = mode === "pickup";
      ["field-address", "field-city", "field-pincode", "field-landmark"].forEach(function (id) {
        var el = $(id);
        if (el) el.style.display = pickup ? "none" : "";
      });
      if (mapPickBtn) mapPickBtn.style.display = pickup ? "none" : "";
      ["field-address", "field-city", "field-pincode"].forEach(function (id) { setFieldInvalid(id, false); });
      if (!document.querySelector(".d-field.invalid")) deliveryErrorBanner.classList.remove("show");
      note.style.display = pickup ? "block" : "none";
      note.textContent = pickup
        ? (PICKUP_ADDRESS ? "Pickup from: " + PICKUP_ADDRESS : "We will confirm the pickup location when your order is confirmed.")
        : "";
      relabelCod(pickup);
      paint();
      render();
    }

    wrap.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-mode]");
      if (b) setMode(b.getAttribute("data-mode"));
    });
    paint();
  })();

  render();
})();
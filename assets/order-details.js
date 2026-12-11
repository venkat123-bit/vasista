import { db, doc, onSnapshot, whenUser, api, esc, rupee, fmtDate, timelineHTML, badgeHTML, mapLink, PAY_LABEL } from "./orders-common.js";

const root = document.getElementById("root");
const params = new URLSearchParams(location.search);
const id = (params.get("id") || "").trim();
const isNew = params.get("new") === "1";
let order = null;

function render() {
  const o = order, c = o.customer || {}, p = o.pricing || {}, pay = o.payment || {};
  const pickup = o.fulfilment === "pickup";
  let h = "";
  if (isNew && o.status !== "awaiting_payment") {
    h += '<div class="op-card op-ok"><div class="tick">✓</div><div class="big">Thank you! Your order is placed.</div>' +
      '<div>Your order ID</div><div class="oid">' + esc(o.orderId) + "</div>" +
      '<p style="margin:6px 0 0;opacity:.8">We will confirm it shortly. You can track every step on this page.</p></div>';
  } else {
    h += '<h1>Order details</h1>';
  }
  h += '<div class="op-card"><div class="ol-top"><span class="ol-id">' + esc(o.orderId) + "</span>" + badgeHTML(o) + "</div>" +
    '<div class="ol-meta">Placed on ' + esc(fmtDate(o.createdAt)) + "</div></div>";

  if (o.status === "awaiting_payment") {
    h += '<div class="op-card"><div class="op-note">Your payment was not completed, so this order has not been placed yet. If money was deducted, it will be confirmed automatically or refunded. You can also call us on 8341383888.</div></div>';
  }
  h += '<div class="op-card"><h3>Order status</h3>' + timelineHTML(o) + "</div>";

  h += '<div class="op-card"><h3>Items</h3><table class="op-lines">' +
    (o.items || []).map((i) => "<tr><td>" + esc(i.name) + " (" + esc(i.grams) + ") × " + i.qty + "</td><td>" + rupee(i.lineTotal) + "</td></tr>").join("") +
    "</table>" +
    '<div class="op-row" style="margin-top:8px"><span>Items total</span><span>' + rupee(p.itemsTotal) + "</span></div>" +
    (p.couponDiscount > 0 ? '<div class="op-row"><span>Coupon (' + esc(p.couponCode) + ")</span><span>− " + rupee(p.couponDiscount) + "</span></div>" : "") +
    '<div class="op-row"><span>' + (pickup ? "Pickup" : "Delivery") + "</span><span>" + (p.delivery ? rupee(p.delivery) : "Free") + "</span></div>" +
    '<div class="op-row tot"><span>Total</span><span>' + rupee(p.total) + "</span></div></div>";

  h += '<div class="op-card"><h3>' + (pickup ? "Pickup details" : "Delivery address") + "</h3>" +
    "<div><b>" + esc(c.name) + "</b> · " + esc(c.phone) + "</div>" +
    (pickup ? "<div>You will collect this order from the shop.</div>" :
      "<div>" + esc(c.address) + ", " + esc(c.city) + " - " + esc(c.pincode) + "</div>" +
      (c.landmark ? "<div>Landmark: " + esc(c.landmark) + "</div>" : "") +
      (mapLink(c) ? '<div><a class="ad-link" target="_blank" rel="noopener" href="' + mapLink(c) + '">View pinned location</a></div>' : "")) +
    "</div>";

  h += '<div class="op-card"><h3>Payment</h3><div>' + esc(PAY_LABEL[pay.method] || pay.method) + " · " +
    (pay.status === "paid" ? "Paid" : "To pay " + rupee(p.total)) + "</div>" +
    (pay.paymentId ? '<div class="ol-meta">Payment ID: ' + esc(pay.paymentId) + "</div>" : "") +
    (pay.refund === "required" ? '<div class="op-note">A refund for this order is being processed by the shop.</div>' : "") +
    (pay.refund === "done" ? '<div class="op-note">Your refund has been sent.</div>' : "") + "</div>";

  const canCancel = ["awaiting_payment", "placed", "confirmed"].includes(o.status);
  h += '<div class="op-actions">' +
    (canCancel ? '<button class="op-btn danger" id="cancel-btn" type="button">Cancel order</button>' : "") +
    '<a class="op-btn ghost" href="/my-orders">All my orders</a><a class="op-btn ghost" href="/order">Continue shopping</a></div>' +
    (!canCancel && !["delivered", "cancelled"].includes(o.status) ? '<p class="ol-meta">This order is already packed, so it can’t be cancelled online. Please call 8341383888.</p>' : "");
  root.innerHTML = h;

  const cb = document.getElementById("cancel-btn");
  if (cb) cb.addEventListener("click", async () => {
    if (!confirm("Cancel this order?")) return;
    cb.disabled = true; cb.textContent = "Cancelling…";
    try {
      const r = await api("/cancel", { orderId: o.orderId });
      if (r.refund) alert("Order cancelled. Your payment will be refunded by the shop.");
    } catch (e) { alert(e.message); cb.disabled = false; cb.textContent = "Cancel order"; }
  });
}

whenUser().then((user) => {
  if (!user) { location.replace("/login"); return; }
  if (!/^VFT-\d{8}-\d{4,}$/.test(id)) { root.innerHTML = '<div class="op-card op-empty">Order not found.</div>'; return; }
  onSnapshot(doc(db, "orders", id), (snap) => {
    if (!snap.exists()) { root.innerHTML = '<div class="op-card op-empty">Order not found.</div>'; return; }
    order = snap.data(); render();
  }, () => { root.innerHTML = '<div class="op-card op-empty">We could not open this order. Make sure you are signed in with the account that placed it.</div>'; });
});

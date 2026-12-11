import { auth, db, collection, query, orderBy, limit, onSnapshot, whenUser, api, esc, rupee, fmtDate, toDate, badgeHTML, mapLink, PAY_LABEL, stepsFor } from "./orders-common.js";

const root = document.getElementById("root");
const ACTIVE = ["placed", "confirmed", "packed", "shipped", "out_for_delivery"];
const TABS = [
  ["new", "New", (o) => o.status === "placed"],
  ["todo", "In progress", (o) => ["confirmed", "packed"].includes(o.status)],
  ["road", "On the way", (o) => ["shipped", "out_for_delivery"].includes(o.status)],
  ["done", "Delivered", (o) => o.status === "delivered"],
  ["cx", "Cancelled", (o) => o.status === "cancelled"],
  ["unpaid", "Unpaid online", (o) => o.status === "awaiting_payment"],
  ["all", "All", () => true],
];
let orders = [], tab = "new", search = "", sortMode = "new", todayOnly = false, map = null, layer = null, first = true, showMap = false;
const NEXT_LABEL = { confirmed: "Confirm order", packed: "Mark packed", shipped: "Mark shipped", out_for_delivery: "Out for delivery", delivered: "Mark delivered" };

const istDay = (v) => { const d = toDate(v); return d ? new Date(d.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10) : ""; };
const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

function nextStatus(o) {
  const order = stepsFor(o).map((s) => s.key);
  // admin may skip steps (e.g. no courier): offer the next step in this order's own flow
  const i = order.indexOf(o.status);
  return i >= 0 && i < order.length - 1 ? order[i + 1] : null;
}
function visible() {
  const t = TABS.find((x) => x[0] === tab)[2];
  const q = search.trim().toLowerCase();
  let r = orders.filter(t);
  if (todayOnly) r = r.filter((o) => istDay(o.createdAt) === today());
  if (q) r = r.filter((o) => [o.orderId, o.customer && o.customer.name, o.customer && o.customer.phone, o.customer && o.customer.pincode, o.customer && o.customer.city].join(" ").toLowerCase().includes(q));
  if (sortMode === "area") r = r.slice().sort((a, b) => String(a.area).localeCompare(String(b.area)) || (toDate(a.createdAt) - toDate(b.createdAt)));
  else r = r.slice().sort((a, b) => toDate(b.createdAt) - toDate(a.createdAt));
  return r;
}
function stats() {
  const t = today();
  const td = orders.filter((o) => istDay(o.createdAt) === t && !["cancelled", "awaiting_payment"].includes(o.status));
  return {
    todayN: td.length, todaySales: td.reduce((s, o) => s + (o.pricing ? o.pricing.total : 0), 0),
    newN: orders.filter((o) => o.status === "placed").length,
    toDeliver: orders.filter((o) => ACTIVE.includes(o.status)).length,
    refunds: orders.filter((o) => o.payment && o.payment.refund === "required").length,
  };
}
function card(o) {
  const c = o.customer || {}, p = o.pricing || {}, pay = o.payment || {}, pickup = o.fulfilment === "pickup";
  const nx = nextStatus(o);
  const closed = ["delivered", "cancelled"].includes(o.status);
  const cls = o.status === "placed" ? "new" : o.status === "delivered" ? "done" : o.status === "cancelled" ? "cx" : "";
  const ml = mapLink(c);
  return '<div class="op-card ad-order ' + cls + '" data-id="' + esc(o.orderId) + '">' +
    '<div class="ol-top"><span class="ol-id">' + esc(o.orderId) + "</span>" + badgeHTML(o) + "</div>" +
    '<div class="ol-meta">' + esc(fmtDate(o.createdAt)) + " · " + (pickup ? "PICKUP" : "DELIVERY") + " · " + esc(PAY_LABEL[pay.method] || "") + " · " + (pay.status === "paid" ? "PAID" : "COLLECT " + rupee(p.total)) + "</div>" +
    '<div class="ad-grid" style="margin-top:8px"><div><b>' + esc(c.name) + '</b><br><a class="ad-link" href="tel:' + esc(c.phone) + '">' + esc(c.phone) + "</a>" +
    (pickup ? "<br>Customer will collect" : "<br>" + esc(c.address) + ", " + esc(c.city) + " - <b>" + esc(c.pincode) + "</b>" + (c.landmark ? "<br>Landmark: " + esc(c.landmark) : "") +
      (ml ? '<br><a class="ad-link" target="_blank" rel="noopener" href="' + ml + '">📍 Open in Google Maps</a>' : '<br><span class="ol-meta">No map pin</span>')) +
    "</div><div>" + (o.items || []).map((i) => esc(i.name) + " (" + esc(i.grams) + ") × " + i.qty).join("<br>") +
    '<br><b>Total ' + rupee(p.total) + "</b>" + (p.couponCode ? " · " + esc(p.couponCode) : "") + "</div></div>" +
    (pay.refund === "required" ? '<div class="ad-warn">Refund needed: ' + rupee(p.total) + " was paid online (Razorpay ID " + esc(pay.paymentId) + '). Refund it in the Razorpay dashboard, then tap "Refund sent".</div>' : "") +
    '<div class="ad-acts">' +
    (!closed && o.status !== "awaiting_payment" ? '<input class="ad-note" placeholder="Note for customer (optional)">' : "") +
    (nx && o.status !== "awaiting_payment" ? '<button class="op-btn" data-act="next" data-to="' + nx + '">' + esc(NEXT_LABEL[nx] || nx) + "</button>" : "") +
    (!closed ? '<button class="op-btn danger" data-act="cancel">Cancel</button>' : "") +
    (pay.refund === "required" ? '<button class="op-btn ghost" data-act="refund">Refund sent</button>' : "") +
    '<a class="op-btn ghost" href="/order-details?id=' + encodeURIComponent(o.orderId) + '">View</a></div></div>';
}
function csv() {
  const rows = [["Order ID", "Date", "Status", "Type", "Name", "Phone", "Address", "City", "Pincode", "Landmark", "Map link", "Items", "Total", "Payment", "Paid"]];
  visible().forEach((o) => {
    const c = o.customer || {}, p = o.pricing || {}, pay = o.payment || {};
    rows.push([o.orderId, fmtDate(o.createdAt), o.status, o.fulfilment, c.name, c.phone, c.address, c.city, c.pincode, c.landmark, mapLink(c),
      (o.items || []).map((i) => i.name + " (" + i.grams + ") x" + i.qty).join("; "), p.total, PAY_LABEL[pay.method] || "", pay.status]);
  });
  const text = "﻿" + rows.map((r) => r.map((v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"').join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  a.download = "vasista-orders-" + today() + ".csv"; a.click();
}
function drawMap(list) {
  const el = document.getElementById("ad-map"); if (!el || typeof L === "undefined") return;
  if (!map) {
    map = L.map("ad-map").setView([17.4646, 78.5344], 11);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }).addTo(map);
  }
  if (layer) layer.remove();
  layer = L.layerGroup().addTo(map);
  const pts = [];
  list.forEach((o) => {
    const c = o.customer || {}; const lat = parseFloat(c.lat), lng = parseFloat(c.lng);
    if (isNaN(lat) || isNaN(lng)) return;
    pts.push([lat, lng]);
    L.marker([lat, lng]).addTo(layer).bindPopup("<b>" + esc(o.orderId) + "</b><br>" + esc(c.name) + " " + esc(c.phone) + "<br>" + esc(c.pincode) + '<br><a target="_blank" rel="noopener" href="' + mapLink(c) + '">Open in Google Maps</a>');
  });
  if (pts.length) map.fitBounds(pts, { padding: [30, 30], maxZoom: 15 });
  setTimeout(() => map.invalidateSize(), 50);
}
function render() {
  const s = stats(), list = visible();
  const keep = document.activeElement && document.activeElement.id === "ad-q";
  root.innerHTML =
    "<h1>Orders dashboard</h1>" +
    '<div class="ad-stats"><div class="ad-stat"><b>' + s.newN + "</b><span>New orders</span></div>" +
    '<div class="ad-stat"><b>' + s.toDeliver + "</b><span>To deliver</span></div>" +
    '<div class="ad-stat"><b>' + s.todayN + "</b><span>Orders today</span></div>" +
    '<div class="ad-stat"><b>' + rupee(s.todaySales) + "</b><span>Sales today</span></div>" +
    (s.refunds ? '<div class="ad-stat"><b style="color:#b23a24">' + s.refunds + "</b><span>Refunds due</span></div>" : "") + "</div>" +
    '<div class="ad-tools" id="ad-tabs">' + TABS.map((t) => '<button class="ad-tab' + (t[0] === tab ? " on" : "") + '" data-tab="' + t[0] + '">' + t[1] + "<i>" + orders.filter(t[2]).length + "</i></button>").join("") + "</div>" +
    '<div class="ad-tools"><input type="search" id="ad-q" placeholder="Search ID, name, phone, pincode" value="' + esc(search) + '">' +
    '<select id="ad-sort"><option value="new"' + (sortMode === "new" ? " selected" : "") + '>Newest first</option><option value="area"' + (sortMode === "area" ? " selected" : "") + '>Group by area (pincode)</option></select>' +
    '<label><input type="checkbox" id="ad-today"' + (todayOnly ? " checked" : "") + "> Today only</label>" +
    '<button class="op-btn ghost" id="ad-map-t">' + (showMap ? "Hide map" : "Show map") + "</button>" +
    '<button class="op-btn ghost" id="ad-print">Print delivery sheet</button><button class="op-btn ghost" id="ad-csv">Export CSV</button></div>' +
    (showMap ? '<div id="ad-map"></div>' : "") +
    (list.length ? list.map(card).join("") : '<div class="op-card op-empty">No orders here.</div>');
  if (showMap) drawMap(list);
  if (keep) { const q = document.getElementById("ad-q"); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
}
root.addEventListener("click", async (e) => {
  const t = e.target.closest("[data-tab]");
  if (t) { tab = t.dataset.tab; render(); return; }
  if (e.target.id === "ad-map-t") { showMap = !showMap; render(); return; }
  if (e.target.id === "ad-csv") { csv(); return; }
  if (e.target.id === "ad-print") {
    tab = "all"; todayOnly = false; sortMode = "area";
    const keepAll = orders; orders = orders.filter((o) => ACTIVE.includes(o.status));
    render(); window.print(); orders = keepAll; render(); return;
  }
  const b = e.target.closest("[data-act]"); if (!b) return;
  const cardEl = b.closest("[data-id]"), id = cardEl.dataset.id, note = (cardEl.querySelector(".ad-note") || {}).value || "";
  const body = { orderId: id, note };
  if (b.dataset.act === "next") body.status = b.dataset.to;
  else if (b.dataset.act === "cancel") { if (!confirm("Cancel order " + id + "?")) return; body.status = "cancelled"; }
  else if (b.dataset.act === "refund") body.refund = "done";
  b.disabled = true;
  try { await api("/admin/update", body); } catch (err) { alert(err.message); b.disabled = false; }
});
root.addEventListener("input", (e) => { if (e.target.id === "ad-q") { search = e.target.value; render(); } });
root.addEventListener("change", (e) => {
  if (e.target.id === "ad-sort") { sortMode = e.target.value; render(); }
  if (e.target.id === "ad-today") { todayOnly = e.target.checked; render(); }
});

function beep() { try { const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(); o.connect(c.destination); o.frequency.value = 880; o.start(); setTimeout(() => o.stop(), 220); } catch (e) {} }
whenUser().then((user) => {
  if (!user) { location.replace("/login"); return; }
  onSnapshot(query(collection(db, "orders"), orderBy("createdAt", "desc"), limit(500)), (snap) => {
    if (!first) snap.docChanges().forEach((ch) => { if (ch.type === "added" && ch.doc.data().status === "placed") { beep(); document.title = "New order! — Vasista Admin"; } });
    first = false;
    orders = snap.docs.map((d) => d.data());
    render();
  }, () => {
    root.innerHTML = '<div class="op-card ad-gate"><h3>Admin only</h3><p>This page is only for the shop owner. You are signed in as ' + esc(user.email || "this account") + ".</p><a class=\"op-btn\" href=\"/\">Go home</a></div>";
  });
});

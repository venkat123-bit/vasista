import { db, collection, query, where, onSnapshot, whenUser, esc, rupee, fmtDate, toDate, badgeHTML } from "./orders-common.js";

const list = document.getElementById("list");
whenUser().then((user) => {
  if (!user) { location.replace("/login"); return; }
  onSnapshot(query(collection(db, "orders"), where("uid", "==", user.uid)), (snap) => {
    const orders = snap.docs.map((d) => d.data())
      .sort((a, b) => (toDate(b.createdAt) || 0) - (toDate(a.createdAt) || 0));
    if (!orders.length) {
      list.innerHTML = '<div class="op-card op-empty"><p>You have not placed any orders yet.</p><a class="op-btn" href="/order">Start shopping</a></div>';
      return;
    }
    list.innerHTML = orders.map((o) => {
      const items = (o.items || []).map((i) => esc(i.name) + " (" + esc(i.grams) + ") × " + i.qty).join(", ");
      return '<a class="op-card ol-card" href="/order-details?id=' + encodeURIComponent(o.orderId) + '">' +
        '<div class="ol-top"><span class="ol-id">' + esc(o.orderId) + "</span>" + badgeHTML(o) + "</div>" +
        '<div class="ol-meta">' + esc(fmtDate(o.createdAt)) + " · " + rupee(o.pricing && o.pricing.total) +
        (o.fulfilment === "pickup" ? " · Pickup" : "") + "</div>" +
        '<p class="ol-items">' + items + "</p></a>";
    }).join("");
  }, () => {
    list.innerHTML = '<div class="op-card op-empty">Could not load your orders. Please refresh.</div>';
  });
});

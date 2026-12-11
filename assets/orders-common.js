// Shared helpers for My Orders, Order details and the Admin page.
import { auth, db, onAuthStateChanged, doc, getDoc } from "./firebase-config.js";
import {
  collection, query, where, getDocs, onSnapshot, orderBy, limit
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

export { auth, db, onAuthStateChanged, doc, getDoc, collection, query, where, getDocs, onSnapshot, orderBy, limit };

export const API = "https://vasista-pay.vasistanaturals.workers.dev";

export const STEPS = [
  { key: "placed", label: "Order placed", short: "Placed" },
  { key: "confirmed", label: "Confirmed", short: "Confirmed" },
  { key: "packed", label: "Packed", short: "Packed" },
  { key: "shipped", label: "Shipped", short: "Shipped" },
  { key: "out_for_delivery", label: "Out for delivery", short: "On the way" },
  { key: "delivered", label: "Delivered", short: "Delivered" },
];
export const PICKUP_LABELS = { packed: "Ready for pickup", delivered: "Picked up" };
export function stepsFor(order) {
  if (order && order.fulfilment === "pickup") {
    return [
      { key: "placed", label: "Order placed" }, { key: "confirmed", label: "Confirmed" },
      { key: "packed", label: "Ready for pickup" }, { key: "delivered", label: "Picked up" },
    ];
  }
  return STEPS;
}
export function statusLabel(order) {
  const s = order.status;
  if (s === "awaiting_payment") return "Payment pending";
  if (s === "cancelled") return "Cancelled";
  if (order.fulfilment === "pickup" && PICKUP_LABELS[s]) return PICKUP_LABELS[s];
  const f = STEPS.find((x) => x.key === s);
  return f ? f.label : s;
}
export const PAY_LABEL = { cod: "Cash on Delivery", pay_at_pickup: "Pay at pickup", razorpay: "Paid online (Razorpay)" };

export const rupee = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
export const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Firestore Timestamp, ISO string or Date -> Date
export function toDate(v) {
  if (!v) return null;
  if (typeof v.toDate === "function") return v.toDate();
  const d = new Date(v);
  return isNaN(d) ? null : d;
}
export function fmtDate(v, withTime = true) {
  const d = toDate(v); if (!d) return "";
  const o = { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" };
  if (withTime) { o.hour = "numeric"; o.minute = "2-digit"; }
  return d.toLocaleString("en-IN", o);
}
export function mapLink(c) {
  return c && c.lat && c.lng ? "https://www.google.com/maps?q=" + encodeURIComponent(c.lat + "," + c.lng) : "";
}

// Wait for Firebase to tell us who is signed in (null if nobody)
export function whenUser() {
  return new Promise((resolve) => {
    const off = onAuthStateChanged(auth, (u) => { off(); resolve(u); });
  });
}

// Call the Cloudflare Worker with the customer's login token
export async function api(path, body) {
  const user = auth.currentUser;
  if (!user) throw new Error("Please sign in to continue.");
  const token = await user.getIdToken();
  let res;
  try {
    res = await fetch(API + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify(body || {}),
    });
  } catch (e) { throw new Error("Could not reach the server. Please check your internet and try again."); }
  let data = {};
  try { data = await res.json(); } catch (e) { /* ignore */ }
  if (!res.ok || data.ok === false) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

// Amazon-style vertical timeline (HTML string)
export function timelineHTML(order) {
  const steps = stepsFor(order);
  const done = {};
  (order.timeline || []).forEach((t) => { done[t.status] = t; });
  const cancelled = order.status === "cancelled";
  let currentIdx = -1;
  steps.forEach((s, i) => { if (done[s.key]) currentIdx = i; });
  let html = '<ol class="tl">';
  steps.forEach((s, i) => {
    const t = done[s.key];
    const cls = t ? (i === currentIdx && !cancelled && order.status !== "delivered" ? "tl-now" : "tl-done") : "tl-todo";
    html += '<li class="' + cls + '"><span class="tl-dot"></span><div class="tl-body"><b>' + esc(s.label) + "</b>" +
      (t ? '<small>' + esc(fmtDate(t.at)) + "</small>" + (t.note && t.note !== "Order placed" ? "<em>" + esc(t.note) + "</em>" : "") : "") +
      "</div></li>";
  });
  if (cancelled) {
    const t = done.cancelled;
    html += '<li class="tl-cancel"><span class="tl-dot"></span><div class="tl-body"><b>Cancelled</b>' +
      (t ? "<small>" + esc(fmtDate(t.at)) + "</small>" + (t.note ? "<em>" + esc(t.note) + "</em>" : "") : "") + "</div></li>";
  }
  return html + "</ol>";
}
export function badgeHTML(order) {
  const s = order.status;
  const tone = s === "delivered" ? "ok" : s === "cancelled" ? "bad" : s === "awaiting_payment" ? "warn" : "go";
  return '<span class="ob ob-' + tone + '">' + esc(statusLabel(order)) + "</span>";
}

// Order placing + online payment. Talks to the Cloudflare Worker (vasista-pay):
//   /place-order  Cash on Delivery / Pay at pickup
//   /create-order server works out the price, makes our order ID + the Razorpay order
//   /verify       server checks Razorpay's signature before the order counts as paid
// window.VasistaPay.place(payload) and .pay(payload) both resolve { orderId, paymentId? }
import { auth, onAuthStateChanged } from "./firebase-config.js";

const API = "https://vasista-pay.vasistanaturals.workers.dev";

function currentUser() {
  return new Promise(function (resolve) {
    if (auth.currentUser) return resolve(auth.currentUser);
    const off = onAuthStateChanged(auth, function (u) { off(); resolve(u); });
  });
}

async function call(path, body) {
  const user = await currentUser();
  if (!user) throw new Error("login");
  let token;
  try { token = await user.getIdToken(); } catch (e) { throw new Error("login"); }
  let res;
  try {
    res = await fetch(API + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify(body),
    });
  } catch (e) {
    throw new Error("Could not reach the server. Please check your internet and try again.");
  }
  let data = {};
  try { data = await res.json(); } catch (e) { /* ignore */ }
  if (res.status === 401) throw new Error("login");
  if (!res.ok || data.ok === false) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

window.VasistaPay = {
  // Cash on Delivery / Pay at pickup
  place: async function (payload) {
    const r = await call("/place-order", payload);
    return { orderId: r.orderId };
  },
  // Online payment
  pay: async function (payload) {
    const order = await call("/create-order", payload);
    const c = payload.customer;
    return new Promise(function (resolve, reject) {
      const rzp = new window.Razorpay({
        key: order.keyId,
        order_id: order.razorpayOrderId,
        amount: order.amount,
        currency: order.currency,
        name: "Vasista Food and Traders",
        description: "Order " + order.orderId,
        prefill: { name: c.name, contact: c.phone },
        theme: { color: "#7c1f2b" },
        modal: { ondismiss: function () { reject(new Error("cancelled")); } },
        handler: async function (resp) {
          try {
            await call("/verify", {
              orderId: order.orderId,
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
            });
            resolve({ orderId: order.orderId, paymentId: resp.razorpay_payment_id });
          } catch (err) {
            reject(new Error("We received your payment (ID " + resp.razorpay_payment_id + ") but could not confirm it automatically. Please check My Orders in a minute, or call us on 8341383888."));
          }
        },
      });
      rzp.on("payment.failed", function () { /* Razorpay shows the error and lets the customer retry */ });
      rzp.open();
    });
  },
};

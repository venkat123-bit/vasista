// Razorpay online payment. Talks to the Cloudflare Worker (vasista-pay):
//   /create-order -> server works out the price and creates the Razorpay order
//   /verify       -> server checks Razorpay's signature before the order counts as paid
// Exposes window.VasistaPay.pay({ items, customer, coupon }) -> Promise<{ paymentId, orderId }>
import { auth } from "./firebase-config.js";

const API = "https://vasista-pay.vasistanaturals.workers.dev";

async function call(path, body) {
  const headers = { "Content-Type": "application/json" };
  try {
    // If the customer is logged in, send their login token so the order is linked to them
    if (auth && auth.currentUser) headers.Authorization = "Bearer " + (await auth.currentUser.getIdToken());
  } catch (e) { /* ignore: guest order */ }

  let res;
  try {
    res = await fetch(API + path, { method: "POST", headers: headers, body: JSON.stringify(body) });
  } catch (e) {
    throw new Error("Could not reach the payment server. Please check your internet and try again.");
  }
  let data = {};
  try { data = await res.json(); } catch (e) { /* ignore */ }
  if (!res.ok) throw new Error(data.error || "Could not start the payment. Please try again.");
  return data;
}

window.VasistaPay = {
  pay: async function (payload) {
    const order = await call("/create-order", payload);
    const c = payload.customer;
    return new Promise(function (resolve, reject) {
      const rzp = new window.Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amount,
        currency: order.currency,
        name: "Vasista Food and Traders",
        description: "Order payment",
        prefill: { name: c.name, contact: c.phone },
        theme: { color: "#7c1f2b" },
        modal: { ondismiss: function () { reject(new Error("cancelled")); } },
        handler: async function (resp) {
          try {
            await call("/verify", resp);
            resolve({ paymentId: resp.razorpay_payment_id, orderId: resp.razorpay_order_id });
          } catch (err) {
            reject(new Error("We received your payment but could not verify it automatically. Please WhatsApp us with Payment ID " + resp.razorpay_payment_id + "."));
          }
        },
      });
      rzp.on("payment.failed", function () { /* Razorpay shows the error and lets the customer retry */ });
      rzp.open();
    });
  },
};

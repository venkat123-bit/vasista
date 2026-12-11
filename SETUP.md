# Vasista order system: setup (about 20 minutes, all free)

## 1. Copy the website files
Copy everything in this folder into your website folder, **keeping the same folders**
(`assets/` files go in `assets/`). Say yes to replace the files that already exist.

New files: `my-orders.html`, `order-details.html`, `admin.html`, and in `assets/`:
`orders-common.js`, `orders.css`, `my-orders.js`, `order-details.js`, `admin.js`.
Changed files: `cart.html`, `contact.html`, `profile.html`, `privacy.html`, `terms.html`,
`refund-policy.html`, `shipping-policy.html`, `firebase.json`, and in `assets/`:
`cart.js`, `razorpay-pay.js`, `bottom-nav.js`, `chatbot.js`, `product.js`.
You can delete the old `functions/` folder; it is not used any more (no Blaze plan needed).

## 2. Firestore rules (Firebase console > Firestore Database > Rules)
Open `firestore.rules.txt` and add its blocks inside your existing rules. Change the admin
email in `isAdmin()` if the owner's login email is different. Press Publish.

## 3. Get a Firebase service account key (lets the Worker save orders)
Firebase console > Project settings > Service accounts > **Generate new private key**.
A .json file downloads. Keep it private. **Never send it to anyone or put it on the website.**

## 4. Update the Cloudflare Worker
In the `worker/` folder, edit `wrangler.toml`:
- `ADMIN_EMAILS` = the owner's login email (Google sign-in is best; the email must be verified)
- `RAZORPAY_KEY_ID` = your `rzp_test_...` key while testing, `rzp_live_...` when real

Then in a terminal inside `worker/`:
```
npx wrangler secret put RAZORPAY_KEY_SECRET        (paste the Razorpay Key Secret)
npx wrangler secret put FIREBASE_SERVICE_ACCOUNT   (paste the WHOLE contents of the .json file)
npx wrangler deploy
```
(Secrets go into Cloudflare only. If you prefer, add them in the Cloudflare dashboard:
Workers > vasista-pay > Settings > Variables and Secrets.)

Check it works: open `https://vasista-pay.vasistanaturals.workers.dev/health` and you should see `{"ok":true}`.

Optional safety net (if a customer pays and closes the tab): in Razorpay dashboard > Webhooks add
`https://vasista-pay.vasistanaturals.workers.dev/razorpay-webhook`, event `payment.captured`,
choose a secret, and save the same secret with `npx wrangler secret put RAZORPAY_WEBHOOK_SECRET`.

## 5. Publish the website and test
1. Deploy your website as usual.
2. Log in, add something to the cart, choose Cash on Delivery, place the order. You land on the confirmation page with an ID like `VFT-20261211-0001`.
3. Open `/admin` while logged in as the owner. The order shows under **New**. Tap **Confirm order**, then the next steps. The customer's order page updates live.
4. Test online payment with Razorpay **test mode** before switching to the live key.

## How you use it every day
- `/admin` shows New orders first. Each card has the customer's phone, address, pincode, landmark and a **Open in Google Maps** link.
- **Show map** shows all pins. **Group by area** sorts by pincode so you can plan the route.
- **Print delivery sheet** prints only active orders, grouped by area. **Export CSV** opens in Excel.
- Cash on Delivery orders turn to "paid" when you press **Mark delivered**.
- If a customer cancels an order they already paid for online, the card shows **Refund needed**. Refund it in the Razorpay dashboard, then tap **Refund sent**.

## Things to know
- The test coupon `VT-TEST-7391` is removed from the website and switched off on the server. To use it for testing, set `ENABLE_TEST_COUPON = "1"` in `wrangler.toml` AND add it back in `cart.js`; switch it off again before going live.
- Prices come from the Worker's price list (same as `pricing.js`). If you change a price or add a product, update both `catalog.js` and the `PRICES` table in `worker/worker.js`, then deploy. `catalog.js` does not list Millet Laddu or Dry Fruits Laddus 500g although prices exist for them.
- After login the site returns to the home page, so customers tap Cart again (their cart is saved).
- Old orders from before this update are not shown in My Orders.

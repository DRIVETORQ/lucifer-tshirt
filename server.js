require("dotenv").config();

const express = require("express");
const Razorpay = require("razorpay");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

const PRODUCT_PRICE = 699;
const PRODUCT_NAME = "LuciFerX14 Gothic Warrior T-Shirt";

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

function sendError(res, status, message) {
  return res.status(status).json({ success: false, error: message });
}

function getRazorpayClient() {
  const key_id = process.env.RAZORPAY_KEY_ID;
  const key_secret = process.env.RAZORPAY_KEY_SECRET;

  if (!key_id || !key_secret || key_id.includes("your_key") || key_secret.includes("your_key")) {
    return null;
  }

  return new Razorpay({ key_id, key_secret });
}

function readOrders() {
  const file = path.join(__dirname, "data", "orders.json");
  if (!fs.existsSync(file)) return [];
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return [];
  }
}

function saveOrders(orders) {
  const file = path.join(__dirname, "data", "orders.json");
  fs.writeFileSync(file, JSON.stringify(orders, null, 2));
}

function requireAdminPassword(req, res, next) {
  const password = req.query.password || req.headers["x-admin-password"];
  const correctPassword = process.env.ADMIN_PASSWORD || "change-this-password";

  if (password === correctPassword) {
    return next();
  }

  return res.status(401).send(`
<!DOCTYPE html>
<html>
<head>
  <title>Admin Login</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#080808;color:white;font-family:Arial,sans-serif}
    .box{width:92%;max-width:420px;background:#111;border:1px solid #292929;border-radius:18px;padding:28px;box-shadow:0 0 45px rgba(214,0,0,.18)}
    h1{margin:0 0 10px;font-size:30px}
    p{color:#ccc;line-height:1.5}
    input{width:100%;padding:14px;border-radius:8px;border:1px solid #333;background:#080808;color:white;font-size:16px;box-sizing:border-box;margin:14px 0}
    button{width:100%;padding:14px;border:0;border-radius:8px;background:#d60000;color:white;font-size:16px;font-weight:800;cursor:pointer}
  </style>
</head>
<body>
  <div class="box">
    <h1>Admin Login</h1>
    <p>Enter password to view orders.</p>
    <form method="GET" action="/admin/orders">
      <input type="password" name="password" placeholder="Admin Password" required autofocus>
      <button type="submit">Open Orders</button>
    </form>
  </div>
</body>
</html>
  `);
}

app.get("/api/config", (req, res) => {
  const key = process.env.RAZORPAY_KEY_ID || "";
  res.json({
    success: true,
    razorpayKeyId: key,
    productName: PRODUCT_NAME,
    productPrice: PRODUCT_PRICE
  });
});

app.post("/api/create-order", async (req, res) => {
  try {
    const { name, phone, size, quantity, address } = req.body;

    if (!name || !phone || !size || !quantity || !address) {
      return sendError(res, 400, "Please fill all order details.");
    }

    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 10) {
      return sendError(res, 400, "Invalid quantity.");
    }

    const razorpay = getRazorpayClient();
    if (!razorpay) {
      return sendError(res, 500, "Razorpay keys are missing or incorrect. Check your .env file and restart server.");
    }

    const amount = PRODUCT_PRICE * qty * 100;

    const order = await razorpay.orders.create({
      amount,
      currency: "INR",
      receipt: "LFX14_" + Date.now(),
      notes: {
        product: PRODUCT_NAME,
        name,
        phone,
        size,
        quantity: String(qty),
        address
      }
    });

    res.json({
      success: true,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
      productName: PRODUCT_NAME,
      customer: { name, phone, size, quantity: qty, address }
    });
  } catch (error) {
    console.error("Create order error:", error);
    return sendError(res, 500, error.message || "Could not create payment order.");
  }
});

app.post("/api/verify-payment", (req, res) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      customer
    } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return sendError(res, 400, "Payment verification data missing.");
    }

    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!secret) {
      return sendError(res, 500, "Razorpay secret missing.");
    }

    const body = razorpay_order_id + "|" + razorpay_payment_id;
    const expectedSignature = crypto
      .createHmac("sha256", secret)
      .update(body)
      .digest("hex");

    if (expectedSignature !== razorpay_signature) {
      return sendError(res, 400, "Payment verification failed.");
    }

    const orders = readOrders();
    const qty = Number(customer.quantity || 1);

    const savedOrder = {
      id: "ORDER_" + Date.now(),
      product: PRODUCT_NAME,
      name: customer.name,
      phone: customer.phone,
      size: customer.size,
      quantity: qty,
      amount: PRODUCT_PRICE * qty,
      address: customer.address,
      razorpay_order_id,
      razorpay_payment_id,
      status: "paid",
      createdAt: new Date().toISOString()
    };

    orders.unshift(savedOrder);
    saveOrders(orders);

    res.json({ success: true, message: "Order placed successfully.", order: savedOrder });
  } catch (error) {
    console.error("Verify payment error:", error);
    return sendError(res, 500, error.message || "Could not verify payment.");
  }
});

app.get("/admin/orders", requireAdminPassword, (req, res) => {
  const orders = readOrders();
  const rows = orders.map((o) => `
    <tr>
      <td>${o.createdAt || ""}</td>
      <td>${o.name || ""}</td>
      <td>${o.phone || ""}</td>
      <td>${o.size || ""}</td>
      <td>${o.quantity || ""}</td>
      <td>₹${o.amount || ""}</td>
      <td>${o.address || ""}</td>
      <td>${o.razorpay_payment_id || ""}</td>
    </tr>
  `).join("");

  res.send(`
<!DOCTYPE html>
<html>
<head>
  <title>LuciFerX14 Orders</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body{background:#080808;color:#fff;font-family:Arial,sans-serif;padding:25px}
    h1{color:#fff}
    table{width:100%;border-collapse:collapse;background:#111}
    th,td{border:1px solid #333;padding:10px;text-align:left;vertical-align:top}
    th{color:#ff2a2a}
    .wrap{overflow-x:auto}
  </style>
</head>
<body>
  <h1>LuciFerX14 Orders</h1>
  <p>Total Orders: ${orders.length}</p>
  <div class="wrap">
    <table>
      <tr>
        <th>Date</th><th>Name</th><th>Phone</th><th>Size</th><th>Qty</th><th>Amount</th><th>Address</th><th>Payment ID</th>
      </tr>
      ${rows || "<tr><td colspan='8'>No orders yet.</td></tr>"}
    </table>
  </div>
</body>
</html>
  `);
});

app.use((req, res) => {
  res.status(404).json({ success: false, error: "Route not found." });
});

app.listen(PORT, () => {
  console.log(`LuciFerX14 site running on http://localhost:${PORT}`);
});

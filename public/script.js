let config = {
  productPrice: 699,
  productName: "LuciFerX14 Gothic Warrior T-Shirt",
  razorpayKeyId: ""
};

const form = document.getElementById("checkoutForm");
const quantity = document.getElementById("quantity");
const total = document.getElementById("total");
const msg = document.getElementById("message");
const payBtn = document.getElementById("payBtn");

function showMessage(text, type) {
  msg.className = type;
  msg.innerText = text;
}

async function readJsonSafe(response) {
  const text = await response.text();

  if (!text) {
    throw new Error("Server returned empty response. Make sure backend is running with: npm start");
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error("Server did not return JSON. Backend may have crashed. Check terminal error.");
  }
}

function updateTotal() {
  const amount = config.productPrice * Number(quantity.value || 1);
  total.innerText = "₹" + amount;
}

async function loadConfig() {
  try {
    const res = await fetch("/api/config");
    const data = await readJsonSafe(res);
    if (data.success) {
      config = data;
      updateTotal();
    }
  } catch (error) {
    showMessage(error.message, "error");
  }
}

function getCustomer() {
  return {
    name: document.getElementById("name").value.trim(),
    phone: document.getElementById("phone").value.trim(),
    size: document.getElementById("size").value,
    quantity: Number(document.getElementById("quantity").value),
    address: document.getElementById("address").value.trim()
  };
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  if (!form.checkValidity()) {
    form.reportValidity();
    return;
  }

  if (typeof Razorpay === "undefined") {
    showMessage("Razorpay checkout script is not loading. Check internet connection.", "error");
    return;
  }

  const customer = getCustomer();
  payBtn.disabled = true;
  payBtn.innerText = "Creating payment...";

  try {
    const res = await fetch("/api/create-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(customer)
    });

    const data = await readJsonSafe(res);

    if (!data.success) {
      throw new Error(data.error || "Could not create order.");
    }

    const options = {
      key: data.keyId,
      amount: data.amount,
      currency: data.currency,
      name: "LuciFerX14",
      description: data.productName,
      order_id: data.orderId,
      prefill: {
        name: customer.name,
        contact: customer.phone
      },
      handler: async function (response) {
        showMessage("Payment successful. Saving your order...", "success");

        const verifyRes = await fetch("/api/verify-payment", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...response,
            customer
          })
        });

        const verifyData = await readJsonSafe(verifyRes);

        if (!verifyData.success) {
          throw new Error(verifyData.error || "Payment done but order save failed.");
        }

        showMessage("Order placed successfully! Your order ID is " + verifyData.order.id, "success");
        form.reset();
        updateTotal();
      },
      modal: {
        ondismiss: function () {
          showMessage("Payment cancelled. Order was not placed.", "error");
        }
      },
      theme: {
        color: "#d60000"
      }
    };

    const razorpay = new Razorpay(options);
    razorpay.open();
  } catch (error) {
    showMessage(error.message, "error");
  } finally {
    payBtn.disabled = false;
    payBtn.innerText = "Pay & Place Order";
  }
});

quantity.addEventListener("change", updateTotal);
loadConfig();

# LuciFerX14 Direct Order Site - Fixed Version

This version fixes the JSON error:

`Failed to execute 'json' on 'Response': Unexpected end of JSON input`

## Setup

Install packages:

```bash
npm install
```

Create `.env` from `.env.example`:

```bash
copy .env.example .env
```

Add your Razorpay keys:

```env
RAZORPAY_KEY_ID=rzp_test_or_live_key
RAZORPAY_KEY_SECRET=your_secret_key
ADMIN_PASSWORD=yourStrongPassword
PORT=3000
```

Start server:

```bash
npm start
```

Open:

```text
http://localhost:3000
```

Admin orders page:

```text
http://localhost:3000/admin/orders
```

## Important

Do not open `public/index.html` directly by double clicking.

Always run with:

```bash
npm start
```

Then open:

```text
http://localhost:3000
```

Otherwise payment/order APIs will not work.

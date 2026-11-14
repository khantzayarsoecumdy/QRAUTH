# QR Code Login + Food Ordering: Spring Boot + React

- **Super admin** signs in with a username and password, then creates user accounts. Each account gets its own **QR code**, which the admin can download or print.
- **Users** sign in by **scanning that QR code** with the camera, or by uploading a photo of it. They don't need a password.
- Once signed in, **users order food**: browse the menu, fill a cart, place an order, and follow its status live.
- The **admin runs the kitchen**: manages the menu (categories, items, prices, sold out) and works through incoming orders.

```
QR/
├── backend/    Spring Boot 4.1 (Java 21+), Spring Security, JWT, JPA, ZXing
└── frontend/   React 19 + Vite, html5-qrcode scanner
```

## Run it

**Requirements:** Java 21 or newer, and Node.js 20 or newer. You don't need to install Maven because the wrapper is included.

### 1. Backend (port 8080)

```bash
cd backend
./mvnw spring-boot:run          # Windows: mvnw.cmd spring-boot:run
```

On first start the app creates the super admin account:

| Username     | Password    |
|--------------|-------------|
| `superadmin` | `Admin@123` |

Change these with the `SUPER_ADMIN_USERNAME` and `SUPER_ADMIN_PASSWORD` environment variables **before the first start**.

### 2. Frontend (port 5173)

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

## Try the flow

1. Choose **Admin login** and sign in as `superadmin`.
2. Fill in **Create QR login account** (full name, username, and optionally an email).
3. A QR code appears. Click **Download PNG** or **Print** to save it.
4. Sign out. On the **Scan QR code** tab, click **Scan with camera** and show the QR code to the camera, or click **Upload QR image** and pick the PNG.
5. You are now signed in as that user.

From the dashboard the admin can also:
- **New QR**: issues a new QR code. The old one stops working right away and the user's open sessions are signed out.
- **Disable/Enable**: blocks or unblocks login. Disabling also signs the user out right away.
- **Delete**: removes the account.

### Order food

A fresh database starts with a small sample menu (set `MENU_SEED_SAMPLE=false` to skip it).

1. Signed in as a QR user, you land on the **Menu**. Tap **Add** on a few items, adjust quantities in **Your order**, optionally add a note for the kitchen, and click **Place order**.
2. **My orders** shows the order's progress: *Placed → Preparing → Ready → Completed*. It refreshes every 10 seconds while an order is open. You can cancel an order while it is still *Placed*.
3. In another browser (or a private window), sign in as the admin and open **Orders**. New orders appear within 10 seconds, oldest first. Click **Start preparing**, **Mark ready**, then **Complete**. The customer sees each step.
4. On **Menu**, the admin adds or edits categories and items, and uses **Mark sold out** when something runs out. Sold-out items stay visible to customers but can't be ordered.

Order rules:
- **Prices come from the server.** The client sends only item ids and quantities. Each order stores a copy of the item names and prices, so later menu changes or deletions don't alter past orders.
- **Status changes follow the workflow.** Steps can't be skipped, and finished orders can't change. Customers can cancel only before the kitchen starts. Staff can cancel any open order.
- **Order history is kept** when the admin deletes a user's account.

## Scanning with a phone

Browsers allow camera access only on `https://` or `localhost`. To scan from a phone on the same Wi-Fi:

```bash
cd frontend
npm run dev:https      # serves https://<your-PC-LAN-IP>:5173 with a self-signed certificate
```

Open the printed `Network:` URL on the phone and accept the certificate warning. The Vite proxy forwards `/api` to the backend on your PC.

## How it works

```
Admin creates account
  └─ backend generates 256-bit random secret
       ├─ stores only SHA-256(secret) in DB
       └─ returns QR PNG encoding "QRLOGIN:<secret>"   (shown once)

User scans QR  ──►  POST /api/auth/qr-login {qrCode}
  └─ backend hashes secret, looks up user, checks enabled
       └─ returns JWT (HS256) with uid, roles, token version
```

- **Only a hash is stored.** A database leak does not expose working QR codes. Because of this, the admin can't view a QR code again later. If it's lost, the admin clicks **New QR**.
- **Revocation takes effect right away.** Each JWT carries the user's `tokenVersion`. Regenerating the QR code or disabling the account increments that version, so older tokens are rejected on the next request.
- **Roles:** `/api/admin/**` requires `SUPER_ADMIN`. QR users have the `USER` role and can't reach admin endpoints.

### API

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| POST | `/api/auth/login` | none | Super admin login `{username, password}` |
| POST | `/api/auth/qr-login` | none | QR login `{qrCode}`, the raw scanned text |
| GET | `/api/auth/me` | any | Current user |
| GET | `/api/admin/users` | SUPER_ADMIN | List QR accounts |
| POST | `/api/admin/users` | SUPER_ADMIN | Create `{username, fullName, email?}` → `{user, qrImage}` |
| POST | `/api/admin/users/{id}/regenerate-qr` | SUPER_ADMIN | New QR code → `{user, qrImage}` |
| PATCH | `/api/admin/users/{id}/status` | SUPER_ADMIN | `{enabled: true/false}` |
| DELETE | `/api/admin/users/{id}` | SUPER_ADMIN | Delete account |
| GET | `/api/menu` | any | Menu: categories with their items (sold-out items included, `available: false`) |
| POST | `/api/orders` | USER | Place an order `{items: [{menuItemId, quantity}], note?}` |
| GET | `/api/orders` | any | The signed-in user's orders, newest first |
| POST | `/api/orders/{id}/cancel` | owner | Cancel your own order while it is `PENDING` |
| POST | `/api/admin/menu/categories` | SUPER_ADMIN | Create category `{name, sortOrder?}` |
| PUT | `/api/admin/menu/categories/{id}` | SUPER_ADMIN | Rename or reorder a category |
| DELETE | `/api/admin/menu/categories/{id}` | SUPER_ADMIN | Delete an empty category |
| POST | `/api/admin/menu/items` | SUPER_ADMIN | Create item `{categoryId, name, description?, price, imageUrl?, available?}` |
| PUT | `/api/admin/menu/items/{id}` | SUPER_ADMIN | Update item (same body) |
| PATCH | `/api/admin/menu/items/{id}/availability` | SUPER_ADMIN | `{available: true/false}` (sold out) |
| DELETE | `/api/admin/menu/items/{id}` | SUPER_ADMIN | Delete item |
| GET | `/api/admin/orders?status=` | SUPER_ADMIN | All orders, newest first, optionally filtered by status |
| PATCH | `/api/admin/orders/{id}/status` | SUPER_ADMIN | `{status}`: `PREPARING`, `READY`, `COMPLETED` or `CANCELLED` |

`qrImage` is a `data:image/png;base64,...` URL.

## Configuration

Backend settings are in `backend/src/main/resources/application.yml`. You can set them as environment variables:

| Variable | Default | Notes |
|----------|---------|-------|
| `JWT_SECRET` | random per start | **Set this in production** (32 or more characters). Without it, everyone is signed out whenever the server restarts. |
| `JWT_EXPIRATION_MINUTES` | `480` | Session length |
| `SUPER_ADMIN_USERNAME` / `SUPER_ADMIN_PASSWORD` | `superadmin` / `Admin@123` | Used only when no super admin exists yet |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173,https://localhost:5173` | Needed only if the frontend calls the API directly instead of through the proxy |
| `MENU_SEED_SAMPLE` | `true` | Adds a sample menu when the database has no categories and no orders yet |

**Currency:** prices are shown in US dollars by default. To change that, set `VITE_CURRENCY` to an ISO 4217 code when you start or build the frontend, for example `VITE_CURRENCY=MMK npm run dev`. This only changes how prices are displayed, not the stored values.

**Database:** by default the app uses an H2 file database in `backend/data/`. To use MySQL:

```bash
DB_URL=jdbc:mysql://localhost:3306/qrlogin DB_USERNAME=root DB_PASSWORD=secret \
  ./mvnw spring-boot:run -Dspring-boot.run.profiles=mysql
```

**Frontend production build:** run `npm run build`, which outputs to `frontend/dist/`. If the API is on a different host, set `VITE_API_BASE_URL=https://api.example.com` at build time and add that site's origin to `CORS_ALLOWED_ORIGINS`.

## Tests

```bash
cd backend
./mvnw test
```

`QrLoginFlowTest` runs the whole flow against a real server. It covers admin login, account creation, **decoding the generated QR PNG**, QR login, role checks, invalidating old codes with **New QR**, disable, and delete.

`FoodOrderingFlowTest` signs two customers in by QR code and covers menu management, placing orders with server-side pricing, rejecting sold-out and invalid items, customers seeing only their own orders, the status workflow, cancel rules, and keeping order history after menu edits and account deletion.

## Before going to production

- Set `JWT_SECRET` and a strong `SUPER_ADMIN_PASSWORD`, and serve everything over HTTPS.
- A QR code works like a password. Anyone holding a photo of it can sign in. Tell users to keep it private, and use **New QR** whenever one might be exposed.
- Consider adding rate limiting to `/api/auth/login`. Brute-forcing a QR secret isn't practical because it is 256 bits, but the admin password is a weaker target.
- The JWT is kept in `localStorage`, which is common for SPAs but readable by any XSS. If you need stronger protection, switch to HttpOnly cookies.

# QR Code Login + Food Ordering: Spring Boot + React

- **Super admin** signs in with a username and password, then creates customer QR accounts and delegated admin accounts.
- **Admins** sign in with a username and password. A super admin grants each admin specific permissions for the work they need to do.
- **Users** sign in by **scanning that QR code** with the camera, or by uploading a photo of it. They don't need a password.
- Once signed in, **users order food**: browse the menu, fill a cart, place an order, and follow its status live.
- The **admin team runs the kitchen**: manages the menu, verifies payments, and works through incoming orders. Completed and cancelled orders are kept in a separate history view.

```
QR/
├── backend/    Spring Boot 4.1 (Java 25), Spring Security, JWT, JPA, ZXing
├── frontend/   React 19 + Vite web app
└── mobile/     React Native + Expo app for Android and iPhone
```

## Run it

**Requirements:** Java 25 (the latest LTS), and Node.js 20 or newer. You don't need to install Maven because the wrapper is included. Ensure `JAVA_HOME` points to your JDK 25 installation; Maven uses `JAVA_HOME` even if `java -version` reports a different version.

### 1. Backend (port 8080)

```bash
cd backend
./mvnw spring-boot:run          # Windows: mvnw.cmd spring-boot:run
```

On Windows PowerShell, if `JAVA_HOME` points to a different JDK, set it to your Java 25 installation before running Maven:

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-25'
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
.\mvnw.cmd spring-boot:run
```

On first start the app creates the super admin account:

| Username     | Password    |
| ------------ | ----------- |
| `superadmin` | `Admin@123` |

Change these with the `SUPER_ADMIN_USERNAME` and `SUPER_ADMIN_PASSWORD` environment variables **before the first start**.
Existing H2 and MySQL databases are upgraded on startup for delegated admin roles and order-history visibility; existing accounts and orders are preserved.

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

Super admins can open **Admin accounts** to create staff logins, grant or change their permissions, disable access, or delete an admin account. Permission changes and disabling an account sign out that admin's existing sessions.
Super admins and admins with **Menu** permission can manage image-based advertisement slides from **Ads**. Active slides rotate above the customer menu. Customers can find the business phone, email, location, and opening time from **Contact**.

### Order food

A fresh database starts with a small sample menu (set `MENU_SEED_SAMPLE=false` to skip it).

1. Signed in as a QR user, browse the **Menu**, add items, then click **Place order**. The order is saved as **Unpaid** and remains visible in **My orders**.
2. Pay using the KPay QR shown on the order, then click **Finish payment**. This sends a payment confirmation request to the admin.
3. In another browser, the admin opens **Orders**, verifies the KPay transfer, and clicks **Mark paid**. If the customer could not submit the request, the admin can still mark it paid after independently verifying the transfer. Orders refresh every 10 seconds; the kitchen cannot start an unpaid order.
4. After payment is verified, the admin advances the order through **Start preparing** and **Mark ready & notify customer**. The customer sees a payment confirmation after verification and is asked to leave an optional rating and comment. While an order is **Ready**, their open **My orders** page repeats a pickup alert until they confirm pickup; this completes the order. Staff can also complete it from the admin order page.
5. In **Orders**, upload or replace the KPay QR customers should use. On **Menu**, manage categories and items, upload food images, set timed discounts, and mark sold-out items.
6. Completed and cancelled orders move to **Order history**. Completed orders are hidden from the customer's order list by default; a super admin or an admin granted **Customer visibility** can change that from the order detail page. Authorized staff can delete final history records.

Order rules:

- **Prices come from the server.** The client sends only item ids and quantities. Each order locks a copy of the item names and prices at order time, so later menu edits or promotion expiry do not change existing orders.
- **Payment is manually verified.** Customers pay using the admin-uploaded KPay QR and click **Finish payment** to notify the admin. The order remains unpaid until the admin verifies the transfer and marks it paid.
- **Pickup, payment, and review prompts are in-app.** A customer sees a payment confirmation and an optional rating request after an admin verifies payment. Their open **My orders** page refreshes automatically and repeats the pickup sound and popup while an order is **Ready**. After the customer interacts with the page once, the browser allows the sound to play. Admins can read submitted stars and comments in order history. These alerts do not send SMS, email, or an OS push notification.
- **Receipts are available when ready.** Customers can download a PDF receipt from a ready order in **My orders**. The receipt contains the saved order items, prices, and payment details.
- **Food photos and timed discounts:** On the admin Menu page, upload a PNG or JPEG photo (up to 5 MB) and set a discount percentage with From/To times. The discount applies from the start time up to (but not including) the end time; after expiry the original price is used automatically. Schedule times use Asia/Yangon. Food and KPay QR images are stored locally in `backend/uploads/menu/` by default; set `MENU_IMAGE_DIR` to change the storage directory.
- **Status changes follow the workflow.** Steps can't be skipped, and finished orders can't change. Customers can cancel only before the kitchen starts. Staff can cancel open unpaid orders; paid orders require a refund before cancellation.
- **Order history is kept** when the admin deletes a user's account.

## Scanning with a phone

Browsers allow camera access only on `https://` or `localhost`. To scan from a phone on the same Wi-Fi:

```bash
cd frontend
npm run dev:https      # serves https://<your-PC-LAN-IP>:5173 with a self-signed certificate
```

Open the printed `Network:` URL on the phone and accept the certificate warning. The Vite proxy forwards `/api` to the backend on your PC.

## React Native app with Expo

The Expo app is in `mobile/` and uses the same Spring Boot API as the web app. Customer QR login, menu search, ads, item customization, orders and post-payment reviews are available in the customer app. Staff screens include orders, payment verification, menu, ads, customer QR accounts, reviews, history, sales, and admin permissions.

1. Deploy the backend to a public HTTPS address before using the app on phones.
2. In `mobile/`, copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_BASE_URL` to the backend's public HTTPS origin. The app does not include a localhost or temporary API address.
3. Run `npm install`, then `npm start`. Open the project in Expo Go by scanning the terminal QR code.
4. For Android and iPhone install builds, configure an Expo/EAS account and run `npx eas-cli@latest build --platform all` from `mobile/`.

The app stores its login token with Expo SecureStore. The live QR scanner uses the device camera, and the image picker supports QR images, menu photos, advertisements, and payment QR updates. Reviews are requested only after admin payment verification.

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
- **Roles and permissions:** Super admins have all admin permissions. Delegated `ADMIN` accounts receive only the permissions granted by a super admin; QR customers have the `USER` role and cannot access admin endpoints. Updating or disabling an admin revokes existing sessions.
- **Delegated permissions:** `ORDERS` manages active order status; `PAYMENTS` verifies payments and manages the payment QR; `MENU` manages categories and items; `CUSTOMER_ACCOUNTS` manages QR customer accounts; `ORDER_HISTORY` views final orders; `DELETE_HISTORY` deletes final orders; and `ORDER_VISIBILITY` changes completed-order visibility. The last two require `ORDER_HISTORY`.

### API

| Method | Path                                      | Auth                               | Purpose                                                                                                                                                                                                                |
| ------ | ----------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/api/auth/login`                         | none                               | Admin login `{username, password}`                                                                                                                                                                                     |
| POST   | `/api/auth/qr-login`                      | none                               | QR login `{qrCode}`, the raw scanned text                                                                                                                                                                              |
| GET    | `/api/auth/me`                            | any                                | Current user                                                                                                                                                                                                           |
| GET    | `/api/admin/admins`                       | SUPER_ADMIN                        | List delegated admins                                                                                                                                                                                                  |
| POST   | `/api/admin/admins`                       | SUPER_ADMIN                        | Create `{username, fullName, email?, password, permissions}`                                                                                                                                                           |
| PATCH  | `/api/admin/admins/{id}/permissions`      | SUPER_ADMIN                        | Replace an admin's granted permissions                                                                                                                                                                                 |
| PATCH  | `/api/admin/admins/{id}/status`           | SUPER_ADMIN                        | Enable or disable an admin; disabling revokes sessions                                                                                                                                                                 |
| DELETE | `/api/admin/admins/{id}`                  | SUPER_ADMIN                        | Delete a delegated admin                                                                                                                                                                                               |
| GET    | `/api/admin/users`                        | CUSTOMER_ACCOUNTS                  | List QR customer accounts                                                                                                                                                                                              |
| POST   | `/api/admin/users`                        | CUSTOMER_ACCOUNTS                  | Create `{username, fullName, email?}` → `{user, qrImage}`                                                                                                                                                              |
| POST   | `/api/admin/users/{id}/regenerate-qr`     | CUSTOMER_ACCOUNTS                  | New QR code → `{user, qrImage}`                                                                                                                                                                                        |
| PATCH  | `/api/admin/users/{id}/status`            | CUSTOMER_ACCOUNTS                  | `{enabled: true/false}`                                                                                                                                                                                                |
| DELETE | `/api/admin/users/{id}`                   | CUSTOMER_ACCOUNTS                  | Delete account                                                                                                                                                                                                         |
| GET    | `/api/menu`                               | any                                | Menu: categories with their items (sold-out items included, `available: false`)                                                                                                                                        |
| GET    | `/api/admin/menu`                         | MENU                               | Admin menu catalog, including inactive product option groups and options                                                                                                                                               |
| POST   | `/api/orders`                             | USER                               | Place an order `{items: [{menuItemId, quantity, selectedOptionIds?, note?}], note?}`                                                                                                                                   |
| GET    | `/api/orders`                             | any                                | The signed-in user's orders, newest first                                                                                                                                                                              |
| POST   | `/api/orders/{id}/cancel`                 | owner                              | Cancel your own order while it is `PENDING`                                                                                                                                                                            |
| POST   | `/api/orders/{id}/payment/finished`       | owner                              | Notify the admin that you have paid                                                                                                                                                                                    |
| GET    | `/api/payment/qr`                         | any                                | Current KPay QR image URL                                                                                                                                                                                              |
| POST   | `/api/admin/payment/qr`                   | PAYMENTS                           | Upload/replace the KPay QR (`image` multipart part)                                                                                                                                                                    |
| POST   | `/api/admin/menu/categories`              | MENU                               | Create category `{name, sortOrder?}`                                                                                                                                                                                   |
| PUT    | `/api/admin/menu/categories/{id}`         | MENU                               | Rename or reorder a category                                                                                                                                                                                           |
| DELETE | `/api/admin/menu/categories/{id}`         | MENU                               | Delete an empty category                                                                                                                                                                                               |
| POST   | `/api/admin/menu/items`                   | MENU                               | Create item `{categoryId, name, description?, price, discountPercent?, discountStartsAt?, discountEndsAt?, imageUrl?, available?, optionGroups?}`; multipart requests may include an `image` file and JSON `item` part |
| PUT    | `/api/admin/menu/items/{id}`              | MENU                               | Update item (same body, including nested option groups when supplied)                                                                                                                                                  |
| PATCH  | `/api/admin/menu/items/{id}/availability` | MENU                               | `{available: true/false}` (sold out)                                                                                                                                                                                   |
| DELETE | `/api/admin/menu/items/{id}`              | MENU                               | Delete item                                                                                                                                                                                                            |
| GET    | `/api/admin/orders`                       | ORDERS or PAYMENTS                 | Active orders, optionally filtered by status                                                                                                                                                                           |
| PATCH  | `/api/admin/orders/{id}/status`           | ORDERS                             | `{status}`: `PREPARING`, `READY`, `COMPLETED` or `CANCELLED`                                                                                                                                                           |
| POST   | `/api/admin/orders/{id}/payment/paid`     | PAYMENTS                           | Mark a customer-submitted payment as verified and paid                                                                                                                                                                 |
| GET    | `/api/admin/orders/history`               | ORDER_HISTORY                      | Completed and cancelled orders                                                                                                                                                                                         |
| GET    | `/api/admin/orders/{id}`                  | Matching active/history permission | Order detail                                                                                                                                                                                                           |
| PATCH  | `/api/admin/orders/{id}/visibility`       | ORDER_VISIBILITY                   | Set `{customerVisible: true/false}` on a completed order                                                                                                                                                               |
| DELETE | `/api/admin/orders/history/{id}`          | DELETE_HISTORY                     | Permanently delete a completed or cancelled order                                                                                                                                                                      |

`qrImage` is a `data:image/png;base64,...` URL.

The admin Menu editor can upload a PNG or JPEG image (up to 5 MB) for each food item. Images are normalized to PNG and saved to `backend/uploads/menu/` by default; `MENU_IMAGE_DIR` can point to another local directory. Set `discountPercent` to an integer from 0 to 100 and provide both `discountStartsAt` and `discountEndsAt` in local date-time format. The API returns the original `price`, the scheduled times, `discountActive`, and the current `finalPrice`. Orders use the price active at the time they are placed.

Menu items may also define nested `optionGroups`. Each group has a name, `selectionType` (`SINGLE` or `MULTIPLE`), minimum and maximum selection rules, display order, and active status. Options have a name, `additionalPrice`, availability, default selection, and display order. Order lines send selected option IDs and an optional item note; the server validates current rules and prices. The order stores option name and price snapshots, so later menu edits do not change past orders. The customer menu API returns active groups and available options; the admin menu API includes inactive entries for editing.

## Configuration

Backend settings are in `backend/src/main/resources/application.yml`. You can set them as environment variables:

| Variable                                        | Default                                        | Notes                                                                                                                |
| ----------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `JWT_SECRET`                                    | random per start                               | **Set this in production** (32 or more characters). Without it, everyone is signed out whenever the server restarts. |
| `JWT_EXPIRATION_MINUTES`                        | `480`                                          | Session length                                                                                                       |
| `SUPER_ADMIN_USERNAME` / `SUPER_ADMIN_PASSWORD` | `superadmin` / `Admin@123`                     | Used only when no super admin exists yet                                                                             |
| `CORS_ALLOWED_ORIGINS`                          | `http://localhost:5173,https://localhost:5173` | Needed only if the frontend calls the API directly instead of through the proxy                                      |
| `MENU_SEED_SAMPLE`                              | `true`                                         | Adds a sample menu when the database has no categories and no orders yet                                             |
| `MENU_DISCOUNT_TIME_ZONE`                       | `Asia/Yangon`                                  | Time zone used to interpret timed menu discounts                                                                     |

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

`FoodOrderingFlowTest` signs two customers in by QR code and covers menu management, scheduled discounts and expiry, KPay QR upload, customer payment notification, admin payment verification, kitchen payment gating, server-side order pricing, cancel rules, and order history.

## Before going to production

- Set `JWT_SECRET` and a strong `SUPER_ADMIN_PASSWORD`, and serve everything over HTTPS.
- A QR code works like a password. Anyone holding a photo of it can sign in. Tell users to keep it private, and use **New QR** whenever one might be exposed.
- Consider adding rate limiting to `/api/auth/login`. Brute-forcing a QR secret isn't practical because it is 256 bits, but the admin password is a weaker target.
- The JWT is kept in `localStorage`, which is common for SPAs but readable by any XSS. If you need stronger protection, switch to HttpOnly cookies.

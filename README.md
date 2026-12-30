# SAIRAM BITES

Campus canteen pickup ordering with React, Vite, Tailwind CSS, Express and MongoDB. Students pay at the counter. Prices are whole Indian rupees.

## Getting started

1. Install Node.js 22.16+ with npm and MongoDB Community 7+ or configure an Atlas database with a dedicated database user and restricted network access.
2. Start MongoDB as a service or run `mongod --dbpath <existing-data-directory> --bind_ip 127.0.0.1`. Local development defaults to port 27017.
3. From the root run `npm ci`. Copy .env.example to .env. Set MONGODB_URI to the local database URI or your Atlas connection string including the database name. Set ADMIN_EMAIL and a unique ADMIN_PASSWORD (12–64 characters, up to 72 UTF-8 bytes). Generate JWT_SECRET with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Never commit .env.
4. Run `npm run seed`, then `npm run server` on port 4000. In a second terminal run `npm run dev` and open the Vite URL (usually http://localhost:5173). Vite proxies /api to 127.0.0.1:4000. Update frontend/vite.config.js if changing the API port.
5. For a single server run `npm run build` then `npm run server`. Express serves frontend/dist. Rebuild after frontend changes. For deployment use HTTPS with a reverse proxy, NODE_ENV=production for secure cookies, a protected MongoDB instance and fresh secrets. The bundled local launcher is for development only.

## Optional local Windows launcher

For a fresh clone, follow Getting started above. This launcher requires the original local tools, which are excluded from Git. The ignored .tools directory contains portable Node and MongoDB binaries, and .env contains randomly generated local credentials. With dependencies installed and the frontend already built, run in PowerShell

```powershell
.\start-local.cmd
```

Visit http://127.0.0.1:4000 after the server announces its address. The launcher uses a loopback-only MongoDB on port 27028 and stores data in .tools/data. Keep this terminal open. Stop with Ctrl+C. If the database stays running, use the same database when restarting. For manual npm commands in a new PowerShell terminal without system Node, first run

```powershell
$env:Path="$PWD\.tools\node-v22.16.0-win-x64;$env:Path"
```

Use **Log in → Create account** for students. Open **Admin portal** in a separate browser profile and use ADMIN_EMAIL and ADMIN_PASSWORD from .env. Keep these values private. The seed creates an administrator once and initializes the dish catalog. Changing .env later does not reset an existing password.

## Setting up service

- Open Admin portal and sign in with the seeded account. The seed preserves the existing ten canteen dishes, photos and order history. On first installation they are categorized as Lunch, without preset prices. Re-running seed does not restore deleted dishes.
- Under Manage menu, enter the actual price in whole rupees, review the dietary flag and meal category, and enable Available. The supported categories are Breakfast, Lunch, Snacks and Beverages. Use local images such as /images/naan.png or HTTPS URLs. Existing photos and descriptions are illustrative. Confirm recipes with the kitchen.
- Under Daily menu, choose today or a future date in India. Save draft keeps a private selection while leaving the published version intact. Publish menu replaces that date's selection and clears its draft. Clear all selections and choose Unpublish menu to remove that date. A dish needs a price to publish. Unavailable priced dishes appear as sold out.
- Food edits apply across dates. Removing a dish removes it from daily menus. Changing a dish to non-vegetarian removes it from Thursday selections. Saved orders keep their original line items and totals.

## Student ordering

Both Home and Menu display only the current published selection. Without a published menu students see an explanation and checkout stays disabled. The page checks for updates every ten seconds and when the window regains focus. Cart quantities and last-known dish names persist in the browser. Remove any named unavailable dishes before checking out.

| Day in Asia/Kolkata | Service |
| --- | --- |
| Monday, Tuesday, Wednesday, Friday | Published vegetarian and non-vegetarian dishes |
| Thursday | Vegetarian only in the menu and at checkout |
| Saturday and Sunday | Published dishes can be browsed and carts edited. New orders are blocked. |

Sign in to place an order. Use the order ID in My Orders for pickup. Admins advance orders from Pending through Accepted, Preparing, Ready and Completed. History and tracking remain available all week. Sales statistics count completed orders only. Payment is collected at the counter.

## Implementation and tests

React components live in frontend/src, local photos in frontend/public/images, and Express routes, Mongoose models and tests in backend. 

The REST API uses JSON and an eight-hour HTTP-only cookie. GET /api/schedule returns the current Kolkata date, ordering calendar and published dishes. GET /api/menu returns those dishes alone. GET /api/catalog and GET or PUT /api/daily/YYYY-MM-DD require admin access. PUT accepts an ids array and optional draft boolean. Admins can POST /api/menu and PUT or DELETE /api/menu/:id.

Use POST /api/register, /api/login and /api/logout for accounts and GET /api/me for the current profile. POST /api/orders takes an items array with id, quantity (1 to 20) and displayed price. The server checks the date, selection, stock and price, then calculates totals from MongoDB. GET /api/orders and GET /api/orders/:id restrict student access to their orders. PATCH /api/orders/:id is admin-only and accepts the next status.

Run these commands from the root in development mode.

- npm run build creates the production bundle.
- npm test runs API tests for all seven days, the Kolkata midnight boundary, private drafts, role and ownership checks, menu changes and checkout validation.
- npm run test:browser uses the built bundle with headless Microsoft Edge. It exercises admin pricing, daily publication, filters, phone and desktop layouts, weekend cart editing, Thursday visibility, registration, checkout, live status changes and history.

Tests use temporary MongoDB databases with isolated fixture prices. Set MONGOMS_SYSTEM_BINARY to the absolute mongod executable path if the workspace binary is absent, or allow mongodb-memory-server to download a test binary.

## Meals

Manage menu requires a Meal selection on every new or edited dish. Choose Morning Tiffin, Afternoon or Night. Category remains an independent filter. Changing the meal moves the dish on every date where it is published. Students see only populated meals, with vegetarian and non-vegetarian groups inside each meal. Thursdays are vegetarian only.

Run npm run seed when upgrading. Existing dishes without a meal move to Morning Tiffin for Breakfast and Afternoon otherwise. Existing meal selections are preserved. POST and PUT dish requests must include the meal field.

## Production container

Deploy the root Dockerfile with a separate persistent MongoDB service. Set MONGODB_URI to the private database connection string. Supply fresh JWT_SECRET, ADMIN_EMAIL and ADMIN_PASSWORD values through the hosting provider's secret settings. Use a dedicated production database and never upload the local .env file. Admin creation runs before serving traffic and preserves existing accounts.

The container serves the built frontend and API together on the host-supplied PORT. Terminate HTTPS at the hosting proxy. Set TRUST_PROXY_HOPS=1 only behind a single trusted proxy that replaces forwarding headers. Use /healthz for readiness. Verify the public URL, sign in through Admin portal and configure real prices before publishing a menu.

## GitHub Pages preview

[Open the SAIRAM BITES menu preview](https://dhanushs47941-ai.github.io/CampusBite/)

The gh-pages branch serves a static preview of the ten sample dishes with search, dietary filters and Thursday visibility. It does not read live prices, collect credentials or submit orders. For the full application use the Express and MongoDB setup above.

Run npm run build:pages to generate the preview in .tools/pages-build. Publish its index.html, assets directory, PNG images under images/ and an empty .nojekyll file at the root of gh-pages. Keep the /CampusBite/ base path in sync with the GitHub repository name.

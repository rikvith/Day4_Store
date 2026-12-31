# Day 4: Product Management System

Campus Store is a classroom MERN application. Use only fictional practice data.
Run it locally on a trusted machine. Begin with START_HERE.txt for Windows commands.
You need Node.js 24.x with npm, a local MongoDB server on 127.0.0.1:27017,
a browser and VS Code. The frontend expects exactly http://localhost:5173.
The backend listens at http://127.0.0.1:5080. No online account is needed.

## What do I create?

- Supplied: both package.json and package-lock.json pairs, source code,
  index.html, .gitignore, this README and START_HERE.txt.
- npm ci in each folder installs that folder's node_modules. Keep both lockfiles.
- npm run setup inside backend creates .env only if missing. It generates a local
  signing secret and sets MONGO_URI to mongodb://127.0.0.1:27017/day4_store.
- The first successful npm start in backend creates practice accounts and
  backend/logins.txt. MongoDB stores the initial records in day4_store.
- You manually extract the ZIP and run the commands. You do not have to type
  code or create new files. In the browser you enter your own products.
- Share only the original ZIP. Never share logins.txt or .env. Do not display
  tokens in Developer Tools. Use your generated credentials on this PC only.

## Class exercise

1. Sign in as admin. On a fresh database the dashboard shows four products,
   24 units worth Rs. 1,720 and two low stock alerts. Compare the Staff view
   with Admin, then return to admin.
2. In Categories add Art. In Suppliers add Rainbow Traders.
3. Products > Add product. Enter code P105, Paint Brush, Art, Rainbow Traders,
   unit price 30, minimum stock 2. Click Save product. Search P105.
4. Edit the price to 35 and click Save product. Search again. The quantity is
   still zero. Only Stock movements change quantities after registration.
5. Optional CRUD: create P106 Test Pen, Art, Rainbow Traders, price 10, minimum 1.
   Delete only this test record as Admin BEFORE recording any movement on it.
   Confirm the deletion. Never delete P105 in this exercise.
6. Categories: add Draft, edit to Draft Two, then delete Draft Two. Try deleting
   Art. The linked product prevents deletion. You can also practise adding,
   renaming and deleting an unused supplier.
7. Sign out and sign in as staff. Products > search P105 > Stock.
   Choose the movement each time and click Save movement once:
       Stock in   8    balance 8
       Stock out  3    balance 5
       Stock out  4    balance 1, low stock
       Stock out  2    rejected, still 1. No new history row.
8. Sign in as manager. Products > P105 > Stock. Record Stock in 5 once.
   Balance: 6. Inventory now has five products and 30 units, value Rs. 1,930.
   The Art category contributes 6 x Rs. 35 = Rs. 210. The remaining alerts
   are P102 Blue Pen and P104 Mouse. The app alerts at or below the minimum.
9. In Products, clear all filters. Pages have two rows each. Click Next twice.
   Select Art, then Low stock. No item should match both. Click Clear.
   Select Low stock alone to find the pen and mouse.
10. For a separate challenge, use P106 only if free. Add a new product with
    price 20 and minimum 2, receive 6, then issue 4. Check the low alert and
    the Rs. 40 increase in stock value. After this practice the totals change.

## Code tour

Frontend: src/main.jsx attaches React to the page. src/App.jsx renders the
forms and sends requests. src/style.css controls presentation.
Backend: setup.js writes the local configuration, data.js defines models,
password hashing and seed records, and server.js checks tokens and roles,
handles requests and calculates the dashboard.

The /api/health and POST /api/login routes are public. All other routes require
a valid Authorization: Bearer token. The password check uses a per-user random
salt and scrypt. The server signs a one-hour JWT and loads the role from the
database on each protected request. React keeps the token in memory. Refreshing
or signing out clears the browser session. Sign-out does not revoke a copied
token, so keep it private. This local demo has no password reset or cloud service.

- All lab roles can read products, categories and suppliers, check the report,
  and record IN and OUT stock movements.
- Manager and Admin can add or edit products, categories and suppliers.
- Only Admin can delete unlinked categories/suppliers or unused products
  with no stock and no movement history.
- API: GET /api/report, GET /api/products?q=P105&page=1,
  GET /api/products/:id, POST /api/products, PUT and DELETE /api/products/:id,
  POST /api/products/:id/stock. Here :id is the MongoDB identifier.
  Categories and suppliers each use GET and POST on the list, PATCH and DELETE
  on the individual ID. For stock use a body such as {"kind":"IN","qty":8}.
  The stock check and history entry share a single product update. The app
  keeps history inside each product for this small lab. It is not designed
  for large histories, untrusted networks or concurrent catalogue editing.
- Price is a positive whole rupee amount. Quantity is a positive whole number.
  Inventory value is current price times stock, summed for every product.
  No profits, payment processing or actual orders are involved.

## Troubleshooting

- npm ci needs internet and the correct folder. Use dir to check for package.json
  and package-lock.json. Run the backend and frontend commands separately.
- If MongoDB is offline, check sc query MongoDB from Command Prompt. If the
  service has another name, ask the instructor. The lab expects the default
  local port 27017. If you see EADDRINUSE, stop only your own earlier server.
- If login fails, use this PC's backend/logins.txt, not another team's file.
  A previous database with missing logins requires instructor assistance.
  Keep the original folder and database together. Do not delete shared data.
- A repeated setup leaves .env intact. A restart keeps the records. Do not
  repeat an accepted movement. Check Stock history first.
- If 5173 is busy, close the previous Vite server before starting this one.
  On shared PCs use a fresh Windows profile and a separate MongoDB database
  for each lab group, or have the instructor prepare isolated machines.
- The optional code readings in the slides are excerpts. Do not paste them
  over the full application. Keep the local demo off the public internet.


# Market Manager

A small, single-user supermarket manager built with:
- Vite + vanilla JavaScript (no frontend framework required)
- Native PHP 8.2+ REST API
- SQLite via PDO

## Features
- Dashboard overview
- Suppliers
- Products and product search
- Purchase invoices with multiple products and partial payments
- Supplier balances and payment history
- Draft orders (do not affect stock)
- Product returns
- Expiration tracking by received batch
- Inventory and purchase history

## Requirements
- PHP 8.2+ with `pdo_sqlite` enabled
- Node.js 20+ and npm

## Run on Windows

Open two terminals in the project folder.

### Terminal 1 — PHP backend
```powershell
cd backend
php -S 127.0.0.1:8000 router.php
```

The SQLite database is created automatically at `backend/storage/market.sqlite`.

### Terminal 2 — frontend
```powershell
cd frontend
npm install
npm run dev
```

Open the Vite URL shown in the terminal (usually http://localhost:5173).

The Vite dev server proxies `/api` requests to PHP at `http://127.0.0.1:8000`.

## Important notes
- This is designed for one trusted local user, so there is no login screen.
- All money values are stored as integer Toman to avoid floating-point errors.
- A product can have multiple received batches, each with its own purchase price and expiration date.
- Draft orders do not change inventory.
- A confirmed return reduces the related batch quantity and records the return.
- Back up `backend/storage/market.sqlite` regularly.

## Suggested first steps
1. Add your suppliers.
2. Add products (or add products while creating an invoice).
3. Create your first purchase invoice and record any initial payment.
4. Use the product search to inspect supplier, invoice, price and batch history.

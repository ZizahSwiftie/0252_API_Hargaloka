# Hargaloka API (Express + MySQL)

Backend aplikasi Hargaloka (Project Akhir Pengembangan Aplikasi Mobile 2026).
Dibuat oleh Nur Azizah Ulinnuha (NIM 20240140252).

## Teknologi
Node.js, Express 5, MySQL (mysql2), JWT (access + refresh token), bcrypt.

## Menjalankan
1. `npm install`
2. Salin `.env.example` menjadi `.env`, isi `JWT_ACCESS_SECRET` dan `JWT_REFRESH_SECRET` (bisa dibuat dengan `openssl rand -hex 32`).
3. Impor skema: `mysql -u root < database/schema.sql`
4. `npm run dev` (server di http://localhost:3001)
5. Uji semua endpoint: `node test/smoke-test.js`

## Endpoint (semua selain register/login/refresh memakai header `Authorization: Bearer <accessToken>`)
| Fitur | Endpoint |
|---|---|
| Autentikasi | `POST /api/auth/register`, `/login`, `/refresh`, `/logout`; `GET /api/auth/me` |
| Kategori | `GET /api/categories?q=`, `POST`, `PUT /:id`, `DELETE /:id` |
| Toko | `GET /api/stores?q=`, `GET /:id`, `POST`, `PUT /:id`, `DELETE /:id` |
| Produk | `GET /api/products?q=&category_id=`, `GET /:id`, `GET /:id/prices`, `POST`, `PUT /:id`, `DELETE /:id` |
| Laporan harga | `GET /api/price-reports?q=&product_id=&store_id=&mine=true`, `GET /:id`, `POST`, `PUT /:id`, `DELETE /:id` |
| Watchlist | `GET /api/watchlists?q=`, `POST`, `PUT /:id`, `DELETE /:id` |

## Aturan akses (SRS subbab 3.2)
- Semua user yang login dapat **membaca** kategori, toko, produk, dan laporan milik siapa pun.
- **Ubah dan hapus** hanya oleh pembuat data (selain itu status 403).
- Watchlist hanya dapat dilihat dan dikelola pemiliknya.
- Hapus kategori/produk/toko yang masih dipakai data lain ditolak dengan status 409.

## Status Fitur
| Fitur | Status |
|---|---|
| Autentikasi (register, login, refresh, logout, me) | Selesai |
| Kategori (CRUDS) | Selesai |
| Toko (CRUDS) | Selesai |
| Produk (CRUDS + perbandingan harga) | Selesai |
| Laporan harga (CRUDS) | Selesai |
| Watchlist (CRUDS) | Selesai |

## Progres Mingguan
(isi sendiri setiap minggu beserta kode commit dari `git log --oneline`)

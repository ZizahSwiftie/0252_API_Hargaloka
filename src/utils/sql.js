// Potongan SQL yang dipakai bersama oleh fitur Produk, Perbandingan Harga, dan Watchlist.

// Laporan TERBARU untuk setiap pasangan (produk, toko).
// "Terbaru" = id laporan terbesar (id selalu naik mengikuti waktu pembuatan).
const LATEST_REPORTS = `
    SELECT r.* FROM price_reports r
    JOIN (SELECT MAX(id) AS id FROM price_reports GROUP BY product_id, store_id) l ON l.id = r.id`;

// Harga termurah per produk, dihitung dari laporan terbaru di tiap toko.
const CHEAPEST_PER_PRODUCT = `
    SELECT x.product_id, x.price, x.store_name FROM (
        SELECT lr.product_id, lr.price, s.name AS store_name,
               ROW_NUMBER() OVER (PARTITION BY lr.product_id ORDER BY lr.price ASC, lr.id DESC) AS rn
        FROM (${LATEST_REPORTS}) lr
        JOIN stores s ON s.id = lr.store_id
    ) x WHERE x.rn = 1`;

module.exports = { LATEST_REPORTS, CHEAPEST_PER_PRODUCT };

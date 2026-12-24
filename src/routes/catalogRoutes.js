const express = require('express');
const router = express.Router();
const pool = require('../config/db'); // sesuaikan nama file koneksi MySQL di src/config kamu

// GET /api/categories
router.get('/categories', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM categories ORDER BY name ASC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: 'Gagal mengambil kategori', error: err.message });
  }
});

// GET /api/stores
router.get('/stores', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM stores ORDER BY name ASC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: 'Gagal mengambil toko', error: err.message });
  }
});

// GET /api/products?search=...&category_id=...
router.get('/products', async (req, res) => {
  try {
    const { search, category_id } = req.query;
    let query = `
      SELECT p.*, c.name AS category_name,
        MIN(pr.price) AS lowest_price,
        MAX(pr.price) AS highest_price,
        COUNT(pr.id) AS report_count
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN price_reports pr ON p.id = pr.product_id
      WHERE 1=1
    `;
    const params = [];

    if (search) {
      query += ' AND p.name LIKE ?';
      params.push(`%${search}%`);
    }
    if (category_id) {
      query += ' AND p.category_id = ?';
      params.push(category_id);
    }

    query += ' GROUP BY p.id ORDER BY p.name ASC';
    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: 'Gagal mengambil produk', error: err.message });
  }
});

// GET /api/price-reports?product_id=...
router.get('/price-reports', async (req, res) => {
  try {
    const { product_id } = req.query;
    let query = `
      SELECT pr.*, s.name AS store_name, s.address AS store_address, u.name AS user_name
      FROM price_reports pr
      LEFT JOIN stores s ON pr.store_id = s.id
      LEFT JOIN users u ON pr.user_id = u.id
    `;
    const params = [];
    if (product_id) {
      query += ' WHERE pr.product_id = ?';
      params.push(product_id);
    }
    query += ' ORDER BY pr.price ASC';
    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ message: 'Gagal mengambil laporan harga', error: err.message });
  }
});

module.exports = router;
const db = require('../config/db');
const { CHEAPEST_PER_PRODUCT } = require('../utils/sql');
const { isPositiveInt, paramId, like } = require('../utils/validate');

// Pantauan + harga termurah saat ini + status target (REQ-WAT-02, REQ-WAT-03)
const BASE = `
    SELECT w.id, w.product_id, p.name AS product_name, p.brand AS product_brand, p.size_label AS product_size,
           w.target_price, cp.price AS cheapest_price, cp.store_name AS cheapest_store,
           CASE WHEN cp.price IS NOT NULL AND cp.price <= w.target_price THEN 1 ELSE 0 END AS target_reached
    FROM watchlists w
    JOIN products p ON p.id = w.product_id
    LEFT JOIN (${CHEAPEST_PER_PRODUCT}) cp ON cp.product_id = w.product_id`;

const format = (row) => ({ ...row, target_reached: row.target_reached === 1 });

// GET /api/watchlists?q= (hanya milik user yang login, REQ-OTO-05)
exports.list = async (req, res) => {
    try {
        const [rows] = await db.query(
            `${BASE} WHERE w.user_id = ? AND p.name LIKE ? ORDER BY w.id DESC`,
            [req.user.id, like(req.query.q)]
        );
        return res.status(200).json(rows.map(format));
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

// POST /api/watchlists (REQ-WAT-01, 409 jika produk sudah dipantau)
exports.create = async (req, res) => {
    try {
        if (!isPositiveInt(req.body.product_id)) return res.status(400).json({ message: 'Produk wajib dipilih' });
        if (!isPositiveInt(req.body.target_price)) {
            return res.status(400).json({ message: 'Target harga harus berupa bilangan bulat lebih dari 0' });
        }
        const productId = Number(req.body.product_id);
        const target = Number(req.body.target_price);

        const [product] = await db.query('SELECT id FROM products WHERE id = ?', [productId]);
        if (product.length === 0) return res.status(404).json({ message: 'Produk tidak ditemukan' });

        const [dup] = await db.query('SELECT id FROM watchlists WHERE user_id = ? AND product_id = ?', [req.user.id, productId]);
        if (dup.length > 0) return res.status(409).json({ message: 'Produk ini sudah ada di watchlist Anda' });

        const [result] = await db.query(
            'INSERT INTO watchlists (user_id, product_id, target_price) VALUES (?, ?, ?)',
            [req.user.id, productId, target]
        );
        const [rows] = await db.query(`${BASE} WHERE w.id = ?`, [result.insertId]);
        return res.status(201).json(format(rows[0]));
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

// PUT /api/watchlists/:id (REQ-WAT-04, hanya pemilik)
exports.update = async (req, res) => {
    try {
        const id = paramId(req);
        if (!id) return res.status(400).json({ message: 'ID tidak valid' });

        const [found] = await db.query('SELECT * FROM watchlists WHERE id = ?', [id]);
        if (found.length === 0) return res.status(404).json({ message: 'Pantauan tidak ditemukan' });
        if (found[0].user_id !== req.user.id) {
            return res.status(403).json({ message: 'Pantauan ini bukan milik Anda' });
        }
        if (!isPositiveInt(req.body.target_price)) {
            return res.status(400).json({ message: 'Target harga harus berupa bilangan bulat lebih dari 0' });
        }

        await db.query('UPDATE watchlists SET target_price = ? WHERE id = ?', [Number(req.body.target_price), id]);
        const [rows] = await db.query(`${BASE} WHERE w.id = ?`, [id]);
        return res.status(200).json(format(rows[0]));
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

// DELETE /api/watchlists/:id (REQ-WAT-05, hanya pemilik)
exports.remove = async (req, res) => {
    try {
        const id = paramId(req);
        if (!id) return res.status(400).json({ message: 'ID tidak valid' });

        const [found] = await db.query('SELECT * FROM watchlists WHERE id = ?', [id]);
        if (found.length === 0) return res.status(404).json({ message: 'Pantauan tidak ditemukan' });
        if (found[0].user_id !== req.user.id) {
            return res.status(403).json({ message: 'Pantauan ini bukan milik Anda' });
        }

        await db.query('DELETE FROM watchlists WHERE id = ?', [id]);
        return res.status(200).json({ message: 'Pantauan berhasil dihentikan' });
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

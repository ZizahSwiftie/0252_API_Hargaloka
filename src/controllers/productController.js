const db = require('../config/db');
const { LATEST_REPORTS, CHEAPEST_PER_PRODUCT } = require('../utils/sql');
const { isPositiveInt, text, optionalText, paramId, like } = require('../utils/validate');

// Data produk + kategori + pembuat + harga termurah terbaru (REQ-PRD-02)
const BASE = `
    SELECT p.id, p.name, p.brand, p.size_label, p.category_id, c.name AS category_name,
           p.created_by, u.name AS created_by_name,
           cp.price AS cheapest_price, cp.store_name AS cheapest_store
    FROM products p
    JOIN categories c ON c.id = p.category_id
    JOIN users u ON u.id = p.created_by
    LEFT JOIN (${CHEAPEST_PER_PRODUCT}) cp ON cp.product_id = p.id`;

const validate = async (body) => {
    const name = text(body.name);
    const brand = optionalText(body.brand);
    const sizeLabel = optionalText(body.size_label);
    if (!name) return { error: 'Nama produk wajib diisi' };
    if (name.length > 120) return { error: 'Nama produk maksimal 120 karakter' };
    if (brand && brand.length > 100) return { error: 'Merek maksimal 100 karakter' };
    if (sizeLabel && sizeLabel.length > 50) return { error: 'Ukuran maksimal 50 karakter' };
    if (!isPositiveInt(body.category_id)) return { error: 'Kategori wajib dipilih' };

    const [cat] = await db.query('SELECT id FROM categories WHERE id = ?', [Number(body.category_id)]);
    if (cat.length === 0) return { error: 'Kategori tidak ditemukan' };
    return { data: { name, brand, sizeLabel, categoryId: Number(body.category_id) } };
};

// GET /api/products?q=&category_id= (REQ-PRD-02, REQ-PRD-05)
exports.list = async (req, res) => {
    try {
        const params = [like(req.query.q), like(req.query.q)];
        let sql = `${BASE} WHERE (p.name LIKE ? OR p.brand LIKE ?)`;
        if (isPositiveInt(req.query.category_id)) {
            sql += ' AND p.category_id = ?';
            params.push(Number(req.query.category_id));
        }
        sql += ' ORDER BY p.name ASC';
        const [rows] = await db.query(sql, params);
        return res.status(200).json(rows);
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

// GET /api/products/:id
exports.detail = async (req, res) => {
    try {
        const id = paramId(req);
        if (!id) return res.status(400).json({ message: 'ID tidak valid' });
        const [rows] = await db.query(`${BASE} WHERE p.id = ?`, [id]);
        if (rows.length === 0) return res.status(404).json({ message: 'Produk tidak ditemukan' });
        return res.status(200).json(rows[0]);
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

// GET /api/products/:id/prices -> perbandingan harga terbaru per toko, termurah di atas (REQ-BDG-01..03)
exports.prices = async (req, res) => {
    try {
        const id = paramId(req);
        if (!id) return res.status(400).json({ message: 'ID tidak valid' });

        const [product] = await db.query('SELECT id FROM products WHERE id = ?', [id]);
        if (product.length === 0) return res.status(404).json({ message: 'Produk tidak ditemukan' });

        const [rows] = await db.query(
            `SELECT lr.id AS report_id, lr.store_id, s.name AS store_name, lr.price, lr.note,
                    DATE_FORMAT(lr.reported_at, '%Y-%m-%d %H:%i:%s') AS reported_at,
                    lr.user_id, u.name AS reporter_name
             FROM (${LATEST_REPORTS}) lr
             JOIN stores s ON s.id = lr.store_id
             JOIN users u ON u.id = lr.user_id
             WHERE lr.product_id = ?
             ORDER BY lr.price ASC, lr.id DESC`,
            [id]
        );

        const cheapest = rows.length > 0 ? rows[0].price : null;
        const result = rows.map((r) => ({ ...r, is_cheapest: r.price === cheapest }));
        return res.status(200).json(result);
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

// POST /api/products (REQ-PRD-01)
exports.create = async (req, res) => {
    try {
        const v = await validate(req.body);
        if (v.error) return res.status(400).json({ message: v.error });

        const [result] = await db.query(
            'INSERT INTO products (name, brand, size_label, category_id, created_by) VALUES (?, ?, ?, ?, ?)',
            [v.data.name, v.data.brand, v.data.sizeLabel, v.data.categoryId, req.user.id]
        );
        const [rows] = await db.query(`${BASE} WHERE p.id = ?`, [result.insertId]);
        return res.status(201).json(rows[0]);
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

// PUT /api/products/:id (REQ-PRD-03, hanya pembuat)
exports.update = async (req, res) => {
    try {
        const id = paramId(req);
        if (!id) return res.status(400).json({ message: 'ID tidak valid' });

        const [found] = await db.query('SELECT * FROM products WHERE id = ?', [id]);
        if (found.length === 0) return res.status(404).json({ message: 'Produk tidak ditemukan' });
        if (found[0].created_by !== req.user.id) {
            return res.status(403).json({ message: 'Hanya pembuat produk yang dapat mengubahnya' });
        }

        const v = await validate(req.body);
        if (v.error) return res.status(400).json({ message: v.error });

        await db.query(
            'UPDATE products SET name = ?, brand = ?, size_label = ?, category_id = ? WHERE id = ?',
            [v.data.name, v.data.brand, v.data.sizeLabel, v.data.categoryId, id]
        );
        const [rows] = await db.query(`${BASE} WHERE p.id = ?`, [id]);
        return res.status(200).json(rows[0]);
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

// DELETE /api/products/:id (REQ-PRD-04, 409 jika dipakai laporan atau watchlist)
exports.remove = async (req, res) => {
    try {
        const id = paramId(req);
        if (!id) return res.status(400).json({ message: 'ID tidak valid' });

        const [found] = await db.query('SELECT * FROM products WHERE id = ?', [id]);
        if (found.length === 0) return res.status(404).json({ message: 'Produk tidak ditemukan' });
        if (found[0].created_by !== req.user.id) {
            return res.status(403).json({ message: 'Hanya pembuat produk yang dapat menghapusnya' });
        }

        const [reports] = await db.query('SELECT COUNT(*) AS total FROM price_reports WHERE product_id = ?', [id]);
        const [watches] = await db.query('SELECT COUNT(*) AS total FROM watchlists WHERE product_id = ?', [id]);
        if (reports[0].total > 0 || watches[0].total > 0) {
            return res.status(409).json({ message: 'Produk masih dipakai oleh laporan harga atau watchlist sehingga tidak dapat dihapus' });
        }

        await db.query('DELETE FROM products WHERE id = ?', [id]);
        return res.status(200).json({ message: 'Produk berhasil dihapus' });
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

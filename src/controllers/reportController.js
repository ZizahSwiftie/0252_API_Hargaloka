const db = require('../config/db');
const { isPositiveInt, optionalText, paramId, like } = require('../utils/validate');

// Data laporan + nama produk, toko, dan pelapor (REQ-LAP-02)
const BASE = `
    SELECT r.id, r.product_id, p.name AS product_name, p.brand AS product_brand, p.size_label AS product_size,
           r.store_id, s.name AS store_name, r.price, r.note,
           DATE_FORMAT(r.reported_at, '%Y-%m-%d %H:%i:%s') AS reported_at,
           r.user_id, u.name AS user_name
    FROM price_reports r
    JOIN products p ON p.id = r.product_id
    JOIN stores s ON s.id = r.store_id
    JOIN users u ON u.id = r.user_id`;

const validate = async (body) => {
    if (!isPositiveInt(body.product_id)) return { error: 'Produk wajib dipilih' };
    if (!isPositiveInt(body.store_id)) return { error: 'Toko wajib dipilih' };
    if (!isPositiveInt(body.price)) return { error: 'Harga harus berupa bilangan bulat lebih dari 0' };
    const note = optionalText(body.note);
    if (note && note.length > 255) return { error: 'Catatan maksimal 255 karakter' };

    const [product] = await db.query('SELECT id FROM products WHERE id = ?', [Number(body.product_id)]);
    if (product.length === 0) return { error: 'Produk tidak ditemukan' };
    const [store] = await db.query('SELECT id FROM stores WHERE id = ?', [Number(body.store_id)]);
    if (store.length === 0) return { error: 'Toko tidak ditemukan' };

    return { data: { productId: Number(body.product_id), storeId: Number(body.store_id), price: Number(body.price), note } };
};

// GET /api/price-reports?q=&product_id=&store_id=&mine= (REQ-LAP-02, REQ-LAP-05)
exports.list = async (req, res) => {
    try {
        const params = [like(req.query.q), like(req.query.q)];
        let sql = `${BASE} WHERE (p.name LIKE ? OR s.name LIKE ?)`;
        if (isPositiveInt(req.query.product_id)) { sql += ' AND r.product_id = ?'; params.push(Number(req.query.product_id)); }
        if (isPositiveInt(req.query.store_id)) { sql += ' AND r.store_id = ?'; params.push(Number(req.query.store_id)); }
        if (req.query.mine === 'true' || req.query.mine === '1') { sql += ' AND r.user_id = ?'; params.push(req.user.id); }
        sql += ' ORDER BY r.id DESC';
        const [rows] = await db.query(sql, params);
        return res.status(200).json(rows);
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

// GET /api/price-reports/:id
exports.detail = async (req, res) => {
    try {
        const id = paramId(req);
        if (!id) return res.status(400).json({ message: 'ID tidak valid' });
        const [rows] = await db.query(`${BASE} WHERE r.id = ?`, [id]);
        if (rows.length === 0) return res.status(404).json({ message: 'Laporan tidak ditemukan' });
        return res.status(200).json(rows[0]);
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

// POST /api/price-reports (REQ-LAP-01, REQ-LAP-06, REQ-LAP-07: waktu diisi server)
exports.create = async (req, res) => {
    try {
        const v = await validate(req.body);
        if (v.error) return res.status(400).json({ message: v.error });

        const [result] = await db.query(
            'INSERT INTO price_reports (product_id, store_id, user_id, price, note) VALUES (?, ?, ?, ?, ?)',
            [v.data.productId, v.data.storeId, req.user.id, v.data.price, v.data.note]
        );
        const [rows] = await db.query(`${BASE} WHERE r.id = ?`, [result.insertId]);
        return res.status(201).json(rows[0]);
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

// PUT /api/price-reports/:id (REQ-LAP-03, hanya pembuat)
exports.update = async (req, res) => {
    try {
        const id = paramId(req);
        if (!id) return res.status(400).json({ message: 'ID tidak valid' });

        const [found] = await db.query('SELECT * FROM price_reports WHERE id = ?', [id]);
        if (found.length === 0) return res.status(404).json({ message: 'Laporan tidak ditemukan' });
        if (found[0].user_id !== req.user.id) {
            return res.status(403).json({ message: 'Hanya pembuat laporan yang dapat mengubahnya' });
        }

        const v = await validate(req.body);
        if (v.error) return res.status(400).json({ message: v.error });

        await db.query(
            'UPDATE price_reports SET product_id = ?, store_id = ?, price = ?, note = ? WHERE id = ?',
            [v.data.productId, v.data.storeId, v.data.price, v.data.note, id]
        );
        const [rows] = await db.query(`${BASE} WHERE r.id = ?`, [id]);
        return res.status(200).json(rows[0]);
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

// DELETE /api/price-reports/:id (REQ-LAP-04, hanya pembuat; foto lokal dihapus oleh aplikasi)
exports.remove = async (req, res) => {
    try {
        const id = paramId(req);
        if (!id) return res.status(400).json({ message: 'ID tidak valid' });

        const [found] = await db.query('SELECT * FROM price_reports WHERE id = ?', [id]);
        if (found.length === 0) return res.status(404).json({ message: 'Laporan tidak ditemukan' });
        if (found[0].user_id !== req.user.id) {
            return res.status(403).json({ message: 'Hanya pembuat laporan yang dapat menghapusnya' });
        }

        await db.query('DELETE FROM price_reports WHERE id = ?', [id]);
        return res.status(200).json({ message: 'Laporan berhasil dihapus' });
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

const db = require('../config/db');
const { text, optionalText, paramId, like } = require('../utils/validate');

const BASE = `SELECT s.id, s.name, s.address, s.store_type, s.created_by, u.name AS created_by_name
              FROM stores s JOIN users u ON u.id = s.created_by`;

// Validasi isi form toko; kembalikan { error } atau { data }
const validate = (body) => {
    const name = text(body.name);
    const address = optionalText(body.address);
    const storeType = optionalText(body.store_type);
    if (!name) return { error: 'Nama toko wajib diisi' };
    if (name.length > 120) return { error: 'Nama toko maksimal 120 karakter' };
    if (address && address.length > 255) return { error: 'Alamat maksimal 255 karakter' };
    if (storeType && storeType.length > 50) return { error: 'Jenis toko maksimal 50 karakter' };
    return { data: { name, address, storeType } };
};

// GET /api/stores?q=
exports.list = async (req, res) => {
    try {
        const [rows] = await db.query(`${BASE} WHERE s.name LIKE ? ORDER BY s.name ASC`, [like(req.query.q)]);
        return res.status(200).json(rows);
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

// GET /api/stores/:id
exports.detail = async (req, res) => {
    try {
        const id = paramId(req);
        if (!id) return res.status(400).json({ message: 'ID tidak valid' });
        const [rows] = await db.query(`${BASE} WHERE s.id = ?`, [id]);
        if (rows.length === 0) return res.status(404).json({ message: 'Toko tidak ditemukan' });
        return res.status(200).json(rows[0]);
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

// POST /api/stores (REQ-TKO-01)
exports.create = async (req, res) => {
    try {
        const v = validate(req.body);
        if (v.error) return res.status(400).json({ message: v.error });

        const [result] = await db.query(
            'INSERT INTO stores (name, address, store_type, created_by) VALUES (?, ?, ?, ?)',
            [v.data.name, v.data.address, v.data.storeType, req.user.id]
        );
        const [rows] = await db.query(`${BASE} WHERE s.id = ?`, [result.insertId]);
        return res.status(201).json(rows[0]);
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

// PUT /api/stores/:id (REQ-TKO-03, hanya pembuat)
exports.update = async (req, res) => {
    try {
        const id = paramId(req);
        if (!id) return res.status(400).json({ message: 'ID tidak valid' });

        const [found] = await db.query('SELECT * FROM stores WHERE id = ?', [id]);
        if (found.length === 0) return res.status(404).json({ message: 'Toko tidak ditemukan' });
        if (found[0].created_by !== req.user.id) {
            return res.status(403).json({ message: 'Hanya pembuat toko yang dapat mengubahnya' });
        }

        const v = validate(req.body);
        if (v.error) return res.status(400).json({ message: v.error });

        await db.query('UPDATE stores SET name = ?, address = ?, store_type = ? WHERE id = ?',
            [v.data.name, v.data.address, v.data.storeType, id]);
        const [rows] = await db.query(`${BASE} WHERE s.id = ?`, [id]);
        return res.status(200).json(rows[0]);
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

// DELETE /api/stores/:id (REQ-TKO-04, 409 jika dipakai laporan)
exports.remove = async (req, res) => {
    try {
        const id = paramId(req);
        if (!id) return res.status(400).json({ message: 'ID tidak valid' });

        const [found] = await db.query('SELECT * FROM stores WHERE id = ?', [id]);
        if (found.length === 0) return res.status(404).json({ message: 'Toko tidak ditemukan' });
        if (found[0].created_by !== req.user.id) {
            return res.status(403).json({ message: 'Hanya pembuat toko yang dapat menghapusnya' });
        }

        const [used] = await db.query('SELECT COUNT(*) AS total FROM price_reports WHERE store_id = ?', [id]);
        if (used[0].total > 0) {
            return res.status(409).json({ message: 'Toko masih dipakai oleh laporan harga sehingga tidak dapat dihapus' });
        }

        await db.query('DELETE FROM stores WHERE id = ?', [id]);
        return res.status(200).json({ message: 'Toko berhasil dihapus' });
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

const db = require('../config/db');
const { text, paramId, like } = require('../utils/validate');

const BASE = `SELECT c.id, c.name, c.created_by, u.name AS created_by_name
              FROM categories c JOIN users u ON u.id = c.created_by`;

// GET /api/categories?q=
exports.list = async (req, res) => {
    try {
        const [rows] = await db.query(`${BASE} WHERE c.name LIKE ? ORDER BY c.name ASC`, [like(req.query.q)]);
        return res.status(200).json(rows);
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

// POST /api/categories (REQ-KAT-01)
exports.create = async (req, res) => {
    try {
        const name = text(req.body.name);
        if (!name) return res.status(400).json({ message: 'Nama kategori wajib diisi' });
        if (name.length > 80) return res.status(400).json({ message: 'Nama kategori maksimal 80 karakter' });

        const [result] = await db.query('INSERT INTO categories (name, created_by) VALUES (?, ?)', [name, req.user.id]);
        const [rows] = await db.query(`${BASE} WHERE c.id = ?`, [result.insertId]);
        return res.status(201).json(rows[0]);
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

// PUT /api/categories/:id (REQ-KAT-03, hanya pembuat)
exports.update = async (req, res) => {
    try {
        const id = paramId(req);
        if (!id) return res.status(400).json({ message: 'ID tidak valid' });

        const [found] = await db.query('SELECT * FROM categories WHERE id = ?', [id]);
        if (found.length === 0) return res.status(404).json({ message: 'Kategori tidak ditemukan' });
        if (found[0].created_by !== req.user.id) {
            return res.status(403).json({ message: 'Hanya pembuat kategori yang dapat mengubahnya' });
        }

        const name = text(req.body.name);
        if (!name) return res.status(400).json({ message: 'Nama kategori wajib diisi' });
        if (name.length > 80) return res.status(400).json({ message: 'Nama kategori maksimal 80 karakter' });

        await db.query('UPDATE categories SET name = ? WHERE id = ?', [name, id]);
        const [rows] = await db.query(`${BASE} WHERE c.id = ?`, [id]);
        return res.status(200).json(rows[0]);
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

// DELETE /api/categories/:id (REQ-KAT-04, 409 jika dipakai produk)
exports.remove = async (req, res) => {
    try {
        const id = paramId(req);
        if (!id) return res.status(400).json({ message: 'ID tidak valid' });

        const [found] = await db.query('SELECT * FROM categories WHERE id = ?', [id]);
        if (found.length === 0) return res.status(404).json({ message: 'Kategori tidak ditemukan' });
        if (found[0].created_by !== req.user.id) {
            return res.status(403).json({ message: 'Hanya pembuat kategori yang dapat menghapusnya' });
        }

        const [used] = await db.query('SELECT COUNT(*) AS total FROM products WHERE category_id = ?', [id]);
        if (used[0].total > 0) {
            return res.status(409).json({ message: 'Kategori masih dipakai oleh produk sehingga tidak dapat dihapus' });
        }

        await db.query('DELETE FROM categories WHERE id = ?', [id]);
        return res.status(200).json({ message: 'Kategori berhasil dihapus' });
    } catch (error) {
        return res.status(500).json({ message: 'Terjadi kesalahan server', error: error.message });
    }
};

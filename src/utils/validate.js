// Fungsi bantu validasi input

// true jika value adalah bilangan bulat > 0 (menerima angka atau string angka)
exports.isPositiveInt = (value) => {
    if (value === null || value === undefined || value === '') return false;
    const n = Number(value);
    return Number.isInteger(n) && n > 0;
};

// Ambil teks yang sudah di-trim; kembalikan '' jika kosong / bukan string
exports.text = (value) => (typeof value === 'string' ? value.trim() : '');

// Teks opsional: kembalikan null jika kosong
exports.optionalText = (value) => {
    const t = typeof value === 'string' ? value.trim() : '';
    return t === '' ? null : t;
};

// Ambil id dari parameter rute; kembalikan null jika bukan angka valid
exports.paramId = (req) => {
    const n = Number(req.params.id);
    return Number.isInteger(n) && n > 0 ? n : null;
};

// Pola "%kata%" untuk pencarian LIKE
exports.like = (q) => `%${(q || '').toString().trim()}%`;

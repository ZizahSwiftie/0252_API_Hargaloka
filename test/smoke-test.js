// Uji otomatis semua endpoint Hargaloka. Jalankan: node test/smoke-test.js
// (server harus sedang berjalan; ubah BASE_URL jika port berbeda)
const BASE = process.env.BASE_URL || 'http://localhost:3001/api';
let pass = 0, fail = 0;

const check = (name, cond, extra = '') => {
    if (cond) { pass++; console.log('  [OK]   ' + name); }
    else { fail++; console.log('  [GAGAL] ' + name + ' ' + extra); }
};

const call = async (method, path, token, body) => {
    const res = await fetch(BASE + path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
        body: body ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try { data = await res.json(); } catch (e) { /* tanpa body */ }
    return { status: res.status, data };
};

(async () => {
    const stamp = Date.now();
    const emailA = `a${stamp}@mail.com`, emailB = `b${stamp}@mail.com`;

    console.log('== Autentikasi');
    let r = await call('GET', '/health');
    check('health ok', r.status === 200 && r.data.status === 'ok');
    r = await call('POST', '/auth/register', null, { name: 'User A', email: emailA, password: 'password123' });
    check('register A (201)', r.status === 201);
    r = await call('POST', '/auth/register', null, { name: 'User B', email: emailB, password: 'password123' });
    check('register B (201)', r.status === 201);
    r = await call('POST', '/auth/register', null, { name: 'User A', email: emailA, password: 'password123' });
    check('register email ganda (409)', r.status === 409);
    r = await call('POST', '/auth/register', null, { name: 'X', email: 'salah', password: 'password123' });
    check('register email salah (400)', r.status === 400);
    r = await call('POST', '/auth/login', null, { email: emailA, password: 'salahsalah' });
    check('login password salah (401)', r.status === 401);
    r = await call('POST', '/auth/login', null, { email: emailA, password: 'password123' });
    check('login A (200)', r.status === 200 && r.data.accessToken && r.data.refreshToken);
    const A = r.data.accessToken; let refreshA = r.data.refreshToken; const idA = r.data.user.id;
    r = await call('POST', '/auth/login', null, { email: emailB, password: 'password123' });
    const B = r.data.accessToken;
    r = await call('GET', '/auth/me', A);
    check('me (200)', r.status === 200 && r.data.user.email === emailA);
    r = await call('GET', '/categories');
    check('tanpa token ditolak (401)', r.status === 401);

    console.log('== Kategori');
    r = await call('POST', '/categories', A, { name: '' });
    check('kategori nama kosong (400)', r.status === 400);
    r = await call('POST', '/categories', A, { name: 'x'.repeat(81) });
    check('kategori nama >80 (400)', r.status === 400);
    r = await call('POST', '/categories', A, { name: 'Beras' });
    check('tambah kategori (201)', r.status === 201 && r.data.created_by === idA);
    const catA = r.data.id;
    r = await call('POST', '/categories', B, { name: 'Minyak' });
    const catB = r.data.id;
    r = await call('GET', '/categories?q=ber', B);
    check('cari kategori (B melihat milik A)', r.status === 200 && r.data.some((c) => c.id === catA));
    r = await call('PUT', '/categories/' + catA, B, { name: 'Dibajak' });
    check('ubah kategori milik orang lain (403)', r.status === 403);
    r = await call('PUT', '/categories/' + catA, A, { name: 'Beras Premium' });
    check('ubah kategori sendiri (200)', r.status === 200 && r.data.name === 'Beras Premium');
    r = await call('PUT', '/categories/99999', A, { name: 'Z' });
    check('ubah kategori tidak ada (404)', r.status === 404);
    r = await call('DELETE', '/categories/' + catA, B);
    check('hapus kategori milik orang lain (403)', r.status === 403);

    console.log('== Toko');
    r = await call('POST', '/stores', A, { name: 'Toko Maju', address: 'Jl. Mawar 1', store_type: 'Warung' });
    check('tambah toko (201)', r.status === 201);
    const store1 = r.data.id;
    r = await call('POST', '/stores', B, { name: 'Alfamart' });
    const store2 = r.data.id;
    r = await call('POST', '/stores', A, { name: '' });
    check('toko nama kosong (400)', r.status === 400);
    r = await call('GET', '/stores/' + store1, B);
    check('detail toko (200)', r.status === 200 && r.data.name === 'Toko Maju');
    r = await call('PUT', '/stores/' + store1, B, { name: 'Curang' });
    check('ubah toko orang lain (403)', r.status === 403);

    console.log('== Produk');
    r = await call('POST', '/products', A, { name: 'Beras Rojolele', brand: 'Rojo', size_label: '5 kg', category_id: 99999 });
    check('produk kategori tidak ada (400)', r.status === 400);
    r = await call('POST', '/products', A, { name: '', category_id: catA });
    check('produk nama kosong (400)', r.status === 400);
    r = await call('POST', '/products', A, { name: 'Beras Rojolele', brand: 'Rojo', size_label: '5 kg', category_id: catA });
    check('tambah produk (201)', r.status === 201 && r.data.category_name === 'Beras Premium');
    const prod = r.data.id;
    r = await call('GET', '/products?q=rojo', B);
    check('cari produk (200)', r.status === 200 && r.data.length === 1 && r.data[0].cheapest_price === null);
    r = await call('GET', '/products?category_id=' + catB, B);
    check('filter kategori (kosong)', r.status === 200 && r.data.length === 0);
    r = await call('PUT', '/products/' + prod, B, { name: 'Curang', category_id: catA });
    check('ubah produk orang lain (403)', r.status === 403);
    r = await call('GET', '/products/' + prod + '/prices', A);
    check('prices kosong (200, [])', r.status === 200 && r.data.length === 0);

    console.log('== Laporan harga & perbandingan');
    r = await call('POST', '/price-reports', A, { product_id: prod, store_id: store1, price: 0 });
    check('harga 0 ditolak (400)', r.status === 400);
    r = await call('POST', '/price-reports', A, { product_id: prod, store_id: store1, price: 1.5 });
    check('harga desimal ditolak (400)', r.status === 400);
    r = await call('POST', '/price-reports', A, { product_id: prod, price: 1000 });
    check('toko kosong ditolak (400)', r.status === 400);
    r = await call('POST', '/price-reports', A, { product_id: prod, store_id: store1, price: 20000, note: 'label rak' });
    check('laporan A toko1 (201)', r.status === 201 && r.data.user_name === 'User A' && !!r.data.reported_at);
    const rep1 = r.data.id;
    r = await call('POST', '/price-reports', B, { product_id: prod, store_id: store2, price: 18000 });
    const rep2 = r.data.id;
    r = await call('POST', '/price-reports', A, { product_id: prod, store_id: store1, price: 19000 });
    check('laporan terbaru toko1 (201)', r.status === 201);
    const rep3 = r.data.id;
    r = await call('GET', '/products/' + prod + '/prices', A);
    check('perbandingan: 2 toko, termurah di atas', r.status === 200 && r.data.length === 2 && r.data[0].price === 18000 && r.data[0].is_cheapest === true && r.data[1].price === 19000 && r.data[1].is_cheapest === false, JSON.stringify(r.data));
    r = await call('GET', '/products?q=rojo', A);
    check('Beranda: harga termurah 18000 di Alfamart', r.data[0].cheapest_price === 18000 && r.data[0].cheapest_store === 'Alfamart');
    r = await call('GET', '/price-reports', A);
    check('daftar laporan terbaru di atas', r.status === 200 && r.data[0].id === rep3 && r.data.length === 3);
    r = await call('GET', '/price-reports?mine=true', A);
    check('filter Laporan saya', r.data.length === 2 && r.data.every((x) => x.user_id === idA));
    r = await call('GET', '/price-reports?q=alfa', A);
    check('cari laporan per toko', r.data.length === 1 && r.data[0].store_name === 'Alfamart');
    r = await call('GET', '/price-reports/' + rep2, A);
    check('detail laporan (200)', r.status === 200 && r.data.price === 18000);
    r = await call('PUT', '/price-reports/' + rep2, A, { product_id: prod, store_id: store2, price: 100 });
    check('ubah laporan orang lain (403)', r.status === 403);
    r = await call('PUT', '/price-reports/' + rep1, A, { product_id: prod, store_id: store1, price: 21000, note: 'koreksi' });
    check('ubah laporan sendiri (200)', r.status === 200 && r.data.price === 21000 && r.data.note === 'koreksi');
    r = await call('DELETE', '/price-reports/' + rep2, A);
    check('hapus laporan orang lain (403)', r.status === 403);

    console.log('== Watchlist');
    r = await call('POST', '/watchlists', A, { product_id: prod, target_price: 0 });
    check('target 0 ditolak (400)', r.status === 400);
    r = await call('POST', '/watchlists', A, { product_id: prod, target_price: 18500 });
    check('tambah watchlist (201) target tercapai', r.status === 201 && r.data.target_reached === true && r.data.cheapest_store === 'Alfamart');
    const wl = r.data.id;
    r = await call('POST', '/watchlists', A, { product_id: prod, target_price: 15000 });
    check('watchlist ganda (409)', r.status === 409);
    r = await call('GET', '/watchlists', B);
    check('watchlist B kosong (hanya milik sendiri)', r.status === 200 && r.data.length === 0);
    r = await call('PUT', '/watchlists/' + wl, B, { target_price: 1 });
    check('ubah watchlist orang lain (403)', r.status === 403);
    r = await call('PUT', '/watchlists/' + wl, A, { target_price: 17000 });
    check('ubah target -> belum tercapai', r.status === 200 && r.data.target_reached === false);
    r = await call('GET', '/watchlists?q=beras', A);
    check('cari watchlist', r.status === 200 && r.data.length === 1);

    console.log('== Aturan hapus (409)');
    r = await call('DELETE', '/products/' + prod, A);
    check('produk dipakai laporan/watchlist (409)', r.status === 409);
    r = await call('DELETE', '/stores/' + store1, A);
    check('toko dipakai laporan (409)', r.status === 409);
    r = await call('DELETE', '/categories/' + catA, A);
    check('kategori dipakai produk (409)', r.status === 409);
    r = await call('DELETE', '/watchlists/' + wl, B);
    check('hapus watchlist orang lain (403)', r.status === 403);
    r = await call('DELETE', '/watchlists/' + wl, A);
    check('hentikan watchlist (200)', r.status === 200);
    r = await call('DELETE', '/price-reports/' + rep1, A);
    r = await call('DELETE', '/price-reports/' + rep3, A);
    check('hapus laporan sendiri (200)', r.status === 200);
    r = await call('DELETE', '/price-reports/' + rep2, B);
    r = await call('DELETE', '/products/' + prod, A);
    check('hapus produk setelah bebas (200)', r.status === 200);
    r = await call('DELETE', '/categories/' + catA, A);
    check('hapus kategori setelah bebas (200)', r.status === 200);
    r = await call('DELETE', '/stores/' + store1, A);
    check('hapus toko setelah bebas (200)', r.status === 200);
    await call('DELETE', '/stores/' + store2, B);
    await call('DELETE', '/categories/' + catB, B);

    console.log('== Refresh token & logout');
    r = await call('POST', '/auth/refresh', null, { refreshToken: refreshA });
    check('refresh berhasil (200)', r.status === 200 && r.data.accessToken && r.data.refreshToken);
    const newRefresh = r.data.refreshToken;
    await new Promise((s) => setTimeout(s, 1100));
    r = await call('POST', '/auth/refresh', null, { refreshToken: refreshA });
    check('refresh token lama (dirotasi) ditolak', r.status === 401 || refreshA === newRefresh);
    r = await call('POST', '/auth/logout', null, { refreshToken: newRefresh });
    check('logout (200)', r.status === 200);
    r = await call('POST', '/auth/refresh', null, { refreshToken: newRefresh });
    check('refresh setelah logout ditolak (401)', r.status === 401);
    const bad = await fetch(BASE + '/categories', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + B }, body: '{rusak' });
    check('JSON rusak ditangani (400)', bad.status === 400);
    r = await call('GET', '/tidak-ada', A);
    check('endpoint tidak dikenal (404)', r.status === 404);

    console.log(`\nHasil: ${pass} lulus, ${fail} gagal`);
    process.exit(fail ? 1 : 0);
})();

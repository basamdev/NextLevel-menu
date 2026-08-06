<?php
require_once __DIR__ . '/config.php';

$action = $_GET['action'] ?? ($_POST['action'] ?? '');
$method = $_SERVER['REQUEST_METHOD'];

// Auth status / login / logout
if ($action === 'status' && $method === 'GET') {
    json_ok(['loggedIn' => !empty($_SESSION['nl_admin'])]);
}

if ($action === 'login' && $method === 'POST') {
    $data = input_json();
    $pass = (string)($data['password'] ?? '');
    if ($pass === ADMIN_PASS) {
        $_SESSION['nl_admin'] = true;
        json_ok(['ok' => true]);
    }
    json_err('Wrong password', 401);
}

if ($action === 'logout' && $method === 'POST') {
    unset($_SESSION['nl_admin']);
    json_ok(['ok' => true]);
}

require_admin();

if ($action === 'get' && $method === 'GET') {
    $data = read_menu();
    usort($data['categories'], function ($a, $b) {
        return ($a['sort'] ?? 0) <=> ($b['sort'] ?? 0);
    });
    json_ok($data);
}

/* ——— Categories ——— */
if ($action === 'save_category' && $method === 'POST') {
    $payload = input_json();
    $data = read_menu();
    $id = trim((string)($payload['id'] ?? ''));
    $isNew = $id === '';

    if ($isNew) {
        $id = uid('cat');
    }

    $cat = [
        'id' => $id,
        'emoji' => trim((string)($payload['emoji'] ?? '📁')) ?: '📁',
        'name' => [
            'en' => trim((string)($payload['name']['en'] ?? $payload['name_en'] ?? '')),
            'ar' => trim((string)($payload['name']['ar'] ?? $payload['name_ar'] ?? '')),
            'ku' => trim((string)($payload['name']['ku'] ?? $payload['name_ku'] ?? '')),
        ],
        'sort' => (int)($payload['sort'] ?? 0),
    ];

    if ($cat['name']['en'] === '') {
        json_err('English name is required');
    }

    $found = false;
    foreach ($data['categories'] as $i => $existing) {
        if ($existing['id'] === $id) {
            if (!$isNew) {
                // keep sort if not sent
                if (!isset($payload['sort'])) {
                    $cat['sort'] = $existing['sort'] ?? 0;
                }
            }
            $data['categories'][$i] = $cat;
            $found = true;
            break;
        }
    }

    if (!$found) {
        if (!$isNew && isset($payload['id'])) {
            // editing missing id -> treat as create with that id
        }
        if ($cat['sort'] === 0) {
            $max = 0;
            foreach ($data['categories'] as $c) {
                $max = max($max, (int)($c['sort'] ?? 0));
            }
            $cat['sort'] = $max + 1;
        }
        $data['categories'][] = $cat;
    }

    write_menu($data);
    json_ok(['ok' => true, 'category' => $cat]);
}

if ($action === 'delete_category' && $method === 'POST') {
    $payload = input_json();
    $id = trim((string)($payload['id'] ?? ''));
    if ($id === '') {
        json_err('Category id required');
    }

    $data = read_menu();
    $data['categories'] = array_values(array_filter($data['categories'], function ($c) use ($id) {
        return $c['id'] !== $id;
    }));
    // uncategorized products keep cat id; admin can reassign
    write_menu($data);
    json_ok(['ok' => true]);
}

/* ——— Products ——— */
if ($action === 'save_product' && $method === 'POST') {
    $payload = input_json();
    $data = read_menu();
    $id = trim((string)($payload['id'] ?? ''));
    $isNew = $id === '';

    if ($isNew) {
        $id = uid('item');
    }

    $badge = $payload['badge'] ?? null;
    if ($badge === '' || $badge === 'none') {
        $badge = null;
    }

    $product = [
        'id' => $id,
        'cat' => trim((string)($payload['cat'] ?? '')),
        'popular' => !empty($payload['popular']),
        'name' => [
            'en' => trim((string)($payload['name']['en'] ?? $payload['name_en'] ?? '')),
            'ar' => trim((string)($payload['name']['ar'] ?? $payload['name_ar'] ?? '')),
            'ku' => trim((string)($payload['name']['ku'] ?? $payload['name_ku'] ?? '')),
        ],
        'price' => (int)($payload['price'] ?? 0),
        'rating' => max(1, min(5, (int)($payload['rating'] ?? 5))),
        'badge' => $badge,
        'img' => trim((string)($payload['img'] ?? '')),
        'available' => array_key_exists('available', $payload) ? !empty($payload['available']) : true,
    ];

    if ($product['name']['en'] === '') {
        json_err('English name is required');
    }
    if ($product['cat'] === '') {
        json_err('Category is required');
    }
    if ($product['price'] < 0) {
        json_err('Invalid price');
    }

    $found = false;
    foreach ($data['products'] as $i => $existing) {
        if ($existing['id'] === $id) {
            if ($product['img'] === '' && !empty($existing['img'])) {
                $product['img'] = $existing['img'];
            }
            $data['products'][$i] = $product;
            $found = true;
            break;
        }
    }

    if (!$found) {
        $data['products'][] = $product;
    }

    write_menu($data);
    json_ok(['ok' => true, 'product' => $product]);
}

if ($action === 'delete_product' && $method === 'POST') {
    $payload = input_json();
    $id = trim((string)($payload['id'] ?? ''));
    if ($id === '') {
        json_err('Product id required');
    }

    $data = read_menu();
    $data['products'] = array_values(array_filter($data['products'], function ($p) use ($id) {
        return $p['id'] !== $id;
    }));
    write_menu($data);
    json_ok(['ok' => true]);
}

/* ——— Upload ——— */
if ($action === 'upload' && $method === 'POST') {
    if (empty($_FILES['image'])) {
        json_err('No image uploaded');
    }

    $file = $_FILES['image'];
    if ($file['error'] !== UPLOAD_ERR_OK) {
        json_err('Upload failed');
    }

    $type = $_POST['type'] ?? 'products';
    if (!in_array($type, ['products', 'categories'], true)) {
        $type = 'products';
    }

    $allowed = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif'];
    $finfo = finfo_open(FILEINFO_MIME_TYPE);
    $mime = finfo_file($finfo, $file['tmp_name']);
    finfo_close($finfo);

    if (!isset($allowed[$mime])) {
        json_err('Only JPG, PNG, WEBP, GIF allowed');
    }

    if ($file['size'] > 5 * 1024 * 1024) {
        json_err('Max file size is 5MB');
    }

    $dir = UPLOAD_DIR . DIRECTORY_SEPARATOR . $type;
    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }

    $name = $type . '_' . time() . '_' . bin2hex(random_bytes(3)) . '.' . $allowed[$mime];
    $dest = $dir . DIRECTORY_SEPARATOR . $name;

    if (!move_uploaded_file($file['tmp_name'], $dest)) {
        json_err('Could not save file', 500);
    }

    $url = 'uploads/' . $type . '/' . $name;
    json_ok(['ok' => true, 'url' => $url]);
}

json_err('Unknown action', 404);

<?php
require_once __DIR__ . '/config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_err('Method not allowed', 405);
}

$data = read_menu();

// Only available products for public menu
$products = array_values(array_filter($data['products'], function ($p) {
    return !isset($p['available']) || $p['available'];
}));

$categories = $data['categories'];
usort($categories, function ($a, $b) {
    return ($a['sort'] ?? 0) <=> ($b['sort'] ?? 0);
});

json_ok([
    'categories' => $categories,
    'products' => $products,
]);

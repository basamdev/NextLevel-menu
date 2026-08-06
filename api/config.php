<?php
session_start();

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

define('DATA_FILE', dirname(__DIR__) . '/data/menu.json');
define('UPLOAD_DIR', dirname(__DIR__) . '/uploads');
define('ADMIN_PASS', 'nextlevel'); // change this password

function json_ok($data, $code = 200) {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function json_err($message, $code = 400) {
    http_response_code($code);
    echo json_encode(['error' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function read_menu() {
    if (!file_exists(DATA_FILE)) {
        json_err('Menu data not found', 500);
    }
    $raw = file_get_contents(DATA_FILE);
    $data = json_decode($raw, true);
    if (!is_array($data)) {
        json_err('Invalid menu data', 500);
    }
    if (!isset($data['categories']) || !is_array($data['categories'])) {
        $data['categories'] = [];
    }
    if (!isset($data['products']) || !is_array($data['products'])) {
        $data['products'] = [];
    }
    return $data;
}

function write_menu($data) {
    $dir = dirname(DATA_FILE);
    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }
    $json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (file_put_contents(DATA_FILE, $json, LOCK_EX) === false) {
        json_err('Failed to save menu data', 500);
    }
}

function require_admin() {
    if (empty($_SESSION['nl_admin'])) {
        json_err('Unauthorized', 401);
    }
}

function input_json() {
    $raw = file_get_contents('php://input');
    if ($raw === false || $raw === '') {
        return [];
    }
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function uid($prefix) {
    return $prefix . '_' . bin2hex(random_bytes(4));
}

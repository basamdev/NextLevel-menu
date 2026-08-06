<?php
/**
 * Local image upload (no Firebase Storage).
 * Saves to images/uploads/{folder}/ and returns a relative URL for Firestore.
 */
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'POST only']);
    exit;
}

$allowedFolders = ['products', 'categories', 'offers'];
$folder = isset($_POST['folder']) ? preg_replace('/[^a-z]/', '', strtolower($_POST['folder'])) : 'products';
if (!in_array($folder, $allowedFolders, true)) {
    $folder = 'products';
}

if (!isset($_FILES['image']) || !is_array($_FILES['image'])) {
    http_response_code(400);
    echo json_encode(['error' => 'No image uploaded']);
    exit;
}

$file = $_FILES['image'];
if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
    http_response_code(400);
    echo json_encode(['error' => 'Upload failed (code ' . (int)$file['error'] . ')']);
    exit;
}

if (($file['size'] ?? 0) > 5 * 1024 * 1024) {
    http_response_code(400);
    echo json_encode(['error' => 'Max file size is 5MB']);
    exit;
}

$finfoOk = false;
$mime = null;
if (class_exists('finfo')) {
    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file($file['tmp_name']);
    $finfoOk = true;
}
if (!$finfoOk || !$mime) {
    $info = @getimagesize($file['tmp_name']);
    $mime = is_array($info) && !empty($info['mime']) ? $info['mime'] : '';
}
$map = [
    'image/jpeg' => 'jpg',
    'image/png' => 'png',
    'image/webp' => 'webp',
    'image/gif' => 'gif',
];
if (!isset($map[$mime])) {
    http_response_code(400);
    echo json_encode(['error' => 'Only JPG, PNG, WEBP, GIF allowed']);
    exit;
}

$ext = $map[$mime];
$baseDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'images' . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . $folder;
if (!is_dir($baseDir) && !mkdir($baseDir, 0755, true)) {
    http_response_code(500);
    echo json_encode(['error' => 'Could not create upload folder']);
    exit;
}

$name = date('Ymd_His') . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
$dest = $baseDir . DIRECTORY_SEPARATOR . $name;
if (!move_uploaded_file($file['tmp_name'], $dest)) {
    http_response_code(500);
    echo json_encode(['error' => 'Could not save file']);
    exit;
}

$url = 'images/uploads/' . $folder . '/' . $name;
echo json_encode(['ok' => true, 'url' => $url], JSON_UNESCAPED_SLASHES);

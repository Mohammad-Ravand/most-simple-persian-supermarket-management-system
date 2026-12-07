<?php
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($path !== '/' && $path !== '/index.php' && !str_starts_with($path, '/api')) {
    return false;
}
require __DIR__ . '/index.php';

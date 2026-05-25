<?php
// Create .env file to store database credentials
// DB_HOST=localhost
// DB_NAME=chat_db
// DB_USER=chat_user
// DB_PASS="your_password"

$envFile = __DIR__ . '/../.env';
if (file_exists($envFile)) {
    $env = parse_ini_file($envFile);
    $host = $env['DB_HOST'] ?? 'localhost';
    $db   = $env['DB_NAME'] ?? 'chat_site';
    $user = $env['DB_USER'] ?? 'chat_site';
    $pass = $env['DB_PASS'] ?? '';
} else {
    // Якщо файлу .env немає, беремо зі змінних середовища сервера
    $host = getenv('DB_HOST') ?: 'localhost';
    $db   = getenv('DB_NAME') ?: 'chat_site';
    $user = getenv('DB_USER') ?: 'chat_site';
    $pass = getenv('DB_PASS') ?: '';
}

try {
    $pdo = new PDO("mysql:host=$host;dbname=$db;charset=utf8mb4", $user, $pass);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch (PDOException $e) {
    die("Помилка підключення до бази даних"); // Ховаємо реальну помилку і паролі
}

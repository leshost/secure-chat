<?php
require_once("config/db.php");

session_start();
header('Content-Type: application/json');

$action = $_GET['action'] ?? '';

// Отримуємо дані з JSON-запиту
$raw_data = file_get_contents('php://input');
$data = json_decode($raw_data, true);

// Перевірка авторизації для всіх дій, крім входу та реєстрації
if (!in_array($action, ['login', 'register']) && !isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['error' => 'Unauthorized']);
    exit;
}

// РЕЄСТРАЦІЯ
if ($action == 'register') {
    try {
        $hash = password_hash($data['password'], PASSWORD_ARGON2ID);
        $stmt = $pdo->prepare("INSERT INTO users (email, password, public_key) VALUES (?, ?, ?)");
        $stmt->execute([$data['email'], $hash, $data['publicKey']]);
        echo json_encode(['status' => 'success']);
    } catch (PDOException $e) {
        if ($e->getCode() == 23000) { // Помилка унікальності
            http_response_code(400);
            echo json_encode(['status' => 'error', 'message' => 'Користувач з таким email вже існує!']);
        } else {
            http_response_code(500);
            echo json_encode(['status' => 'error', 'message' => 'Невідома помилка сервера']);
        }
    }
    exit;
}

// ВХІД
if ($action == 'login') {
    $stmt = $pdo->prepare("SELECT id, password FROM users WHERE email = ?");
    $stmt->execute([$data['email']]);
    $user = $stmt->fetch();

    if ($user && password_verify($data['password'], $user['password'])) {
        $_SESSION['user_id'] = $user['id'];
        $_SESSION['email'] = $data['email'];
        echo json_encode(['status' => 'success']);
    } else {
        http_response_code(401);
        echo json_encode(['error' => 'Невірні дані']);
    }
}

// ВИХІД
if ($action == 'logout') {
    session_start(); // Переконайтеся, що сесія активна перед знищенням
    $_SESSION = array();
    session_destroy();
    header("Location: index.php");
    exit;
}

if ($action == 'send_message') {
    $stmt = $pdo->prepare("INSERT INTO messages (sender_id, receiver_id, encrypted_content, encrypted_for_sender) VALUES (?, ?, ?, ?)");
    $success = $stmt->execute([
        $_SESSION['user_id'], 
        $data['receiver_id'], 
        $data['content'], 
        $data['content_self']
    ]);

    echo json_encode(['status' => $success ? 'ok' : 'error']);
    exit;
}

if ($action == 'get_messages') {
    $friendId = $_GET['friendId'];
    $myId = $_SESSION['user_id'];
    $stmt = $pdo->prepare("SELECT * FROM messages WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?) ORDER BY created_at ASC");
    $stmt->execute([$myId, $friendId, $friendId, $myId]);
    echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
    exit;
}

// 1. Отримати кількість непрочитаних для кожного друга
if ($action == 'get_unread_counts') {
    $myId = $_SESSION['user_id'];
    $stmt = $pdo->prepare("
        SELECT sender_id, COUNT(*) as unread_count 
        FROM messages 
        WHERE receiver_id = ? AND is_read = 0 
        GROUP BY sender_id
    ");
    $stmt->execute([$myId]);
    echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
    exit;
}

// 2. Позначити всі повідомлення від конкретного друга як прочитані
if ($action == 'mark_as_read') {
    $data = json_decode(file_get_contents('php://input'), true);
    $friendId = $data['friendId'];
    $myId = $_SESSION['user_id'];
    
    $stmt = $pdo->prepare("UPDATE messages SET is_read = 1 WHERE sender_id = ? AND receiver_id = ?");
    $stmt->execute([$friendId, $myId]);
    echo json_encode(['status' => 'ok']);
    exit;
}

if ($action == 'get_my_info') {
    $stmt = $pdo->prepare("SELECT email, public_key, private_key FROM users WHERE id = ?");
    $stmt->execute([$_SESSION['user_id']]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);
    
    if ($user) {
        echo json_encode([
            'status'      => 'success',
            'email'       => $user['email'],
            'public_key'  => $user['public_key'],
            'private_key' => $user['private_key'] // null якщо ключ не збережено
        ]);
    } else {
        echo json_encode(['status' => 'error', 'message' => 'User not found']);
    }
    exit;
}

// Зберегти зашифрований приватний ключ на сервер
if ($action == 'save_private_key') {
    $encryptedKey = $data['encrypted_key'] ?? '';
    if (empty($encryptedKey)) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'No key provided']);
        exit;
    }
    // Зберігаємо тільки якщо ключа ще немає (захист від перезапису)
    $stmt = $pdo->prepare("UPDATE users SET private_key = ? WHERE id = ? AND (private_key IS NULL OR private_key = '')");
    $stmt->execute([$encryptedKey, $_SESSION['user_id']]);
    echo json_encode(['status' => 'success']);
    exit;
}

// Примусово перезаписати приватний ключ (явна дія користувача)
if ($action == 'force_save_private_key') {
    $encryptedKey = $data['encrypted_key'] ?? '';
    if (empty($encryptedKey)) {
        http_response_code(400);
        echo json_encode(['status' => 'error', 'message' => 'No key provided']);
        exit;
    }
    $stmt = $pdo->prepare("UPDATE users SET private_key = ? WHERE id = ?");
    $stmt->execute([$encryptedKey, $_SESSION['user_id']]);
    echo json_encode(['status' => 'success']);
    exit;
}

// Видалити приватний ключ із сервера
if ($action == 'delete_private_key') {
    $stmt = $pdo->prepare("UPDATE users SET private_key = NULL WHERE id = ?");
    $stmt->execute([$_SESSION['user_id']]);
    echo json_encode(['status' => 'success']);
    exit;
}

// --- СИСТЕМА ДРУЗІВ ---
if ($action == 'send_friend_request') {
    $email = trim($data['email'] ?? '');
    $myId = $_SESSION['user_id'];
    
    // Перевірка, чи не додаємо самі себе
    if ($email === $_SESSION['email']) {
        echo json_encode(['status' => 'error', 'message' => 'Ви не можете додати самі себе']);
        exit;
    }
    
    // Знаходимо користувача за email
    $stmt = $pdo->prepare("SELECT id FROM users WHERE email = ?");
    $stmt->execute([$email]);
    $friend = $stmt->fetch(PDO::FETCH_ASSOC);
    
    if (!$friend) {
        echo json_encode(['status' => 'error', 'message' => 'Користувача не знайдено']);
        exit;
    }
    
    $friendId = $friend['id'];
    
    // Перевірка чи вже є запит або дружба
    $stmt = $pdo->prepare("SELECT status FROM friends WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)");
    $stmt->execute([$myId, $friendId, $friendId, $myId]);
    $existing = $stmt->fetch(PDO::FETCH_ASSOC);
    
    if ($existing) {
        echo json_encode(['status' => 'error', 'message' => 'Заявка вже відправлена або ви вже друзі']);
        exit;
    }
    
    // Створюємо запит
    $stmt = $pdo->prepare("INSERT INTO friends (user_id, friend_id, status) VALUES (?, ?, 'pending')");
    $stmt->execute([$myId, $friendId]);
    
    echo json_encode(['status' => 'success']);
    exit;
}

if ($action == 'get_friend_requests') {
    $myId = $_SESSION['user_id'];
    // Отримуємо заявки, де friend_id = мій ID, а status = 'pending'
    $stmt = $pdo->prepare("
        SELECT f.id as request_id, u.id as user_id, u.email 
        FROM friends f
        JOIN users u ON f.user_id = u.id
        WHERE f.friend_id = ? AND f.status = 'pending'
    ");
    $stmt->execute([$myId]);
    echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
    exit;
}

if ($action == 'accept_friend_request') {
    $requestId = $data['request_id'] ?? 0;
    $myId = $_SESSION['user_id'];
    
    $stmt = $pdo->prepare("UPDATE friends SET status = 'accepted' WHERE id = ? AND friend_id = ?");
    if ($stmt->execute([$requestId, $myId])) {
        echo json_encode(['status' => 'success']);
    } else {
        echo json_encode(['status' => 'error']);
    }
    exit;
}

if ($action == 'reject_friend_request') {
    $requestId = $data['request_id'] ?? 0;
    $myId = $_SESSION['user_id'];
    
    $stmt = $pdo->prepare("DELETE FROM friends WHERE id = ? AND friend_id = ? AND status = 'pending'");
    if ($stmt->execute([$requestId, $myId])) {
        echo json_encode(['status' => 'success']);
    } else {
        echo json_encode(['status' => 'error']);
    }
    exit;
}

if ($action == 'get_friends') {
    $myId = $_SESSION['user_id'];
    $stmt = $pdo->prepare("
        SELECT u.id, u.email, u.public_key 
        FROM users u
        JOIN friends f ON (u.id = f.user_id OR u.id = f.friend_id)
        WHERE (f.user_id = ? OR f.friend_id = ?) 
          AND f.status = 'accepted'
          AND u.id != ?
    ");
    $stmt->execute([$myId, $myId, $myId]);
    echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
    exit;
}

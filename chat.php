<?php
require_once("config/db.php");

session_start();
if (!isset($_SESSION['user_id'])) {
    header("Location: index.php");
    exit;
}


?>
<!DOCTYPE html>
<html lang="uk">
<head>
    <meta charset="UTF-8">
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
    <title>Secure Chat - Енд-ту-енд</title>
    <style>
        #chat-window { height: 400px; overflow-y: auto; background: #f8f9fa; border: 1px solid #ddd; }
        .contact-item { cursor: pointer; transition: 0.2s; }
        .contact-item:hover { background: #e9ecef; }
        .my-msg { text-align: right; color: blue; }
        .their-msg { text-align: left; color: green; }
        /* Клас для активного контакту */
        .contact-item.active-user {
            background-color: #e9ecef !important; /* Світло-сірий колір Bootstrap */
            border-left: 4px solid #0d6efd; /* Синя полоска збоку для акценту */
        }

        .contact-item {
            transition: background-color 0.2s ease;
        }
    </style>
</head>
<body class="bg-light">
<div class="container py-4">
    <div class="d-flex justify-content-between align-items-center mb-4">
        <h4>Ви: <a href="/" class="text-primary"><?php echo htmlspecialchars($_SESSION['email'], ENT_QUOTES, 'UTF-8'); ?></a></h4>
        <a href="javascript:void(0)" onclick="handleLogout()" class="btn btn-outline-danger btn-sm">Вийти</a>
    </div>

    <div class="row shadow-sm bg-white rounded">
        <div class="col-md-4 border-end p-0">
            <div class="p-3 bg-dark text-white rounded-top">Контакти</div>
            
            <div class="p-2 border-bottom bg-light">
                <div class="input-group input-group-sm">
                    <input type="email" id="searchEmail" class="form-control" placeholder="Email для пошуку...">
                    <button class="btn btn-outline-primary" onclick="sendFriendRequest()">Додати</button>
                </div>
            </div>

            <div id="friend-requests-container" class="list-group list-group-flush d-none border-bottom border-warning border-2">
                <!-- Вхідні заявки будуть тут -->
            </div>

            <div class="list-group list-group-flush" id="contacts-list">
                <!-- Контакти будуть завантажуватись через JS -->
            </div>

            <div class="p-3 border-top bg-light mt-4">
                <h6>Керування ключами</h6>
                <div class="d-grid gap-2">
                    <button onclick="exportPrivateKey()" class="btn btn-sm btn-outline-secondary">
                        💾 Зберегти резервну копію ключа
                    </button>
                    <button onclick="document.getElementById('importFile').click()" class="btn btn-sm btn-outline-info">
                        📂 Відновити ключ із файлу
                    </button>
                    <button onclick="syncKeyToServer()" class="btn btn-sm btn-outline-success">
                        ☁️ Оновити ключ на сервері
                    </button>
                    <button onclick="deleteKeyFromServer()" class="btn btn-sm btn-outline-danger">
                        🗑️ Видалити ключ із сервера
                    </button>
                    <input type="file" id="importFile" class="d-none" onchange="importPrivateKey(this)">
                </div>
                <small class="text-muted mt-2 d-block" style="font-size: 0.7rem;">
                    ☁️ Якщо ключ збережено на сервері — він автоматично підвантажується на будь-якому пристрої після входу.
                </small>
            </div>
        </div>

        <div class="col-md-8 p-0 d-flex flex-column">
            <div id="chat-header" class="p-3 bg-primary text-white">Оберіть контакт для початку розмови</div>
            <div id="chat-window" class="p-3 d-none">
                </div>
            <div id="input-area" class="p-3 border-top d-none">
                <div class="input-group">
                    <input type="text" id="messageText" class="form-control" placeholder="Зашифроване повідомлення...">
                    <button class="btn btn-primary" onclick="sendMessage()">Надіслати</button>
                </div>
            </div>
        </div>
    </div>
</div>

<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>
<script src="js/chat_logic.js?<?php echo rand(1000,9000); ?>"></script>

<div class="modal fade" id="unlockModal" data-bs-backdrop="static" data-bs-keyboard="false" tabindex="-1" aria-hidden="true">
    <div class="modal-dialog modal-dialog-centered">
        <div class="modal-content border-warning shadow-lg">
            <div class="modal-header bg-warning bg-opacity-10">
                <h5 class="modal-title">🔓 Розблокувати доступ</h5>
            </div>
            <div class="modal-body">
                <p>Ваші повідомлення зашифровані. Введіть майстер-пароль, щоб отримати доступ до листування.</p>
                <div class="input-group">
                    <input type="password" id="masterPassword" class="form-control" placeholder="Введіть ваш пароль" autofocus>
                    <button class="btn btn-primary" onclick="handleUnlock()">Розблокувати</button>
                </div>
            </div>
            <div class="modal-footer justify-content-start">
                <small class="text-muted">Ключ буде доступний, поки ви не закриєте цю вкладку.</small>
            </div>
        </div>
    </div>
</div>


<footer class="text-center text-muted py-3 mt-2" style="font-size: 0.7rem;">
    <a href="https://github.com/leshost/secure-chat" target="_blank">Secure Chat v1.2.0</a> &nbsp;·&nbsp; E2E RSA-OAEP + AES-GCM
</footer>

</body>
</html>

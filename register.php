<!DOCTYPE html>
<html lang="uk">
<head>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
    <title>Реєстрація - Secure Chat</title>
</head>
<body class="bg-dark text-white">
    <div class="container vh-100 d-flex justify-content-center align-items-center">
        <div class="card p-4 bg-secondary text-white" style="width: 400px;">
            <h2 class="text-center mb-4">Реєстрація</h2>
            <script>
                // Допоміжні функції для роботи з буферами
                function arrayBufferToBase64(buffer) {
                    return btoa(String.fromCharCode(...new Uint8Array(buffer)));
                }

                async function deriveMasterKey(password, salt) {
                    const encoder = new TextEncoder();
                    const baseKey = await window.crypto.subtle.importKey(
                        "raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]
                    );
                    return window.crypto.subtle.deriveKey(
                        { name: "PBKDF2", salt: salt, iterations: 100000, hash: "SHA-256" },
                        baseKey,
                        { name: "AES-GCM", length: 256 },
                        false, ["encrypt", "decrypt"]
                    );
                }

                async function encryptAndSaveKey(privKeyRaw, password) {
                    const salt = window.crypto.getRandomValues(new Uint8Array(16));
                    const iv = window.crypto.getRandomValues(new Uint8Array(12));
                    const masterKey = await deriveMasterKey(password, salt);
                    const encryptedKey = await window.crypto.subtle.encrypt(
                        { name: "AES-GCM", iv: iv },
                        masterKey,
                        new TextEncoder().encode(privKeyRaw)
                    );

                    const storageObj = {
                        salt: arrayBufferToBase64(salt),
                        iv: arrayBufferToBase64(iv),
                        ciphertext: arrayBufferToBase64(encryptedKey)
                    };
                    localStorage.setItem('chat_priv_key_encrypted', JSON.stringify(storageObj));
                }

                // ОБРОБКА РЕЄСТРАЦІЇ
                async function handleRegister(event) {
                    event.preventDefault();
                    
                    const email = document.getElementById('regEmail').value;
                    const password = document.getElementById('regPassword').value;

                    try {
                        // 1. Генеруємо RSA ключі
                        const keyPair = await window.crypto.subtle.generateKey(
                            {
                                name: "RSA-OAEP",
                                modulusLength: 2048,
                                publicExponent: new Uint8Array([1, 0, 1]),
                                hash: "SHA-256"
                            },
                            true,
                            ["encrypt", "decrypt"]
                        );

                        // 2. Експортуємо ключі в Base64
                        const pubKeyBuffer = await window.crypto.subtle.exportKey("spki", keyPair.publicKey);
                        const privKeyBuffer = await window.crypto.subtle.exportKey("pkcs8", keyPair.privateKey);
                        
                        const pubKeyBase64 = arrayBufferToBase64(pubKeyBuffer);
                        const privKeyBase64 = arrayBufferToBase64(privKeyBuffer);

                        // 3. Шифруємо приватний ключ паролем і зберігаємо в LocalStorage
                        await encryptAndSaveKey(privKeyBase64, password);

                        // 4. Відправляємо дані на Твій api.php
                        const response = await fetch('api.php?action=register', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                email: email,
                                password: password,
                                publicKey: pubKeyBase64 // Назва має збігатися з $data['publicKey'] в api.php
                            })
                        });

                        const result = await response.json();

                        if (result.status === 'success') {
                            alert('Реєстрація успішна! Тепер увійдіть.');
                            window.location.href = 'index.php';
                        } else {
                            alert('Помилка реєстрації: ' + (result.message || 'невідома помилка'));
                        }
                    } catch (err) {
                        console.error(err);
                        alert('Помилка при створенні ключів безпеки.');
                    }
                }
                </script>

                <form onsubmit="handleRegister(event)">
                    <div class="mb-3">
                        <label for="regEmail" class="form-label">Електронна пошта</label>
                        <input type="email" id="regEmail" class="form-control" required placeholder="name@example.com">
                    </div>

                    <div class="mb-3">
                        <label for="regPassword" class="form-label">Пароль</label>
                        <input type="password" id="regPassword" class="form-control" required placeholder="Введіть надійний пароль">
                        <div class="form-text">Цей пароль буде використано для шифрування ваших ключів.</div>
                    </div>

                    <div class="d-grid mt-4">
                        <button type="submit" class="btn btn-primary btn-lg">
                            <i class="bi bi-person-plus me-2"></i>Зареєструватися
                        </button>
                    </div>
                </form>

            <p class="mt-3 text-center small">Вже є аккаунт? <a href="index.php" class="text-info">Увійти</a></p>
        </div>
    </div>

</body>
</html>
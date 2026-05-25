/**
 * chat_logic.js - Final Secure Version
 * RSA-OAEP + AES-GCM + PBKDF2 Master Password Protection
 */

let currentContactId = null;
let currentContactPubKey = null;
let decryptedPrivKey = null; // Зберігається лише в оперативній пам'яті

let inactivityTimer;
// Замість 5 * 60 * 1000 (5 хвилин)
// Ставимо 30 * 1000 (30 секунд)
const INACTIVITY_LIMIT = 5 * 60 * 1000;

// Функція, яка "забуває" ключ і блокує інтерфейс
function lockChat() {
    console.log("Чат заблоковано через бездіяльність.");
    
    // 1. Видаляємо ключ із пам'яті та сесії
    decryptedPrivKey = null;
    sessionStorage.removeItem('temp_priv_key');
    
    // 2. Очищуємо вікно чату, щоб повідомлення не висіли на екрані
    const chatWindow = document.getElementById('chat-window');
    if (chatWindow && currentContactId) {
        chatWindow.innerHTML = '<div class="text-center text-muted mt-4">🔒 Введіть майстер-пароль, щоб розблокувати чат.</div>';
    } else if (chatWindow) {
        chatWindow.innerHTML = '';
    }
    
    const inputArea = document.getElementById('input-area');
    if (inputArea) inputArea.classList.add('d-none');
    
    // 3. Показуємо модальне вікно для повторного вводу пароля
    if (unlockModal) {
        unlockModal.show();
    }
}

// Функція скидання таймера
function resetInactivityTimer() {
    clearTimeout(inactivityTimer);
    
    // Таймер запускається лише якщо чат зараз розблокований
    if (decryptedPrivKey) {
        inactivityTimer = setTimeout(lockChat, INACTIVITY_LIMIT);
    }
}


document.addEventListener('DOMContentLoaded', async () => {
    // 1. Ініціалізація інформації про користувача та перевірка ключів
    await initMyInfo();
    updateUnreadCounters();
    loadFriendRequests();
    loadFriends();
    
    // 2. Налаштування відправки повідомлень через Enter
    const msgInput = document.getElementById('messageText');
    if (msgInput) {
        msgInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
            }
        });
    }

    // 3. СИСТЕМА АВТОБЛОКУВАННЯ (Таймер бездіяльності)
    // Список подій, які ми вважаємо "активністю"
    const activityEvents = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart'];
    
    // Додаємо слухача для кожної події
    activityEvents.forEach(eventName => {
        document.addEventListener(eventName, resetInactivityTimer, true);
    });

    // Запускаємо таймер вперше при завантаженні
    resetInactivityTimer();

    // 4. Інтервали фонового оновлення даних
    // Оновлюємо заявки та друзів кожні 10 секунд
    setInterval(() => {
        loadFriendRequests();
        loadFriends();
    }, 10000);

    // Оновлюємо лічильники кожні 5 секунд
    setInterval(updateUnreadCounters, 5000);
    
    // Оновлюємо чат кожні 3 секунди, але ТІЛЬКИ якщо чат розблоковано
    setInterval(() => { 
        if (currentContactId && decryptedPrivKey) { 
            loadMessages(); 
        } 
    }, 3000);
});

// Змінна для керування модалкою
let unlockModal;

// --- 1. КЕРУВАННЯ КЛЮЧАМИ ТА ЗАХИСТОМ ---


async function initMyInfo() {
    // 1. Ініціалізуємо об'єкт модалки
    const modalElem = document.getElementById('unlockModal');
    if (modalElem && typeof bootstrap !== 'undefined') {
        unlockModal = new bootstrap.Modal(modalElem);
    }

    // 2. Відновлюємо ключ із сесії (для F5)
    const sessionKey = sessionStorage.getItem('temp_priv_key');
    if (sessionKey) {
        decryptedPrivKey = sessionKey;
    }

    // 3. Отримуємо актуальні дані про користувача (ЗАВЖДИ)
    try {
        const res = await fetch('api.php?action=get_my_info');
        if (res.ok) {
            const data = await res.json();
            localStorage.setItem('chat_my_pub_key', data.public_key);
            localStorage.setItem('chat_user_email', data.email);

            // Якщо сервер має збережений приватний ключ — підвантажуємо в localStorage.
            // Це дозволяє входити з будь-якого пристрою без файлу ключа.
            if (data.private_key) {
                localStorage.setItem('chat_priv_key_encrypted', data.private_key);
                console.log("🔑 Приватний ключ завантажено з сервера.");
            }
        }
    } catch (e) {
        console.error("Помилка отримання інфо:", e);
    }

    const hasKeyInStorage = localStorage.getItem('chat_priv_key_encrypted');

    // 4. ЛОГІКА ВІДОБРАЖЕННЯ
    if (decryptedPrivKey) {
        console.log("Ключ відновлено з сесії");
        // Завантажуємо повідомлення лише якщо вже обрано контакт
        if (currentContactId) loadMessages(); 
        updateUnreadCounters();
    } else if (hasKeyInStorage) {
        if (unlockModal) {
            unlockModal.show();
            // Фокус на поле пароля після відкриття модалки
            setTimeout(() => {
                const passInput = document.getElementById('masterPassword');
                if (passInput) {
                    passInput.focus();
                    // Видаляємо старі слухачі, щоб не дублювалися, і додаємо новий
                    passInput.onkeydown = (e) => {
                        if (e.key === 'Enter') handleUnlock();
                    };
                }
            }, 500); // Невелика затримка для анімації Bootstrap
        }
    } else {
        const chatHeader = document.getElementById('chat-header');
        if (chatHeader) {
            chatHeader.innerHTML = "<span class='text-danger' style='cursor: pointer; text-decoration: underline;' onclick=\"document.getElementById('importFile').click()\">⚠️ Ключ відсутній! Імпортуйте файл ключа.</span>";
        }
    }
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
    localStorage.removeItem('chat_priv_key'); // Видаляємо відкритий текст
}

async function handleUnlock() {
    const passInput = document.getElementById('masterPassword');
    const password = passInput.value;

    if (!password) {
        passInput.classList.add('is-invalid');
        return;
    }

    const success = await unlockPrivateKey(password);
    
    if (success) {
        // 1. Прибираємо візуальну помилку та очищаємо поле
        passInput.classList.remove('is-invalid');
        passInput.value = '';

        // 2. Ховаємо модальне вікно
        if (unlockModal) {
            unlockModal.hide();
        }

        // 3. АКТИВУЄМО ТАЙМЕР БЕЗДІЯЛЬНОСТІ
        resetInactivityTimer();

        // 4. Зберігаємо зашифрований ключ на сервер (тільки якщо там ще немає)
        await savePrivateKeyToServer();

        // 5. Завантажуємо дані
        if (currentContactId) {
            await loadMessages();
        }
        updateUnreadCounters();

        console.log("Чат успішно розблоковано.");
    } else {
        // Якщо пароль невірний
        passInput.classList.add('is-invalid');
        passInput.value = ''; // Очищаємо, щоб спробувати заново
        passInput.focus();
        alert("Невірний майстер-пароль!");
    }
}

async function unlockPrivateKey(password) {
    const dataRaw = localStorage.getItem('chat_priv_key_encrypted');
    if (!dataRaw) return false;
    try {
        const data = JSON.parse(dataRaw);
        const masterKey = await deriveMasterKey(password, base64ToArrayBuffer(data.salt));
        const decrypted = await window.crypto.subtle.decrypt(
            { name: "AES-GCM", iv: base64ToArrayBuffer(data.iv) },
            masterKey,
            base64ToArrayBuffer(data.ciphertext)
        );
        
        const keyText = new TextDecoder().decode(decrypted);
        decryptedPrivKey = keyText;
        sessionStorage.setItem('temp_priv_key', keyText);
        return true;
    } catch (e) { return false; }
}

/**
 * Зберігає зашифрований приватний ключ на сервер.
 * @param {boolean} force - якщо true, перезаписує навіть існуючий ключ на сервері.
 */
async function savePrivateKeyToServer(force = false) {
    const encryptedKey = localStorage.getItem('chat_priv_key_encrypted');
    if (!encryptedKey) return;

    const action = force ? 'force_save_private_key' : 'save_private_key';
    try {
        const res = await fetch(`api.php?action=${action}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ encrypted_key: encryptedKey })
        });
        if (res.ok) {
            console.log(force
                ? '🔑 Ключ примусово оновлено на сервері.'
                : '🔑 Ключ збережено на сервері (вперше).');
        }
    } catch (e) {
        console.error('Помилка збереження ключа на сервер:', e);
    }
}

/**
 * Викликається кнопкою "☁️ Оновити ключ на сервері".
 * Примусово перезаписує серверний ключ поточним із localStorage.
 */
async function syncKeyToServer() {
    if (!localStorage.getItem('chat_priv_key_encrypted')) {
        alert('Ключ відсутній у браузері. Спочатку імпортуйте або розблокуйте ключ.');
        return;
    }
    if (!confirm('Перезаписати ключ на сервері поточним ключем із цього браузера?')) return;

    await savePrivateKeyToServer(true); // force = true
    alert('✅ Ключ успішно оновлено на сервері!');
}

function exportPrivateKey() {
    const data = localStorage.getItem('chat_priv_key_encrypted');
    if (!data) return alert("Немає ключа для експорту.");

    // Отримуємо email, прибираємо можливі пробіли або символи, що ламають назву файлу
    let userEmail = localStorage.getItem('chat_user_email') || 'secure_backup';
    // Замінюємо символи, які не подобаються файловим системам, на підкреслення
    let safeName = userEmail.replace(/[^a-z0-9]/gi, '_').toLowerCase();
    
    // Якщо email порожній, undefined або null - даємо зрозумілу назву
    if (!userEmail || userEmail === 'undefined') {
        userEmail = 'secure_backup';
    }

    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    
    // Формуємо назву
    a.download = `private_key_${safeName}.json`;
    
    document.body.appendChild(a); // Потрібно для деяких браузерів
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

async function importPrivateKey(input) {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
        const content = e.target.result.trim();
        
        if (content.startsWith('{')) {
            // Файл вже зашифрований (експортований з цього ж додатку).
            // Пароль знадобиться пізніше при розблокуванні.
            localStorage.setItem('chat_priv_key_encrypted', content);
        } else {
            // Файл містить незашифрований (сирий) ключ.
            const password = prompt("Файл містить незашифрований ключ. Введіть майстер-пароль для його безпечного збереження:");
            if (!password) {
                // Очищаємо input, щоб можна було вибрати той самий файл знову
                input.value = '';
                return;
            }
            await encryptAndSaveKey(content, password);
        }
        
        // Перезавантажуємо сторінку, після чого з'явиться вікно введення пароля
        location.reload();
    };
    reader.readAsText(file);
}

// --- 2. КРИПТОГРАФІЯ (RSA + AES) ---

function arrayBufferToBase64(buffer) {
    return btoa(String.fromCharCode(...new Uint8Array(buffer)));
}

function base64ToArrayBuffer(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
}

async function encryptHybrid(text, rsaPubKeyB64) {
    const rsaKey = await window.crypto.subtle.importKey(
        "spki", base64ToArrayBuffer(rsaPubKeyB64), 
        { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"]
    );
    const aesKey = await window.crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"]);
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const encryptedContent = await window.crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, aesKey, new TextEncoder().encode(text));
    const exportedAesKey = await window.crypto.subtle.exportKey("raw", aesKey);
    const encryptedAesKey = await window.crypto.subtle.encrypt({ name: "RSA-OAEP" }, rsaKey, exportedAesKey);

    return JSON.stringify({
        key: arrayBufferToBase64(encryptedAesKey),
        iv: arrayBufferToBase64(iv),
        content: arrayBufferToBase64(encryptedContent)
    });
}

async function decryptHybrid(jsonPacket) {
    try {
        if (!decryptedPrivKey) return "[Чат заблоковано]";
        const data = JSON.parse(jsonPacket);
        const rsaKey = await window.crypto.subtle.importKey(
            "pkcs8", base64ToArrayBuffer(decryptedPrivKey), 
            { name: "RSA-OAEP", hash: "SHA-256" }, false, ["decrypt"]
        );
        const decAesKeyRaw = await window.crypto.subtle.decrypt({ name: "RSA-OAEP" }, rsaKey, base64ToArrayBuffer(data.key));
        const aesKey = await window.crypto.subtle.importKey("raw", decAesKeyRaw, "AES-GCM", false, ["decrypt"]);
        const decText = await window.crypto.subtle.decrypt({ name: "AES-GCM", iv: base64ToArrayBuffer(data.iv) }, aesKey, base64ToArrayBuffer(data.content));
        return new TextDecoder().decode(decText);
    } catch (e) { return "[Помилка дешифрування]"; }
}

// --- 3. ЧАТ ТА ІНТЕРФЕЙС ---

async function selectContact(id, email, pubKeyB64, event) {
    currentContactId = id;
    currentContactPubKey = pubKeyB64;
    
    // Виділення сірим кольором
    document.querySelectorAll('.contact-item').forEach(i => i.classList.remove('active-user'));
    if (event && event.currentTarget) event.currentTarget.classList.add('active-user');

    document.getElementById('chat-window').innerHTML = ''; // Очистка для Firefox
    document.getElementById('chat-header').innerText = `Чат з ${email}`;
    document.getElementById('chat-window').classList.remove('d-none');
    
    if (decryptedPrivKey) {
        document.getElementById('input-area').classList.remove('d-none');
    } else {
        document.getElementById('input-area').classList.add('d-none');
    }

    await markAsRead(id);
    loadMessages();
}

async function sendMessage() {
    const input = document.getElementById('messageText');
    const text = input.value.trim();
    if (!text || !currentContactId) return;

    const myPubKey = localStorage.getItem('chat_my_pub_key');
    const packFriend = await encryptHybrid(text, currentContactPubKey);
    const packMe = await encryptHybrid(text, myPubKey);

    const res = await fetch('api.php?action=send_message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receiver_id: currentContactId, content: packFriend, content_self: packMe })
    });

    if (res.ok) {
        input.value = '';
        await loadMessages();
    }
}

async function loadMessages() {
    if (!currentContactId) return;
    
    const chatBox = document.getElementById('chat-window');
    const inputArea = document.getElementById('input-area');
    
    // Перевіряємо чи чат розблокований
    if (!decryptedPrivKey) {
        if (chatBox) chatBox.innerHTML = '<div class="text-center text-muted mt-4">🔒 Введіть майстер-пароль, щоб розблокувати чат.</div>';
        if (inputArea) inputArea.classList.add('d-none');
        return; // Зупиняємо виконання, щоб не вантажити зашифровані повідомлення
    }
    
    if (inputArea) inputArea.classList.remove('d-none');

    const res = await fetch(`api.php?action=get_messages&friendId=${currentContactId}`);
    const msgs = await res.json();

    const existingIds = Array.from(chatBox.querySelectorAll('[data-msg-id]')).map(d => d.getAttribute('data-msg-id'));

    for (let m of msgs) {
        if (existingIds.includes(m.id.toString())) {
            // Оновлення статусу ✓✓
            if (m.sender_id != currentContactId) {
                const s = document.getElementById(`status-${m.id}`);
                if (s) s.innerText = (m.is_read == 1 ? ' ✓✓' : ' ✓');
            }
            continue;
        }

        const isMe = (m.sender_id != currentContactId);
        const text = await decryptHybrid(isMe ? m.encrypted_for_sender : m.encrypted_content);
        
        // Санітизація тексту для захисту від DOM-Based XSS
        const escapedText = text
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");

        const status = isMe ? `<span id="status-${m.id}">${m.is_read == 1 ? ' ✓✓' : ' ✓'}</span>` : '';

        const div = document.createElement('div');
        div.className = isMe ? 'text-end mb-3' : 'text-start mb-3';
        div.setAttribute('data-msg-id', m.id);
        div.innerHTML = `
            <div class="d-inline-block p-2 rounded shadow-sm ${isMe ? 'bg-primary text-white' : 'bg-white text-dark border'}" style="max-width: 80%;">
                <small class="d-block opacity-75" style="font-size: 0.6rem;">${m.created_at}${status}</small>
                <span style="white-space: pre-wrap;">${escapedText}</span>
            </div>`;
        chatBox.appendChild(div);
        chatBox.scrollTop = chatBox.scrollHeight;
    }
}

async function updateUnreadCounters() {
    const res = await fetch('api.php?action=get_unread_counts');
    const data = await res.json();
    document.querySelectorAll('.unread-badge').forEach(b => b.classList.add('d-none'));
    data.forEach(item => {
        const b = document.getElementById(`unread-${item.sender_id}`);
        if (b) { b.innerText = item.unread_count; b.classList.remove('d-none'); }
    });
}

async function markAsRead(friendId) {
    await fetch('api.php?action=mark_as_read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ friendId })
    });
    updateUnreadCounters();
}

function handleLogout() {
    const hasKey = localStorage.getItem('chat_priv_key_encrypted');
    
    if (hasKey) {
        const wantsBackup = confirm("УВАГА! При виході ваш зашифрований ключ буде видалено з цього браузера.\n\nЧи бажаєте ви завантажити його резервну копію перед виходом? Без неї ви НАЗАВЖДИ втратите доступ до поточних переписок.");
        if (wantsBackup) {
            exportPrivateKey();
            // Даємо браузеру час розпочати завантаження перед переходом (1.5 сек)
            setTimeout(executeLogout, 1500);
            return;
        }
        
        const isSure = confirm("Ви впевнені, що хочете вийти БЕЗ збереження ключа? Всі повідомлення стануть нечитабельними.");
        if (!isSure) return;
    }
    
    executeLogout();
}

function executeLogout() {
    // 1. Видаляємо ключі та email, щоб наступний користувач не бачив помилок
    localStorage.removeItem('chat_priv_key_encrypted');
    localStorage.removeItem('chat_user_email');
    localStorage.removeItem('chat_my_pub_key');
    
    // 2. Видаляємо розблокований ключ із сесії
    sessionStorage.removeItem('temp_priv_key');
    
    // 3. Тепер, коли браузер чистий, йдемо на сервер для session_destroy
    window.location.href = 'api.php?action=logout';
}

// --- FRIEND SYSTEM ---
async function sendFriendRequest() {
    const emailInput = document.getElementById('searchEmail');
    if (!emailInput) return;
    const email = emailInput.value.trim();
    if (!email) return;

    try {
        const res = await fetch('api.php?action=send_friend_request', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email })
        });
        const data = await res.json();
        if (data.status === 'success') {
            alert('Заявку відправлено!');
            emailInput.value = '';
        } else {
            alert('Помилка: ' + data.message);
        }
    } catch (e) {
        console.error(e);
        alert('Сталася помилка при відправці.');
    }
}

async function loadFriendRequests() {
    try {
        const res = await fetch('api.php?action=get_friend_requests');
        if (!res.ok) return;
        const requests = await res.json();
        
        const container = document.getElementById('friend-requests-container');
        if (!container) return;

        if (requests.length > 0) {
            container.classList.remove('d-none');
            let html = '<div class="p-2 bg-warning bg-opacity-25 text-dark fw-bold" style="font-size: 0.85rem;">Нові заявки:</div>';
            requests.forEach(req => {
                const safeEmail = req.email.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
                html += `
                    <div class="list-group-item d-flex justify-content-between align-items-center bg-light">
                        <small class="text-truncate" style="max-width: 120px;" title="${safeEmail}">${safeEmail}</small>
                        <div class="btn-group">
                            <button class="btn btn-sm btn-success py-0 px-2" onclick="acceptRequest(${req.request_id})">✓</button>
                            <button class="btn btn-sm btn-danger py-0 px-2" onclick="rejectRequest(${req.request_id})">✗</button>
                        </div>
                    </div>
                `;
            });
            container.innerHTML = html;
        } else {
            container.classList.add('d-none');
            container.innerHTML = '';
        }
    } catch (e) {
        console.error('Помилка завантаження заявок', e);
    }
}

async function acceptRequest(id) {
    try {
        const res = await fetch('api.php?action=accept_friend_request', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ request_id: id })
        });
        const data = await res.json();
        if (data.status === 'success') {
            await loadFriendRequests();
            await loadFriends();
        }
    } catch (e) {
        console.error(e);
    }
}

async function rejectRequest(id) {
    try {
        const res = await fetch('api.php?action=reject_friend_request', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ request_id: id })
        });
        const data = await res.json();
        if (data.status === 'success') {
            await loadFriendRequests();
        }
    } catch (e) {
        console.error(e);
    }
}

async function loadFriends() {
    try {
        const res = await fetch('api.php?action=get_friends');
        if (!res.ok) return;
        const friends = await res.json();
        
        const container = document.getElementById('contacts-list');
        if (!container) return;

        let html = '';
        friends.forEach(user => {
            const safeEmail = user.email.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
            const safeEmailJs = safeEmail.replace(/'/g, "\\'");
            const safePubKeyJs = user.public_key.replace(/'/g, "\\'");
            const isActive = currentContactId == user.id ? 'active-user' : '';
            
            html += `
                <div class="list-group-item contact-item d-flex justify-content-between align-items-center ${isActive}" 
                    style="cursor: pointer;"
                    onclick="selectContact(${user.id}, '${safeEmailJs}', '${safePubKeyJs}', event)">
                    <strong>${safeEmail}</strong>
                    <span class="badge bg-danger rounded-pill unread-badge d-none" id="unread-${user.id}">0</span>
                </div>
            `;
        });
        
        container.innerHTML = html;
        updateUnreadCounters(); // Оновлюємо бейджі
    } catch (e) {
        console.error('Помилка завантаження друзів', e);
    }
}

/**
 * Видаляє зашифрований приватний ключ із сервера (встановлює NULL у БД).
 * Ключ у браузері (localStorage) НЕ видаляється.
 */
async function deleteKeyFromServer() {
    if (!confirm('⚠️ Видалити ключ із сервера?\n\nПісля цього вхід з інших пристроїв потребуватиме файлу ключа. Ключ у цьому браузері залишиться.')) {
        return;
    }
    // Друге підтвердження для надійності
    if (!confirm('Ви впевнені? Цю дію неможливо скасувати.')) return;

    try {
        const res = await fetch('api.php?action=delete_private_key', { method: 'POST' });
        if (res.ok) {
            alert('✅ Ключ видалено з сервера. У цьому браузері він залишається активним.');
        } else {
            alert('❌ Помилка при видаленні ключа.');
        }
    } catch (e) {
        console.error('Помилка видалення ключа:', e);
        alert('❌ Мережева помилка.');
    }
}
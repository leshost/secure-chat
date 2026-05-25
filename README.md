# Secure Chat v1.2.0

Веб-застосунок для приватного спілкування з наскрізним шифруванням (End-to-End Encryption).  
Усі повідомлення шифруються у браузері — сервер зберігає лише зашифровані дані і ніколи не має доступу до відкритого тексту.

![Secure Chat Demo](secure-chat-demo.png)

---


## Версія

**v1.2.0** (2026-05-25)

### Журнал змін

| Версія | Дата | Зміни |
|--------|------|-------|
| 1.2.0 | 2026-05-25 | Збереження приватного ключа на сервері; автоматичне підвантаження на будь-якому пристрої після входу |
| 1.1.0 | 2026-05-24 | Система друзів; виправлення XSS; захист ключів у localStorage |
| 1.0.0 | — | Перший реліз: E2E-чат, реєстрація/вхід, RSA+AES шифрування |

---

## Технічний стек

| Компонент | Технологія |
|-----------|-----------|
| Бекенд | PHP 8+ / PDO / MySQL |
| Шифрування | Web Crypto API (браузер) |
| Алгоритми | RSA-OAEP 2048 + AES-GCM 256 + PBKDF2 |
| Фронтенд | Bootstrap 5.3 / Vanilla JS |
| Сесії | PHP Sessions |

---

## Можливості

### 🔐 Безпека та шифрування
- **End-to-End шифрування** — повідомлення шифруються у браузері до відправки
- **Гібридна схема** — RSA-OAEP (2048 біт) для обміну ключами + AES-GCM (256 біт) для шифрування тексту
- **Захист приватного ключа** — зашифровується майстер-паролем (PBKDF2 + AES-GCM) перед збереженням
- **Ключ ніколи не передається на сервер у відкритому вигляді**

### 👤 Акаунт і авторизація
- Реєстрація з автоматичною генерацією RSA-пари ключів
- Вхід через email + пароль (Argon2ID хешування)
- Захищений вихід з підтвердженням збереження ключа

### 🔑 Керування ключами
- **Розблокування** через майстер-пароль (ключ живе тільки в оперативній пам'яті)
- **Автоблокування** через 5 хвилин бездіяльності
- **💾 Резервна копія** — завантаження зашифрованого ключа у JSON-файл
- **📂 Відновлення** — імпорт ключа з файлу (зашифрованого або сирого)
- **☁️ Синхронізація з сервером** — зашифрований ключ зберігається в БД
- **🗑️ Видалення з сервера** — видалення ключа з БД (з подвійним підтвердженням)
- **Автоматичне підвантаження** — при вході ключ підтягується з сервера (якщо збережено)

### 👥 Система друзів
- Додавання контактів за email-адресою
- Вхідні запити на дружбу з підтвердженням / відхиленням
- Список прийнятих друзів

### 💬 Чат
- Особисте листування (1-на-1)
- Лічильники непрочитаних повідомлень (оновлення кожні 5 сек)
- Статуси прочитання ✓ / ✓✓
- Автоматичне оновлення чату кожні 3 секунди
- Відправка повідомлень через Enter

---

## Структура файлів

```
public_html/
├── index.php          — сторінка входу
├── register.php       — реєстрація + генерація RSA-ключів
├── chat.php           — головний інтерфейс чату
├── api.php            — REST API (всі дії через ?action=...)
├── config/
│   └── db.php         — PDO-підключення до БД (читає .env)
├── js/
│   ├── auth.js        — логіка входу/реєстрації
│   └── chat_logic.js  — крипто-логіка, UI, polling
└── .env               — конфігурація БД (не в git)
```

---

## База даних

### Таблиця `users`
| Поле | Тип | Опис |
|------|-----|------|
| id | INT | Первинний ключ |
| email | VARCHAR(255) | Унікальний email |
| password | VARCHAR(255) | Argon2ID хеш пароля |
| public_key | TEXT | RSA публічний ключ (Base64) |
| private_key | LONGTEXT | AES-GCM зашифрований приватний ключ (JSON) |

### Таблиця `messages`
| Поле | Тип | Опис |
|------|-----|------|
| id | INT | Первинний ключ |
| sender_id | INT | ID відправника |
| receiver_id | INT | ID отримувача |
| encrypted_content | LONGTEXT | Зашифровано для отримувача |
| encrypted_for_sender | LONGTEXT | Зашифровано для відправника |
| is_read | TINYINT | Статус прочитання |
| created_at | TIMESTAMP | Дата створення |

### Таблиця `friends`
| Поле | Тип | Опис |
|------|-----|------|
| id | INT | Первинний ключ |
| user_id | INT | Ініціатор запиту |
| friend_id | INT | Отримувач запиту |
| status | ENUM | `pending` або `accepted` |

---

## API Endpoints

Всі запити до `api.php?action=<назва>`.

| Action | Метод | Авторизація | Опис |
|--------|-------|-------------|------|
| `register` | POST | — | Реєстрація нового користувача |
| `login` | POST | — | Вхід, встановлення сесії |
| `logout` | GET | ✓ | Знищення сесії |
| `get_my_info` | GET | ✓ | Email, публічний та приватний (зашифрований) ключ |
| `send_message` | POST | ✓ | Відправити зашифроване повідомлення |
| `get_messages` | GET | ✓ | Список повідомлень з контактом |
| `get_unread_counts` | GET | ✓ | Кількість непрочитаних по кожному відправнику |
| `mark_as_read` | POST | ✓ | Позначити повідомлення як прочитані |
| `send_friend_request` | POST | ✓ | Надіслати запит на дружбу |
| `get_friend_requests` | GET | ✓ | Список вхідних запитів |
| `accept_friend_request` | POST | ✓ | Прийняти запит |
| `reject_friend_request` | POST | ✓ | Відхилити запит |
| `get_friends` | GET | ✓ | Список друзів з публічними ключами |
| `save_private_key` | POST | ✓ | Зберегти ключ на сервер (тільки якщо порожньо) |
| `force_save_private_key` | POST | ✓ | Перезаписати ключ на сервері |
| `delete_private_key` | POST | ✓ | Видалити ключ із сервера (NULL) |

---

## Встановлення

### Вимоги
- PHP 8.0+
- MySQL 5.7+ або MariaDB 10.4+
- HTTPS (обов'язково — Web Crypto API не працює без SSL)

### Кроки
1. Скопіювати файли на сервер
2. Створити `.env` файл:
   ```ini
   DB_HOST=localhost
   DB_NAME=chat_db
   DB_USER=chat_user
   DB_PASS=your_password
   ```
3. Створити таблиці:
   ```sql
   CREATE TABLE users (
       id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
       email VARCHAR(255) NOT NULL UNIQUE,
       password VARCHAR(255) NOT NULL,
       public_key TEXT NOT NULL,
       private_key LONGTEXT NULL DEFAULT NULL,
       created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
   );

   CREATE TABLE messages (
       id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
       sender_id INT UNSIGNED NOT NULL,
       receiver_id INT UNSIGNED NOT NULL,
       encrypted_content LONGTEXT NOT NULL,
       encrypted_for_sender LONGTEXT NOT NULL,
       is_read TINYINT(1) NOT NULL DEFAULT 0,
       created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
       KEY idx_conversation (sender_id, receiver_id)
   );

   CREATE TABLE friends (
       id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
       user_id INT UNSIGNED NOT NULL,
       friend_id INT UNSIGNED NOT NULL,
       status ENUM('pending','accepted') NOT NULL DEFAULT 'pending',
       created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
       UNIQUE KEY unique_pair (user_id, friend_id)
   );
   ```
4. Відкрити у браузері → зареєструватися → увійти

---

## Ліцензія

MIT

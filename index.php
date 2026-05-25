<?php 
    session_start(); 
    
    if(isset($_SESSION['user_id'])) {
        header("Location: chat.php"); 
    }
?>
<!DOCTYPE html>
<html lang="uk">
<head>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
    <title>Вхід - Secure Chat</title>
</head>
<body class="bg-dark">
    <div class="container vh-100 d-flex justify-content-center align-items-center">
        <div class="card p-4 shadow" style="width: 400px;">
            <h2 class="text-center mb-4">Вхід</h2>
            <input type="email" id="loginEmail" class="form-control mb-2" placeholder="Email">
            <input type="password" id="loginPass" class="form-control mb-3" placeholder="Пароль">
            <button onclick="handleLogin()" class="btn btn-success w-100">Увійти</button>
            <p class="mt-3 text-center small">Немає аккаунту? <a href="register.php">Зареєструватися</a></p>
        </div>
    </div>
    <script src="js/auth.js"></script>
</body>
</html>
<?php
// Abre una conexión PDO a la base MIRAVIA con errores explícitos y consultas nativas.
declare(strict_types=1);

function conectarBaseDatos(): PDO
{
    $host = '127.0.0.1';
    $baseDatos = 'miraviadb';
    $usuario = 'root';
    $contrasena = '';

    $dsn = "mysql:host={$host};dbname={$baseDatos};charset=utf8mb4";
    $pdo = new PDO($dsn, $usuario, $contrasena, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);

    asegurarColumnaPrioridadManual($pdo);
    return $pdo;
}

function asegurarColumnaPrioridadManual(PDO $pdo): void
{
    static $yaEjecutado = false;
    if ($yaEjecutado) {
        return;
    }
    $yaEjecutado = true;

    $columna = $pdo->query("SHOW COLUMNS FROM establecimientos LIKE 'prioridad_manual'");
    if ($columna->fetch() === false) {
        $pdo->exec(
            'ALTER TABLE establecimientos
             ADD COLUMN prioridad_manual TINYINT(1) NOT NULL DEFAULT 0'
        );
    }
}

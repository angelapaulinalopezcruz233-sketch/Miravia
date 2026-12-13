<?php
declare(strict_types=1);

function obtenerPropietarioSesion(): ?int
{
    if (session_status() !== PHP_SESSION_ACTIVE) {
        session_start();
    }

    $usuarioId = (int) ($_SESSION['usuario_id'] ?? 0);
    $rolId = (int) ($_SESSION['rol_id'] ?? 0);
    return $usuarioId > 0 && $rolId === 2 ? $usuarioId : null;
}

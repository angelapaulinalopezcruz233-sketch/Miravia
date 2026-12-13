<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/sesion_propietario.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$propietarioId = obtenerPropietarioSesion();
if ($propietarioId === null) {
    http_response_code(401);
    echo json_encode(['ok' => false, 'error' => 'Inicia sesión para consultar el panel.'], JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $pdo = conectarBaseDatos();

    $consultaUsuario = $pdo->prepare(
        'SELECT id, nombre, correo
         FROM usuarios
         WHERE id = :id
         LIMIT 1'
    );
    $consultaUsuario->execute(['id' => $propietarioId]);
    $usuario = $consultaUsuario->fetch();
    if (!$usuario) {
        http_response_code(401);
        echo json_encode(['ok' => false, 'error' => 'La sesión ya no es válida.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $consultaEstablecimientos = $pdo->prepare(
        'SELECT COUNT(*)
         FROM establecimientos
         WHERE propietario_id = :propietario_id'
    );
    $consultaEstablecimientos->execute(['propietario_id' => $propietarioId]);
    $totalEstablecimientos = (int) $consultaEstablecimientos->fetchColumn();

    $consultaResumen = $pdo->prepare(
        'SELECT *
         FROM vw_comisiones_propietario
         WHERE propietario_id = :propietario_id'
    );
    $consultaResumen->execute(['propietario_id' => $propietarioId]);
    $resumen = $consultaResumen->fetchAll();

    $consultaEstado = $pdo->prepare(
        'SELECT *
         FROM vw_estado_cuenta_propietario
         WHERE propietario_id = :propietario_id
         LIMIT 1'
    );
    $consultaEstado->execute(['propietario_id' => $propietarioId]);
    $estadoCuenta = $consultaEstado->fetch();
    if (!$estadoCuenta) {
        $estadoCuenta = [
            'propietario_id' => $propietarioId,
            'saldo_pendiente' => 0,
        ];
    }

    $consultaReservasMes = $pdo->prepare(
        'SELECT COUNT(*)
         FROM reservaciones r
         INNER JOIN establecimientos e ON e.id = r.establecimiento_id
         WHERE e.propietario_id = :propietario_id
           AND r.fecha_inicio >= DATE_FORMAT(CURRENT_DATE, "%Y-%m-01")
           AND r.fecha_inicio < DATE_ADD(DATE_FORMAT(CURRENT_DATE, "%Y-%m-01"), INTERVAL 1 MONTH)'
    );
    $consultaReservasMes->execute(['propietario_id' => $propietarioId]);
    $reservasMes = (int) $consultaReservasMes->fetchColumn();

    $consultaComisiones = $pdo->prepare(
        'SELECT
            c.reservacion_id,
            c.monto_base,
            c.monto_comision,
            c.estado,
            c.creado_en,
            e.nombre AS establecimiento,
            u.nombre AS cliente
         FROM comisiones c
         INNER JOIN establecimientos e ON e.id = c.establecimiento_id
         INNER JOIN reservaciones r ON r.id = c.reservacion_id
         INNER JOIN usuarios u ON u.id = r.usuario_id
         WHERE c.propietario_id = :propietario_id
         ORDER BY c.creado_en DESC
         LIMIT 5'
    );
    $consultaComisiones->execute(['propietario_id' => $propietarioId]);
    $comisiones = $consultaComisiones->fetchAll();

    $consultaPorMes = $pdo->prepare(
        'SELECT
            DATE_FORMAT(creado_en, "%Y-%m") AS periodo,
            DATE_FORMAT(creado_en, "%b") AS mes,
            SUM(monto_comision) AS total_comision
         FROM comisiones
         WHERE propietario_id = :propietario_id
         GROUP BY periodo, mes
         ORDER BY periodo ASC
         LIMIT 12'
    );
    $consultaPorMes->execute(['propietario_id' => $propietarioId]);
    $porMes = $consultaPorMes->fetchAll();

    echo json_encode([
        'ok' => true,
        'usuario' => $usuario,
        'total_establecimientos' => $totalEstablecimientos,
        'reservas_mes' => $reservasMes,
        'resumen' => $resumen,
        'estado_cuenta' => $estadoCuenta,
        'comisiones' => $comisiones,
        'por_mes' => $porMes,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
} catch (Throwable $error) {
    error_log('Error en dashboard.php: ' . $error->getMessage());
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'error' => 'No se pudo cargar la información del panel.',
    ], JSON_UNESCAPED_UNICODE);
}

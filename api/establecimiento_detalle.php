<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/sesion_propietario.php';
header('Content-Type: application/json; charset=utf-8');

$propietarioId = obtenerPropietarioSesion();
if ($propietarioId === null) {
    http_response_code(401);
    echo json_encode(['ok' => false, 'error' => 'Inicia sesión para consultar tus establecimientos.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$id = filter_input(INPUT_GET, 'id', FILTER_VALIDATE_INT);
if (!$id || $id < 1) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'El establecimiento seleccionado no es válido.'], JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $pdo = conectarBaseDatos();
    $consulta = $pdo->prepare(
        'SELECT e.id, e.nombre, e.tipo, e.descripcion, e.direccion, e.lat, e.lng, e.telefono, e.correo,
                e.sitio_web, e.precio_desde, e.imagen_principal AS imagen, e.activo,
                e.comision_porcentaje AS comision, e.calificacion_promedio AS calificacion,
                es.nombre AS estado, m.nombre AS municipio,
                (SELECT COUNT(*) FROM reservaciones r WHERE r.establecimiento_id = e.id) AS reservaciones
         FROM establecimientos e
         LEFT JOIN estados es ON es.id = e.estado_id
         LEFT JOIN municipios m ON m.id = e.municipio_id
         WHERE e.id = :id AND e.propietario_id = :propietario_id
         LIMIT 1'
    );
    $consulta->execute(['id' => $id, 'propietario_id' => $propietarioId]);
    $establecimiento = $consulta->fetch();

    if (!$establecimiento) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'No encontramos este establecimiento.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $consultaImagenes = $pdo->prepare(
        'SELECT ruta
         FROM establecimiento_imagenes
         WHERE establecimiento_id = :id AND ruta <> :imagen_principal
         ORDER BY orden, id'
    );
    $consultaImagenes->execute([
        'id' => $id,
        'imagen_principal' => $establecimiento['imagen'] ?? '',
    ]);
    $establecimiento['imagenes'] = array_column($consultaImagenes->fetchAll(), 'ruta');
    if ($establecimiento['imagenes'] === [] && !empty($establecimiento['imagen'])) {
        $establecimiento['imagenes'][] = $establecimiento['imagen'];
    }
    $establecimiento['activo'] = (bool) $establecimiento['activo'];

    echo json_encode(
        ['ok' => true, 'establecimiento' => $establecimiento],
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
    );
} catch (Throwable $error) {
    error_log('Error en establecimiento_detalle.php: ' . $error->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'No se pudo cargar el establecimiento.'], JSON_UNESCAPED_UNICODE);
}

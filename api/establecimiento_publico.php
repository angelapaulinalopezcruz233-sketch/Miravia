<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';

header('Content-Type: application/json; charset=utf-8');

$id = filter_input(INPUT_GET, 'id', FILTER_VALIDATE_INT);
if (!$id || $id < 1) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'El establecimiento seleccionado no es válido.'], JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $pdo = conectarBaseDatos();
    $consulta = $pdo->prepare(
        'SELECT e.id, e.nombre, e.tipo, e.descripcion, e.direccion, e.telefono, e.correo,
                e.sitio_web, e.precio_desde, e.imagen_principal AS imagen,
                COALESCE(AVG(r.calificacion), 0) AS calificacion_promedio,
                COUNT(r.id) AS cantidad_resenas,
                es.nombre AS estado, m.nombre AS municipio
         FROM establecimientos e
         LEFT JOIN estados es ON es.id = e.estado_id
         LEFT JOIN municipios m ON m.id = e.municipio_id
         LEFT JOIN resenas r ON r.establecimiento_id = e.id
         WHERE e.id = :id AND e.activo = 1
         GROUP BY e.id, e.nombre, e.tipo, e.descripcion, e.direccion, e.telefono,
                  e.correo, e.sitio_web, e.precio_desde, e.imagen_principal,
                  es.nombre, m.nombre
         LIMIT 1'
    );
    $consulta->execute(['id' => $id]);
    $establecimiento = $consulta->fetch();

    if (!$establecimiento) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'No encontramos este establecimiento.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $consultaImagenes = $pdo->prepare(
        'SELECT ruta
         FROM establecimiento_imagenes
         WHERE establecimiento_id = :id
         ORDER BY orden, id'
    );
    $consultaImagenes->execute(['id' => $id]);
    $establecimiento['imagenes'] = array_column($consultaImagenes->fetchAll(), 'ruta');

    echo json_encode(
        ['ok' => true, 'establecimiento' => $establecimiento],
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
    );
} catch (Throwable $error) {
    error_log('Error en establecimiento_publico.php: ' . $error->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'No se pudo cargar el establecimiento.'], JSON_UNESCAPED_UNICODE);
}

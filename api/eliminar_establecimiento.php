<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/sesion_propietario.php';
header('Content-Type: application/json; charset=utf-8');

function responderEliminarEstablecimiento(int $codigo, array $respuesta): never
{
    http_response_code($codigo);
    echo json_encode($respuesta, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function tablaExiste(PDO $pdo, string $tabla): bool
{
    $consulta = $pdo->prepare(
        'SELECT 1
         FROM information_schema.TABLES
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :tabla
         LIMIT 1'
    );
    $consulta->execute(['tabla' => $tabla]);
    return (bool) $consulta->fetchColumn();
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responderEliminarEstablecimiento(405, ['ok' => false, 'error' => 'Método no permitido.']);
}

$propietarioId = obtenerPropietarioSesion();
if ($propietarioId === null) {
    responderEliminarEstablecimiento(401, ['ok' => false, 'error' => 'Inicia sesión para eliminar tus establecimientos.']);
}

$id = filter_var($_POST['id'] ?? null, FILTER_VALIDATE_INT);
if (!$id || $id < 1) {
    responderEliminarEstablecimiento(400, ['ok' => false, 'error' => 'El establecimiento seleccionado no es válido.']);
}

$pdo = null;
try {
    $pdo = conectarBaseDatos();
    $pdo->beginTransaction();

    $buscar = $pdo->prepare(
        'SELECT id, imagen_principal
         FROM establecimientos
         WHERE id = :id AND propietario_id = :propietario_id
         LIMIT 1
         FOR UPDATE'
    );
    $buscar->execute(['id' => $id, 'propietario_id' => $propietarioId]);
    $establecimiento = $buscar->fetch(PDO::FETCH_ASSOC);
    if (!$establecimiento) {
        $pdo->rollBack();
        responderEliminarEstablecimiento(404, ['ok' => false, 'error' => 'No encontramos este establecimiento.']);
    }

    $rutasImagenes = [];
    if (!empty($establecimiento['imagen_principal'])) {
        $rutasImagenes[] = $establecimiento['imagen_principal'];
    }
    $consultaImagenes = $pdo->prepare(
        'SELECT ruta FROM establecimiento_imagenes WHERE establecimiento_id = :id'
    );
    $consultaImagenes->execute(['id' => $id]);
    $rutasImagenes = array_values(array_unique(array_merge(
        $rutasImagenes,
        $consultaImagenes->fetchAll(PDO::FETCH_COLUMN)
    )));

    if (tablaExiste($pdo, 'comisiones')) {
        $eliminarComisiones = $pdo->prepare(
            'DELETE FROM comisiones WHERE establecimiento_id = :id'
        );
        $eliminarComisiones->execute(['id' => $id]);
    }

    $eliminarReservaciones = $pdo->prepare(
        'DELETE FROM reservaciones WHERE establecimiento_id = :id'
    );
    $eliminarReservaciones->execute(['id' => $id]);

    if (tablaExiste($pdo, 'viaje_detalles')) {
        $eliminarItinerarios = $pdo->prepare(
            'DELETE FROM viaje_detalles WHERE establecimiento_id = :id'
        );
        $eliminarItinerarios->execute(['id' => $id]);
    }

    $eliminar = $pdo->prepare(
        'DELETE FROM establecimientos WHERE id = :id AND propietario_id = :propietario_id'
    );
    $eliminar->execute(['id' => $id, 'propietario_id' => $propietarioId]);
    if ($eliminar->rowCount() !== 1) {
        throw new RuntimeException('No se pudo eliminar el establecimiento seleccionado.');
    }

    $pdo->commit();

    $imagenesPendientes = [];
    foreach ($rutasImagenes as $ruta) {
        $archivo = __DIR__ . '/../uploads/' . basename((string) $ruta);
        if (is_file($archivo) && !@unlink($archivo)) {
            $imagenesPendientes[] = basename($archivo);
        }
    }

    $respuesta = [
        'ok' => true,
        'mensaje' => 'El establecimiento y sus datos relacionados fueron eliminados permanentemente.',
    ];
    if ($imagenesPendientes !== []) {
        error_log('No se pudieron eliminar imágenes de establecimiento ' . $id . ': ' . implode(', ', $imagenesPendientes));
        $respuesta['advertencia'] = 'El establecimiento se eliminó, pero algunas imágenes no se pudieron quitar del servidor.';
    }
    responderEliminarEstablecimiento(200, $respuesta);
} catch (Throwable $error) {
    if ($pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Error en eliminar_establecimiento.php: ' . $error->getMessage());
    responderEliminarEstablecimiento(500, ['ok' => false, 'error' => 'No se pudo eliminar el establecimiento.']);
}

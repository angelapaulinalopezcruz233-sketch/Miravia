<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/subidas_imagenes.php';
header('Content-Type: application/json; charset=utf-8');

function responderActualizarEstablecimiento(int $codigo, array $respuesta): never
{
    http_response_code($codigo);
    echo json_encode($respuesta, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responderActualizarEstablecimiento(405, ['ok' => false, 'error' => 'Método no permitido.']);
}

$id = filter_var($_POST['id'] ?? null, FILTER_VALIDATE_INT);
$cambios = [];

if (array_key_exists('nombre', $_POST)) {
    $nombre = trim((string) $_POST['nombre']);
    if ($nombre === '') {
        responderActualizarEstablecimiento(400, ['ok' => false, 'error' => 'El nombre es obligatorio.']);
    }
    $cambios['nombre'] = $nombre;
}

if (array_key_exists('tipo', $_POST)) {
    $tipo = trim((string) $_POST['tipo']);
    if (!in_array($tipo, ['hotel', 'restaurante', 'atraccion'], true)) {
        responderActualizarEstablecimiento(400, ['ok' => false, 'error' => 'El tipo de establecimiento no es válido.']);
    }
    $cambios['tipo'] = $tipo;
}

foreach (['descripcion', 'telefono', 'correo', 'sitio_web'] as $campo) {
    if (!array_key_exists($campo, $_POST)) {
        continue;
    }
    $valor = trim((string) $_POST[$campo]);
    $cambios[$campo] = $valor !== '' ? $valor : null;
}

if (array_key_exists('direccion', $_POST)) {
    $direccion = trim((string) $_POST['direccion']);
    if ($direccion === '') {
        responderActualizarEstablecimiento(400, ['ok' => false, 'error' => 'La dirección es obligatoria.']);
    }
    $cambios['direccion'] = $direccion;
}

if (isset($cambios['correo']) && $cambios['correo'] !== null && filter_var($cambios['correo'], FILTER_VALIDATE_EMAIL) === false) {
    responderActualizarEstablecimiento(400, ['ok' => false, 'error' => 'Escribe un correo electrónico válido.']);
}
if (isset($cambios['sitio_web']) && $cambios['sitio_web'] !== null && filter_var($cambios['sitio_web'], FILTER_VALIDATE_URL) === false) {
    responderActualizarEstablecimiento(400, ['ok' => false, 'error' => 'Escribe una dirección web completa, por ejemplo https://ejemplo.com.']);
}

if (array_key_exists('precio_desde', $_POST)) {
    $precioTexto = trim((string) $_POST['precio_desde']);
    $precioDesde = $precioTexto === '' ? null : filter_var($precioTexto, FILTER_VALIDATE_FLOAT);
    if ($precioDesde === false || ($precioDesde !== null && $precioDesde < 0)) {
        responderActualizarEstablecimiento(400, ['ok' => false, 'error' => 'El precio debe ser un número igual o mayor que cero.']);
    }
    $cambios['precio_desde'] = $precioDesde;
}

if (array_key_exists('activo', $_POST) || array_key_exists('visible', $_POST)) {
    $valorActivo = $_POST['activo'] ?? $_POST['visible'];
    $cambios['activo'] = in_array((string) $valorActivo, ['1', 'true'], true) ? 1 : 0;
}

if (array_key_exists('lat', $_POST) || array_key_exists('lng', $_POST)) {
    $latTexto = trim((string) ($_POST['lat'] ?? ''));
    $lngTexto = trim((string) ($_POST['lng'] ?? ''));
    $lat = $latTexto === '' ? null : filter_var($latTexto, FILTER_VALIDATE_FLOAT);
    $lng = $lngTexto === '' ? null : filter_var($lngTexto, FILTER_VALIDATE_FLOAT);
    if (($lat === false || $lng === false) || ($lat !== null && ($lat < -90 || $lat > 90)) || ($lng !== null && ($lng < -180 || $lng > 180))) {
        responderActualizarEstablecimiento(400, ['ok' => false, 'error' => 'Las coordenadas no son válidas.']);
    }
    $cambios['lat'] = $lat;
    $cambios['lng'] = $lng;
}

if (!$id || $id < 1) {
    responderActualizarEstablecimiento(400, ['ok' => false, 'error' => 'El establecimiento seleccionado no es válido.']);
}

try {
    $perfilPendiente = validarArchivosImagen(
        normalizarArchivosImagen($_FILES['imagen_perfil'] ?? null),
        1
    );
    $galeriaPendiente = validarArchivosImagen(
        normalizarArchivosImagen($_FILES['imagenes'] ?? null),
        5
    );
} catch (InvalidArgumentException $error) {
    responderActualizarEstablecimiento(400, ['ok' => false, 'error' => $error->getMessage()]);
}

$rutasNuevas = [];
$pdo = null;

try {
    $pdo = conectarBaseDatos();
    $buscar = $pdo->prepare(
        'SELECT id FROM establecimientos WHERE id = :id AND propietario_id = 3 LIMIT 1'
    );
    $buscar->execute(['id' => $id]);
    if (!$buscar->fetch()) {
        responderActualizarEstablecimiento(404, ['ok' => false, 'error' => 'No encontramos este establecimiento.']);
    }

    $rutasPerfil = guardarArchivosImagen($perfilPendiente);
    $rutasNuevas = $rutasPerfil;
    $rutasGaleria = guardarArchivosImagen($galeriaPendiente);
    $rutasNuevas = array_merge($rutasNuevas, $rutasGaleria);

    $pdo->beginTransaction();
    if ($rutasPerfil !== []) {
        $cambios['imagen_principal'] = $rutasPerfil[0];
    }
    if ($cambios !== []) {
        $asignaciones = [];
        foreach ($cambios as $campo => $valor) {
            $asignaciones[] = "$campo = :$campo";
        }
        $actualizar = $pdo->prepare(
            'UPDATE establecimientos SET ' . implode(', ', $asignaciones) . '
             WHERE id = :id AND propietario_id = 3'
        );
        $cambios['id'] = $id;
        $actualizar->execute($cambios);
    }

    if ($rutasGaleria !== []) {
        $siguienteOrden = $pdo->prepare(
            'SELECT COALESCE(MAX(orden), -1) + 1
             FROM establecimiento_imagenes
             WHERE establecimiento_id = :id'
        );
        $siguienteOrden->execute(['id' => $id]);
        $orden = (int) $siguienteOrden->fetchColumn();
        $insertarImagen = $pdo->prepare(
            'INSERT INTO establecimiento_imagenes (establecimiento_id, ruta, orden)
             VALUES (:establecimiento_id, :ruta, :orden)'
        );
        foreach ($rutasGaleria as $ruta) {
            $insertarImagen->execute([
                'establecimiento_id' => $id,
                'ruta' => $ruta,
                'orden' => $orden++,
            ]);
        }
    }

    $pdo->commit();
    responderActualizarEstablecimiento(200, [
        'ok' => true,
        'mensaje' => 'Los cambios se guardaron correctamente.',
        'imagen_perfil' => $rutasPerfil[0] ?? null,
        'imagenes' => $rutasGaleria,
    ]);
} catch (Throwable $error) {
    if ($pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    eliminarArchivosImagen($rutasNuevas);
    error_log('Error en actualizar_establecimiento.php: ' . $error->getMessage());
    responderActualizarEstablecimiento(500, ['ok' => false, 'error' => 'No se pudieron guardar los cambios.']);
}

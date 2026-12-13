<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/subidas_imagenes.php';
require_once __DIR__ . '/ubicacion_resolver.php';
require_once __DIR__ . '/sesion_propietario.php';
header('Content-Type: application/json; charset=utf-8');

function responderGuardarEstablecimiento(int $codigo, array $respuesta): never
{
    http_response_code($codigo);
    echo json_encode($respuesta, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function resolverUbicacionDeCoordenadas(PDO $pdo, ?float $lat, ?float $lng): array
{
    $estadoId = 1;
    $municipioId = 1;

    if ($lat === null || $lng === null) {
        return [$estadoId, $municipioId];
    }

    $contexto = stream_context_create([
        'http' => [
            'timeout' => 5,
            'header' => "User-Agent: Miravia/1.0\r\n",
        ],
    ]);
    $respuesta = @file_get_contents(
        "https://photon.komoot.io/reverse?lat={$lat}&lon={$lng}",
        false,
        $contexto
    );
    if ($respuesta === false) {
        return [$estadoId, $municipioId];
    }

    $datos = json_decode($respuesta, true);
    $propiedades = $datos['features'][0]['properties'] ?? [];
    $estadoNombre = trim((string) ($propiedades['state'] ?? ''));
    $municipioNombre = trim((string) (
        $propiedades['county']
        ?? $propiedades['city']
        ?? $propiedades['district']
        ?? $propiedades['municipality']
        ?? ''
    ));

    if ($estadoNombre !== '') {
        $estado = $pdo->prepare(
            'SELECT id FROM estados
             WHERE nombre = :nombre OR slug = :slug
             LIMIT 1'
        );
        $estado->execute([
            'nombre' => $estadoNombre,
            'slug' => strtolower(str_replace(' ', '-', $estadoNombre)),
        ]);
        if ($idEstado = $estado->fetchColumn()) {
            $estadoId = (int) $idEstado;
        }
    }

    if ($municipioNombre !== '' && $estadoId > 0) {
        $municipio = $pdo->prepare(
            'SELECT id FROM municipios
             WHERE estado_id = :estado_id
               AND (nombre = :nombre OR nombre LIKE :contiene)
             ORDER BY CASE WHEN nombre = :nombre_exacto THEN 0 ELSE 1 END
             LIMIT 1'
        );
        $municipio->execute([
            'estado_id' => $estadoId,
            'nombre' => $municipioNombre,
            'nombre_exacto' => $municipioNombre,
            'contiene' => '%' . $municipioNombre . '%',
        ]);
        if ($idMunicipio = $municipio->fetchColumn()) {
            $municipioId = (int) $idMunicipio;
        }
    }

    return [$estadoId, $municipioId];
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responderGuardarEstablecimiento(405, ['ok' => false, 'error' => 'Método no permitido.']);
}

$propietarioId = obtenerPropietarioSesion();
if ($propietarioId === null) {
    responderGuardarEstablecimiento(401, ['ok' => false, 'error' => 'Inicia sesión para agregar un establecimiento.']);
}
$nombre = trim((string) ($_POST['nombre'] ?? ''));
$tipo = trim((string) ($_POST['tipo'] ?? ''));
$ubicacion = trim((string) ($_POST['direccion'] ?? ''));
$descripcion = trim((string) ($_POST['descripcion'] ?? ''));
$lat = isset($_POST['lat']) && $_POST['lat'] !== '' ? filter_var($_POST['lat'], FILTER_VALIDATE_FLOAT) : null;
$lng = isset($_POST['lng']) && $_POST['lng'] !== '' ? filter_var($_POST['lng'], FILTER_VALIDATE_FLOAT) : null;
$activo = isset($_POST['visible']) && $_POST['visible'] === 'true' ? 1 : 0;

if ($nombre === '' || $tipo === '' || $ubicacion === '') {
    responderGuardarEstablecimiento(400, ['ok' => false, 'error' => 'Completa el nombre, tipo y dirección del establecimiento.']);
}

if (!in_array($tipo, ['hotel', 'restaurante', 'atraccion'], true)) {
    responderGuardarEstablecimiento(400, ['ok' => false, 'error' => 'El tipo de establecimiento no es válido.']);
}

if (($lat === false || $lng === false) || ($lat !== null && ($lat < -90 || $lat > 90)) || ($lng !== null && ($lng < -180 || $lng > 180))) {
    responderGuardarEstablecimiento(400, ['ok' => false, 'error' => 'Las coordenadas no son válidas.']);
}

try {
    $archivos = validarArchivosImagen(normalizarArchivosImagen($_FILES['imagenes'] ?? null), 5);
} catch (InvalidArgumentException $error) {
    responderGuardarEstablecimiento(400, ['ok' => false, 'error' => $error->getMessage()]);
}

$rutasSubidas = [];

try {
    $rutasSubidas = guardarArchivosImagen($archivos);

    $pdo = conectarBaseDatos();
    $slugBase = strtolower(trim((string) preg_replace('/[^A-Za-z0-9-]+/', '-', $nombre), '-'));
    $slug = substr($slugBase !== '' ? $slugBase : 'establecimiento', 0, 150) . '-' . bin2hex(random_bytes(4));
    $imagenPrincipal = $rutasSubidas[0] ?? null;

    $pdo->beginTransaction();
    $ubicacionResuelta = resolverUbicacionEstablecimiento($pdo, $lat, $lng, $ubicacion);
    $estadoId = $ubicacionResuelta['estado_id'];
    $municipioId = $ubicacionResuelta['municipio_id'];
    $insertar = $pdo->prepare(
        'INSERT INTO establecimientos
            (propietario_id, estado_id, municipio_id, tipo, nombre, slug, descripcion, direccion,
             lat, lng, imagen_principal, comision_porcentaje, activo)
         VALUES
            (:propietario_id, :estado_id, :municipio_id, :tipo, :nombre, :slug, :descripcion, :direccion,
             :lat, :lng, :imagen_principal, 8.00, :activo)'
    );
    $insertar->execute([
        'propietario_id' => $propietarioId,
        'estado_id' => $estadoId,
        'municipio_id' => $municipioId,
        'tipo' => $tipo,
        'nombre' => $nombre,
        'slug' => $slug,
        'descripcion' => $descripcion,
        'direccion' => $ubicacion,
        'lat' => $lat,
        'lng' => $lng,
        'imagen_principal' => $imagenPrincipal,
        'activo' => $activo,
    ]);

    $id = (int) $pdo->lastInsertId();
    if ($rutasSubidas !== []) {
        $insertarImagen = $pdo->prepare(
            'INSERT INTO establecimiento_imagenes (establecimiento_id, ruta, orden)
             VALUES (:establecimiento_id, :ruta, :orden)'
        );
        foreach ($rutasSubidas as $orden => $ruta) {
            $insertarImagen->execute([
                'establecimiento_id' => $id,
                'ruta' => $ruta,
                'orden' => $orden,
            ]);
        }
    }

    $pdo->commit();

    responderGuardarEstablecimiento(200, [
        'ok' => true,
        'mensaje' => 'Establecimiento creado exitosamente.',
        'id' => $id,
        'datos' => [
            'nombre' => $nombre,
            'tipo' => $tipo,
            'municipio' => $ubicacionResuelta['municipio'],
            'estado' => $ubicacionResuelta['estado'],
            'comision' => 8.00,
            'calificacion' => 0,
            'reservaciones' => 0,
            'activo' => (bool) $activo,
            'imagen' => $imagenPrincipal,
            'imagenes' => $rutasSubidas,
        ],
    ]);
} catch (Throwable $error) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    eliminarArchivosImagen($rutasSubidas);
    error_log('Error en guardar_establecimiento.php: ' . $error->getMessage());
    responderGuardarEstablecimiento(500, ['ok' => false, 'error' => 'No se pudo guardar el establecimiento. Revisa la conexión y configuración de la base de datos.']);
}

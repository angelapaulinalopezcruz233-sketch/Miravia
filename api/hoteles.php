<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/ubicacion_resolver.php';

header('Content-Type: application/json; charset=utf-8');

$estado = trim((string) ($_GET['estado'] ?? ''));
$municipio = trim((string) ($_GET['municipio'] ?? ''));
$latitud = isset($_GET['lat']) ? filter_var($_GET['lat'], FILTER_VALIDATE_FLOAT) : null;
$longitud = isset($_GET['lng']) ? filter_var($_GET['lng'], FILTER_VALIDATE_FLOAT) : null;
$tieneCoordenadas = $latitud !== null || $longitud !== null;

if ($estado === '' || (!$tieneCoordenadas && $municipio === '') ||
    ($tieneCoordenadas && ($latitud === false || $longitud === false ||
        $latitud === null || $longitud === null || $latitud < -90 || $latitud > 90 ||
        $longitud < -180 || $longitud > 180))) {
    http_response_code(400);
    echo json_encode(['error' => 'Faltan los datos de ubicación.'], JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $pdo = conectarBaseDatos();
    repararUbicacionesEstablecimientosSiFalta($pdo);

    $municipioCanonico = $municipio !== '' ? aliasMunicipioCanónico($municipio) : '';
    $municipioRawNorm = normalizarTextoUbicacion($municipio);
    $municipioCanonNorm = normalizarTextoUbicacion($municipioCanonico);

    $distanciaSql = $tieneCoordenadas
        ? '(6371 * 2 * ASIN(SQRT(
                POWER(SIN(RADIANS(e.lat - :latitud1) / 2), 2) +
                COS(RADIANS(:latitud2)) * COS(RADIANS(e.lat)) *
                POWER(SIN(RADIANS(e.lng - :longitud) / 2), 2)
            )))'
        : 'NULL';

    // Si se especificó municipio, no mezclamos otros municipios lejanos por distancia.
    $filtroDistancia = ($tieneCoordenadas && $municipio === '')
        ? 'HAVING distancia_km <= 20'
        : '';

    $consulta = $pdo->prepare(
        "SELECT e.id, e.nombre, e.tipo, e.descripcion, e.direccion,
                e.precio_desde, e.imagen_principal AS imagen,
                e.lat, e.lng, e.prioridad_manual,
                $distanciaSql AS distancia_km,
                COALESCE(AVG(r.calificacion), 0) AS calificacion_promedio,
                COUNT(r.id) AS cantidad_resenas,
                m.nombre AS municipio, es.nombre AS estado
         FROM establecimientos e
         INNER JOIN estados es ON es.id = e.estado_id
         LEFT JOIN municipios m ON m.id = e.municipio_id
         LEFT JOIN resenas r ON r.establecimiento_id = e.id
         WHERE e.tipo = :tipo
           AND e.activo = 1
           AND es.slug = :estado
         GROUP BY e.id, e.nombre, e.tipo, e.descripcion, e.direccion,
                  e.precio_desde, e.imagen_principal, e.lat, e.lng, e.prioridad_manual,
                  e.calificacion_promedio, m.nombre, es.nombre
         $filtroDistancia
         ORDER BY e.prioridad_manual DESC, calificacion_promedio DESC, e.nombre"
    );
    $parametrosConsulta = [
        'tipo' => 'hotel',
        'estado' => $estado,
    ];
    if ($tieneCoordenadas) {
        $parametrosConsulta += [
            'latitud1' => $latitud,
            'latitud2' => $latitud,
            'longitud' => $longitud,
        ];
    }
    $consulta->execute($parametrosConsulta);
    $filas = $consulta->fetchAll();

    if ($municipio !== '') {
        $filas = array_values(array_filter($filas, static function (array $fila) use ($municipioRawNorm, $municipioCanonNorm): bool {
            $munNorm = normalizarTextoUbicacion((string) ($fila['municipio'] ?? ''));
            $dirNorm = normalizarTextoUbicacion((string) ($fila['direccion'] ?? ''));
            if ($munNorm !== '' && ($munNorm === $municipioCanonNorm || $munNorm === $municipioRawNorm)) {
                return true;
            }
            if ($munNorm !== '' && strlen($municipioRawNorm) >= 5 && (str_contains($munNorm, $municipioRawNorm) || str_contains($municipioRawNorm, $munNorm))) {
                return true;
            }
            if ($dirNorm !== '' && strlen($municipioRawNorm) >= 5 && str_contains($dirNorm, $municipioRawNorm)) {
                return true;
            }
            return false;
        }));
    }

    echo json_encode(
        ['hoteles' => $filas],
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
    );
} catch (Throwable $error) {
    error_log('Error en hoteles.php: ' . $error->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'No se pudieron consultar los alojamientos.'], JSON_UNESCAPED_UNICODE);
}

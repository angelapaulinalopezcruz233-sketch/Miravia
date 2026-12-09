<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';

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
    $normalizarMunicipio = static fn (string $valor): string => mb_strtolower(
        str_replace(
            ['á', 'é', 'í', 'ó', 'ú', 'ü', 'ñ'],
            ['a', 'e', 'i', 'o', 'u', 'u', 'n'],
            trim($valor)
        ),
        'UTF-8'
    );
    $municipioBuscado = $normalizarMunicipio($municipio);

    $municipio = match ($municipioBuscado) {
        'huatulco', 'bahias de huatulco', 'bahias de huatulco oaxaca' => 'Santa María Huatulco',
        default => $municipio,
    };

    $distanciaSql = $tieneCoordenadas
        ? '(6371 * 2 * ASIN(SQRT(
                POWER(SIN(RADIANS(e.lat - :latitud1) / 2), 2) +
                COS(RADIANS(:latitud2)) * COS(RADIANS(e.lat)) *
                POWER(SIN(RADIANS(e.lng - :longitud) / 2), 2)
            )))'
        : 'NULL';
    $filtroMunicipio = $tieneCoordenadas ? '' : 'AND m.nombre = :municipio';
    $filtroDistancia = $tieneCoordenadas
        ? ($municipio !== ''
            ? 'HAVING distancia_km <= 75 OR municipio = :municipio_cercano'
            : 'HAVING distancia_km <= 75')
        : '';
    $consulta = $pdo->prepare(
        "SELECT e.id, e.nombre, e.tipo, e.descripcion, e.direccion,
                e.precio_desde,
                e.lat, e.lng,
                $distanciaSql AS distancia_km,
                COALESCE(AVG(r.calificacion), 0) AS calificacion_promedio,
                COUNT(r.id) AS cantidad_resenas,
                m.nombre AS municipio, es.nombre AS estado
         FROM establecimientos e
         INNER JOIN estados es ON es.id = e.estado_id
         INNER JOIN municipios m ON m.id = e.municipio_id
         LEFT JOIN resenas r ON r.establecimiento_id = e.id
         WHERE e.tipo = :tipo
           AND e.activo = 1
           AND es.slug = :estado
           $filtroMunicipio
         GROUP BY e.id, e.nombre, e.tipo, e.descripcion, e.direccion,
                  e.precio_desde, e.lat, e.lng, e.calificacion_promedio,
                  m.nombre, es.nombre
         $filtroDistancia
         ORDER BY calificacion_promedio DESC, e.nombre"
    );
    $parametrosConsulta = [
        'tipo' => 'restaurante',
        'estado' => $estado,
    ];
    if ($tieneCoordenadas) {
        $parametrosConsulta += [
            'latitud1' => $latitud,
            'latitud2' => $latitud,
            'longitud' => $longitud,
        ];
        if ($municipio !== '') {
            $parametrosConsulta['municipio_cercano'] = $municipio;
        }
    } else {
        $parametrosConsulta['municipio'] = $municipio;
    }
    $consulta->execute($parametrosConsulta);

    echo json_encode(
        ['restaurantes' => $consulta->fetchAll()],
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
    );
} catch (Throwable $error) {
    error_log('Error en restaurantes.php: ' . $error->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'No se pudieron consultar los restaurantes.'], JSON_UNESCAPED_UNICODE);
}

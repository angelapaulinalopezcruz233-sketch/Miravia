<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/ubicacion_resolver.php';

header('Content-Type: application/json; charset=utf-8');

$estadoParam = trim((string) ($_GET['estado'] ?? ''));
$municipioParam = trim((string) ($_GET['municipio'] ?? ''));
$municipiosListaParam = trim((string) ($_GET['municipios'] ?? ''));
$tipoParam = trim((string) ($_GET['tipo'] ?? ''));
$todosParam = isset($_GET['todos']) && $_GET['todos'] === '1';

if ($estadoParam === '') {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Falta el parámetro estado.'], JSON_UNESCAPED_UNICODE);
    exit;
}

if (!$todosParam && $municipioParam === '' && $municipiosListaParam === '') {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Falta el parámetro municipio o lugar.'], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($tipoParam !== '' && !in_array($tipoParam, ['hotel', 'restaurante', 'atraccion'], true)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'El tipo de establecimiento no es válido.'], JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $pdo = conectarBaseDatos();
    repararUbicacionesEstablecimientosSiFalta($pdo);

    $slugNormalizado = normalizarTextoUbicacion(str_replace('-', ' ', $estadoParam));
    $estadoInfo = resolverEstadoEnBD($pdo, $slugNormalizado);
    if ($estadoInfo === null) {
        $stmtEstado = $pdo->prepare('SELECT id, slug, nombre FROM estados WHERE slug = :slug AND activo = 1 LIMIT 1');
        $stmtEstado->execute(['slug' => $estadoParam]);
        $filaEstado = $stmtEstado->fetch();
        if ($filaEstado) {
            $estadoInfo = [
                'id' => (int) $filaEstado['id'],
                'slug' => (string) $filaEstado['slug'],
                'nombre' => (string) $filaEstado['nombre'],
            ];
        }
    }

    if ($estadoInfo === null) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'Estado no encontrado.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $filtroTipoSql = $tipoParam !== '' ? 'AND e.tipo = :tipo' : '';
    $consulta = $pdo->prepare(
        "SELECT e.id, e.nombre, e.tipo, e.descripcion, e.direccion,
                e.telefono, e.correo, e.sitio_web, e.precio_desde,
                e.imagen_principal AS imagen, e.lat, e.lng, e.prioridad_manual,
                COALESCE(AVG(r.calificacion), 0) AS calificacion_promedio,
                COUNT(r.id) AS cantidad_resenas,
                m.nombre AS municipio, es.nombre AS estado
         FROM establecimientos e
         INNER JOIN estados es ON es.id = e.estado_id
         LEFT JOIN municipios m ON m.id = e.municipio_id
         LEFT JOIN resenas r ON r.establecimiento_id = e.id
         WHERE e.activo = 1
           AND e.estado_id = :estado_id
           $filtroTipoSql
         GROUP BY e.id, e.nombre, e.tipo, e.descripcion, e.direccion,
                  e.telefono, e.correo, e.sitio_web, e.precio_desde,
                  e.imagen_principal, e.lat, e.lng, e.prioridad_manual,
                  e.calificacion_promedio, m.nombre, es.nombre
         ORDER BY e.prioridad_manual DESC, calificacion_promedio DESC, e.nombre ASC"
    );
    $parametros = ['estado_id' => $estadoInfo['id']];
    if ($tipoParam !== '') {
        $parametros['tipo'] = $tipoParam;
    }
    $consulta->execute($parametros);
    $filas = $consulta->fetchAll();

    $objetivos = [];
    if (!$todosParam) {
        $brutos = $municipiosListaParam !== ''
            ? array_map('trim', explode(',', $municipiosListaParam))
            : [$municipioParam];
        foreach ($brutos as $item) {
            if ($item === '') {
                continue;
            }
            $canon = aliasMunicipioCanónico($item);
            $objetivos[] = [
                'raw' => normalizarTextoUbicacion($item),
                'canon' => normalizarTextoUbicacion($canon),
            ];
        }
    }

    $filtrados = [];
    foreach ($filas as $fila) {
        $fila['calificacion_promedio'] = (float) $fila['calificacion_promedio'];
        $fila['cantidad_resenas'] = (int) $fila['cantidad_resenas'];
        $fila['prioridad_manual'] = (int) $fila['prioridad_manual'];
        $fila['lat'] = $fila['lat'] !== null ? (float) $fila['lat'] : null;
        $fila['lng'] = $fila['lng'] !== null ? (float) $fila['lng'] : null;

        if ($todosParam) {
            $filtrados[] = $fila;
            continue;
        }

        $munFilaNorm = normalizarTextoUbicacion((string) ($fila['municipio'] ?? ''));
        $dirFilaNorm = normalizarTextoUbicacion((string) ($fila['direccion'] ?? ''));
        $coincide = false;

        foreach ($objetivos as $obj) {
            $raw = $obj['raw'];
            $canon = $obj['canon'];
            if ($munFilaNorm !== '' && ($munFilaNorm === $canon || $munFilaNorm === $raw)) {
                $coincide = true;
                break;
            }
            if ($munFilaNorm !== '' && strlen($raw) >= 5 && (str_contains($munFilaNorm, $raw) || str_contains($raw, $munFilaNorm))) {
                $coincide = true;
                break;
            }
            if ($dirFilaNorm !== '' && strlen($raw) >= 5 && str_contains($dirFilaNorm, $raw)) {
                $coincide = true;
                break;
            }
        }

        if ($coincide) {
            $filtrados[] = $fila;
        }
    }

    $hoteles = array_values(array_filter($filtrados, static fn (array $e): bool => $e['tipo'] === 'hotel'));
    $restaurantes = array_values(array_filter($filtrados, static fn (array $e): bool => $e['tipo'] === 'restaurante'));
    $atracciones = array_values(array_filter($filtrados, static fn (array $e): bool => $e['tipo'] === 'atraccion'));

    echo json_encode([
        'ok' => true,
        'estado' => $estadoInfo['slug'],
        'estado_nombre' => $estadoInfo['nombre'],
        'municipio' => $municipioParam !== '' ? aliasMunicipioCanónico($municipioParam) : '',
        'total' => count($filtrados),
        'establecimientos' => $filtrados,
        'hoteles' => $hoteles,
        'restaurantes' => $restaurantes,
        'atracciones' => $atracciones,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
} catch (Throwable $error) {
    error_log('Error en establecimientos_municipio.php: ' . $error->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'No se pudieron consultar los establecimientos del municipio.'], JSON_UNESCAPED_UNICODE);
}

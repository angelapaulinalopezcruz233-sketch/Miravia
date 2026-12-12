<?php
declare(strict_types=1);

function normalizarTextoUbicacion(string $texto): string
{
    $texto = trim($texto);
    if ($texto === '') {
        return '';
    }
    $sinAcentos = strtr($texto, [
        'Á' => 'a', 'É' => 'e', 'Í' => 'i', 'Ó' => 'o', 'Ú' => 'u', 'Ü' => 'u', 'Ñ' => 'n',
        'á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ü' => 'u', 'ñ' => 'n',
    ]);
    $minusculas = mb_strtolower($sinAcentos, 'UTF-8');
    $limpio = preg_replace('/[^a-z0-9]+/u', ' ', $minusculas);
    return trim((string) $limpio);
}

function aliasMunicipioCanónico(string $nombre): string
{
    $norm = normalizarTextoUbicacion($nombre);
    $mapa = [
        'huatulco' => 'Santa María Huatulco',
        'bahias de huatulco' => 'Santa María Huatulco',
        'bahias de huatulco oaxaca' => 'Santa María Huatulco',
        'puerto escondido' => 'San Pedro Mixtepec',
        'mazunte' => 'Santa María Tonameca',
        'zipolite' => 'San Pedro Pochutla',
        'mitla' => 'San Pablo Villa de Mitla',
        'zona arqueologica de mitla' => 'San Pablo Villa de Mitla',
        'hierve el agua' => 'San Lorenzo Albarradas',
        'monte alban' => 'Santa Cruz Xoxocotlán',
        'arbol del tule' => 'Santa María del Tule',
        'ixtlan' => 'Ixtlán de Juárez',
        'cuicatlan' => 'San Juan Bautista Cuicatlán',
        'santiago apoala' => 'Santiago Apoala',
        'san jose del pacifico' => 'San Mateo Río Hondo',
        'teotitlan del valle' => 'Teotitlán del Valle',
        'capulalpam' => 'Capulálpam de Méndez',
        'guelatao' => 'Guelatao de Juárez',
    ];
    return $mapa[$norm] ?? $nombre;
}

function puntoEnAnilloGeojson(float $lng, float $lat, array $anillo): bool
{
    $dentro = false;
    $total = count($anillo);
    if ($total < 3) {
        return false;
    }
    for ($actual = 0, $anterior = $total - 1; $actual < $total; $anterior = $actual++) {
        $lonActual = (float) ($anillo[$actual][0] ?? 0);
        $latActual = (float) ($anillo[$actual][1] ?? 0);
        $lonAnterior = (float) ($anillo[$anterior][0] ?? 0);
        $latAnterior = (float) ($anillo[$anterior][1] ?? 0);

        $cruza = (($latActual > $lat) !== ($latAnterior > $lat));
        if ($cruza) {
            $divisor = $latAnterior - $latActual;
            if (abs($divisor) > 1e-12) {
                $xInterseccion = ($lonAnterior - $lonActual) * ($lat - $latActual) / $divisor + $lonActual;
                if ($lng < $xInterseccion) {
                    $dentro = !$dentro;
                }
            }
        }
    }
    return $dentro;
}

function puntoEnPoligonoGeojson(float $lng, float $lat, array $poligono): bool
{
    if (empty($poligono[0]) || !puntoEnAnilloGeojson($lng, $lat, $poligono[0])) {
        return false;
    }
    $huecos = count($poligono);
    for ($i = 1; $i < $huecos; $i++) {
        if (puntoEnAnilloGeojson($lng, $lat, $poligono[$i])) {
            return false;
        }
    }
    return true;
}

function puntoEnGeometriaGeojson(float $lng, float $lat, array $geometria): bool
{
    $tipo = $geometria['type'] ?? '';
    $coords = $geometria['coordinates'] ?? null;
    if (!is_array($coords)) {
        return false;
    }
    if ($tipo === 'Polygon') {
        return puntoEnPoligonoGeojson($lng, $lat, $coords);
    }
    if ($tipo === 'MultiPolygon') {
        foreach ($coords as $poligono) {
            if (is_array($poligono) && puntoEnPoligonoGeojson($lng, $lat, $poligono)) {
                return true;
            }
        }
    }
    return false;
}

function calcularBBoxAnillo(array $anillo): array
{
    $minLng = 180.0;
    $maxLng = -180.0;
    $minLat = 90.0;
    $maxLat = -90.0;
    foreach ($anillo as $punto) {
        $lon = (float) ($punto[0] ?? 0);
        $lat = (float) ($punto[1] ?? 0);
        if ($lon < $minLng) $minLng = $lon;
        if ($lon > $maxLng) $maxLng = $lon;
        if ($lat < $minLat) $minLat = $lat;
        if ($lat > $maxLat) $maxLat = $lat;
    }
    return [$minLng, $minLat, $maxLng, $maxLat];
}

function bboxContienePunto(array $geometria, float $lng, float $lat): bool
{
    $tipo = $geometria['type'] ?? '';
    $coords = $geometria['coordinates'] ?? null;
    if (!is_array($coords)) {
        return false;
    }
    $poligonos = $tipo === 'Polygon' ? [$coords] : ($tipo === 'MultiPolygon' ? $coords : []);
    foreach ($poligonos as $poligono) {
        if (!is_array($poligono) || empty($poligono[0])) {
            continue;
        }
        [$minLng, $minLat, $maxLng, $maxLat] = calcularBBoxAnillo($poligono[0]);
        if ($lng >= $minLng && $lng <= $maxLng && $lat >= $minLat && $lat <= $maxLat) {
            return true;
        }
    }
    return false;
}

function resolverEstadoEnBD(PDO $pdo, string $estadoNombre): ?array
{
    $normBuscado = normalizarTextoUbicacion($estadoNombre);
    if ($normBuscado === '') {
        return null;
    }
    if ($normBuscado === 'estado de mexico' || $normBuscado === 'edomex') {
        $normBuscado = 'estado de mexico';
    }

    $estados = $pdo->query('SELECT id, slug, nombre FROM estados WHERE activo = 1')->fetchAll();
    foreach ($estados as $estado) {
        $normNombre = normalizarTextoUbicacion((string) $estado['nombre']);
        $normSlug = normalizarTextoUbicacion(str_replace('-', ' ', (string) $estado['slug']));
        if ($normBuscado === $normNombre || $normBuscado === $normSlug) {
            return ['id' => (int) $estado['id'], 'slug' => (string) $estado['slug'], 'nombre' => (string) $estado['nombre']];
        }
    }
    foreach ($estados as $estado) {
        $normNombre = normalizarTextoUbicacion((string) $estado['nombre']);
        if ($normNombre !== '' && (str_contains($normBuscado, $normNombre) || str_contains($normNombre, $normBuscado))) {
            return ['id' => (int) $estado['id'], 'slug' => (string) $estado['slug'], 'nombre' => (string) $estado['nombre']];
        }
    }
    return null;
}

function buscarMunicipioEnGeojson(string $slugEstado, float $lat, float $lng): ?string
{
    $archivoSlug = $slugEstado === 'mexico' ? 'estado-de-mexico' : $slugEstado;
    $rutaGeojson = __DIR__ . '/../datos/municipios/' . basename($archivoSlug) . '.geojson';
    if (!is_file($rutaGeojson)) {
        return null;
    }

    $contenido = @file_get_contents($rutaGeojson);
    if ($contenido === false) {
        return null;
    }
    $geo = json_decode($contenido, true);
    unset($contenido);
    if (!is_array($geo['features'] ?? null)) {
        return null;
    }

    $nombresOaxaca = null;
    if ($slugEstado === 'oaxaca') {
        $rutaIndice = __DIR__ . '/../datos/municipios/oaxaca-regiones.json';
        if (is_file($rutaIndice)) {
            $indice = json_decode((string) @file_get_contents($rutaIndice), true);
            if (is_array($indice['namesByCvegeo'] ?? null)) {
                $nombresOaxaca = $indice['namesByCvegeo'];
            }
        }
    }

    foreach ($geo['features'] as $feature) {
        $geometria = $feature['geometry'] ?? null;
        if (!is_array($geometria) || !bboxContienePunto($geometria, $lng, $lat)) {
            continue;
        }
        if (puntoEnGeometriaGeojson($lng, $lat, $geometria)) {
            $props = $feature['properties'] ?? [];
            $cvegeo = (string) ($props['CVEGEO'] ?? '');
            if ($nombresOaxaca !== null && $cvegeo !== '' && isset($nombresOaxaca[$cvegeo])) {
                return trim((string) $nombresOaxaca[$cvegeo]);
            }
            $nombre = trim((string) ($props['NOMGEO'] ?? $props['NOM_MUN'] ?? ''));
            return $nombre !== '' ? $nombre : null;
        }
    }
    return null;
}

function obtenerOCrearMunicipioId(PDO $pdo, int $estadoId, string $municipioNombre): ?int
{
    $municipioNombre = trim($municipioNombre);
    if ($estadoId <= 0 || $municipioNombre === '') {
        return null;
    }
    $municipioNombre = aliasMunicipioCanónico($municipioNombre);
    $municipioNombre = trim((string) preg_replace('/^(?:municipio\s+de|distrito\s+de)\s+/iu', '', $municipioNombre));
    $normBuscado = normalizarTextoUbicacion($municipioNombre);
    if ($normBuscado === '') {
        return null;
    }

    $consulta = $pdo->prepare('SELECT id, nombre FROM municipios WHERE estado_id = :estado_id');
    $consulta->execute(['estado_id' => $estadoId]);
    $existentes = $consulta->fetchAll();

    foreach ($existentes as $fila) {
        if (normalizarTextoUbicacion((string) $fila['nombre']) === $normBuscado) {
            return (int) $fila['id'];
        }
    }
    foreach ($existentes as $fila) {
        $normFila = normalizarTextoUbicacion((string) $fila['nombre']);
        if ($normFila !== '' && (str_contains($normFila, $normBuscado) || str_contains($normBuscado, $normFila))) {
            return (int) $fila['id'];
        }
    }

    // Si el municipio no existía en la tabla, lo registramos para ese estado.
    try {
        $insertar = $pdo->prepare(
            'INSERT INTO municipios (estado_id, nombre, descripcion) VALUES (:estado_id, :nombre, :descripcion)'
        );
        $insertar->execute([
            'estado_id' => $estadoId,
            'nombre' => mb_substr($municipioNombre, 0, 120, 'UTF-8'),
            'descripcion' => null,
        ]);
        return (int) $pdo->lastInsertId();
    } catch (Throwable $error) {
        $rebuscar = $pdo->prepare('SELECT id FROM municipios WHERE estado_id = :estado_id AND nombre = :nombre LIMIT 1');
        $rebuscar->execute(['estado_id' => $estadoId, 'nombre' => $municipioNombre]);
        $idExistente = $rebuscar->fetchColumn();
        return $idExistente !== false ? (int) $idExistente : null;
    }
}

function consultarReverseGeocoder(float $lat, float $lng): array
{
    $contexto = stream_context_create([
        'http' => [
            'timeout' => 5,
            'ignore_errors' => true,
            'header' => "User-Agent: Miravia/1.0\r\nAccept: application/json\r\nAccept-Language: es\r\n",
        ],
    ]);

    $respuestaPhoton = @file_get_contents("https://photon.komoot.io/reverse?lat={$lat}&lon={$lng}", false, $contexto);
    if ($respuestaPhoton !== false) {
        $datos = json_decode($respuestaPhoton, true);
        $props = $datos['features'][0]['properties'] ?? null;
        if (is_array($props) && (!empty($props['state']) || !empty($props['county']) || !empty($props['city']))) {
            return [
                'estado' => trim((string) ($props['state'] ?? '')),
                'municipio' => trim((string) (
                    $props['county']
                    ?? $props['municipality']
                    ?? $props['city']
                    ?? $props['town']
                    ?? $props['village']
                    ?? $props['district']
                    ?? ''
                )),
            ];
        }
    }

    $respuestaNominatim = @file_get_contents(
        "https://nominatim.openstreetmap.org/reverse?lat={$lat}&lon={$lng}&format=jsonv2&addressdetails=1",
        false,
        $contexto
    );
    if ($respuestaNominatim !== false) {
        $datosNom = json_decode($respuestaNominatim, true);
        $dir = $datosNom['address'] ?? null;
        if (is_array($dir)) {
            return [
                'estado' => trim((string) ($dir['state'] ?? '')),
                'municipio' => trim((string) (
                    $dir['county']
                    ?? $dir['municipality']
                    ?? $dir['city']
                    ?? $dir['town']
                    ?? $dir['village']
                    ?? ''
                )),
            ];
        }
    }

    return ['estado' => '', 'municipio' => ''];
}

function resolverEstadoMasCercanoPorCoords(PDO $pdo, float $lat, float $lng): array
{
    $consulta = $pdo->prepare(
        'SELECT id, slug, nombre
         FROM estados
         WHERE activo = 1 AND lat IS NOT NULL AND lng IS NOT NULL
         ORDER BY (POWER(lat - :lat, 2) + POWER(lng - :lng, 2)) ASC
         LIMIT 3'
    );
    $consulta->execute(['lat' => $lat, 'lng' => $lng]);
    return $consulta->fetchAll();
}

function resolverUbicacionEstablecimiento(PDO $pdo, ?float $lat, ?float $lng, string $direccion = ''): array
{
    $estadoInfo = null;
    $municipioNombre = '';

    // 1. Intentar detectar estado desde el texto de dirección si se incluye
    if ($direccion !== '') {
        $partes = array_reverse(array_map('trim', explode(',', $direccion)));
        foreach ($partes as $parte) {
            if ($parte === '' || normalizarTextoUbicacion($parte) === 'mexico') {
                continue;
            }
            $candidato = resolverEstadoEnBD($pdo, $parte);
            if ($candidato !== null) {
                $estadoInfo = $candidato;
                break;
            }
        }
    }

    // 2. Si tenemos coordenadas, consultar reverse geocoder y verificar con GeoJSON exacto
    if ($lat !== null && $lng !== null) {
        $reverse = consultarReverseGeocoder($lat, $lng);
        if ($reverse['estado'] !== '') {
            $estadoReverse = resolverEstadoEnBD($pdo, $reverse['estado']);
            if ($estadoReverse !== null) {
                $estadoInfo = $estadoReverse;
            }
        }

        // Probar GeoJSON del estado candidato (o de los 3 estados más cercanos)
        $candidatosEstado = $estadoInfo !== null
            ? [$estadoInfo]
            : resolverEstadoMasCercanoPorCoords($pdo, $lat, $lng);

        foreach ($candidatosEstado as $candidato) {
            $munGeojson = buscarMunicipioEnGeojson((string) $candidato['slug'], $lat, $lng);
            if ($munGeojson !== null) {
                $estadoInfo = [
                    'id' => (int) $candidato['id'],
                    'slug' => (string) $candidato['slug'],
                    'nombre' => (string) $candidato['nombre'],
                ];
                $municipioNombre = $munGeojson;
                break;
            }
        }

        if ($municipioNombre === '' && $reverse['municipio'] !== '') {
            $municipioNombre = $reverse['municipio'];
        }
    }

    // 3. Fallback desde partes de dirección si aún falta municipio
    if ($municipioNombre === '' && $direccion !== '') {
        $partes = array_map('trim', explode(',', $direccion));
        foreach ($partes as $parte) {
            $normParte = normalizarTextoUbicacion($parte);
            if ($normParte === '' || $normParte === 'mexico') {
                continue;
            }
            if ($estadoInfo !== null && $normParte === normalizarTextoUbicacion((string) $estadoInfo['nombre'])) {
                continue;
            }
            if (preg_match('/^(?:calle|av|avenida|blvd|carretera|camino|col|colonia|centro)\b/i', $normParte)) {
                continue;
            }
            $municipioNombre = $parte;
            break;
        }
    }

    $estadoId = $estadoInfo !== null ? (int) $estadoInfo['id'] : 1;
    $estadoNombreFinal = $estadoInfo !== null ? (string) $estadoInfo['nombre'] : 'México';
    $municipioId = $municipioNombre !== ''
        ? obtenerOCrearMunicipioId($pdo, $estadoId, $municipioNombre)
        : null;

    if ($municipioId === null) {
        $municipioId = 1;
    } else {
        $buscarMun = $pdo->prepare('SELECT nombre FROM municipios WHERE id = :id LIMIT 1');
        $buscarMun->execute(['id' => $municipioId]);
        $nombreRealMun = $buscarMun->fetchColumn();
        if (is_string($nombreRealMun) && $nombreRealMun !== '') {
            $municipioNombre = $nombreRealMun;
        }
    }

    return [
        'estado_id' => $estadoId,
        'municipio_id' => $municipioId,
        'estado' => $estadoNombreFinal,
        'municipio' => $municipioNombre !== '' ? $municipioNombre : 'Ubicación',
    ];
}

function repararUbicacionesEstablecimientosSiFalta(PDO $pdo): void
{
    static $yaEjecutado = false;
    if ($yaEjecutado) {
        return;
    }
    $yaEjecutado = true;

    $consulta = $pdo->query(
        'SELECT e.id, e.lat, e.lng, e.direccion, e.estado_id, e.municipio_id,
                es.nombre AS estado_nombre, m.nombre AS municipio_nombre
         FROM establecimientos e
         LEFT JOIN estados es ON es.id = e.estado_id
         LEFT JOIN municipios m ON m.id = e.municipio_id
         WHERE e.lat IS NOT NULL AND e.lng IS NOT NULL
           AND (e.municipio_id IS NULL OR e.municipio_id = 1 OR e.estado_id = 1)'
    );
    $filas = $consulta->fetchAll();
    if ($filas === []) {
        return;
    }

    $actualizar = $pdo->prepare(
        'UPDATE establecimientos SET estado_id = :estado_id, municipio_id = :municipio_id WHERE id = :id'
    );
    foreach ($filas as $fila) {
        $dirNorm = normalizarTextoUbicacion((string) ($fila['direccion'] ?? ''));
        $munNorm = normalizarTextoUbicacion((string) ($fila['municipio_nombre'] ?? ''));
        // Si ya coincide razonablemente con la dirección, no tocarlo.
        if ($munNorm !== '' && $dirNorm !== '' && str_contains($dirNorm, $munNorm) && (int) $fila['estado_id'] !== 1) {
            continue;
        }
        $resuelto = resolverUbicacionEstablecimiento(
            $pdo,
            (float) $fila['lat'],
            (float) $fila['lng'],
            (string) ($fila['direccion'] ?? '')
        );
        if ($resuelto['estado_id'] !== (int) $fila['estado_id'] || $resuelto['municipio_id'] !== (int) ($fila['municipio_id'] ?? 0)) {
            $actualizar->execute([
                'estado_id' => $resuelto['estado_id'],
                'municipio_id' => $resuelto['municipio_id'],
                'id' => (int) $fila['id'],
            ]);
        }
    }
}

<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

function responderGeocodificador(int $estado, array $datos): never
{
    http_response_code($estado);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function crearContextoHttpGeocodificador(int $timeout = 8): mixed
{
    $protocolo = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $host = preg_replace('/[^A-Za-z0-9.\-:]/', '', (string) ($_SERVER['HTTP_HOST'] ?? 'localhost'));
    $rutaAplicacion = (string) ($_SERVER['SCRIPT_NAME'] ?? '/Miravia/api/geocodificar_lugar.php');
    $userAgent = 'Miravia/1.0 (' . $protocolo . '://' . $host . $rutaAplicacion . ')';

    return stream_context_create([
        'http' => [
            'timeout' => $timeout,
            'ignore_errors' => true,
            'header' => "User-Agent: {$userAgent}\r\nAccept: application/json\r\nAccept-Language: es\r\n",
        ],
    ]);
}

function respetarLimiteNominatim(string $directorioCache): void
{
    $archivoLimite = fopen($directorioCache . DIRECTORY_SEPARATOR . 'rate-limit.lock', 'c+');
    if ($archivoLimite === false || !flock($archivoLimite, LOCK_EX)) {
        error_log('No se pudo aplicar el límite del geocodificador.');
        responderGeocodificador(503, ['error' => 'La búsqueda alternativa no está disponible.']);
    }

    rewind($archivoLimite);
    $ultimaSolicitud = (float) stream_get_contents($archivoLimite);
    $espera = 1.0 - (microtime(true) - $ultimaSolicitud);
    if ($espera > 0) {
        usleep((int) ceil($espera * 1000000));
    }
    rewind($archivoLimite);
    ftruncate($archivoLimite, 0);
    fwrite($archivoLimite, (string) microtime(true));
    fflush($archivoLimite);
    flock($archivoLimite, LOCK_UN);
    fclose($archivoLimite);
}

function convertirResultadoNominatim(array $resultado): ?array
{
    $latitud = filter_var($resultado['lat'] ?? null, FILTER_VALIDATE_FLOAT);
    $longitud = filter_var($resultado['lon'] ?? null, FILTER_VALIDATE_FLOAT);
    if ($latitud === false || $longitud === false) {
        return null;
    }

    $direccion = is_array($resultado['address'] ?? null) ? $resultado['address'] : [];
    $nombre = trim((string) ($resultado['name'] ?? ''));
    if ($nombre === '') {
        $nombre = trim(explode(',', (string) ($resultado['display_name'] ?? ''))[0]);
    }
    if ($nombre === '') {
        $nombre = 'Lugar sin nombre';
    }

    return [
        'geometry' => ['coordinates' => [(float) $longitud, (float) $latitud]],
        'properties' => [
            'name' => $nombre,
            'type' => (string) ($resultado['addresstype'] ?? ''),
            'osm_value' => (string) ($resultado['category'] ?? ''),
            'street' => (string) ($direccion['road'] ?? $direccion['pedestrian'] ?? ''),
            'housenumber' => (string) ($direccion['house_number'] ?? ''),
            'city' => (string) ($direccion['city'] ?? $direccion['town'] ?? $direccion['village'] ?? ''),
            'district' => (string) ($direccion['suburb'] ?? $direccion['city_district'] ?? ''),
            'county' => (string) ($direccion['county'] ?? $direccion['municipality'] ?? ''),
            'state' => (string) ($direccion['state'] ?? ''),
            'country' => (string) ($direccion['country'] ?? 'México'),
        ],
    ];
}

function consultarNominatimBusqueda(string $consultaTexto, string $directorioCache): ?array
{
    respetarLimiteNominatim($directorioCache);
    $parametros = http_build_query([
        'q' => $consultaTexto,
        'format' => 'jsonv2',
        'addressdetails' => 1,
        'countrycodes' => 'mx',
        'limit' => 10,
    ]);
    $respuesta = @file_get_contents(
        'https://nominatim.openstreetmap.org/search?' . $parametros,
        false,
        crearContextoHttpGeocodificador(8)
    );
    if ($respuesta === false) {
        return null;
    }
    $datos = json_decode($respuesta, true);
    if (!is_array($datos)) {
        return null;
    }

    $features = [];
    foreach ($datos as $item) {
        if (!is_array($item)) {
            continue;
        }
        $feature = convertirResultadoNominatim($item);
        if ($feature !== null) {
            $features[] = $feature;
        }
    }
    return $features;
}

function consultarPhotonBusqueda(string $consultaTexto): array
{
    $parametros = http_build_query([
        'q' => $consultaTexto,
        'lat' => 23.6345,
        'lon' => -102.5528,
        'limit' => 10,
    ]);
    $respuesta = @file_get_contents(
        'https://photon.komoot.io/api/?' . $parametros,
        false,
        crearContextoHttpGeocodificador(6)
    );
    if ($respuesta === false) {
        return [];
    }
    $datos = json_decode($respuesta, true);
    if (!is_array($datos['features'] ?? null)) {
        return [];
    }

    $features = [];
    foreach ($datos['features'] as $item) {
        $coords = $item['geometry']['coordinates'] ?? null;
        $props = $item['properties'] ?? null;
        if (!is_array($coords) || count($coords) < 2 || !is_array($props)) {
            continue;
        }
        $codigoPais = strtolower((string) ($props['countrycode'] ?? ''));
        $pais = mb_strtolower((string) ($props['country'] ?? ''), 'UTF-8');
        if ($codigoPais !== '' && $codigoPais !== 'mx' && !str_contains($pais, 'mex')) {
            continue;
        }
        $features[] = [
            'geometry' => ['coordinates' => [(float) $coords[0], (float) $coords[1]]],
            'properties' => $props,
        ];
    }
    return $features;
}

function limpiarTerminosGenericos(string $consulta): string
{
    $sinPrefijo = preg_replace(
        '/^\s*(?:cabañas?|cabanas?|hoteles?|hotel|hostales?|hostal|posadas?|posada|restaurantes?|restaurante|comedores?|comedor|fondas?|fonda|atracciones?|atraccion|tours?|tour|miradores?|mirador)\s+(?:(?:de|del|en|la|el|los|las)\s+)?/iu',
        '',
        $consulta
    );
    $sinPalabras = preg_replace(
        '/\b(?:hotel|hoteles|posada|hostal|cabañas|cabanas|restaurante|restaurantes|comedor|fonda|atraccion|atracciones|en|de|del|la|el|los|las)\b/iu',
        ' ',
        (string) $sinPrefijo
    );
    return trim((string) preg_replace('/\s+/u', ' ', (string) $sinPalabras));
}

function combinarFeaturesUnicos(array $listas): array
{
    $unicos = [];
    $resultado = [];
    foreach ($listas as $lista) {
        foreach ($lista as $feature) {
            $coords = $feature['geometry']['coordinates'] ?? [0, 0];
            $nombre = mb_strtolower((string) ($feature['properties']['name'] ?? ''), 'UTF-8');
            $clave = round((float) $coords[1], 4) . '|' . round((float) $coords[0], 4) . '|' . $nombre;
            if (isset($unicos[$clave])) {
                continue;
            }
            $unicos[$clave] = true;
            $resultado[] = $feature;
        }
    }
    return array_slice($resultado, 0, 12);
}

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    responderGeocodificador(405, ['error' => 'Método no permitido.']);
}

$directorioCache = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'miravia-geocoder-cache';
if (!is_dir($directorioCache) && !mkdir($directorioCache, 0700, true) && !is_dir($directorioCache)) {
    error_log('No se pudo crear el directorio de caché del geocodificador.');
    responderGeocodificador(500, ['error' => 'No se pudo iniciar la búsqueda alternativa.']);
}

$vigenciaCache = 30 * 24 * 60 * 60;

// Modo 1: Geocodificación inversa (lat + lon/lng)
if (isset($_GET['lat']) && (isset($_GET['lon']) || isset($_GET['lng']))) {
    $lat = filter_var($_GET['lat'], FILTER_VALIDATE_FLOAT);
    $lon = filter_var($_GET['lon'] ?? $_GET['lng'], FILTER_VALIDATE_FLOAT);
    if ($lat === false || $lon === false || $lat < -90 || $lat > 90 || $lon < -180 || $lon > 180) {
        responderGeocodificador(400, ['error' => 'Las coordenadas de consulta no son válidas.']);
    }

    $claveCache = hash('sha256', sprintf('rev_v1|%.5f|%.5f', $lat, $lon));
    $archivoCache = $directorioCache . DIRECTORY_SEPARATOR . $claveCache . '.json';
    if (is_file($archivoCache) && filemtime($archivoCache) > time() - $vigenciaCache) {
        $cache = file_get_contents($archivoCache);
        if ($cache !== false && json_decode($cache, true) !== null) {
            echo $cache;
            exit;
        }
    }

    respetarLimiteNominatim($directorioCache);
    $parametros = http_build_query([
        'lat' => $lat,
        'lon' => $lon,
        'format' => 'jsonv2',
        'addressdetails' => 1,
    ]);
    $respuesta = @file_get_contents(
        'https://nominatim.openstreetmap.org/reverse?' . $parametros,
        false,
        crearContextoHttpGeocodificador(8)
    );
    if ($respuesta === false) {
        responderGeocodificador(502, ['error' => 'El servicio alternativo de ubicaciones no respondió.']);
    }
    $dato = json_decode($respuesta, true);
    if (!is_array($dato)) {
        responderGeocodificador(502, ['error' => 'El servicio alternativo devolvió una respuesta inválida.']);
    }
    $feature = isset($dato['error']) ? null : convertirResultadoNominatim($dato);
    $features = $feature !== null ? [$feature] : [];
    $salida = json_encode(['features' => $features], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($salida === false) {
        responderGeocodificador(500, ['error' => 'No se pudieron procesar los resultados del mapa.']);
    }
    @file_put_contents($archivoCache, $salida, LOCK_EX);
    echo $salida;
    exit;
}

// Modo 2: Búsqueda directa por texto (q)
$consulta = trim((string) ($_GET['q'] ?? ''));
if (mb_strlen($consulta, 'UTF-8') < 2 || mb_strlen($consulta, 'UTF-8') > 150) {
    responderGeocodificador(400, ['error' => 'La búsqueda debe tener entre 2 y 150 caracteres.']);
}

$claveCache = hash('sha256', 'v3|' . mb_strtolower($consulta, 'UTF-8'));
$archivoCache = $directorioCache . DIRECTORY_SEPARATOR . $claveCache . '.json';
if (is_file($archivoCache) && filemtime($archivoCache) > time() - $vigenciaCache) {
    $cache = file_get_contents($archivoCache);
    if ($cache !== false && json_decode($cache, true) !== null) {
        echo $cache;
        exit;
    }
}

$consultaGeografica = preg_replace(
    '/^\s*(?:cabañas?|cabanas?|hoteles?|hotel|hostales?|hostal|posadas?|restaurantes?|restaurante|atracciones?|atraccion)\s+(?:(?:de|del|en)\s+)?/iu',
    '',
    $consulta
);
$consultaGeografica = trim((string) preg_replace('/\s+/u', ' ', (string) $consultaGeografica));
$principal = $consultaGeografica !== '' ? $consultaGeografica : $consulta;

$resultadosNominatim = consultarNominatimBusqueda($principal, $directorioCache);
$huboErrorNominatim = $resultadosNominatim === null;
$features = $resultadosNominatim ?? [];

// Si la búsqueda exacta no encontró resultados, relajamos términos y consultamos variantes + Photon en México.
if ($features === []) {
    $variantes = [];
    $limpia = limpiarTerminosGenericos($consulta);
    if ($limpia !== '' && mb_strtolower($limpia, 'UTF-8') !== mb_strtolower($principal, 'UTF-8')) {
        $variantes[] = $limpia;
    }
    $tokens = preg_split('/\s+/u', $limpia !== '' ? $limpia : $principal) ?: [];
    if (count($tokens) >= 2) {
        $sinPrimerToken = trim(implode(' ', array_slice($tokens, 1)));
        $sinUltimoToken = trim(implode(' ', array_slice($tokens, 0, -1)));
        if (mb_strlen($sinPrimerToken, 'UTF-8') >= 3) {
            $variantes[] = $sinPrimerToken;
        }
        if (mb_strlen($sinUltimoToken, 'UTF-8') >= 3) {
            $variantes[] = $sinUltimoToken;
        }
    }

    $listas = [];
    $listas[] = consultarPhotonBusqueda($principal);
    foreach (array_unique($variantes) as $variante) {
        if (mb_strlen($variante, 'UTF-8') < 3) {
            continue;
        }
        $listas[] = consultarPhotonBusqueda($variante);
        $resVar = consultarNominatimBusqueda($variante, $directorioCache);
        if (is_array($resVar) && $resVar !== []) {
            $listas[] = $resVar;
            break;
        }
    }
    $features = combinarFeaturesUnicos($listas);
}

if ($huboErrorNominatim && $features === []) {
    responderGeocodificador(502, ['error' => 'El servicio alternativo de ubicaciones no respondió.']);
}

$salida = json_encode(['features' => $features], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
if ($salida === false) {
    responderGeocodificador(500, ['error' => 'No se pudieron procesar los resultados del mapa.']);
}

if (file_put_contents($archivoCache, $salida, LOCK_EX) === false) {
    error_log('No se pudo guardar la caché del geocodificador.');
}

echo $salida;

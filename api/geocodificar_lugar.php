<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

function responderGeocodificador(int $estado, array $datos): never
{
    http_response_code($estado);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    responderGeocodificador(405, ['error' => 'Método no permitido.']);
}

$consulta = trim((string) ($_GET['q'] ?? ''));
if (mb_strlen($consulta, 'UTF-8') < 3 || mb_strlen($consulta, 'UTF-8') > 150) {
    responderGeocodificador(400, ['error' => 'La búsqueda debe tener entre 3 y 150 caracteres.']);
}

$directorioCache = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'miravia-geocoder-cache';
if (!is_dir($directorioCache) && !mkdir($directorioCache, 0700, true) && !is_dir($directorioCache)) {
    error_log('No se pudo crear el directorio de caché del geocodificador.');
    responderGeocodificador(500, ['error' => 'No se pudo iniciar la búsqueda alternativa.']);
}

$claveCache = hash('sha256', 'v2|' . mb_strtolower($consulta, 'UTF-8'));
$archivoCache = $directorioCache . DIRECTORY_SEPARATOR . $claveCache . '.json';
$vigenciaCache = 30 * 24 * 60 * 60;
if (is_file($archivoCache) && filemtime($archivoCache) > time() - $vigenciaCache) {
    $cache = file_get_contents($archivoCache);
    if ($cache !== false && json_decode($cache, true) !== null) {
        echo $cache;
        exit;
    }
}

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

$consultaGeografica = preg_replace(
    '/^\s*(?:cabañas?|cabanas?|hoteles?|hotel|hostales?|hostal|posadas?|restaurantes?|restaurante|atracciones?|atraccion)\s+(?:(?:de|del|en)\s+)?/iu',
    '',
    $consulta
);
$consultaGeografica = trim((string) preg_replace('/\s+/u', ' ', $consultaGeografica));
$parametros = http_build_query([
    'q' => $consultaGeografica !== '' ? $consultaGeografica : $consulta,
    'format' => 'jsonv2',
    'addressdetails' => 1,
    'countrycodes' => 'mx',
    'limit' => 10,
]);
$protocolo = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
$host = preg_replace('/[^A-Za-z0-9.\-:]/', '', (string) ($_SERVER['HTTP_HOST'] ?? 'localhost'));
$rutaAplicacion = (string) ($_SERVER['SCRIPT_NAME'] ?? '/Miravia/api/geocodificar_lugar.php');
$userAgent = 'Miravia/1.0 (' . $protocolo . '://' . $host . $rutaAplicacion . ')';
$contexto = stream_context_create([
    'http' => [
        'timeout' => 8,
        'ignore_errors' => true,
        'header' => "User-Agent: {$userAgent}\r\nAccept: application/json\r\nAccept-Language: es\r\n",
    ],
]);
$respuesta = @file_get_contents(
    'https://nominatim.openstreetmap.org/search?' . $parametros,
    false,
    $contexto
);

if ($respuesta === false) {
    error_log('El servicio alternativo de geocodificación no respondió.');
    responderGeocodificador(502, ['error' => 'El servicio alternativo de ubicaciones no respondió.']);
}

$resultados = json_decode($respuesta, true);
if (!is_array($resultados)) {
    error_log('El servicio alternativo devolvió una respuesta inválida.');
    responderGeocodificador(502, ['error' => 'El servicio alternativo devolvió una respuesta inválida.']);
}

$features = [];
foreach ($resultados as $resultado) {
    $latitud = filter_var($resultado['lat'] ?? null, FILTER_VALIDATE_FLOAT);
    $longitud = filter_var($resultado['lon'] ?? null, FILTER_VALIDATE_FLOAT);
    if ($latitud === false || $longitud === false) {
        continue;
    }

    $direccion = $resultado['address'] ?? [];
    $nombre = trim((string) ($resultado['name'] ?? ''));
    if ($nombre === '') {
        $nombre = trim(explode(',', (string) ($resultado['display_name'] ?? ''))[0]);
    }
    if ($nombre === '') {
        $nombre = 'Lugar sin nombre';
    }

    $features[] = [
        'geometry' => ['coordinates' => [(float) $longitud, (float) $latitud]],
        'properties' => [
            'name' => $nombre,
            'type' => (string) ($resultado['addresstype'] ?? ''),
            'osm_value' => (string) ($resultado['category'] ?? ''),
            'city' => (string) ($direccion['city'] ?? $direccion['town'] ?? $direccion['village'] ?? ''),
            'district' => (string) ($direccion['suburb'] ?? $direccion['city_district'] ?? ''),
            'county' => (string) ($direccion['county'] ?? $direccion['municipality'] ?? ''),
            'state' => (string) ($direccion['state'] ?? ''),
            'country' => (string) ($direccion['country'] ?? 'México'),
        ],
    ];
}

$salida = json_encode(['features' => $features], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
if ($salida === false) {
    responderGeocodificador(500, ['error' => 'No se pudieron procesar los resultados del mapa.']);
}

if (file_put_contents($archivoCache, $salida, LOCK_EX) === false) {
    error_log('No se pudo guardar la caché del geocodificador.');
}

echo $salida;

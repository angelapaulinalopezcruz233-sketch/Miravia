<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function responderRutasGoogle(int $estado, array $respuesta): void
{
    http_response_code($estado);
    echo json_encode($respuesta, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function obtenerClaveGoogle(string $nombre): string
{
    $valor = getenv($nombre);
    if ($valor === false || trim($valor) === '') {
        $valor = $_SERVER[$nombre] ?? '';
    }
    return trim((string) $valor);
}

function puntoGoogle(array $punto): array
{
    return [
        'location' => [
            'latLng' => [
                'latitude' => (float) $punto[0],
                'longitude' => (float) $punto[1],
            ],
        ],
    ];
}

function llamarRutasGoogle(string $clave, array $solicitud, string $mascara): array
{
    $cuerpo = json_encode($solicitud, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($cuerpo === false) {
        responderRutasGoogle(500, ['error' => 'No se pudo preparar la consulta de rutas.']);
    }

    $curl = curl_init('https://routes.googleapis.com/directions/v2:computeRoutes');
    if ($curl === false) {
        responderRutasGoogle(500, ['error' => 'No se pudo iniciar la consulta de rutas.']);
    }
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 20,
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/json',
            'X-Goog-Api-Key: ' . $clave,
            'X-Goog-FieldMask: ' . $mascara,
        ],
        CURLOPT_POSTFIELDS => $cuerpo,
    ]);

    $contenido = curl_exec($curl);
    $errorCurl = curl_error($curl);
    $estadoHttp = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
    curl_close($curl);

    if (!is_string($contenido)) {
        error_log('Google Routes API no respondió: ' . $errorCurl);
        responderRutasGoogle(502, ['error' => 'Google Maps no respondió. Comprueba tu conexión e inténtalo de nuevo.']);
    }

    $datos = json_decode($contenido, true);
    if (!is_array($datos)) {
        error_log('Google Routes API devolvió JSON inválido.');
        responderRutasGoogle(502, ['error' => 'Google Maps devolvió una respuesta inválida.']);
    }

    if ($estadoHttp < 200 || $estadoHttp >= 300) {
        $codigo = (string) ($datos['error']['status'] ?? '');
        if (in_array($codigo, ['NOT_FOUND', 'ZERO_RESULTS'], true)) {
            return ['routes' => []];
        }
        error_log('Google Routes API rechazó la solicitud: ' . ($codigo !== '' ? $codigo : $estadoHttp));
        responderRutasGoogle(502, [
            'error' => 'Google Maps no pudo calcular esta opción. Revisa la clave, Routes API y la facturación.',
            'code' => $codigo,
        ]);
    }

    return $datos;
}

function segundosDeRuta(array $ruta): int
{
    $duracion = (string) ($ruta['duration'] ?? '');
    if (preg_match('/^([0-9]+(?:\.[0-9]+)?)s$/', $duracion, $coincidencias) !== 1) {
        return 0;
    }
    return (int) round((float) $coincidencias[1]);
}

function rutaTieneAutobus(array $ruta): bool
{
    foreach (($ruta['legs'] ?? []) as $tramo) {
        foreach (($tramo['steps'] ?? []) as $paso) {
            $linea = $paso['transitDetails']['transitLine'] ?? [];
            $tipo = strtoupper((string) ($linea['vehicle']['type'] ?? ''));
            if (in_array($tipo, ['BUS', 'INTERCITY_BUS', 'TROLLEYBUS'], true)) {
                return true;
            }
        }
    }
    return false;
}

function autobusesDeRuta(array $ruta): array
{
    $lineas = [];
    foreach (($ruta['legs'] ?? []) as $tramo) {
        foreach (($tramo['steps'] ?? []) as $paso) {
            $detalle = $paso['transitDetails'] ?? null;
            if (!is_array($detalle)) {
                continue;
            }
            $linea = $detalle['transitLine'] ?? [];
            $tipo = strtoupper((string) ($linea['vehicle']['type'] ?? ''));
            if (!in_array($tipo, ['BUS', 'INTERCITY_BUS', 'TROLLEYBUS'], true)) {
                continue;
            }
            $nombre = trim((string) ($linea['nameShort'] ?? $linea['name'] ?? ''));
            if ($nombre !== '' && !in_array($nombre, $lineas, true)) {
                $lineas[] = $nombre;
            }
        }
    }
    return $lineas;
}

function consultarRutasConduccion(string $clave, array $puntos): array
{
    $solicitud = [
        'origin' => puntoGoogle($puntos[0]),
        'destination' => puntoGoogle($puntos[count($puntos) - 1]),
        'travelMode' => 'DRIVE',
        'routingPreference' => 'TRAFFIC_AWARE',
        'departureTime' => gmdate('Y-m-d\TH:i:s\Z'),
        'computeAlternativeRoutes' => count($puntos) === 2,
        'languageCode' => 'es-MX',
        'units' => 'METRIC',
        'polylineQuality' => 'OVERVIEW',
    ];

    if (count($puntos) > 2) {
        $solicitud['intermediates'] = array_map('puntoGoogle', array_slice($puntos, 1, -1));
    }

    $datos = llamarRutasGoogle(
        $clave,
        $solicitud,
        'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline,routes.routeLabels'
    );
    $rutas = [];
    foreach (($datos['routes'] ?? []) as $indice => $ruta) {
        $polilinea = $ruta['polyline']['encodedPolyline'] ?? '';
        $distancia = $ruta['distanceMeters'] ?? null;
        $duracion = segundosDeRuta($ruta);
        if (!is_string($polilinea) || $polilinea === '' || !is_numeric($distancia) || $duracion <= 0) {
            continue;
        }
        $etiquetas = is_array($ruta['routeLabels'] ?? null) ? $ruta['routeLabels'] : [];
        $rutas[] = [
            'distanceMeters' => (int) $distancia,
            'durationSeconds' => $duracion,
            'encodedPolylines' => [$polilinea],
            'busLines' => [],
            'label' => in_array('DEFAULT_ROUTE', $etiquetas, true) || $indice === 0
                ? 'Ruta principal'
                : 'Ruta alternativa ' . $indice,
        ];
    }
    return $rutas;
}

function consultarTramoAutobus(string $clave, array $origen, array $destino, int $horaSalida): array
{
    $datos = llamarRutasGoogle($clave, [
        'origin' => puntoGoogle($origen),
        'destination' => puntoGoogle($destino),
        'travelMode' => 'TRANSIT',
        'departureTime' => gmdate('Y-m-d\TH:i:s\Z', $horaSalida),
        'transitPreferences' => [
            'allowedTravelModes' => ['BUS'],
            'routingPreference' => 'FEWER_TRANSFERS',
        ],
        'languageCode' => 'es-MX',
        'units' => 'METRIC',
        'polylineQuality' => 'OVERVIEW',
    ], 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline,routes.legs.steps.transitDetails');

    $candidatos = [];
    foreach (($datos['routes'] ?? []) as $ruta) {
        $lineas = autobusesDeRuta($ruta);
        $polilinea = $ruta['polyline']['encodedPolyline'] ?? '';
        $distancia = $ruta['distanceMeters'] ?? null;
        $duracion = segundosDeRuta($ruta);
        if (!rutaTieneAutobus($ruta) || !is_string($polilinea) || $polilinea === '' ||
            !is_numeric($distancia) || $duracion <= 0) {
            continue;
        }
        $candidatos[] = [
            'distanceMeters' => (int) $distancia,
            'durationSeconds' => $duracion,
            'encodedPolylines' => [$polilinea],
            'busLines' => $lineas,
        ];
    }

    usort($candidatos, static fn(array $a, array $b): int => $a['durationSeconds'] <=> $b['durationSeconds']);
    return array_slice($candidatos, 0, 3);
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET' && ($_GET['config'] ?? '') === 'map') {
    $claveMapa = obtenerClaveGoogle('GOOGLE_MAPS_BROWSER_API_KEY');
    if ($claveMapa === '') {
        responderRutasGoogle(503, ['error' => 'Falta configurar la clave pública restringida de Google Maps JavaScript API.']);
    }
    responderRutasGoogle(200, ['mapKey' => $claveMapa]);
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: GET, POST');
    responderRutasGoogle(405, ['error' => 'Método no permitido.']);
}

if (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'XMLHttpRequest') {
    responderRutasGoogle(403, ['error' => 'La consulta de rutas debe enviarse desde MIRAVIA.']);
}

$claveRutas = obtenerClaveGoogle('GOOGLE_MAPS_ROUTES_API_KEY');
if ($claveRutas === '') {
    responderRutasGoogle(503, ['error' => 'Falta configurar GOOGLE_MAPS_ROUTES_API_KEY en Apache.']);
}

$cuerpo = file_get_contents('php://input');
if (!is_string($cuerpo) || strlen($cuerpo) > 16384) {
    responderRutasGoogle(413, ['error' => 'La consulta de rutas es demasiado grande.']);
}
$entrada = json_decode($cuerpo, true);
if (!is_array($entrada)) {
    responderRutasGoogle(400, ['error' => 'La consulta de rutas no es válida.']);
}

$modo = (string) ($entrada['mode'] ?? '');
$puntosEntrada = $entrada['points'] ?? null;
if (!in_array($modo, ['DRIVE', 'TRANSIT'], true) || !is_array($puntosEntrada) ||
    count($puntosEntrada) < 2 || count($puntosEntrada) > 11) {
    responderRutasGoogle(400, ['error' => 'Se requieren entre 2 y 11 puntos y un modo de ruta válido.']);
}

$puntos = [];
foreach ($puntosEntrada as $punto) {
    if (!is_array($punto) || !isset($punto[0], $punto[1]) ||
        !is_numeric($punto[0]) || !is_numeric($punto[1])) {
        responderRutasGoogle(400, ['error' => 'Las coordenadas de la ruta no son válidas.']);
    }
    $latitud = (float) $punto[0];
    $longitud = (float) $punto[1];
    if (!is_finite($latitud) || !is_finite($longitud) ||
        $latitud < 14 || $latitud > 33 || $longitud < -119 || $longitud > -86) {
        responderRutasGoogle(400, ['error' => 'Las rutas de MIRAVIA deben estar dentro de México.']);
    }
    $puntos[] = [$latitud, $longitud];
}

if ($modo === 'DRIVE') {
    responderRutasGoogle(200, ['routes' => consultarRutasConduccion($claveRutas, $puntos)]);
}

$segmentos = [];
$horaSalida = time();
foreach (array_slice($puntos, 1) as $indice => $destino) {
    $opcionesTramo = consultarTramoAutobus($claveRutas, $puntos[$indice], $destino, $horaSalida);
    if ($opcionesTramo === []) {
        responderRutasGoogle(200, ['routes' => []]);
    }
    $segmentos[] = $opcionesTramo;
    $horaSalida += $opcionesTramo[0]['durationSeconds'];
}

$cantidadAlternativas = count($puntos) === 2 ? count($segmentos[0]) : 1;
$rutasAutobus = [];
for ($indiceAlternativa = 0; $indiceAlternativa < $cantidadAlternativas; $indiceAlternativa++) {
    $lineas = [];
    $polilineas = [];
    $distanciaTotal = 0;
    $duracionTotal = 0;
    foreach ($segmentos as $opcionesTramo) {
        $tramo = $opcionesTramo[$indiceAlternativa] ?? $opcionesTramo[0];
        $distanciaTotal += $tramo['distanceMeters'];
        $duracionTotal += $tramo['durationSeconds'];
        $polilineas = array_merge($polilineas, $tramo['encodedPolylines']);
        foreach ($tramo['busLines'] as $linea) {
            if (!in_array($linea, $lineas, true)) {
                $lineas[] = $linea;
            }
        }
    }
    $rutasAutobus[] = [
        'distanceMeters' => $distanciaTotal,
        'durationSeconds' => $duracionTotal,
        'encodedPolylines' => $polilineas,
        'busLines' => $lineas,
        'label' => $indiceAlternativa === 0 ? 'Ruta principal' : 'Ruta alternativa ' . $indiceAlternativa,
    ];
}

responderRutasGoogle(200, ['routes' => $rutasAutobus]);

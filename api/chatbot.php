<?php
declare(strict_types=1);

session_start();
require_once __DIR__ . '/db.php';

header('Content-Type: application/json; charset=utf-8');

function normalizarAsistente(string $texto): string
{
    $texto = mb_strtolower(trim($texto), 'UTF-8');
    $texto = strtr($texto, [
        'á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u',
        'ü' => 'u', 'ñ' => 'n',
    ]);
    return preg_replace('/[^a-z0-9\s]/', ' ', $texto) ?? '';
}

function contieneAsistente(string $texto, array $palabras): bool
{
    foreach ($palabras as $palabra) {
        if (str_contains($texto, normalizarAsistente($palabra))) {
            return true;
        }
    }
    return false;
}

function rutaPlanificadorMunicipio(array $municipio): string
{
    $parametros = [
        'estado' => normalizarAsistente((string) $municipio['estado']),
        'municipio' => (string) $municipio['nombre'],
        'lugar' => (string) $municipio['nombre'],
        'paso' => '1',
    ];

    if (normalizarAsistente((string) $municipio['nombre']) === 'guelatao de juarez') {
        $parametros['region'] = 'Sierra Norte';
        $parametros['lat'] = '17.317';
        $parametros['lon'] = '-96.497';
    }

    return 'vista/viaje/armar-viaje.html?' . http_build_query($parametros);
}

try {
    $pdo = conectarBaseDatos();

    $estados = $pdo->query(
        'SELECT nombre, slug, capital, descripcion
         FROM estados
         WHERE activo = 1
         ORDER BY nombre'
    )->fetchAll();

    $municipios = $pdo->query(
        'SELECT m.nombre, e.nombre AS estado
         FROM municipios m
         JOIN estados e ON e.id = m.estado_id
         ORDER BY e.nombre, m.nombre'
    )->fetchAll();

    $establecimientos = $pdo->query(
        'SELECT e.nombre, e.tipo, e.descripcion, e.direccion,
                e.precio_desde, e.calificacion_promedio, e.activo,
                es.nombre AS estado, m.nombre AS municipio
         FROM establecimientos e
         JOIN estados es ON es.id = e.estado_id
         LEFT JOIN municipios m ON m.id = e.municipio_id
         ORDER BY es.nombre, e.nombre'
    )->fetchAll();

    $atracciones = $pdo->query(
        'SELECT a.nombre, a.tipo, a.descripcion, e.nombre AS estado
         FROM atracciones a
         JOIN estados e ON e.id = a.estado_id
         ORDER BY e.nombre, a.nombre'
    )->fetchAll();

    $contexto = [
        'estados' => $estados,
        'municipios' => $municipios,
        'establecimientos' => $establecimientos,
        'atracciones' => $atracciones,
        'modulos' => [
            'Explorar destinos',
            'Mapa interactivo',
            'Hoteles',
            'Restaurantes',
            'Armar viaje',
            'Mis viajes',
            'Favoritos',
            'Reservaciones',
            'Comisiones',
            'Estado de cuenta',
            'Reportes',
            'Administración de lugares',
        ],
    ];

    $usuarioId = isset($_SESSION['usuario_id']) ? (int) $_SESSION['usuario_id'] : 0;
    $rolId = isset($_SESSION['rol_id']) ? (int) $_SESSION['rol_id'] : 0;

    if ($usuarioId > 0) {
        $conteoReservas = $pdo->prepare(
            'SELECT COUNT(*) FROM reservaciones WHERE usuario_id = :usuario_id'
        );
        $conteoReservas->execute(['usuario_id' => $usuarioId]);
        $contexto['sesion'] = [
            'autenticada' => true,
            'rol_id' => $rolId,
            'reservaciones' => (int) $conteoReservas->fetchColumn(),
        ];
    } else {
        $contexto['sesion'] = [
            'autenticada' => false,
            'reservaciones' => 0,
        ];
    }

    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        echo json_encode(['ok' => true, 'contexto' => $contexto], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);
        echo json_encode(['ok' => false, 'error' => 'Método no permitido'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $entrada = json_decode(file_get_contents('php://input'), true);
    $pregunta = trim((string) ($entrada['pregunta'] ?? ''));
    if ($pregunta === '') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Escribe una pregunta'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $texto = normalizarAsistente($pregunta);
    $respuesta = '';
    $redirigir = null;
    $botonRedireccion = null;
    $preguntarRedireccion = false;

    $esConfirmacionSi = preg_match('/^(si|si quiero|llevame|llévame|adelante)$/u', $texto) === 1;
    $esConfirmacionNo = preg_match('/^(no|no gracias|no quiero|ahora no)$/u', $texto) === 1;

    if ($esConfirmacionSi) {
        if (!empty($_SESSION['chatbot_destino'])) {
            $redirigir = (string) $_SESSION['chatbot_destino'];
            $botonRedireccion = (string) ($_SESSION['chatbot_destino_boton'] ?? 'Visitar destino');
            $respuesta = '¡Claro! Pulsa el botón para comenzar a planear tu visita.';
            unset($_SESSION['chatbot_destino']);
            unset($_SESSION['chatbot_destino_boton']);
        }
    } elseif ($esConfirmacionNo) {
        if (!empty($_SESSION['chatbot_destino'])) {
            unset($_SESSION['chatbot_destino']);
            unset($_SESSION['chatbot_destino_boton']);
            $respuesta = 'Entendido. Puedes seguir preguntándome sobre cualquier otro destino o lugar.';
        }
    }
    if (!$esConfirmacionSi && !$esConfirmacionNo) {
        unset($_SESSION['chatbot_destino']);
        unset($_SESSION['chatbot_destino_boton']);
    }

    if ($respuesta === '') {
        $municipioSolicitado = null;
        $municipiosOrdenados = $municipios;
        usort($municipiosOrdenados, static fn(array $a, array $b): int =>
            strlen((string) $b['nombre']) <=> strlen((string) $a['nombre'])
        );
        foreach ($municipiosOrdenados as $municipio) {
            $nombreNormalizado = normalizarAsistente((string) $municipio['nombre']);
            if ($nombreNormalizado !== '' && str_contains($texto, $nombreNormalizado)) {
                $municipioSolicitado = $municipio;
                break;
            }
        }
        if ($municipioSolicitado === null && str_contains($texto, 'guelatao')) {
            $municipioSolicitado = ['nombre' => 'Guelatao de Juárez', 'estado' => 'Oaxaca'];
        }

        $tiposSolicitados = [];
        if (contieneAsistente($texto, ['comedor', 'comida', 'restaurante', 'comer', 'cenar'])) {
            $tiposSolicitados[] = 'restaurante';
        }
        if (contieneAsistente($texto, ['hotel', 'hoyele', 'hoyeles', 'hotele', 'hospedaje', 'dormir'])) {
            $tiposSolicitados[] = 'hotel';
        }

        if ($municipioSolicitado !== null && $tiposSolicitados !== []) {
            $lugaresSolicitados = array_values(array_filter(
                $establecimientos,
                static function (array $lugar) use ($municipioSolicitado, $tiposSolicitados): bool {
                    $municipioPedido = normalizarAsistente((string) $municipioSolicitado['nombre']);
                    $municipioLugar = normalizarAsistente((string) ($lugar['municipio'] ?? ''));
                    $direccion = normalizarAsistente((string) ($lugar['direccion'] ?? ''));
                    return in_array((string) $lugar['tipo'], $tiposSolicitados, true)
                        && (int) $lugar['activo'] === 1
                        && ($municipioLugar === $municipioPedido || str_contains($direccion, $municipioPedido));
                }
            ));

            $tiposTexto = in_array('restaurante', $tiposSolicitados, true) ? 'comedores' : 'hoteles';
            if (count($tiposSolicitados) > 1) {
                $tiposTexto = 'comedores y hoteles';
            }
            $nombreMunicipio = (string) $municipioSolicitado['nombre'];
            if ($lugaresSolicitados !== []) {
                $lista = array_map(
                    static function (array $lugar): string {
                        $detalle = (string) $lugar['nombre'];
                        if (!empty($lugar['direccion'])) {
                            $detalle .= ' — ' . $lugar['direccion'];
                        }
                        if ($lugar['precio_desde'] !== null) {
                            $detalle .= ' — desde $' . number_format((float) $lugar['precio_desde'], 2) . ' MXN';
                        }
                        return '• ' . $detalle;
                    },
                    $lugaresSolicitados
                );
                $respuesta = "Estos son todos los {$tiposTexto} registrados en {$nombreMunicipio}:\n"
                    . implode("\n", $lista);
            } else {
                $respuesta = "No tengo {$tiposTexto} activos registrados en {$nombreMunicipio}.";
            }
            $respuesta .= "\n¿Quieres que te lleve a planear tu visita a {$nombreMunicipio}?";
            $_SESSION['chatbot_destino'] = rutaPlanificadorMunicipio($municipioSolicitado);
            $_SESSION['chatbot_destino_boton'] =
                normalizarAsistente($nombreMunicipio) === 'guelatao de juarez'
                    ? 'Visitar Guelatao'
                    : 'Visitar ' . $nombreMunicipio;
            $preguntarRedireccion = true;
        }
    }

    if ($respuesta === '') {
        $coincidenciasLugar = [];

        foreach ($municipios as $municipio) {
            $nombreMunicipio = normalizarAsistente((string) $municipio['nombre']);
            $estadoMunicipio = normalizarAsistente((string) $municipio['estado']);
            if ($nombreMunicipio !== '' && str_contains($texto, $nombreMunicipio)) {
                $coincidenciasLugar[] = [
                    'tipo' => 'Municipio',
                    'nombre' => $municipio['nombre'],
                    'estado' => $municipio['estado'],
                    'ruta' => 'vista/estados/estado.html?estado=' . rawurlencode($estadoMunicipio)
                        . '&municipio=' . rawurlencode($municipio['nombre']),
                ];
            }

            $palabrasMunicipio = array_filter(explode(' ', $nombreMunicipio));
            foreach ($palabrasMunicipio as $palabraMunicipio) {
                if (strlen($palabraMunicipio) >= 5 && str_contains($texto, $palabraMunicipio)) {
                    $coincidenciasLugar[] = [
                        'tipo' => 'Municipio',
                        'nombre' => $municipio['nombre'],
                        'estado' => $municipio['estado'],
                        'ruta' => 'vista/estados/estado.html?estado=' . rawurlencode($estadoMunicipio)
                            . '&municipio=' . rawurlencode($municipio['nombre']),
                    ];
                    break;
                }
            }
        }

        foreach ($establecimientos as $establecimiento) {
            $nombreEstablecimiento = normalizarAsistente((string) $establecimiento['nombre']);
            if ($nombreEstablecimiento !== '' && str_contains($texto, $nombreEstablecimiento)) {
                $coincidenciasLugar[] = [
                    'tipo' => ucfirst((string) $establecimiento['tipo']),
                    'nombre' => $establecimiento['nombre'],
                    'estado' => $establecimiento['estado'],
                    'municipio' => $establecimiento['municipio'],
                    'direccion' => $establecimiento['direccion'],
                    'precio' => $establecimiento['precio_desde'],
                    'ruta' => 'vista/pagina/hoteles.html',
                ];
            }
        }

        foreach ($atracciones as $atraccion) {
            $nombreAtraccion = normalizarAsistente((string) $atraccion['nombre']);
            if ($nombreAtraccion !== '' && str_contains($texto, $nombreAtraccion)) {
                $coincidenciasLugar[] = [
                    'tipo' => $atraccion['tipo'] ?: 'Atracción',
                    'nombre' => $atraccion['nombre'],
                    'estado' => $atraccion['estado'],
                    'ruta' => 'vista/estados/estado.html?estado='
                        . rawurlencode(normalizarAsistente($atraccion['estado'])),
                ];
            }
        }

        if ($coincidenciasLugar) {
            $coincidenciasLugar = array_values(array_unique(
                $coincidenciasLugar,
                SORT_REGULAR
            ));
            $lugar = $coincidenciasLugar[0];
            $respuesta = $lugar['tipo'] . ': ' . $lugar['nombre'] . '.';
            if (!empty($lugar['municipio'])) {
                $respuesta .= ' Está en el municipio de ' . $lugar['municipio'] . ', '
                    . $lugar['estado'] . '.';
            } else {
                $respuesta .= ' Se encuentra en ' . $lugar['estado'] . '.';
            }
            if (!empty($lugar['direccion'])) {
                $respuesta .= ' Dirección: ' . $lugar['direccion'] . '.';
            }
            if (isset($lugar['precio']) && $lugar['precio'] !== null) {
                $respuesta .= ' Precio desde $' . number_format((float) $lugar['precio'], 2) . ' MXN.';
            }
            $respuesta .= ' ¿Quieres que te lleve hasta esta ubicación?';
            $_SESSION['chatbot_destino'] = $lugar['ruta'];
            $preguntarRedireccion = true;
        }
    }

    if ($respuesta === '') {
    if (contieneAsistente($texto, ['hola', 'buenas', 'que tal'])) {
        $respuesta = '¡Hola! Soy MIRI, tu asistente de MIRAVIA. Puedo orientarte sobre destinos, lugares, hoteles, restaurantes, reservaciones y todas las funciones del sistema.';
    } elseif (contieneAsistente($texto, ['que puedes hacer', 'que sabes', 'ayuda', 'funciones'])) {
        $respuesta = "Con gusto te explico las funciones disponibles:\n"
            . "• Explorar estados y municipios\n"
            . "• Consultar hoteles, restaurantes y atracciones\n"
            . "• Buscar lugares en el mapa\n"
            . "• Crear tu plan de viaje y guardar favoritos\n"
            . "• Consultar y cancelar reservaciones\n"
            . "• Administrar establecimientos, comisiones y reportes según tu rol";
    } elseif (contieneAsistente($texto, ['estados', 'destinos', 'a donde puedo viajar'])) {
        $nombres = array_column($estados, 'nombre');
        $respuesta = 'MIRAVIA tiene información activa para ' . count($nombres)
            . ' estados. Algunos disponibles son: ' . implode(', ', array_slice($nombres, 0, 12))
            . '. Puedes abrir el explorador y elegir el estado que quieras.';
    } elseif (contieneAsistente($texto, ['municipios'])) {
        $municipiosTexto = array_slice(array_map(
            fn(array $municipio): string => $municipio['nombre'] . ' (' . $municipio['estado'] . ')',
            $municipios
        ), 0, 15);
        $respuesta = 'Tengo registrados municipios como: ' . implode(', ', $municipiosTexto)
            . '. También puedes buscarlos dentro de la página de cada estado.';
    } elseif (contieneAsistente($texto, ['hotel', 'hospedaje', 'dormir'])) {
        $hoteles = array_values(array_filter(
            $establecimientos,
            fn(array $lugar): bool => $lugar['tipo'] === 'hotel' && (int) $lugar['activo'] === 1
        ));
        if ($hoteles) {
            $lista = array_slice(array_map(
                fn(array $hotel): string => $hotel['nombre'] . ' — ' . ($hotel['municipio'] ?? $hotel['estado'])
                    . ' (' . (is_null($hotel['precio_desde']) ? 'precio por confirmar' : '$' . number_format((float) $hotel['precio_desde'], 2) . ' MXN') . ')',
                $hoteles
            ), 0, 8);
            $respuesta = "Estos son algunos hoteles registrados ahora:\n• " . implode("\n• ", $lista)
                . "\nPuedes abrir Hospedaje para aplicar filtros y reservar.";
        } else {
            $respuesta = 'Actualmente no hay hoteles activos registrados. Puedes dar de alta uno si tienes permisos de propietario o administrador.';
        }
    } elseif (contieneAsistente($texto, ['comida', 'restaurante', 'cenar', 'comer'])) {
        $restaurantes = array_values(array_filter(
            $establecimientos,
            fn(array $lugar): bool => $lugar['tipo'] === 'restaurante' && (int) $lugar['activo'] === 1
        ));
        if ($restaurantes) {
            $lista = array_slice(array_map(
                fn(array $restaurante): string => $restaurante['nombre'] . ' — ' . ($restaurante['municipio'] ?? $restaurante['estado']),
                $restaurantes
            ), 0, 8);
            $respuesta = "Estos restaurantes están registrados:\n• " . implode("\n• ", $lista)
                . "\nPuedes explorar más opciones en la sección Comida.";
        } else {
            $respuesta = 'Ahora mismo no hay restaurantes activos registrados.';
        }
    } elseif (contieneAsistente($texto, ['atracciones', 'lugares turisticos', 'que visitar', 'que conocer'])) {
        $lista = array_slice(array_map(
            fn(array $atraccion): string => $atraccion['nombre'] . ' (' . $atraccion['estado'] . ')',
            $atracciones
        ), 0, 12);
        $respuesta = $lista
            ? "Algunas atracciones disponibles son:\n• " . implode("\n• ", $lista)
            : 'Todavía no hay atracciones registradas.';
    } elseif (contieneAsistente($texto, ['reservar', 'reservacion', 'reserva'])) {
        $respuesta = 'Para reservar entra a Hoteles o Restaurantes, abre el lugar que te interesa y elige “Reservar”.';
        if ($usuarioId > 0) {
            $respuesta .= ' Según tu sesión, tienes ' . $contexto['sesion']['reservaciones'] . ' reservación(es). Puedes consultarlas en “Mis viajes”.';
        } else {
            $respuesta .= ' Debes iniciar sesión para registrar la reservación.';
        }
    } elseif (contieneAsistente($texto, ['mis viajes', 'favorito', 'guardados', 'itinerario', 'plan'])) {
        $respuesta = 'En “Mis viajes” puedes revisar tus favoritos, el plan de viaje y las reservaciones. '
            . 'Los favoritos y el plan también se guardan localmente en tu navegador.';
    } elseif (contieneAsistente($texto, ['comision', 'propietario', 'estado de cuenta', 'reportes'])) {
        $respuesta = 'Las funciones de propietarios incluyen establecimientos, reservaciones, comisiones, estado de cuenta y reportes.';
    } elseif (contieneAsistente($texto, ['administrar', 'administrador', 'lugares'])) {
        $respuesta = 'La sección de administración permite agregar, actualizar o publicar lugares según los permisos del usuario administrador.';
    } elseif (contieneAsistente($texto, ['gracias', 'perfecto', 'excelente'])) {
        $respuesta = 'Con gusto. Si quieres seguir planeando, dime qué estado, hotel, restaurante o actividad te interesa.';
    } else {
        $coincidencias = [];
        foreach ($estados as $estado) {
            if (str_contains($texto, normalizarAsistente($estado['nombre'])) || str_contains($texto, normalizarAsistente($estado['slug']))) {
                $coincidencias[] = $estado;
            }
        }

        if ($coincidencias) {
            $estado = $coincidencias[0];
            $municipiosEstado = array_values(array_filter(
                $municipios,
                fn(array $municipio): bool => $municipio['estado'] === $estado['nombre']
            ));
            $nombresMunicipios = array_slice(array_column($municipiosEstado, 'nombre'), 0, 8);
            $lugaresEstado = array_values(array_filter(
                $atracciones,
                fn(array $atraccion): bool => $atraccion['estado'] === $estado['nombre']
            ));
            $respuesta = $estado['nombre'] . ' tiene capital en ' . ($estado['capital'] ?: 'dato por confirmar') . '.';
            if ($nombresMunicipios) {
                $respuesta .= ' Algunos municipios registrados son: ' . implode(', ', $nombresMunicipios) . '.';
            }
            if ($lugaresEstado) {
                $respuesta .= ' Atracciones relacionadas: ' . implode(', ', array_slice(array_column($lugaresEstado, 'nombre'), 0, 8)) . '.';
            }
            $respuesta .= ' Puedes abrir su página desde el explorador de destinos.';
        } else {
            $respuesta = 'Puedo ayudarte mejor si me indicas si buscas un estado, municipio, hotel, restaurante, atracción, reservación o una función del sistema.';
        }
    }
    }

    echo json_encode([
        'ok' => true,
        'respuesta' => $respuesta,
        'nombre' => 'MIRI',
        'redirigir' => $redirigir,
        'boton_redireccion' => $botonRedireccion,
        'preguntar_redireccion' => $preguntarRedireccion,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $error) {
    error_log('Error en chatbot.php: ' . $error->getMessage());
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'error' => 'MIRI no pudo consultar la información del sistema.',
    ], JSON_UNESCAPED_UNICODE);
}

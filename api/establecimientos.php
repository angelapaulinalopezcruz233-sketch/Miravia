<?php
/**
 * =====================================================================
 * ENDPOINT: /api/establecimientos.php
 * =====================================================================
 * Descripción: API para obtener la información de los establecimientos
 *              (hoteles, restaurantes, atracciones) de un propietario.
 * 
 * Método: GET
 * 
 * Lista los establecimientos del propietario autenticado.
 * Parámetro opcional (Query String):
 * - accion (string): 'listar' (por defecto)
 * 
 * Ejemplo de uso:
 * /api/establecimientos.php?accion=listar
 * =====================================================================
 */

declare(strict_types=1);

// Incluimos el archivo de conexión a la base de datos
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/sesion_propietario.php';

// Indicamos que la respuesta será en formato JSON con codificación UTF-8
header('Content-Type: application/json; charset=utf-8');

// ==========================================
// 1. RECOLECCIÓN DE PARÁMETROS
// ==========================================

$accion = trim((string) ($_GET['accion'] ?? 'listar'));
$propietarioId = obtenerPropietarioSesion();
if ($propietarioId === null) {
    http_response_code(401);
    echo json_encode(['ok' => false, 'error' => 'Inicia sesión para consultar tus establecimientos.'], JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    // ==========================================
    // 2. CONEXIÓN A LA BASE DE DATOS
    // ==========================================
    $pdo = conectarBaseDatos();

    // ==========================================
    // 3. LÓGICA DE LA ACCIÓN
    // ==========================================
    if ($accion === 'listar') {
        
        /**
         * Consulta SQL:
         * - Selecciona los datos del establecimiento.
         * - Hace LEFT JOIN con 'estados' y 'municipios' para obtener los nombres en lugar de los IDs.
         * - Usa una subconsulta para contar cuántas reservaciones tiene cada establecimiento.
         * - Filtra por el propietario de la sesión actual.
         */
        $sql = 'SELECT 
                    e.id, 
                    e.nombre, 
                    e.tipo, 
                    e.direccion,
                    e.lat,
                    e.lng,
                    e.comision_porcentaje AS comision,
                    e.calificacion_promedio AS calificacion,
                    e.imagen_principal AS imagen,
                    e.activo,
                    e.descripcion,
                    e.direccion,
                    e.lat,
                    e.lng,
                    e.estado_id,
                    e.municipio_id,
                    es.nombre AS estado,
                    m.nombre AS municipio,
                    (SELECT COUNT(*) FROM reservaciones r WHERE r.establecimiento_id = e.id) AS reservaciones
                FROM establecimientos e
                LEFT JOIN estados es ON es.id = e.estado_id
                LEFT JOIN municipios m ON m.id = e.municipio_id
                WHERE e.propietario_id = :propietario_id
                ORDER BY e.id ASC';
                
        $stmt = $pdo->prepare($sql);
        $stmt->execute(['propietario_id' => $propietarioId]);
        $establecimientos = $stmt->fetchAll();

        if ($establecimientos !== []) {
            $ids = array_column($establecimientos, 'id');
            $marcadores = implode(',', array_fill(0, count($ids), '?'));
            $stmtImagenes = $pdo->prepare(
                "SELECT establecimiento_id, ruta
                 FROM establecimiento_imagenes
                 WHERE establecimiento_id IN ($marcadores)
                 ORDER BY orden, id"
            );
            $stmtImagenes->execute($ids);

            $imagenesPorEstablecimiento = [];
            foreach ($stmtImagenes->fetchAll() as $imagen) {
                $imagenesPorEstablecimiento[$imagen['establecimiento_id']][] = $imagen['ruta'];
            }
            foreach ($establecimientos as &$establecimiento) {
                $establecimiento['imagenes'] = $imagenesPorEstablecimiento[$establecimiento['id']] ?? [];
                $establecimiento['activo'] = (bool) $establecimiento['activo'];
            }
            unset($establecimiento);
        }

        // Devolvemos la respuesta exitosa en formato JSON
        echo json_encode([
            'ok' => true,
            'total' => count($establecimientos),
            'establecimientos' => $establecimientos
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    } elseif ($accion === 'obtener') {
        $id = isset($_GET['id']) ? (int) $_GET['id'] : 0;
        if ($id <= 0) {
            http_response_code(400);
            echo json_encode(['error' => 'Falta el identificador del establecimiento.'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $sql = 'SELECT e.id, e.nombre, e.tipo, e.comision_porcentaje,
                       e.calificacion_promedio, e.imagen_principal, e.activo,
                       e.descripcion, e.direccion, e.lat, e.lng,
                       e.estado_id, e.municipio_id,
                       es.nombre AS estado, m.nombre AS municipio
                FROM establecimientos e
                LEFT JOIN estados es ON es.id = e.estado_id
                LEFT JOIN municipios m ON m.id = e.municipio_id
                WHERE e.id = :id AND e.propietario_id = :propietario_id
                LIMIT 1';
        $stmt = $pdo->prepare($sql);
        $stmt->execute(['id' => $id, 'propietario_id' => $propietarioId]);
        $establecimiento = $stmt->fetch();

        if (!$establecimiento) {
            http_response_code(404);
            echo json_encode(['error' => 'Establecimiento no encontrado.'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        echo json_encode([
            'ok' => true,
            'establecimiento' => $establecimiento
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        
    } else {
        // Si la acción no es 'listar', devolvemos error 400
        http_response_code(400);
        echo json_encode(['error' => 'Acción no válida.'], JSON_UNESCAPED_UNICODE);
    }
    
} catch (Throwable $error) {
    // ==========================================
    // 4. MANEJO DE ERRORES
    // ==========================================
    http_response_code(500);
    error_log('Error en establecimientos.php: ' . $error->getMessage());
    echo json_encode(['ok' => false, 'error' => 'No se pudieron consultar los establecimientos.'], JSON_UNESCAPED_UNICODE);
}
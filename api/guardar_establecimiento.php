<?php
/**
 * =====================================================================
 * ENDPOINT: /api/guardar_establecimiento.php
 * =====================================================================
 * Recibe los datos del formulario (POST), guarda el establecimiento
 * con sus coordenadas (lat/lng) y sube múltiples imágenes.
 * =====================================================================
 */

declare(strict_types=1);
require_once __DIR__ . '/db.php';
header('Content-Type: application/json; charset=utf-8');

// Solo aceptamos POST
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Método no permitido.']);
    exit;
}

// Recibimos los datos
$propietario_id = isset($_POST['propietario_id']) ? (int)$_POST['propietario_id'] : 3; // 3 por defecto para pruebas
$nombre = trim($_POST['nombre'] ?? '');
$tipo = trim($_POST['tipo'] ?? '');
$ubicacion = trim($_POST['direccion'] ?? ''); // La dirección autocompletada del mapa
$descripcion = trim($_POST['descripcion'] ?? '');
$lat = isset($_POST['lat']) && $_POST['lat'] !== '' ? (float)$_POST['lat'] : null;
$lng = isset($_POST['lng']) && $_POST['lng'] !== '' ? (float)$_POST['lng'] : null;
$comision = 8.00; // Comisión por defecto

// Validaciones básicas
if ($propietario_id <= 0 || empty($nombre) || empty($tipo) || empty($ubicacion)) {
    http_response_code(400);
    echo json_encode(['error' => 'Faltan datos obligatorios.']);
    exit;
}

// Generar un slug único a partir del nombre
$slug = strtolower(trim(preg_replace('/[^A-Za-z0-9-]+/', '-', $nombre)));
$slug = $slug . '-' . time(); // Le agregamos el tiempo para que nunca se repita

$imagen_ruta = null;

// Manejo de la subida de imágenes (ahora soporta múltiples)
if (isset($_FILES['imagenes']) && !empty($_FILES['imagenes']['name'][0])) {
    $uploadFileDir = __DIR__ . '/../uploads/';
    if (!file_exists($uploadFileDir)) { 
        mkdir($uploadFileDir, 0777, true); 
    }

    $total_archivos = count($_FILES['imagenes']['name']);
    
    for ($i = 0; $i < $total_archivos; $i++) {
        if ($_FILES['imagenes']['error'][$i] === UPLOAD_ERR_OK) {
            $fileTmpPath = $_FILES['imagenes']['tmp_name'][$i];
            $fileName = $_FILES['imagenes']['name'][$i];
            $fileExtension = strtolower(pathinfo($fileName, PATHINFO_EXTENSION));
            
            $allowedExtensions = ['jpg', 'jpeg', 'png', 'webp'];
            if (in_array($fileExtension, $allowedExtensions)) {
                // Nombre único: slug_tiempo_indice.ext
                $newFileName = $slug . '_' . time() . '_' . $i . '.' . $fileExtension;
                $dest_path = $uploadFileDir . $newFileName;

                if (move_uploaded_file($fileTmpPath, $dest_path)) {
                    // Si es la primera imagen, la guardamos como principal
                    if ($i === 0) {
                        $imagen_ruta = 'uploads/' . $newFileName;
                    }
                    // NOTA: Aquí podrías guardar las demás imágenes en otra tabla (ej. establecimiento_imagenes)
                }
            }
        }
    }
}

try {
    $pdo = conectarBaseDatos();

    // IDs por defecto para la prueba (en un sistema real buscarías el municipio en la BD)
    $estado_id = 1; 
    $municipio_id = 1;

    // Actualizamos el INSERT para incluir lat y lng
    $sql = "INSERT INTO establecimientos 
            (propietario_id, estado_id, municipio_id, tipo, nombre, slug, descripcion, direccion, lat, lng, imagen_principal, comision_porcentaje, activo) 
            VALUES 
            (:propietario_id, :estado_id, :municipio_id, :tipo, :nombre, :slug, :descripcion, :direccion, :lat, :lng, :imagen, :comision, 1)";

    $stmt = $pdo->prepare($sql);
    $stmt->execute([
        'propietario_id' => $propietario_id,
        'estado_id' => $estado_id,
        'municipio_id' => $municipio_id,
        'tipo' => $tipo,
        'nombre' => $nombre,
        'slug' => $slug,
        'descripcion' => $descripcion,
        'direccion' => $ubicacion,
        'lat' => $lat,
        'lng' => $lng,
        'imagen' => $imagen_ruta,
        'comision' => $comision
    ]);

    echo json_encode([
        'ok' => true,
        'mensaje' => 'Establecimiento creado exitosamente.',
        'id' => $pdo->lastInsertId()
    ]);

} catch (Throwable $error) {
    http_response_code(500);
    echo json_encode(['error' => 'Error al guardar: ' . $error->getMessage()]);
}
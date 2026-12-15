<?php
//AGTH
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/db.php';

function responder(int $codigo, array $datos): void
{
    http_response_code($codigo);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

function generarNombreUsuario(string $correo): string
{
    $parteLocal = explode('@', $correo, 2)[0];
    $base = preg_replace('/[^a-z0-9]+/', '-', strtolower($parteLocal));
    $base = trim((string) $base, '-');
    if ($base === '') {
        $base = 'usuario';
    }

    $sufijo = bin2hex(random_bytes(4));
    $base = mb_substr($base, 0, 50 - strlen($sufijo) - 1, 'UTF-8');
    return $base . '-' . $sufijo;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(405, [
        'ok' => false,
        'mensaje' => 'Método no permitido.'
    ]);
}

$contenido = file_get_contents('php://input');
$datos = json_decode($contenido, true);

if (!is_array($datos)) {
    responder(400, [
        'ok' => false,
        'mensaje' => 'Los datos enviados no son válidos.'
    ]);
}

$nombre = trim((string)($datos['nombre'] ?? ''));
$correo = strtolower(trim((string)($datos['correo'] ?? '')));
$contrasena = (string)($datos['contrasena'] ?? '');
$tipoCuenta = strtolower(trim((string)($datos['tipo_cuenta'] ?? 'cliente')));

if ($nombre === '' ||
    $correo === '' || $contrasena === '') {
    responder(400, [
        'ok' => false,
        'mensaje' => 'Completa todos los campos.'
    ]);
}

if (mb_strlen($nombre) > 100) {
    responder(400, [
        'ok' => false,
        'mensaje' => 'El nombre no debe superar 100 caracteres.'
    ]);
}


if (!filter_var($correo, FILTER_VALIDATE_EMAIL) ||
    strlen($correo) > 190) {
    responder(400, [
        'ok' => false,
        'mensaje' => 'Escribe un correo electrónico válido.'
    ]);
}

if (strlen($contrasena) < 8) {
    responder(400, [
        'ok' => false,
        'mensaje' => 'La contraseña debe tener al menos 8 caracteres.'
    ]);
}

if (strlen($contrasena) > 72) {
    responder(400, [
        'ok' => false,
        'mensaje' => 'La contraseña es demasiado larga.'
    ]);
}

try {
    $pdo = conectarBaseDatos();

    // Comprobar si el correo o el usuario ya existen.
    $consulta = $pdo->prepare(
        'SELECT id
         FROM usuarios
         WHERE correo = :correo
         LIMIT 1'
    );

    $consulta->execute([
        'correo' => $correo
    ]);

    if ($consulta->fetch()) {
        responder(409, [
            'ok' => false,
            'mensaje' => 'Ese correo ya está registrado.'
        ]);
    }

    // Nunca guardar la contraseña como texto normal.
    $hash = password_hash($contrasena, PASSWORD_DEFAULT);

    if (!in_array($tipoCuenta, ['cliente', 'propietario'], true)) {
        responder(400, [
            'ok' => false,
            'mensaje' => 'El tipo de cuenta seleccionado no es válido.'
        ]);
    }

    $rolId = $tipoCuenta === 'propietario' ? 2 : 3;

    $insertar = $pdo->prepare(
        'INSERT INTO usuarios
            (rol_id, nombre, nombre_usuario, correo, contrasena)
         VALUES
            (:rol_id, :nombre, :nombre_usuario, :correo, :contrasena)'
    );

    $nombreUsuario = generarNombreUsuario($correo);
    $insertar->execute([
        'rol_id' => $rolId,
        'nombre' => $nombre,
        'nombre_usuario' => $nombreUsuario,
        'correo' => $correo,
        'contrasena' => $hash
    ]);

    responder(201, [
        'ok' => true,
        'mensaje' => 'Tu cuenta se registró correctamente.',
        'nombre' => [
            'id' => (int)$pdo->lastInsertId(),
            'nombre' => $nombre,

            'correo' => $correo
        ]
    ]);

} catch (PDOException $e) {
    // También protege ante intentos simultáneos de duplicar datos.
    if ($e->getCode() === '23000') {
        responder(409, [
            'ok' => false,
            'mensaje' => 'El correo ya está registrado.'
        ]);
    }

    error_log('Error al registrar usuario: ' . $e->getMessage());

    responder(500, [
        'ok' => false,
        'mensaje' => 'No se pudo guardar el registro. Revisa la conexión con la base de datos.'
    ]);
}

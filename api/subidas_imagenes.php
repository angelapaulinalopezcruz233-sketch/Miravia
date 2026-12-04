<?php
declare(strict_types=1);

function normalizarArchivosImagen(?array $entrada): array
{
    if ($entrada === null) {
        return [];
    }

    $esMultiple = is_array($entrada['name'] ?? null);
    $indices = $esMultiple ? array_keys($entrada['name']) : [0];
    $archivos = [];

    foreach ($indices as $indice) {
        $archivos[] = [
            'name' => $esMultiple ? ($entrada['name'][$indice] ?? '') : ($entrada['name'] ?? ''),
            'tmp_name' => $esMultiple ? ($entrada['tmp_name'][$indice] ?? '') : ($entrada['tmp_name'] ?? ''),
            'error' => $esMultiple ? ($entrada['error'][$indice] ?? UPLOAD_ERR_NO_FILE) : ($entrada['error'] ?? UPLOAD_ERR_NO_FILE),
            'size' => $esMultiple ? ($entrada['size'][$indice] ?? 0) : ($entrada['size'] ?? 0),
        ];
    }

    return $archivos;
}

function validarArchivosImagen(array $archivos, int $limite): array
{
    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $extensionesPermitidas = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
    ];
    $validos = [];

    foreach ($archivos as $archivo) {
        $error = (int) $archivo['error'];
        if ($error === UPLOAD_ERR_NO_FILE) {
            continue;
        }
        if ($error !== UPLOAD_ERR_OK) {
            throw new InvalidArgumentException('No se pudo recibir una de las imágenes.');
        }

        $temporal = (string) $archivo['tmp_name'];
        $tamano = (int) $archivo['size'];
        if ($tamano <= 0 || $tamano > 5 * 1024 * 1024) {
            throw new InvalidArgumentException('Cada imagen debe pesar menos de 5 MB.');
        }

        $mime = is_uploaded_file($temporal) ? $finfo->file($temporal) : false;
        if ($mime === false || !isset($extensionesPermitidas[$mime])) {
            throw new InvalidArgumentException('Solo se permiten imágenes JPG, PNG o WebP.');
        }

        $validos[] = [
            'temporal' => $temporal,
            'extension' => $extensionesPermitidas[$mime],
        ];
    }

    if (count($validos) > $limite) {
        throw new InvalidArgumentException("Puedes subir hasta $limite imágenes en esta sección.");
    }

    return $validos;
}

function guardarArchivosImagen(array $archivos): array
{
    if ($archivos === []) {
        return [];
    }

    $directorio = __DIR__ . '/../uploads/';
    if (!is_dir($directorio) && !mkdir($directorio, 0755, true) && !is_dir($directorio)) {
        throw new RuntimeException('No se pudo crear el directorio de imágenes.');
    }
    if (!is_writable($directorio)) {
        throw new RuntimeException('El directorio de imágenes no permite guardar archivos.');
    }

    $rutas = [];
    try {
        foreach ($archivos as $archivo) {
            $nombre = bin2hex(random_bytes(16)) . '.' . $archivo['extension'];
            if (!move_uploaded_file($archivo['temporal'], $directorio . $nombre)) {
                throw new RuntimeException('No se pudo guardar una de las imágenes.');
            }
            $rutas[] = 'uploads/' . $nombre;
        }
    } catch (Throwable $error) {
        eliminarArchivosImagen($rutas);
        throw $error;
    }

    return $rutas;
}

function eliminarArchivosImagen(array $rutas): void
{
    foreach ($rutas as $ruta) {
        $archivo = __DIR__ . '/../uploads/' . basename((string) $ruta);
        if (is_file($archivo)) {
            unlink($archivo);
        }
    }
}

USE miraviaDB;

SET @existe_imagen_principal = (
    SELECT COUNT(*)
    FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'establecimientos'
      AND column_name = 'imagen_principal'
);

SET @agregar_imagen_principal = IF(
    @existe_imagen_principal = 0,
    'ALTER TABLE establecimientos ADD COLUMN imagen_principal VARCHAR(255) NULL',
    'SELECT 1'
);

PREPARE migracion_imagen_principal FROM @agregar_imagen_principal;
EXECUTE migracion_imagen_principal;
DEALLOCATE PREPARE migracion_imagen_principal;

CREATE TABLE IF NOT EXISTS establecimiento_imagenes (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    establecimiento_id INT UNSIGNED NOT NULL,
    ruta VARCHAR(255) NOT NULL,
    orden SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_establecimiento_imagenes_establecimiento
        FOREIGN KEY (establecimiento_id) REFERENCES establecimientos(id) ON DELETE CASCADE,
    INDEX idx_establecimiento_imagenes_orden (establecimiento_id, orden)
) ENGINE=InnoDB;

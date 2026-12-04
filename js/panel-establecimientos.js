// ============================================
// LÓGICA DE MIS ESTABLECIMIENTOS
// ============================================

const ICONOS_TIPO = { hotel: 'fa-hotel', restaurante: 'fa-utensils', atraccion: 'fa-ticket' };
const LABEL_TIPO = { hotel: 'Hotel', restaurante: 'Restaurante', atraccion: 'Atracción' };

let mapa;
let marcador;
let establecimientoEnEdicion = null;

function escaparHTML(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, caracter => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[caracter]);
}

// 1. GENERAR EL HTML DE UNA TARJETA
function crearTarjetaHTML(e) {
    // Si el establecimiento tiene imagen, la mostramos. Si no, mostramos el icono.
    const imagenHtml = e.imagen
        ? `<img src="../${escaparHTML(e.imagen)}" alt="Foto de ${escaparHTML(e.nombre)}" style="width:100%; height:120px; object-fit:cover; border-radius:12px; margin-bottom:15px;">`
        : `<div class="estab-icono ${e.tipo}"><i class="fa-solid ${ICONOS_TIPO[e.tipo]}"></i></div>`;

    return `
        <div class="card-establecimiento" id="card-${e.id}">
            <div class="estab-header">
                ${imagenHtml}
                <span class="estab-estado ${e.activo ? '' : 'inactivo'}">
                    <i class="fa-solid fa-circle" style="font-size: 8px;"></i> ${e.activo ? 'Publicado / Visible' : 'Oculto'}
                </span>
            </div>
            <h3 class="estab-nombre">${escaparHTML(e.nombre)}</h3>
            <p class="estab-tipo">${LABEL_TIPO[e.tipo] || escaparHTML(e.tipo)}</p>
            <p class="estab-ubicacion"><i class="fa-solid fa-location-dot"></i> ${escaparHTML(e.municipio || 'Ubicación')}, ${escaparHTML(e.estado || 'México')}</p>
            
            <div class="estab-datos">
                <div>
                    <p class="dato-label">Costo Reserva</p>
                    <p class="dato-valor">${e.comision}%</p>
                </div>
                <div>
                    <p class="dato-label">Calificación</p>
                    <p class="dato-valor">⭐ ${e.calificacion || '5.0'}</p>
                </div>
                <div>
                    <p class="dato-label">Reservas</p>
                    <p class="dato-valor">${e.reservaciones || 0} reserva(s)</p>
                </div>
            </div>

            <div class="estab-acciones">
                <button class="btn-secundario" onclick="verEstablecimiento(${Number(e.id)})"><i class="fa-solid fa-arrow-up-right-from-square"></i> Ver establecimiento</button>
                <button class="btn-secundario btn-editar" onclick="abrirModal(${e.id})"><i class="fa-solid fa-pen"></i> Editar datos</button>
            </div>
        </div>
    `;
}

function verEstablecimiento(id) {
    window.location.href = `establecimiento.html?id=${encodeURIComponent(id)}`;
}

// 2. RENDERIZAR TARJETAS INICIALES
async function renderEstablecimientos() {
    const grid = document.getElementById('grid-establecimientos');
    if (!grid) return;

    try {
        const respuesta = await fetch('../api/establecimientos.php', { credentials: 'same-origin' });
        const resultado = await respuesta.json();
        if (!respuesta.ok || !resultado.ok) {
            throw new Error(resultado.error || 'No se pudieron cargar tus establecimientos.');
        }
        grid.innerHTML = resultado.establecimientos.map(e => crearTarjetaHTML(e)).join('');
    } catch (error) {
        console.error('Error cargando establecimientos:', error);
        grid.textContent = 'No se pudieron cargar los establecimientos. Intenta actualizar la página.';
        mostrarToast(error.message || 'Error al cargar los establecimientos.', 'error');
    }
}

function mostrarImagenesGuardadas(establecimiento) {
    const contenedor = document.getElementById('imagenes-guardadas');
    const lista = document.getElementById('lista-imagenes-guardadas');
    lista.replaceChildren();

    const rutas = [...new Set([establecimiento.imagen, ...(establecimiento.imagenes || [])].filter(Boolean))];
    if (rutas.length === 0) {
        contenedor.hidden = true;
        return;
    }

    rutas.forEach((ruta, indice) => {
        const imagen = document.createElement('img');
        imagen.src = `../${ruta}`;
        imagen.alt = `Foto guardada ${indice + 1} de ${establecimiento.nombre}`;
        lista.appendChild(imagen);
    });
    contenedor.hidden = false;
}

// 3. LÓGICA DEL MODAL Y MAPA
async function abrirModal(id = null) {
    const formulario = document.getElementById('form-establecimiento');
    const titulo = document.getElementById('modal-titulo');
    const botonGuardar = document.getElementById('btn-guardar-establecimiento');
    const botonEliminar = document.getElementById('btn-eliminar-establecimiento');

    establecimientoEnEdicion = null;
    botonEliminar.hidden = true;
    formulario.reset();
    document.getElementById('input-id').value = '';
    document.getElementById('imagenes-guardadas').hidden = true;
    document.getElementById('lista-imagenes-guardadas').replaceChildren();
    document.getElementById('modal-establecimiento').classList.add('active');
    
    // Inicializar mapa (si no existe)
    if (!mapa) {
        // Coordenadas por defecto (Centro de México)
        mapa = L.map('mapa').setView([23.6345, -102.5528], 5);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap'
        }).addTo(mapa);

        // Evento: Clic en el mapa pone el pin rojo y autocompleta
        mapa.on('click', async function(e) {
            const lat = e.latlng.lat;
            const lng = e.latlng.lng;

            // Guardar coordenadas en inputs ocultos
            document.getElementById('input-lat').value = lat;
            document.getElementById('input-lng').value = lng;

            // Poner o mover el pin rojo
            if (marcador) { mapa.removeLayer(marcador); }
            marcador = L.marker([lat, lng]).addTo(mapa);

            // Autocompletar dirección con geocodificación inversa (Nominatim API)
            const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`;
            try {
                const res = await fetch(url, { headers: { 'Accept-Language': 'es' } });
                const data = await res.json();
                document.getElementById('input-direccion').value = data.display_name || `${lat}, ${lng}`;
            } catch (error) {
                console.error("Error buscando dirección", error);
            }
        });
    }

    if (marcador) {
        mapa.removeLayer(marcador);
        marcador = null;
    }
    mapa.setView([23.6345, -102.5528], 5);

    if (id) {
        titulo.textContent = 'Editar información del negocio';
        botonGuardar.innerHTML = '<i class="fa-solid fa-check"></i> Guardar cambios';
        botonGuardar.disabled = true;
        try {
            const respuesta = await fetch(`../api/establecimiento_detalle.php?id=${encodeURIComponent(id)}`);
            const resultado = await respuesta.json();
            if (!respuesta.ok || !resultado.ok) {
                throw new Error(resultado.error || 'No se pudieron cargar los datos actuales.');
            }

            establecimientoEnEdicion = resultado.establecimiento;
            formulario.elements.nombre.value = establecimientoEnEdicion.nombre || '';
            formulario.elements.tipo.value = establecimientoEnEdicion.tipo || 'hotel';
            formulario.elements.direccion.value = establecimientoEnEdicion.direccion || '';
            formulario.elements.descripcion.value = establecimientoEnEdicion.descripcion || '';
            formulario.elements.lat.value = establecimientoEnEdicion.lat ?? '';
            formulario.elements.lng.value = establecimientoEnEdicion.lng ?? '';
            formulario.elements.visible.checked = Boolean(establecimientoEnEdicion.activo);
            document.getElementById('input-id').value = establecimientoEnEdicion.id;
            mostrarImagenesGuardadas(establecimientoEnEdicion);
            botonEliminar.hidden = false;

            if (establecimientoEnEdicion.lat !== null && establecimientoEnEdicion.lat !== ''
                && establecimientoEnEdicion.lng !== null && establecimientoEnEdicion.lng !== ''
                && Number.isFinite(Number(establecimientoEnEdicion.lat))
                && Number.isFinite(Number(establecimientoEnEdicion.lng))) {
                const posicion = [Number(establecimientoEnEdicion.lat), Number(establecimientoEnEdicion.lng)];
                mapa.setView(posicion, 13);
                marcador = L.marker(posicion).addTo(mapa);
            }
        } catch (error) {
            console.error('Error cargando datos para editar:', error);
            cerrarModal();
            mostrarToast(error.message || 'No se pudieron cargar los datos del establecimiento.', 'error');
            return;
        } finally {
            botonGuardar.disabled = false;
        }
    } else {
        titulo.textContent = 'Agregar nuevo negocio';
        botonGuardar.innerHTML = '<i class="fa-solid fa-check"></i> Guardar establecimiento';
        if (marcador) { mapa.removeLayer(marcador); marcador = null; }
        document.getElementById('input-lat').value = '';
        document.getElementById('input-lng').value = '';
        mapa.setView([23.6345, -102.5528], 5);
    }

    // Refrescar el mapa para que cargue bien en el modal
    setTimeout(() => { mapa.invalidateSize(); }, 200);
}

function cerrarModal() {
    document.getElementById('modal-establecimiento').classList.remove('active');
}

function mostrarConfirmacionEliminacion() {
    if (!establecimientoEnEdicion) return;

    const confirmacion = document.getElementById('modal-confirmar-eliminacion');
    document.getElementById('texto-confirmar-eliminacion').textContent =
        `¿Estás seguro de eliminar permanentemente "${establecimientoEnEdicion.nombre}"? También se borrarán sus fotos, reseñas, reservaciones, comisiones y apariciones en itinerarios. Esta acción no se puede deshacer.`;
    confirmacion.hidden = false;
    confirmacion.classList.add('active');
    document.getElementById('btn-cancelar-eliminacion').focus();
}

function cancelarEliminacion() {
    const confirmacion = document.getElementById('modal-confirmar-eliminacion');
    confirmacion.classList.remove('active');
    confirmacion.hidden = true;
}

async function confirmarEliminacion() {
    if (!establecimientoEnEdicion) {
        cancelarEliminacion();
        return;
    }

    const botonConfirmar = document.getElementById('btn-confirmar-eliminacion');
    const botonCancelar = document.getElementById('btn-cancelar-eliminacion');
    const nombre = establecimientoEnEdicion.nombre;
    botonConfirmar.disabled = true;
    botonCancelar.disabled = true;
    botonConfirmar.textContent = 'Eliminando...';

    try {
        const datos = new FormData();
        datos.set('id', establecimientoEnEdicion.id);
        const respuesta = await fetch('../api/eliminar_establecimiento.php', {
            method: 'POST',
            body: datos,
            credentials: 'same-origin'
        });
        const textoRespuesta = await respuesta.text();
        let resultado;
        try {
            resultado = JSON.parse(textoRespuesta);
        } catch {
            throw new Error(`El servidor devolvió una respuesta inválida (HTTP ${respuesta.status}).`);
        }
        if (!respuesta.ok || !resultado.ok) {
            throw new Error(resultado.error || 'No se pudo eliminar el establecimiento.');
        }

        cancelarEliminacion();
        cerrarModal();
        document.getElementById('form-establecimiento').reset();
        document.getElementById('imagenes-guardadas').hidden = true;
        document.getElementById('lista-imagenes-guardadas').replaceChildren();
        document.getElementById('btn-eliminar-establecimiento').hidden = true;
        establecimientoEnEdicion = null;
        await renderEstablecimientos();
        if (resultado.advertencia) {
            mostrarToast(resultado.advertencia, 'error');
        } else {
            mostrarToast(resultado.mensaje || `Se eliminó "${nombre}" permanentemente.`, 'exito');
        }
    } catch (error) {
        console.error('Error eliminando establecimiento:', error);
        mostrarToast(error.message || 'No se pudo eliminar el establecimiento.', 'error');
    } finally {
        botonConfirmar.disabled = false;
        botonCancelar.disabled = false;
        botonConfirmar.textContent = 'Sí, eliminar definitivamente';
    }
}

// 4. BUSCADOR DEL MAPA (API Nominatim)
async function buscarLugar() {
    const query = document.getElementById('buscador-input').value;
    if (!query) return;

    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}`;
    try {
        const res = await fetch(url);
        const data = await res.json();
        
        if (data.length > 0) {
            const lat = data[0].lat;
            const lon = data[0].lon;
            
            mapa.setView([lat, lon], 14);
            
            if (marcador) { mapa.removeLayer(marcador); }
            marcador = L.marker([lat, lon]).addTo(mapa);
            
            // También guardamos las coordenadas en los inputs ocultos
            document.getElementById('input-lat').value = lat;
            document.getElementById('input-lng').value = lon;
            document.getElementById('input-direccion').value = data[0].display_name;
        } else {
            mostrarToast('No se encontró el lugar. Intenta con otro nombre.', 'error');
        }
    } catch (error) {
        console.error("Error buscando lugar", error);
    }
}

// 5. GUARDAR EN LA BASE DE DATOS
async function guardarEstablecimiento(e) {
    e.preventDefault();
    
    const btnGuardar = e.target.querySelector('button[type="submit"]');
    const btnEliminar = document.getElementById('btn-eliminar-establecimiento');
    const textoOriginal = btnGuardar.innerHTML;
    btnGuardar.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Guardando...';
    btnGuardar.disabled = true;
    btnEliminar.disabled = true;

    // Armamos los datos para enviar (FormData soporta archivos)
    const formData = new FormData(e.target);
    const editar = establecimientoEnEdicion !== null;
    formData.set('activo', document.getElementById('input-visible').checked ? '1' : '0');
    
    try {
        const respuesta = await fetch(
            editar ? '../api/actualizar_establecimiento.php' : '../api/guardar_establecimiento.php',
            {
            method: 'POST',
            body: formData,
            credentials: 'same-origin'
            }
        );

        const textoRespuesta = await respuesta.text();
        let resultado;
        try {
            resultado = JSON.parse(textoRespuesta);
        } catch {
            throw new Error(`El servidor devolvió una respuesta inválida (HTTP ${respuesta.status}).`);
        }

        // El PHP responde con "ok: true" si todo salió bien
        if (!respuesta.ok || !resultado.ok) {
            throw new Error(resultado.error || resultado.mensaje || 'No se pudo guardar el establecimiento.');
        }

        const mensajeExito = resultado.mensaje || (editar
            ? 'Los cambios se guardaron correctamente.'
            : '¡Excelente! El lugar se guardó exitosamente.');
        cerrarModal();
        e.target.reset();
        establecimientoEnEdicion = null;
        document.getElementById('imagenes-guardadas').hidden = true;
        await renderEstablecimientos();
        mostrarToast(mensajeExito, 'exito');
    } catch (error) {
        console.error(error);
        mostrarToast(error.message || 'Error de red o de servidor al intentar guardar.', 'error');
    } finally {
        btnGuardar.innerHTML = textoOriginal;
        btnGuardar.disabled = false;
        btnEliminar.disabled = false;
    }
}

// 6. NOTIFICACIONES ELEGANTES (TOAST)
function mostrarToast(mensaje, tipo = 'exito') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${tipo}`;
    const icono = document.createElement('i');
    icono.className = `fa-solid ${tipo === 'exito' ? 'fa-check-circle' : 'fa-circle-exclamation'}`;
    toast.append(icono, document.createTextNode(` ${mensaje}`));
    document.body.appendChild(toast);

    setTimeout(() => toast.classList.add('visible'), 50);
    setTimeout(() => {
        toast.classList.remove('visible');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// Inicializar al cargar la página
document.addEventListener('DOMContentLoaded', () => {
    renderEstablecimientos();
});
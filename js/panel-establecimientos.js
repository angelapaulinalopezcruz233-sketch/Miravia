// ============================================
// LÓGICA DE MIS ESTABLECIMIENTOS
// ============================================

const ICONOS_TIPO = { hotel: 'fa-hotel', restaurante: 'fa-utensils', atraccion: 'fa-ticket' };
const LABEL_TIPO = { hotel: 'Hotel', restaurante: 'Restaurante', atraccion: 'Atracción' };

let mapa;
let marcador;

// 1. RENDERIZAR TARJETAS
function renderEstablecimientos() {
    const grid = document.getElementById('grid-establecimientos');
    if (!grid) return;

    grid.innerHTML = MOCK_ESTABLECIMIENTOS.map(e => `
        <div class="card-establecimiento">
            <div class="estab-header">
                <div class="estab-icono ${e.tipo}">
                    <i class="fa-solid ${ICONOS_TIPO[e.tipo]}"></i>
                </div>
                <span class="estab-estado ${e.activo ? '' : 'inactivo'}">
                    <i class="fa-solid fa-circle" style="font-size: 8px;"></i> ${e.activo ? 'Publicado / Visible' : 'Oculto'}
                </span>
            </div>
            <h3 class="estab-nombre">${e.nombre}</h3>
            <p class="estab-tipo">${LABEL_TIPO[e.tipo]}</p>
            <p class="estab-ubicacion"><i class="fa-solid fa-location-dot"></i> ${e.municipio}, ${e.estado}</p>
            
            <div class="estab-datos">
                <div>
                    <p class="dato-label">Costo Reserva</p>
                    <p class="dato-valor">${e.comision}%</p>
                </div>
                <div>
                    <p class="dato-label">Calificación</p>
                    <p class="dato-valor">⭐ ${e.calificacion}</p>
                </div>
                <div>
                    <p class="dato-label">Reservas</p>
                    <p class="dato-valor">${e.reservaciones} reserva(s)</p>
                </div>
            </div>

            <div class="estab-acciones">
                <button class="btn-secundario"><i class="fa-solid fa-eye"></i> Vista previa</button>
                <button class="btn-secundario btn-editar" onclick="abrirModal(${e.id})"><i class="fa-solid fa-pen"></i> Editar datos</button>
            </div>
        </div>
    `).join('');
}

// 2. LÓGICA DEL MODAL Y MAPA
function abrirModal(id = null) {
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

    // Si se pasa un ID, cargamos los datos para editar
    if (id) {
        document.getElementById('modal-titulo').textContent = 'Editar información del negocio';
        // Aquí cargarías los datos reales a los inputs (pendiente para otra clase)
    } else {
        document.getElementById('modal-titulo').textContent = 'Agregar nuevo negocio';
        document.getElementById('form-establecimiento').reset();
        if (marcador) { mapa.removeLayer(marcador); marcador = null; }
        document.getElementById('input-lat').value = '';
        document.getElementById('input-lng').value = '';
    }

    // Refrescar el mapa para que cargue bien en el modal
    setTimeout(() => { mapa.invalidateSize(); }, 200);
}

function cerrarModal() {
    document.getElementById('modal-establecimiento').classList.remove('active');
}

// 3. BUSCADOR DEL MAPA (API Nominatim)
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
            alert('No se encontró el lugar. Intenta con otro nombre.');
        }
    } catch (error) {
        console.error("Error buscando lugar", error);
    }
}

// 4. GUARDAR EN LA BASE DE DATOS
async function guardarEstablecimiento(e) {
    e.preventDefault();
    
    const btnGuardar = e.target.querySelector('button[type="submit"]');
    const textoOriginal = btnGuardar.innerHTML;
    btnGuardar.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Guardando...';
    btnGuardar.disabled = true;

    // Armamos los datos para enviar (FormData soporta archivos)
    const formData = new FormData(e.target);
    
    // Agregamos manualmente el propietario_id porque no está en el HTML
    formData.append('propietario_id', '3'); 

    try {
        // Hacemos la petición al PHP
        const respuesta = await fetch('../api/guardar_establecimiento.php', {
            method: 'POST',
            body: formData
        });
        
        const resultado = await respuesta.json();

        // El PHP responde con "ok: true" si todo salió bien
        if (resultado.ok) {
            alert('¡Excelente! El lugar se guardó en la base de datos.');
            cerrarModal();
            // Opcional: Recargar la página para ver el nuevo lugar
            // window.location.reload(); 
        } else {
            alert('Error: ' + (resultado.error || resultado.mensaje));
        }
    } catch (error) {
        console.error(error);
        alert('Error de red o de servidor al intentar guardar.');
    } finally {
        btnGuardar.innerHTML = textoOriginal;
        btnGuardar.disabled = false;
    }
}

// Inicializar al cargar la página
document.addEventListener('DOMContentLoaded', () => {
    renderEstablecimientos();
});
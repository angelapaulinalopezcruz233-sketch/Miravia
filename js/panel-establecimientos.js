// ============================================
// LÓGICA DE MIS ESTABLECIMIENTOS
// ============================================

const ICONOS_TIPO = { hotel: 'fa-hotel', restaurante: 'fa-utensils', atraccion: 'fa-ticket' };
const LABEL_TIPO = { hotel: 'Hotel', restaurante: 'Restaurante', atraccion: 'Atracción' };
const LUGARES_CONOCIDOS_MAPA = [
    {
        nombre: 'Santiago Apoala',
        alias: ['Santiago Apoala Oaxaca', 'Cabañas de Santiago Apoala'],
        zona: 'Santiago Apoala, Oaxaca, México',
        detalle: 'Punto de referencia aproximado; mueve el pin hasta la entrada exacta.',
        lat: 17.651,
        lng: -97.136
    }
];

let mapa;
let marcador;
let establecimientoEnEdicion = null;
let capasMapa;
let solicitudGeocodificacion = 0;
let establecimientosDisponibles = null;
const CENTRO_MEXICO = [23.6345, -102.5528];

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

    const ubicacionExacta = e.direccion && String(e.direccion).trim()
        ? e.direccion
        : [e.municipio, e.estado].filter(Boolean).join(', ');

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
            <p class="estab-ubicacion" title="${escaparHTML(ubicacionExacta)}">
                <i class="fa-solid fa-location-dot"></i> ${escaparHTML(ubicacionExacta)}
            </p>
            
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

async function obtenerEstablecimientosDisponibles(refrescar = false) {
    if (establecimientosDisponibles !== null && !refrescar) {
        return establecimientosDisponibles;
    }

    const respuesta = await fetch('../api/establecimientos.php', { credentials: 'same-origin' });
    const resultado = await respuesta.json();
    if (!respuesta.ok || !resultado.ok) {
        throw new Error(resultado.error || 'No se pudieron consultar tus establecimientos.');
    }

    establecimientosDisponibles = resultado.establecimientos;
    return establecimientosDisponibles;
}

// 2. RENDERIZAR TARJETAS INICIALES
async function renderEstablecimientos() {
    const grid = document.getElementById('grid-establecimientos');
    if (!grid) return;

    try {
        const establecimientos = await obtenerEstablecimientosDisponibles(true);
        grid.innerHTML = establecimientos.map(e => crearTarjetaHTML(e)).join('');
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

function actualizarCoordenadas(posicion) {
    document.getElementById('input-lat').value = posicion.lat;
    document.getElementById('input-lng').value = posicion.lng;
}

function mostrarEstadoBusqueda(mensaje) {
    const resultados = document.getElementById('resultados-mapa');
    resultados.replaceChildren();
    const estado = document.createElement('p');
    estado.className = 'ayuda-mapa';
    estado.textContent = mensaje;
    resultados.appendChild(estado);
}

function normalizarBusqueda(texto) {
    return String(texto ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

function distanciaEdicion(primera, segunda) {
    if (Math.abs(primera.length - segunda.length) > 2) return 3;

    let filaAnterior = Array.from({ length: segunda.length + 1 }, (_, indice) => indice);
    for (let indicePrimera = 1; indicePrimera <= primera.length; indicePrimera++) {
        const filaActual = [indicePrimera];
        for (let indiceSegunda = 1; indiceSegunda <= segunda.length; indiceSegunda++) {
            const costo = primera[indicePrimera - 1] === segunda[indiceSegunda - 1] ? 0 : 1;
            filaActual[indiceSegunda] = Math.min(
                filaActual[indiceSegunda - 1] + 1,
                filaAnterior[indiceSegunda] + 1,
                filaAnterior[indiceSegunda - 1] + costo
            );
        }
        filaAnterior = filaActual;
    }

    return filaAnterior[segunda.length];
}

function encontrarEstablecimientosLocales(consulta, establecimientos) {
    const consultaNormalizada = normalizarBusqueda(consulta);
    const terminos = consultaNormalizada.split(/\s+/).filter(Boolean);
    if (!consultaNormalizada || terminos.length === 0) return [];

    return establecimientos.map((establecimiento) => {
        const nombre = normalizarBusqueda(establecimiento.nombre);
        const campos = [
            establecimiento.nombre,
            establecimiento.direccion,
            establecimiento.municipio,
            establecimiento.estado,
            establecimiento.tipo
        ].map(normalizarBusqueda).filter(Boolean);
        const textoCompleto = campos.join(' ');
        const tokens = textoCompleto.split(/\s+/);
        const coincidenciaDeFrase = campos.some((campo) => campo.includes(consultaNormalizada));
        const todosLosTerminosCoinciden = terminos.every((termino) => tokens.some((token) => {
            if (termino === token) return true;
            if (termino.length < 4 || token.length < 4) return false;
            return distanciaEdicion(termino, token) <= (termino.length >= 8 ? 2 : 1);
        }));

        if (!coincidenciaDeFrase && !todosLosTerminosCoinciden) return null;

        let puntuacion = todosLosTerminosCoinciden ? 100 : 0;
        if (nombre === consultaNormalizada) puntuacion += 1000;
        else if (nombre.includes(consultaNormalizada)) puntuacion += 500;
        else if (coincidenciaDeFrase) puntuacion += 250;

        return { establecimiento, puntuacion };
    }).filter(Boolean)
        .sort((a, b) => b.puntuacion - a.puntuacion)
        .slice(0, 10)
        .map((coincidencia) => coincidencia.establecimiento);
}

function encontrarLugaresConocidosLocales(consulta) {
    const consultaNormalizada = normalizarBusqueda(consulta);
    if (!consultaNormalizada) return [];

    return LUGARES_CONOCIDOS_MAPA.filter((lugar) =>
        [lugar.nombre, lugar.zona, ...lugar.alias]
            .some((texto) => normalizarBusqueda(texto).includes(consultaNormalizada)
                || consultaNormalizada.includes(normalizarBusqueda(texto)))
    );
}

function crearGrupoResultados(contenedor, titulo) {
    const grupo = document.createElement('section');
    grupo.className = 'grupo-resultados-mapa';
    const encabezado = document.createElement('h3');
    encabezado.textContent = titulo;
    grupo.appendChild(encabezado);
    contenedor.appendChild(grupo);
    return grupo;
}

function agregarOpcionResultado(grupo, nombre, detalle, seleccionar) {
    const opcion = document.createElement('button');
    opcion.type = 'button';
    opcion.className = 'resultado-mapa';
    const titulo = document.createElement('strong');
    titulo.textContent = nombre;
    opcion.appendChild(titulo);
    if (detalle) {
        const descripcion = document.createElement('span');
        descripcion.textContent = detalle;
        opcion.appendChild(descripcion);
    }
    opcion.addEventListener('click', seleccionar);
    grupo.appendChild(opcion);
}

function etiquetaUbicacion(propiedades) {
    const tipos = {
        country: 'País',
        state: 'Estado',
        county: 'Municipio',
        city: 'Ciudad',
        district: 'Zona',
        suburb: 'Colonia',
        street: 'Calle',
        house: 'Dirección',
        village: 'Localidad',
        town: 'Localidad'
    };
    const nombre = propiedades.name
        || [propiedades.housenumber, propiedades.street].filter(Boolean).join(' ')
        || propiedades.street
        || propiedades.osm_value
        || 'Lugar sin nombre';
    const zona = [
        propiedades.city || propiedades.district || propiedades.county,
        propiedades.state,
        propiedades.country
    ].filter((valor) => valor && valor !== nombre).join(', ');

    return { nombre, zona, tipo: tipos[propiedades.type] || '' };
}

function nivelZoomUbicacion(propiedades) {
    if (['country', 'state', 'county'].includes(propiedades.type)) return 8;
    if (['city', 'district', 'village', 'town'].includes(propiedades.type)) return 14;
    if (propiedades.type === 'street') return 17;
    return 18;
}

async function autocompletarDireccion(posicion) {
    const solicitud = ++solicitudGeocodificacion;
    actualizarCoordenadas(posicion);
    document.getElementById('input-direccion').value = '';

    try {
        const parametros = new URLSearchParams({
            lat: posicion.lat,
            lon: posicion.lng
        });
        const respuesta = await fetch(`https://photon.komoot.io/reverse?${parametros}`);
        if (!respuesta.ok) {
            throw new Error(`El servicio de direcciones respondió con HTTP ${respuesta.status}.`);
        }

        const resultado = await respuesta.json();
        if (solicitud !== solicitudGeocodificacion) return;
        const propiedades = resultado.features?.[0]?.properties;
        if (!propiedades) {
            mostrarToast('No se encontró una dirección para ese punto. Puedes escribirla manualmente.', 'error');
            return;
        }

        const etiqueta = etiquetaUbicacion(propiedades);
        document.getElementById('input-direccion').value = [etiqueta.nombre, etiqueta.zona].filter(Boolean).join(', ');
    } catch (error) {
        if (solicitud !== solicitudGeocodificacion) return;
        console.error('Error buscando dirección para las coordenadas:', error);
        mostrarToast('No se pudo obtener la dirección. Las coordenadas del pin sí quedaron seleccionadas.', 'error');
    }
}

function colocarMarcador(posicion, buscarDireccion = true) {
    if (marcador) mapa.removeLayer(marcador);

    marcador = L.marker(posicion, {
        draggable: true,
        title: 'Ubicación del establecimiento'
    }).addTo(mapa);
    actualizarCoordenadas(posicion);
    marcador.on('dragend', (evento) => {
        void autocompletarDireccion(evento.target.getLatLng());
    });

    if (buscarDireccion) {
        void autocompletarDireccion(posicion);
    }
}

function seleccionarCapaMapa(nombreCapa) {
    const seleccionada = capasMapa[nombreCapa];
    if (!seleccionada) return;

    Object.entries(capasMapa).forEach(([nombre, capa]) => {
        const activa = nombre === nombreCapa;
        if (activa && !mapa.hasLayer(capa)) capa.addTo(mapa);
        if (!activa && mapa.hasLayer(capa)) mapa.removeLayer(capa);
    });
    document.querySelectorAll('.mapa-capas button').forEach((boton) => {
        const activo = boton.dataset.capa === nombreCapa;
        boton.classList.toggle('activo', activo);
        boton.setAttribute('aria-pressed', String(activo));
    });
}

function configurarMapa() {
    if (mapa) return;

    mapa = L.map('mapa').setView(CENTRO_MEXICO, 5);
    const imagenSatelital = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
            maxZoom: 21,
            maxNativeZoom: 19,
            attribution: 'Tiles &copy; Esri, Maxar, Earthstar Geographics y otros proveedores'
        }
    );
    const etiquetasSatelitales = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        {
            maxZoom: 21,
            maxNativeZoom: 19,
            attribution: 'Límites y lugares &copy; Esri'
        }
    );
    const satelite = L.layerGroup([imagenSatelital, etiquetasSatelitales]).addTo(mapa);
    const calles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    });
    capasMapa = { satelite, calles };

    mapa.on('click', (evento) => {
        colocarMarcador(evento.latlng);
    });

    document.querySelectorAll('.mapa-capas button').forEach((boton) => {
        boton.addEventListener('click', () => {
            seleccionarCapaMapa(boton.dataset.capa);
        });
    });
}

// 3. LÓGICA DEL MODAL Y MAPA
async function abrirModal(id = null) {
    solicitudGeocodificacion++;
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
    document.getElementById('resultados-mapa').replaceChildren();
    configurarMapa();
    seleccionarCapaMapa('satelite');

    if (marcador) {
        mapa.removeLayer(marcador);
        marcador = null;
    }
    mapa.setView(CENTRO_MEXICO, 5);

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
                mapa.setView(posicion, 17);
                colocarMarcador(L.latLng(posicion), false);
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
        mapa.setView(CENTRO_MEXICO, 5);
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

// 4. BUSCADOR DEL MAPA (Photon: búsqueda tolerante a errores y referencias)
async function buscarLugar() {
    const consulta = document.getElementById('buscador-input').value.trim();
    const boton = document.getElementById('btn-buscar-lugar');
    if (!consulta) {
        mostrarEstadoBusqueda('Escribe una dirección, colonia, negocio o punto de referencia.');
        return;
    }

    const solicitud = ++solicitudGeocodificacion;
    const textoOriginal = boton.innerHTML;
    boton.disabled = true;
    boton.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
    mostrarEstadoBusqueda('Buscando ubicaciones similares...');

    const resultados = document.getElementById('resultados-mapa');
    let coincidenciasLocales = [];
    const lugaresLocales = encontrarLugaresConocidosLocales(consulta);

    try {
        let errorConsultaLocal = false;

        try {
            const establecimientos = await obtenerEstablecimientosDisponibles();
            coincidenciasLocales = encontrarEstablecimientosLocales(consulta, establecimientos);
        } catch (error) {
            errorConsultaLocal = true;
            console.error('Error buscando establecimientos registrados:', error);
        }

        if (solicitud !== solicitudGeocodificacion) return;
        resultados.replaceChildren();
        if (lugaresLocales.length > 0) {
            const grupoConocido = crearGrupoResultados(resultados, 'Lugares conocidos de Oaxaca');
            lugaresLocales.forEach((lugar) => {
                agregarOpcionResultado(
                    grupoConocido,
                    lugar.nombre,
                    lugar.detalle,
                    () => {
                        solicitudGeocodificacion++;
                        boton.disabled = false;
                        boton.innerHTML = textoOriginal;
                        const posicion = L.latLng(lugar.lat, lugar.lng);
                        colocarMarcador(posicion, false);
                        mapa.setView(posicion, 14);
                        document.getElementById('input-direccion').value = lugar.zona;
                        resultados.replaceChildren();
                    }
                );
            });
        }

        if (coincidenciasLocales.length > 0) {
            const grupoLocal = crearGrupoResultados(resultados, 'Establecimientos registrados en Miravia');
            coincidenciasLocales.forEach((establecimiento) => {
                const detalle = [
                    establecimiento.direccion,
                    establecimiento.municipio,
                    establecimiento.estado,
                    LABEL_TIPO[establecimiento.tipo] || establecimiento.tipo
                ].filter(Boolean).join(' · ');
                agregarOpcionResultado(grupoLocal, establecimiento.nombre, detalle, () => {
                    const lat = Number(establecimiento.lat);
                    const lng = Number(establecimiento.lng);
                    if (!Number.isFinite(lat) || lat < -90 || lat > 90
                        || !Number.isFinite(lng) || lng < -180 || lng > 180) {
                        mostrarToast(
                            `“${establecimiento.nombre}” no tiene coordenadas válidas guardadas. Busca su dirección y coloca el pin en el mapa.`,
                            'error'
                        );
                        return;
                    }

                    solicitudGeocodificacion++;
                    boton.disabled = false;
                    boton.innerHTML = textoOriginal;
                    const posicion = L.latLng(lat, lng);
                    colocarMarcador(posicion, false);
                    mapa.setView(posicion, 18);
                    document.getElementById('input-direccion').value =
                        establecimiento.direccion
                        || [establecimiento.municipio, establecimiento.estado].filter(Boolean).join(', ');
                    resultados.replaceChildren();
                });
            });
            boton.disabled = false;
            boton.innerHTML = textoOriginal;
        } else {
            const estado = document.createElement('p');
            estado.className = 'ayuda-mapa estado-buscador-mapa';
            estado.textContent = 'Buscando direcciones y lugares en el mapa...';
            resultados.appendChild(estado);
        }

        let lugares = [];
        let usoRespaldoGeografico = false;
        try {
            const parametros = new URLSearchParams({
                q: consulta,
                limit: '10'
            });
            const controlador = new AbortController();
            const temporizador = window.setTimeout(() => controlador.abort(), 8000);
            let respuesta;
            try {
                respuesta = await fetch(`https://photon.komoot.io/api/?${parametros}`, {
                    signal: controlador.signal
                });
            } finally {
                window.clearTimeout(temporizador);
            }
            if (!respuesta.ok) {
                throw new Error(`El servicio de búsqueda respondió con HTTP ${respuesta.status}.`);
            }

            const resultado = await respuesta.json();
            if (solicitud !== solicitudGeocodificacion) return;
            lugares = (resultado.features || []).filter((lugar) =>
                Array.isArray(lugar.geometry?.coordinates)
                && lugar.geometry.coordinates.length >= 2
                && lugar.properties
            );
        } catch (error) {
            if (solicitud !== solicitudGeocodificacion) return;
            console.error('Error buscando direcciones y lugares:', error);
            resultados.querySelector('.estado-buscador-mapa')?.remove();
            try {
                const parametrosAlternativos = new URLSearchParams({ q: consulta });
                const respuestaAlternativa = await fetch(
                    `../api/geocodificar_lugar.php?${parametrosAlternativos}`,
                    { credentials: 'same-origin' }
                );
                const datosAlternativos = await respuestaAlternativa.json();
                if (!respuestaAlternativa.ok || !Array.isArray(datosAlternativos.features)) {
                    throw new Error(datosAlternativos.error || 'Falló la búsqueda alternativa.');
                }
                if (solicitud !== solicitudGeocodificacion) return;
                lugares = datosAlternativos.features.filter((lugar) =>
                    Array.isArray(lugar.geometry?.coordinates)
                    && lugar.geometry.coordinates.length >= 2
                    && lugar.properties
                );
                usoRespaldoGeografico = lugares.length > 0;
            } catch (errorAlternativo) {
                if (solicitud !== solicitudGeocodificacion) return;
                console.error('También falló el servicio alternativo de ubicaciones:', errorAlternativo);
                if (coincidenciasLocales.length === 0 && lugaresLocales.length === 0) {
                    mostrarEstadoBusqueda('Los servicios de búsqueda no están disponibles temporalmente. Puedes colocar el pin manualmente en el mapa.');
                    return;
                }
                const aviso = document.createElement('p');
                aviso.className = 'ayuda-mapa';
                aviso.textContent = 'No se pudieron consultar otros lugares; puedes elegir una ubicación conocida o colocar el pin manualmente.';
                resultados.appendChild(aviso);
                return;
            }
        }

        if (solicitud !== solicitudGeocodificacion) return;
        if (lugaresLocales.length > 0) {
            const nombresLocales = new Set(lugaresLocales.map((lugar) => normalizarBusqueda(lugar.nombre)));
            lugares = lugares.filter((lugar) =>
                !nombresLocales.has(normalizarBusqueda(lugar.properties.name || ''))
            );
        }
        if (usoRespaldoGeografico && lugares.length > 0) {
            const atribucion = document.createElement('p');
            atribucion.className = 'ayuda-mapa';
            atribucion.append('Resultados alternativos: datos de ');
            const enlaceAtribucion = document.createElement('a');
            enlaceAtribucion.href = 'https://www.openstreetmap.org/copyright';
            enlaceAtribucion.target = '_blank';
            enlaceAtribucion.rel = 'noopener noreferrer';
            enlaceAtribucion.textContent = 'OpenStreetMap';
            atribucion.appendChild(enlaceAtribucion);
            resultados.appendChild(atribucion);
        }
        lugares.sort((a, b) => {
            const aEsAreaAmplia = ['country', 'state', 'county'].includes(a.properties.type);
            const bEsAreaAmplia = ['country', 'state', 'county'].includes(b.properties.type);
            return Number(aEsAreaAmplia) - Number(bEsAreaAmplia);
        });

        if (lugares.length > 0) {
            const grupoMapa = crearGrupoResultados(resultados, 'Direcciones y lugares del mapa');
            lugares.forEach((lugar) => {
                const etiqueta = etiquetaUbicacion(lugar.properties);
                const detalle = [
                    etiqueta.zona,
                    etiqueta.tipo && `Tipo: ${etiqueta.tipo}`
                ].filter(Boolean).join(' · ');
                agregarOpcionResultado(grupoMapa, etiqueta.nombre, detalle, () => {
                    const [lng, lat] = lugar.geometry.coordinates;
                    const posicion = L.latLng(Number(lat), Number(lng));
                    if (!Number.isFinite(posicion.lat) || !Number.isFinite(posicion.lng)) {
                        mostrarEstadoBusqueda('No se pudieron leer las coordenadas de ese resultado. Elige otro.');
                        return;
                    }

                    solicitudGeocodificacion++;
                    boton.disabled = false;
                    boton.innerHTML = textoOriginal;
                    colocarMarcador(posicion, false);
                    mapa.setView(posicion, nivelZoomUbicacion(lugar.properties));
                    document.getElementById('input-direccion').value =
                        [etiqueta.nombre, etiqueta.zona].filter(Boolean).join(', ');
                    resultados.replaceChildren();
                });
            });
        }

        if (lugares.length === 0 && coincidenciasLocales.length === 0 && lugaresLocales.length === 0) {
            mostrarEstadoBusqueda(errorConsultaLocal
                ? 'No hubo coincidencias en el mapa y no se pudieron consultar tus establecimientos guardados.'
                : 'No encontramos coincidencias. Prueba con el nombre registrado, otra forma de escribirlo o añade colonia y ciudad.');
        } else if (errorConsultaLocal) {
            const aviso = document.createElement('p');
            aviso.className = 'ayuda-mapa';
            aviso.textContent = 'No se pudieron consultar los establecimientos registrados en Miravia.';
            resultados.appendChild(aviso);
        }
    } catch (error) {
        if (solicitud !== solicitudGeocodificacion) return;
        console.error('Error buscando ubicaciones:', error);
        if (coincidenciasLocales.length === 0) {
            mostrarEstadoBusqueda('No se pudo completar la búsqueda. Revisa tu conexión e inténtalo de nuevo.');
        }
    } finally {
        if (solicitud === solicitudGeocodificacion) {
            boton.disabled = false;
            boton.innerHTML = textoOriginal;
        }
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
    document.getElementById('buscador-input').addEventListener('keydown', (evento) => {
        if (evento.key === 'Enter') {
            evento.preventDefault();
            void buscarLugar();
        }
    });
});
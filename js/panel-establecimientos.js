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
const CLAVE_CACHE_ESTABLECIMIENTOS = 'miravia-establecimientos-propietario-3';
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
    guardarCacheEstablecimientos(establecimientosDisponibles);
    return establecimientosDisponibles;
}

function leerCacheEstablecimientos() {
    try {
        const datos = JSON.parse(localStorage.getItem(CLAVE_CACHE_ESTABLECIMIENTOS));
        return Array.isArray(datos) ? datos : null;
    } catch {
        return null;
    }
}

function guardarCacheEstablecimientos(establecimientos) {
    try {
        localStorage.setItem(CLAVE_CACHE_ESTABLECIMIENTOS, JSON.stringify(establecimientos));
    } catch (error) {
        console.warn('No se pudo guardar la caché de establecimientos.', error);
    }
}

function renderizarEstablecimientos(establecimientos) {
    const grid = document.getElementById('grid-establecimientos');
    if (!grid) return;
    grid.innerHTML = establecimientos.map(e => crearTarjetaHTML(e)).join('');
}

// 2. RENDERIZAR TARJETAS INICIALES
async function renderEstablecimientos() {
    const grid = document.getElementById('grid-establecimientos');
    if (!grid) return;

    const establecimientosEnCache = leerCacheEstablecimientos();
    if (establecimientosEnCache !== null) {
        renderizarEstablecimientos(establecimientosEnCache);
    }

    try {
        const establecimientos = await obtenerEstablecimientosDisponibles(true);
        renderizarEstablecimientos(establecimientos);
    } catch (error) {
        console.error('Error cargando establecimientos:', error);
        if (establecimientosEnCache === null) {
            grid.textContent = 'No se pudieron cargar los establecimientos. Intenta actualizar la página.';
        }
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

let catalogoOaxacaPromesa = null;
let catalogoOaxacaMunicipios = null;
let geojsonOaxacaCentrosPromesa = null;
let temporizadorAutocompletado = null;
let controladorBusquedaMapa = null;

function normalizarBusqueda(texto) {
    return String(texto ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

function claveFonetica(texto) {
    let limpia = normalizarBusqueda(texto);
    if (!limpia) return '';
    limpia = limpia
        .replace(/\b(?:de|del|la|las|los|el|en|san|santa|santo)\b/g, ' ')
        .replace(/qu([ei])/g, 'k$1')
        .replace(/c([ei])/g, 's$1')
        .replace(/gu([ei])/g, 'g$1')
        .replace(/hu([aeiou])/g, 'w$1')
        .replace(/gu([ao])/g, 'w$1')
        .replace(/ll/g, 'y')
        .replace(/ch/g, 'x')
        .replace(/[cz]/g, (m) => (m === 'z' ? 's' : 'k'))
        .replace(/v/g, 'b')
        .replace(/h/g, '')
        .replace(/x/g, 's')
        .replace(/(.)\1+/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();
    return limpia;
}

function terminosBusquedaLugar(texto) {
    const textoNormalizado = normalizarBusqueda(texto);
    const ignorar = new Set([
        'a', 'al', 'de', 'del', 'el', 'en', 'la', 'las', 'los', 'un', 'una', 'y',
        'hotel', 'hoteles', 'hospedaje', 'posada', 'posadas', 'hostal', 'hostales',
        'cabana', 'cabanas', 'restaurante', 'restaurantes', 'comedor', 'fonda',
        'atraccion', 'atracciones', 'tour', 'tours', 'colonia', 'barrio',
        'ciudad', 'localidad', 'municipio', 'estado', 'centro', 'mexico', 'mex'
    ]);
    return textoNormalizado.split(/\s+/).filter((termino) => termino && !ignorar.has(termino));
}

async function cargarCatalogoMunicipiosOaxaca() {
    if (catalogoOaxacaMunicipios) return catalogoOaxacaMunicipios;
    if (!catalogoOaxacaPromesa) {
        catalogoOaxacaPromesa = fetch('../datos/municipios/oaxaca-regiones.json')
            .then((resp) => (resp.ok ? resp.json() : null))
            .then((datos) => {
                if (!datos || !datos.namesByCvegeo) return [];
                const regiones = datos.regionsByCvegeo || {};
                catalogoOaxacaMunicipios = Object.entries(datos.namesByCvegeo).map(([cvegeo, nombre]) => ({
                    cvegeo,
                    nombre,
                    region: regiones[cvegeo] || '',
                    zona: [nombre, regiones[cvegeo], 'Oaxaca, México'].filter(Boolean).join(', '),
                    detalle: `Municipio de Oaxaca${regiones[cvegeo] ? ` · Región ${regiones[cvegeo]}` : ''}`,
                    alias: []
                }));
                return catalogoOaxacaMunicipios;
            })
            .catch(() => []);
    }
    return catalogoOaxacaPromesa;
}

async function obtenerCentroMunicipioOaxaca(cvegeo) {
    if (!geojsonOaxacaCentrosPromesa) {
        geojsonOaxacaCentrosPromesa = fetch('../datos/municipios/oaxaca.geojson')
            .then((resp) => (resp.ok ? resp.json() : null))
            .then((geo) => {
                const mapaCentros = new Map();
                if (!geo || !Array.isArray(geo.features)) return mapaCentros;
                geo.features.forEach((feat) => {
                    const codigo = String(feat.properties?.CVEGEO || '');
                    const geom = feat.geometry;
                    if (!codigo || !geom) return;
                    let minLat = 90, maxLat = -90, minLng = 180, maxLng = -180;
                    const recorrer = (coords) => {
                        if (!Array.isArray(coords)) return;
                        if (typeof coords[0] === 'number' && typeof coords[1] === 'number') {
                            if (coords[0] < minLng) minLng = coords[0];
                            if (coords[0] > maxLng) maxLng = coords[0];
                            if (coords[1] < minLat) minLat = coords[1];
                            if (coords[1] > maxLat) maxLat = coords[1];
                        } else {
                            coords.forEach(recorrer);
                        }
                    };
                    recorrer(geom.coordinates);
                    if (minLat <= maxLat && minLng <= maxLng) {
                        mapaCentros.set(codigo, {
                            lat: (minLat + maxLat) / 2,
                            lng: (minLng + maxLng) / 2
                        });
                    }
                });
                return mapaCentros;
            })
            .catch(() => new Map());
    }
    const centros = await geojsonOaxacaCentrosPromesa;
    return centros.get(String(cvegeo)) || null;
}

function obtenerLugaresCatalogoMapa() {
    const lugares = [...LUGARES_CONOCIDOS_MAPA];
    if (typeof DATOS_ESTADOS !== 'undefined') {
        Object.values(DATOS_ESTADOS).forEach((estado) => {
            if (!estado || typeof estado !== 'object' || !estado.nombre) return;
            if (Array.isArray(estado.coords) && estado.coords.length >= 2) {
                lugares.push({
                    nombre: estado.nombre,
                    alias: [estado.capital].filter(Boolean),
                    zona: `${estado.nombre}, México`,
                    detalle: estado.capital ? `Estado de México · Capital: ${estado.capital}` : 'Estado de México',
                    lat: Number(estado.coords[0]),
                    lng: Number(estado.coords[1])
                });
            }
            if (Array.isArray(estado.lugares)) {
                estado.lugares.forEach((lugar) => {
                    const lat = Number(lugar.lat ?? estado.coords?.[0]);
                    const lng = Number(lugar.lon ?? lugar.lng ?? estado.coords?.[1]);
                    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
                    lugares.push({
                        nombre: lugar.nombre,
                        alias: [lugar.region, estado.nombre].filter(Boolean),
                        zona: [lugar.nombre, lugar.region, estado.nombre, 'México'].filter(Boolean).join(', '),
                        detalle: lugar.descripcion || `Destino en ${estado.nombre}.`,
                        lat,
                        lng
                    });
                });
            }
        });
    }

    if (Array.isArray(catalogoOaxacaMunicipios)) {
        catalogoOaxacaMunicipios.forEach((mun) => {
            lugares.push(mun);
        });
    }

    const unicos = new Map();
    lugares.forEach((lugar) => {
        const clave = normalizarBusqueda(lugar.nombre);
        if (!clave) return;
        const previo = unicos.get(clave);
        if (!previo || (lugar.lat != null && previo.lat == null)) {
            unicos.set(clave, { ...(previo || {}), ...lugar });
        }
    });
    return Array.from(unicos.values());
}

function distanciaEntreCoordenadas(latitud1, longitud1, latitud2, longitud2) {
    const radianes = (grados) => grados * Math.PI / 180;
    const diferenciaLatitud = radianes(latitud2 - latitud1);
    const diferenciaLongitud = radianes(longitud2 - longitud1);
    const a = Math.sin(diferenciaLatitud / 2) ** 2
        + Math.cos(radianes(latitud1)) * Math.cos(radianes(latitud2))
        * Math.sin(diferenciaLongitud / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function etiquetaFallbackDireccion(posicion) {
    const lugarCercano = obtenerLugaresCatalogoMapa()
        .filter((lugar) => Number.isFinite(Number(lugar.lat)) && Number.isFinite(Number(lugar.lng)))
        .map((lugar) => ({
            lugar,
            distancia: distanciaEntreCoordenadas(posicion.lat, posicion.lng, Number(lugar.lat), Number(lugar.lng))
        }))
        .filter((resultado) => resultado.distancia <= 5)
        .sort((primero, segundo) => primero.distancia - segundo.distancia)[0];
    if (lugarCercano) return lugarCercano.lugar.zona;

    return `Ubicación seleccionada (${posicion.lat.toFixed(6)}, ${posicion.lng.toFixed(6)})`;
}

function distanciaEdicion(primera, segunda) {
    const lenA = primera.length;
    const lenB = segunda.length;
    if (lenA === 0) return lenB;
    if (lenB === 0) return lenA;
    if (Math.abs(lenA - lenB) > 4) return Math.abs(lenA - lenB);

    const dp = Array.from({ length: lenA + 1 }, () => new Array(lenB + 1).fill(0));
    for (let i = 0; i <= lenA; i++) dp[i][0] = i;
    for (let j = 0; j <= lenB; j++) dp[0][j] = j;

    for (let i = 1; i <= lenA; i++) {
        for (let j = 1; j <= lenB; j++) {
            const costo = primera[i - 1] === segunda[j - 1] ? 0 : 1;
            let valor = Math.min(
                dp[i - 1][j] + 1,
                dp[i][j - 1] + 1,
                dp[i - 1][j - 1] + costo
            );
            if (i > 1 && j > 1 && primera[i - 1] === segunda[j - 2] && primera[i - 2] === segunda[j - 1]) {
                valor = Math.min(valor, dp[i - 2][j - 2] + 1);
            }
            dp[i][j] = valor;
        }
    }
    return dp[lenA][lenB];
}

function similitudBigramas(a, b) {
    if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
    const paresA = new Map();
    for (let i = 0; i < a.length - 1; i++) {
        const bg = a.slice(i, i + 2);
        paresA.set(bg, (paresA.get(bg) || 0) + 1);
    }
    let interseccion = 0;
    for (let j = 0; j < b.length - 1; j++) {
        const bg = b.slice(j, j + 2);
        const cuenta = paresA.get(bg) || 0;
        if (cuenta > 0) {
            interseccion++;
            paresA.set(bg, cuenta - 1);
        }
    }
    return (2 * interseccion) / ((a.length - 1) + (b.length - 1));
}

function puntuarTerminoContraTokens(termino, tokensTexto, tokensFoneticos) {
    if (!termino) return 0;
    const terminoFon = claveFonetica(termino);
    let mejor = 0;

    for (let i = 0; i < tokensTexto.length; i++) {
        const token = tokensTexto[i];
        const tokenFon = tokensFoneticos[i] || '';
        if (!token) continue;

        if (termino === token) return 140;
        if (terminoFon && terminoFon === tokenFon) {
            mejor = Math.max(mejor, 120);
            continue;
        }
        if (termino.length >= 3 && token.startsWith(termino)) {
            mejor = Math.max(mejor, 100 - Math.min(20, token.length - termino.length));
            continue;
        }
        if (token.length >= 3 && termino.startsWith(token) && termino.length - token.length <= 3) {
            mejor = Math.max(mejor, 82);
            continue;
        }

        const maxErrores = Math.max(token.length, termino.length) >= 8 ? 3 : Math.max(token.length, termino.length) >= 5 ? 2 : 1;
        const dist = distanciaEdicion(termino, token);
        if (dist <= maxErrores && Math.min(termino.length, token.length) >= 3) {
            mejor = Math.max(mejor, 92 - dist * 18);
        }

        if (terminoFon.length >= 3 && tokenFon.length >= 3) {
            const distFon = distanciaEdicion(terminoFon, tokenFon);
            const maxFon = Math.max(tokenFon.length, terminoFon.length) >= 7 ? 2 : 1;
            if (distFon <= maxFon) {
                mejor = Math.max(mejor, 86 - distFon * 16);
            }
        }

        const sim = similitudBigramas(termino, token);
        if (sim >= 0.52) {
            mejor = Math.max(mejor, Math.round(sim * 78));
        }
    }
    return mejor;
}

function puntuarCoincidenciaDifusa(consulta, camposPrincipales, camposSecundarios = []) {
    const consultaNorm = normalizarBusqueda(consulta);
    const consultaCompacta = consultaNorm.replace(/\s+/g, '');
    if (!consultaNorm || consultaCompacta.length < 2) return 0;

    const principalesNorm = camposPrincipales.map(normalizarBusqueda).filter(Boolean);
    const secundariosNorm = camposSecundarios.map(normalizarBusqueda).filter(Boolean);
    const todosCampos = [...principalesNorm, ...secundariosNorm];
    if (todosCampos.length === 0) return 0;

    let puntos = 0;
    const nombrePrincipal = principalesNorm[0] || '';
    const nombreCompacto = nombrePrincipal.replace(/\s+/g, '');

    if (nombrePrincipal === consultaNorm || nombreCompacto === consultaCompacta) {
        puntos += 1000;
    } else if (nombrePrincipal.startsWith(consultaNorm) || nombreCompacto.startsWith(consultaCompacta)) {
        puntos += 650;
    } else if (nombrePrincipal.includes(consultaNorm) || (consultaCompacta.length >= 4 && nombreCompacto.includes(consultaCompacta))) {
        puntos += 480;
    } else if (todosCampos.some((c) => c.includes(consultaNorm) || (consultaCompacta.length >= 4 && c.replace(/\s+/g, '').includes(consultaCompacta)))) {
        puntos += 280;
    }

    const fonNombre = claveFonetica(nombrePrincipal).replace(/\s+/g, '');
    const fonConsulta = claveFonetica(consultaNorm).replace(/\s+/g, '');
    if (fonConsulta.length >= 3 && fonNombre) {
        if (fonNombre === fonConsulta) puntos += 520;
        else if (fonNombre.includes(fonConsulta)) puntos += 300;
        else if (Math.abs(fonNombre.length - fonConsulta.length) <= 3) {
            const distFull = distanciaEdicion(fonConsulta, fonNombre);
            const maxFull = Math.max(fonNombre.length, fonConsulta.length) >= 8 ? 3 : 2;
            if (distFull <= maxFull) puntos += 240 - distFull * 35;
        }
    }

    const terminos = terminosBusquedaLugar(consulta);
    const terminosActivos = terminos.length > 0 ? terminos : consultaNorm.split(/\s+/).filter(Boolean);
    const tokensPrincipal = nombrePrincipal.split(/\s+/).filter(Boolean);
    const tokensPrincipalFon = tokensPrincipal.map(claveFonetica);
    const tokensTodos = todosCampos.join(' ').split(/\s+/).filter(Boolean);
    const tokensTodosFon = tokensTodos.map(claveFonetica);

    let terminosCoincidentes = 0;
    let sumaPuntosTerminos = 0;
    terminosActivos.forEach((termino) => {
        const scorePrincipal = puntuarTerminoContraTokens(termino, tokensPrincipal, tokensPrincipalFon);
        const scoreTotal = Math.max(scorePrincipal * 1.25, puntuarTerminoContraTokens(termino, tokensTodos, tokensTodosFon));
        if (scoreTotal >= 40) {
            terminosCoincidentes++;
            sumaPuntosTerminos += scoreTotal;
        }
    });

    if (terminosActivos.length > 0 && terminosCoincidentes > 0) {
        const proporcion = terminosCoincidentes / terminosActivos.length;
        if (proporcion >= 0.5) {
            puntos += sumaPuntosTerminos * proporcion;
            if (terminosCoincidentes === terminosActivos.length) puntos += 180;
        }
    }

    return Math.round(puntos);
}

function encontrarEstablecimientosLocales(consulta, establecimientos) {
    return establecimientos
        .map((establecimiento) => {
            const puntuacion = puntuarCoincidenciaDifusa(
                consulta,
                [establecimiento.nombre],
                [establecimiento.direccion, establecimiento.municipio, establecimiento.estado, establecimiento.tipo]
            );
            return puntuacion >= 90 ? { establecimiento, puntuacion } : null;
        })
        .filter(Boolean)
        .sort((a, b) => b.puntuacion - a.puntuacion)
        .slice(0, 8)
        .map((coincidencia) => coincidencia.establecimiento);
}

function encontrarLugaresConocidosLocales(consulta) {
    const catalogo = obtenerLugaresCatalogoMapa();
    return catalogo
        .map((lugar) => {
            const puntuacion = puntuarCoincidenciaDifusa(
                consulta,
                [lugar.nombre],
                [lugar.zona, ...(lugar.alias || [])]
            );
            return puntuacion >= 120 ? { lugar, puntuacion } : null;
        })
        .filter(Boolean)
        .sort((a, b) => b.puntuacion - a.puntuacion)
        .slice(0, 8)
        .map((item) => item.lugar);
}

function corregirConsultaGeografica(consulta, lugaresSugeridos = []) {
    const limpia = normalizarBusqueda(consulta)
        .replace(/\b(?:hotel|hoteles|posada|hostal|cabana|cabanas|restaurante|restaurantes|comedor|fonda|atraccion|atracciones)\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (lugaresSugeridos.length > 0 && lugaresSugeridos[0].nombre) {
        const mejor = lugaresSugeridos[0];
        const terminos = terminosBusquedaLugar(consulta);
        const palabrasMejor = new Set(normalizarBusqueda(mejor.nombre).split(/\s+/));
        const extras = terminos.filter((t) =>
            !Array.from(palabrasMejor).some((pm) => pm === t || distanciaEdicion(t, pm) <= 2)
        );
        if (extras.length === 0) {
            return mejor.zona || `${mejor.nombre}, México`;
        }
        return `${extras.join(' ')} ${mejor.nombre}, México`;
    }
    return limpia.length >= 3 ? limpia : consulta;
}

function simplificarConsultaGeografica(consulta) {
    const simplificada = normalizarBusqueda(consulta)
        .replace(/\b(?:hotel|hoteles|posada|hostal|cabana|cabanas|restaurante|restaurantes|comedor|fonda)\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return simplificada.length >= 3 ? simplificada : consulta;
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
        road: 'Calle',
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
    const campoDireccion = document.getElementById('input-direccion');
    campoDireccion.value = etiquetaFallbackDireccion(posicion);
    let propiedades = null;

    try {
        const parametros = new URLSearchParams({
            lat: posicion.lat,
            lon: posicion.lng
        });
        const controlador = new AbortController();
        const temporizador = window.setTimeout(() => controlador.abort(), 5000);
        let respuesta;
        try {
            respuesta = await fetch(`https://photon.komoot.io/reverse?${parametros}`, {
                signal: controlador.signal
            });
        } finally {
            window.clearTimeout(temporizador);
        }
        if (!respuesta.ok) {
            throw new Error(`El servicio de direcciones respondió con HTTP ${respuesta.status}.`);
        }

        const resultado = await respuesta.json();
        if (solicitud !== solicitudGeocodificacion) return;
        propiedades = resultado.features?.[0]?.properties || null;
    } catch (error) {
        if (solicitud !== solicitudGeocodificacion) return;
        console.warn('El servicio principal no encontró la dirección del pin.', error);
    }

    if (!propiedades) {
        try {
            const parametrosAlternativos = new URLSearchParams({
                lat: posicion.lat,
                lon: posicion.lng
            });
            const controladorAlternativo = new AbortController();
            const temporizadorAlternativo = window.setTimeout(
                () => controladorAlternativo.abort(),
                10000
            );
            let respuestaAlternativa;
            try {
                respuestaAlternativa = await fetch(
                    `../api/geocodificar_lugar.php?${parametrosAlternativos}`,
                    {
                        credentials: 'same-origin',
                        signal: controladorAlternativo.signal
                    }
                );
            } finally {
                window.clearTimeout(temporizadorAlternativo);
            }
            const resultadoAlternativo = await respuestaAlternativa.json();
            if (!respuestaAlternativa.ok || !Array.isArray(resultadoAlternativo.features)) {
                throw new Error(resultadoAlternativo.error || 'Falló la búsqueda inversa alternativa.');
            }
            if (solicitud !== solicitudGeocodificacion) return;
            propiedades = resultadoAlternativo.features[0]?.properties || null;
        } catch (error) {
            if (solicitud !== solicitudGeocodificacion) return;
            console.error('El servicio alternativo no encontró la dirección del pin.', error);
        }
    }

    if (solicitud !== solicitudGeocodificacion) return;
    if (propiedades) {
        const etiqueta = etiquetaUbicacion(propiedades);
        campoDireccion.value = [etiqueta.nombre, etiqueta.zona].filter(Boolean).join(', ');
    } else {
        mostrarToast('No se encontró la dirección exacta. Dejamos la localidad o coordenadas del pin para que puedas confirmarla.', 'error');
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

// 4. BUSCADOR DEL MAPA (Estilo Google Maps: autocompletado en vivo + búsqueda difusa y fonética)
async function consultarPhotonMapa(textoConsulta, signal) {
    const parametros = new URLSearchParams({
        q: textoConsulta,
        lat: '23.6345',
        lon: '-102.5528',
        limit: '10'
    });
    const controlador = new AbortController();
    const abortar = () => controlador.abort();
    if (signal) signal.addEventListener('abort', abortar, { once: true });
    const temporizador = window.setTimeout(() => controlador.abort(), 7000);
    try {
        const respuesta = await fetch(`https://photon.komoot.io/api/?${parametros}`, {
            signal: controlador.signal
        });
        if (!respuesta.ok) {
            throw new Error(`El servicio de búsqueda respondió con HTTP ${respuesta.status}.`);
        }
        const resultado = await respuesta.json();
        return (resultado.features || []).filter((lugar) => {
            if (!Array.isArray(lugar.geometry?.coordinates) || lugar.geometry.coordinates.length < 2 || !lugar.properties) {
                return false;
            }
            const cc = String(lugar.properties.countrycode || '').toLowerCase();
            const pais = normalizarBusqueda(lugar.properties.country || '');
            return !cc || cc === 'mx' || pais.includes('mex');
        });
    } finally {
        window.clearTimeout(temporizador);
        if (signal) signal.removeEventListener('abort', abortar);
    }
}

async function consultarRespaldoGeocodificador(textoConsulta, signal) {
    const parametrosAlternativos = new URLSearchParams({ q: textoConsulta });
    const controlador = new AbortController();
    const abortar = () => controlador.abort();
    if (signal) signal.addEventListener('abort', abortar, { once: true });
    const temporizador = window.setTimeout(() => controlador.abort(), 10000);
    try {
        const respuesta = await fetch(
            `../api/geocodificar_lugar.php?${parametrosAlternativos}`,
            { credentials: 'same-origin', signal: controlador.signal }
        );
        const datos = await respuesta.json();
        if (!respuesta.ok || !Array.isArray(datos.features)) {
            throw new Error(datos.error || 'Falló la búsqueda alternativa.');
        }
        return datos.features.filter((lugar) =>
            Array.isArray(lugar.geometry?.coordinates)
            && lugar.geometry.coordinates.length >= 2
            && lugar.properties
        );
    } finally {
        window.clearTimeout(temporizador);
        if (signal) signal.removeEventListener('abort', abortar);
    }
}

async function seleccionarLugarCatalogo(lugar, boton, textoOriginal, resultados) {
    solicitudGeocodificacion++;
    if (controladorBusquedaMapa) controladorBusquedaMapa.abort();
    boton.disabled = false;
    boton.innerHTML = textoOriginal;

    let lat = Number(lugar.lat);
    let lng = Number(lugar.lng);
    if ((!Number.isFinite(lat) || !Number.isFinite(lng)) && lugar.cvegeo) {
        const centro = await obtenerCentroMunicipioOaxaca(lugar.cvegeo);
        if (centro) {
            lat = centro.lat;
            lng = centro.lng;
        }
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        try {
            const encontrados = await consultarPhotonMapa(`${lugar.nombre}, Oaxaca, México`);
            if (encontrados[0]) {
                [lng, lat] = encontrados[0].geometry.coordinates.map(Number);
            }
        } catch (error) {
            console.warn('No se pudo ubicar el municipio en el mapa:', error);
        }
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        mostrarToast(`No se encontraron coordenadas exactas para "${lugar.nombre}". Mueve el mapa manualmente.`, 'error');
        return;
    }

    const posicion = L.latLng(lat, lng);
    colocarMarcador(posicion, false);
    mapa.setView(posicion, lugar.cvegeo ? 12 : 14);
    document.getElementById('input-direccion').value = lugar.zona || lugar.nombre;
    resultados.replaceChildren();
}

async function buscarLugar({ esAutocompletado = false } = {}) {
    const consulta = document.getElementById('buscador-input').value.trim();
    const boton = document.getElementById('btn-buscar-lugar');
    const resultados = document.getElementById('resultados-mapa');

    if (!consulta) {
        if (!esAutocompletado) {
            mostrarEstadoBusqueda('Escribe una dirección, colonia, municipio o punto de referencia.');
        } else {
            resultados.replaceChildren();
        }
        return;
    }
    if (esAutocompletado && consulta.length < 2) {
        resultados.replaceChildren();
        return;
    }

    if (controladorBusquedaMapa) {
        controladorBusquedaMapa.abort();
    }
    controladorBusquedaMapa = new AbortController();
    const signal = controladorBusquedaMapa.signal;
    const solicitud = ++solicitudGeocodificacion;
    const textoOriginal = '<i class="fa-solid fa-magnifying-glass"></i>';

    if (!esAutocompletado) {
        boton.disabled = true;
        boton.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
        mostrarEstadoBusqueda('Buscando ubicaciones similares...');
    }

    await cargarCatalogoMunicipiosOaxaca();
    if (solicitud !== solicitudGeocodificacion) return;

    let coincidenciasLocales = [];
    const lugaresLocales = encontrarLugaresConocidosLocales(consulta);
    let errorConsultaLocal = false;

    try {
        try {
            const establecimientos = await obtenerEstablecimientosDisponibles();
            coincidenciasLocales = encontrarEstablecimientosLocales(consulta, establecimientos);
        } catch (error) {
            errorConsultaLocal = true;
            console.error('Error buscando establecimientos registrados:', error);
        }

        if (solicitud !== solicitudGeocodificacion) return;
        resultados.replaceChildren();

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
        }

        if (lugaresLocales.length > 0) {
            const grupoConocido = crearGrupoResultados(resultados, 'Municipios y destinos sugeridos');
            lugaresLocales.forEach((lugar) => {
                agregarOpcionResultado(
                    grupoConocido,
                    lugar.nombre,
                    lugar.detalle || lugar.zona,
                    () => { void seleccionarLugarCatalogo(lugar, boton, textoOriginal, resultados); }
                );
            });
        }

        const estadoBuscando = document.createElement('p');
        estadoBuscando.className = 'ayuda-mapa estado-buscador-mapa';
        estadoBuscando.textContent = 'Buscando direcciones y negocios en el mapa...';
        resultados.appendChild(estadoBuscando);
        if (!esAutocompletado) {
            boton.disabled = false;
            boton.innerHTML = textoOriginal;
        }

        let lugares = [];
        let usoRespaldoGeografico = false;
        let errorRespaldoGeografico = null;
        const consultaCorregida = corregirConsultaGeografica(consulta, lugaresLocales);

        try {
            lugares = await consultarPhotonMapa(consulta, signal);
            if (lugares.length < 3 && normalizarBusqueda(consultaCorregida) !== normalizarBusqueda(consulta)) {
                const adicionales = await consultarPhotonMapa(consultaCorregida, signal);
                lugares = [...lugares, ...adicionales];
            }
        } catch (error) {
            if (error.name === 'AbortError' || solicitud !== solicitudGeocodificacion) return;
            console.warn('Error en búsqueda principal del mapa:', error);
        }

        if (solicitud !== solicitudGeocodificacion) return;

        if (lugares.length === 0) {
            try {
                const consultaRespaldo = normalizarBusqueda(consultaCorregida) !== normalizarBusqueda(consulta)
                    ? consultaCorregida
                    : simplificarConsultaGeografica(consulta);
                lugares = await consultarRespaldoGeocodificador(consultaRespaldo, signal);
                usoRespaldoGeografico = lugares.length > 0;
            } catch (errorAlternativo) {
                if (errorAlternativo.name === 'AbortError' || solicitud !== solicitudGeocodificacion) return;
                console.error('También falló el servicio alternativo de ubicaciones:', errorAlternativo);
                errorRespaldoGeografico = errorAlternativo;
            }
        }

        if (solicitud !== solicitudGeocodificacion) return;
        resultados.querySelector('.estado-buscador-mapa')?.remove();

        // Deduplicar lugares remotos y evitar duplicar exactos del catálogo local
        const clavesVistas = new Set(lugaresLocales.map((l) => normalizarBusqueda(l.nombre)));
        lugares = lugares.filter((lugar) => {
            const nombreNorm = normalizarBusqueda(lugar.properties.name || '');
            const coords = lugar.geometry.coordinates;
            const clave = `${nombreNorm}|${Number(coords[1]).toFixed(3)}|${Number(coords[0]).toFixed(3)}`;
            if (!nombreNorm && clavesVistas.has(clave)) return false;
            if (lugaresLocales.some((l) => normalizarBusqueda(l.nombre) === nombreNorm)) return false;
            if (clavesVistas.has(clave)) return false;
            clavesVistas.add(clave);
            return true;
        });

        lugares.sort((a, b) => {
            const aEsAreaAmplia = ['country', 'state', 'county'].includes(a.properties.type);
            const bEsAreaAmplia = ['country', 'state', 'county'].includes(b.properties.type);
            return Number(aEsAreaAmplia) - Number(bEsAreaAmplia);
        });

        if (lugares.length > 0) {
            const grupoMapa = crearGrupoResultados(resultados, 'Direcciones y lugares del mapa');
            lugares.slice(0, 10).forEach((lugar) => {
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
            if (usoRespaldoGeografico) {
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
        }

        if (lugares.length === 0 && coincidenciasLocales.length === 0 && lugaresLocales.length === 0) {
            mostrarEstadoBusqueda(errorRespaldoGeografico
                ? 'Los servicios de búsqueda no están disponibles temporalmente. Puedes colocar el pin manualmente en el mapa.'
                : errorConsultaLocal
                    ? 'No hubo coincidencias en el mapa y no se pudieron consultar tus establecimientos guardados.'
                    : 'No encontramos coincidencias exactas. Prueba añadiendo municipio o estado (ej. "Ixtlán, Oaxaca") o coloca el pin en el mapa.');
        } else if (errorConsultaLocal) {
            const aviso = document.createElement('p');
            aviso.className = 'ayuda-mapa';
            aviso.textContent = 'No se pudieron consultar los establecimientos registrados en Miravia.';
            resultados.appendChild(aviso);
        }
    } catch (error) {
        if (error.name === 'AbortError' || solicitud !== solicitudGeocodificacion) return;
        console.error('Error buscando ubicaciones:', error);
        if (coincidenciasLocales.length === 0 && lugaresLocales.length === 0) {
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
    void cargarCatalogoMunicipiosOaxaca();
    const inputBuscador = document.getElementById('buscador-input');
    inputBuscador.addEventListener('keydown', (evento) => {
        if (evento.key === 'Enter') {
            evento.preventDefault();
            window.clearTimeout(temporizadorAutocompletado);
            void buscarLugar({ esAutocompletado: false });
        }
    });
    inputBuscador.addEventListener('input', () => {
        window.clearTimeout(temporizadorAutocompletado);
        const valor = inputBuscador.value.trim();
        if (valor.length < 2) {
            if (controladorBusquedaMapa) controladorBusquedaMapa.abort();
            document.getElementById('resultados-mapa').replaceChildren();
            return;
        }
        temporizadorAutocompletado = window.setTimeout(() => {
            void buscarLugar({ esAutocompletado: true });
        }, 320);
    });
});
// ==========================================
// MIRAVIA · ARMAR VIAJE PASO A PASO
// Lugares → Hospedaje → Comida → Ruta → Resumen
// ==========================================

document.addEventListener("DOMContentLoaded", () => {

    /* ------------------------------------------
       ESTADO ELEGIDO (de la URL)
    ------------------------------------------ */

    const parametros = new URLSearchParams(window.location.search);
    const parametroEditarViaje = parametros.get("editarViaje");
    let viajeEnEdicion = null;
    let indiceViajeEnEdicion = -1;
    let idViajeEnEdicion = "";
    let errorEdicionViaje = "";
    if (parametroEditarViaje) {
        try {
            const guardados = JSON.parse(localStorage.getItem("miravia_viajes") || "[]");
            if (!Array.isArray(guardados)) throw new Error("La lista guardada no tiene un formato válido.");
            const indiceLegacy = /^indice:(\d+)$/.exec(parametroEditarViaje);
            indiceViajeEnEdicion = indiceLegacy
                ? Number(indiceLegacy[1])
                : guardados.findIndex((viaje) => viaje && String(viaje.id) === parametroEditarViaje);
            viajeEnEdicion = guardados[indiceViajeEnEdicion] || null;
            if (!viajeEnEdicion || typeof viajeEnEdicion !== "object" || Array.isArray(viajeEnEdicion)) {
                throw new Error("No encontramos el viaje que quieres editar.");
            }
            idViajeEnEdicion = viajeEnEdicion.id !== undefined && viajeEnEdicion.id !== null
                ? String(viajeEnEdicion.id)
                : "";
        } catch (error) {
            console.error("No se pudo cargar el viaje para editarlo.", error);
            errorEdicionViaje = "No encontramos ese viaje guardado. Vuelve a Mis viajes e inténtalo otra vez.";
            viajeEnEdicion = null;
            indiceViajeEnEdicion = -1;
        }
    }
    const destinosGuardados = viajeEnEdicion && Array.isArray(viajeEnEdicion.lugares)
        ? viajeEnEdicion.lugares.filter((lugar) => typeof lugar === "string" && lugar.trim())
        : [];
    const enteroGuardado = (valor, defecto, minimo, maximo) => {
        const cantidad = Number(valor);
        return Number.isFinite(cantidad)
            ? Math.max(minimo, Math.min(maximo, Math.trunc(cantidad)))
            : defecto;
    };
    const valorEstado = parametros.get("estado") || (viajeEnEdicion && viajeEnEdicion.estado) ||
        localStorage.getItem("miravia_estado") || "oaxaca";
    const valorMunicipio = parametros.get("municipio") || (viajeEnEdicion && viajeEnEdicion.municipio) || "";
    const lugarInicial = parametros.get("lugar") || destinosGuardados[0] || "";
    const regionInicial = parametros.get("region") || (viajeEnEdicion && viajeEnEdicion.region) || "";
    const destinosIniciales = destinosGuardados.length ? destinosGuardados : parametros.getAll("destino");
    const latitudesDestinosIniciales = parametros.getAll("destino_lat");
    const longitudesDestinosIniciales = parametros.getAll("destino_lon");
    const hotelInicial = parametros.get("hotel") || (viajeEnEdicion && viajeEnEdicion.hotel) || "";
    const restauranteInicial = parametros.get("restaurante") || (viajeEnEdicion && viajeEnEdicion.restaurante) || "";
    const latitudInicial = Number(parametros.get("lat"));
    const longitudInicial = Number(parametros.get("lon"));
    const origenBaseGuardado = viajeEnEdicion && viajeEnEdicion.origenBaseRuta;
    const coordenadasOrigenGuardadas = origenBaseGuardado && Array.isArray(origenBaseGuardado.coords)
        ? origenBaseGuardado.coords.map((coordenada) =>
            coordenada === null || coordenada === "" ? NaN : Number(coordenada)
        )
        : [];
    const origenBaseInicial = coordenadasOrigenGuardadas.length >= 2 &&
        coordenadasOrigenGuardadas.slice(0, 2).every(Number.isFinite)
        ? {
            nombre: String(origenBaseGuardado.nombre || "Ubicación guardada"),
            coords: coordenadasOrigenGuardadas.slice(0, 2),
            esUbicacionActual: Boolean(origenBaseGuardado.esUbicacionActual)
        }
        : null;
    const modosGuardados = {
        Auto: "DRIVE",
        "Auto propio": "DRIVE",
        "Autobús": "TRANSIT",
        Autobus: "TRANSIT",
        Colectivo: "TRANSIT",
        Taxi: "TAXI",
        "Colectivo / urbano": "TRANSIT",
        Bicicleta: "BICYCLE",
        "A pie": "WALK"
    };
    const modoGuardadoCandidato = (viajeEnEdicion && viajeEnEdicion.modo) ||
        modosGuardados[viajeEnEdicion && viajeEnEdicion.transporte] || "DRIVE";
    const modoGuardado = ["DRIVE", "TAXI", "TRANSIT", "BICYCLE", "WALK"].includes(modoGuardadoCandidato)
        ? modoGuardadoCandidato
        : "DRIVE";

    const datos = DATOS_ESTADOS.obtener(valorEstado);

    const destinoElegido = document.getElementById("destinoElegido");

    if (!datos) {
        destinoElegido.textContent = "No encontramos ese estado";
        return;
    }

    const fuente = datos;
    const hotelesCatalogo = Array.isArray(fuente.hoteles) ? fuente.hoteles.slice() : [];
    const restaurantesCatalogo = Array.isArray(fuente.restaurantes) ? fuente.restaurantes.slice() : [];
    let lugaresDisponibles = Array.isArray(fuente.lugares) ? fuente.lugares.slice() : [];
    const normalizarZona = (valor) => String(valor || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/-/g, " ")
        .toLocaleLowerCase("es")
        .trim();
    const resumirDescripcion = (texto, limite = 150) => {
        const limpio = String(texto || "").replace(/\s+/g, " ").trim();
        return limpio.length > limite
            ? `${limpio.slice(0, limite - 1).trimEnd()}…`
            : limpio;
    };
    try {
        const catalogoGuardado = JSON.parse(localStorage.getItem(`miravia_destinos_${valorEstado}`) || "null");
        if (catalogoGuardado && catalogoGuardado.estado === valorEstado && Array.isArray(catalogoGuardado.lugares)) {
            const lugaresUnicos = new Map();
            catalogoGuardado.lugares.concat(lugaresDisponibles).forEach((lugar) => {
                if (lugar && lugar.nombre) {
                    const clave = lugar.nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
                    lugaresUnicos.set(clave, { ...(lugaresUnicos.get(clave) || {}), ...lugar });
                }
            });
            lugaresDisponibles = Array.from(lugaresUnicos.values());
        }
    } catch (error) {
        console.error("No se pudo cargar el catálogo de destinos guardado.", error);
    }

    const lugarEncontrado = lugaresDisponibles.find((lugar) =>
        lugar.nombre.toLocaleLowerCase("es").trim() === lugarInicial.toLocaleLowerCase("es").trim()
    ) || null;
    const municipioEncontrado = lugaresDisponibles.find((lugar) =>
        lugar.nombre.toLocaleLowerCase("es").trim() === valorMunicipio.toLocaleLowerCase("es").trim()
    ) || null;
    const regionesConocidas = {
        "valles centrales": "Valles Centrales",
        "sierra norte": "Sierra Norte",
        "sierra sur": "Sierra Sur",
        "costa": "Costa",
        "istmo": "Istmo",
        "mixteca": "Mixteca",
        "canada": "Cañada"
    };
    const claveRegion = normalizarZona(regionInicial);
    const regionSeleccionada = regionesConocidas[claveRegion] ||
        (lugarEncontrado ? lugarEncontrado.region : "") ||
        (municipioEncontrado ? municipioEncontrado.region : "");
    if (regionSeleccionada) {
        lugaresDisponibles = lugaresDisponibles.filter((lugar) =>
            (lugar.region || "").toLocaleLowerCase("es").trim() === regionSeleccionada.toLocaleLowerCase("es").trim()
        );
    }
    const latitudReferencia = parametros.has("lat")
        ? latitudInicial
        : (lugarEncontrado || municipioEncontrado || {}).lat;
    const longitudReferencia = parametros.has("lon")
        ? longitudInicial
        : (lugarEncontrado || municipioEncontrado || {}).lon;
    const tieneCentroReferencia = Number.isFinite(latitudReferencia) &&
        Number.isFinite(Number(longitudReferencia));
    const distanciaEntreCoordenadas = (lat1, lon1, lat2, lon2) => {
        const radianes = (grados) => grados * Math.PI / 180;
        const deltaLatitud = radianes(lat2 - lat1);
        const deltaLongitud = radianes(lon2 - lon1);
        const a = Math.sin(deltaLatitud / 2) ** 2 +
            Math.cos(radianes(lat1)) * Math.cos(radianes(lat2)) *
            Math.sin(deltaLongitud / 2) ** 2;
        return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    };
    if (tieneCentroReferencia && !regionSeleccionada && (valorMunicipio || lugarInicial)) {
        lugaresDisponibles = lugaresDisponibles.filter((lugar) => {
            const lat = Number(lugar.lat);
            const lon = Number(lugar.lon);
            return Number.isFinite(lat) && Number.isFinite(lon) &&
                distanciaEntreCoordenadas(Number(latitudReferencia), Number(longitudReferencia), lat, lon) <= 75;
        });
    }
    const lugarSeleccionado = lugarEncontrado
        ? {
            ...lugarEncontrado,
            region: lugarEncontrado.region || regionSeleccionada,
            lat: parametros.has("lat") ? latitudInicial : lugarEncontrado.lat,
            lon: parametros.has("lon") ? longitudInicial : lugarEncontrado.lon
        }
        : null;
    const zonaInicial = valorMunicipio || regionSeleccionada;
    let nombreDestino = lugarInicial || valorMunicipio || regionSeleccionada || datos.nombre;
    const donde = lugarInicial || valorMunicipio || datos.nombre;
    destinoElegido.textContent = `📍 ${donde} · ${datos.nombre}`;
    document.querySelector(".cabecera h1").textContent = `Mi viaje a ${datos.nombre}`;
    const imagenCabecera = (lugarSeleccionado && lugarSeleccionado.imagen) ||
        datos.imagenPortada ||
        ((datos.lugares || []).find((lugar) => lugar.imagen) || {}).imagen;
    if (imagenCabecera) {
        const urlImagenCabecera = new URL(imagenCabecera, document.baseURI).href;
        document.querySelector(".cabecera").style.backgroundImage =
            `linear-gradient(135deg, rgba(15, 157, 154, 0.9), rgba(37, 99, 235, 0.58) 58%, rgba(37, 99, 235, 0.2)), url("${urlImagenCabecera}")`;
    }
    const rutaDestinoResumen = document.getElementById("rutaDestinoResumen");
    if (rutaDestinoResumen) rutaDestinoResumen.textContent = `${donde}, ${datos.nombre}`;

    function coincideConZona(opcion, lugar, municipio = "") {
        const municipioEfectivo = municipio || lugarInicial;
        if (opcion.registrado) {
            const municipioSeleccionado = normalizarZona(municipioEfectivo);
            if (municipioSeleccionado) {
                const munOpcion = normalizarZona(opcion.municipio);
                const dirOpcion = normalizarZona(opcion.ubicacion);
                if (munOpcion === municipioSeleccionado) return true;
                if (munOpcion && (munOpcion.includes(municipioSeleccionado) || municipioSeleccionado.includes(munOpcion))) return true;
                if (dirOpcion && dirOpcion.includes(municipioSeleccionado)) return true;
                return false;
            }

            const latitudOpcion = Number(opcion.lat);
            const longitudOpcion = Number(opcion.lon);
            const puntos = (plan.lugares.length ? plan.lugares : [lugar])
                .map((destino) => ({
                    lat: Number(destino && destino.lat),
                    lon: Number(destino && (destino.lon || destino.lng))
                }))
                .filter((punto) => Number.isFinite(punto.lat) && Number.isFinite(punto.lon));

            if (puntos.length && Number.isFinite(latitudOpcion) && Number.isFinite(longitudOpcion)) {
                return puntos.some((punto) =>
                    distanciaEntreCoordenadas(punto.lat, punto.lon, latitudOpcion, longitudOpcion) <= 20
                );
            }
            if (tieneCentroReferencia && Number.isFinite(latitudOpcion) && Number.isFinite(longitudOpcion)) {
                return distanciaEntreCoordenadas(
                    Number(latitudReferencia),
                    Number(longitudReferencia),
                    latitudOpcion,
                    longitudOpcion
                ) <= 20;
            }
            return true;
        }

        const zonaSeleccionada = (lugar && lugar.region) || regionSeleccionada;
        if (zonaSeleccionada && opcion.region) {
            return normalizarZona(opcion.region) === normalizarZona(zonaSeleccionada);
        }
        const ubicacion = String(opcion.ubicacion || "").toLocaleLowerCase("es");
        const nombreOpcion = String(opcion.nombre || "").toLocaleLowerCase("es");
        const destino = String(lugar && lugar.nombre || municipio || zonaInicial || datos.nombre).toLocaleLowerCase("es").trim();
        const partesUbicacion = ubicacion.split(/[,·]/).map((parte) => parte.trim()).filter((parte) => parte.length > 2);
        return destino.length > 2 && (
            ubicacion.includes(destino) ||
            nombreOpcion.includes(destino) ||
            partesUbicacion.some((parte) => destino.includes(parte))
        );
    }

    async function cargarOpcionesRegistradas() {
        const municipioConsulta = valorMunicipio || lugarInicial;
        if (!municipioConsulta && !tieneCentroReferencia) return;

        try {
            let hotelesApi = null;
            let restaurantesApi = null;
            let atraccionesApi = null;

            if (municipioConsulta) {
                const paramsMun = new URLSearchParams({
                    estado: valorEstado,
                    municipio: municipioConsulta
                });
                const respuestaMun = await fetch(`../../api/establecimientos_municipio.php?${paramsMun}`);
                if (respuestaMun.ok) {
                    const datosMun = await respuestaMun.json();
                    if (datosMun.ok) {
                        hotelesApi = Array.isArray(datosMun.hoteles) ? datosMun.hoteles : [];
                        restaurantesApi = Array.isArray(datosMun.restaurantes) ? datosMun.restaurantes : [];
                        atraccionesApi = Array.isArray(datosMun.atracciones) ? datosMun.atracciones : [];
                    }
                }
            } else {
                const parametros = new URLSearchParams({ estado: valorEstado });
                if (tieneCentroReferencia) {
                    parametros.set("lat", String(latitudReferencia));
                    parametros.set("lng", String(longitudReferencia));
                }
                const [respuestaHoteles, respuestaRestaurantes] = await Promise.all([
                    fetch(`../../api/hoteles.php?${parametros}`),
                    fetch(`../../api/restaurantes.php?${parametros}`)
                ]);
                if (respuestaHoteles.ok) {
                    const datosHoteles = await respuestaHoteles.json();
                    hotelesApi = Array.isArray(datosHoteles.hoteles) ? datosHoteles.hoteles : [];
                }
                if (respuestaRestaurantes.ok) {
                    const datosRestaurantes = await respuestaRestaurantes.json();
                    restaurantesApi = Array.isArray(datosRestaurantes.restaurantes) ? datosRestaurantes.restaurantes : [];
                }
            }

            if (Array.isArray(hotelesApi)) {
                const registrados = hotelesApi.map((hotel) => ({
                    id: hotel.id,
                    registrado: true,
                    municipio: hotel.municipio,
                    nombre: hotel.nombre,
                    tipo: "Hotel",
                    ubicacion: hotel.direccion || `${hotel.municipio || ""}, ${hotel.estado || ""}`,
                    descripcion: hotel.descripcion || "Hospedaje registrado en Miravia.",
                    calificacion: Number(hotel.calificacion_promedio) || 0,
                    cantidadResenas: Number(hotel.cantidad_resenas) || 0,
                    precio: Number(hotel.precio_desde) > 0
                        ? `$${Number(hotel.precio_desde).toLocaleString("es-MX")}`
                        : "Consultar precio",
                    region: "",
                    imagen: hotel.imagen || "",
                    lat: Number(hotel.lat),
                    lon: Number(hotel.lng)
                }));
                if (registrados.length || municipioConsulta) {
                    hotelesCatalogo.splice(0, hotelesCatalogo.length, ...registrados);
                }
            }

            if (Array.isArray(restaurantesApi)) {
                const registrados = restaurantesApi.map((restaurante) => ({
                    id: restaurante.id,
                    registrado: true,
                    municipio: restaurante.municipio,
                    nombre: restaurante.nombre,
                    tipo: "Restaurante",
                    ubicacion: restaurante.direccion || `${restaurante.municipio || ""}, ${restaurante.estado || ""}`,
                    descripcion: restaurante.descripcion || "Lugar registrado en Miravia.",
                    calificacion: Number(restaurante.calificacion_promedio) || 0,
                    cantidadResenas: Number(restaurante.cantidad_resenas) || 0,
                    precio: Number(restaurante.precio_desde) > 0
                        ? `$${Number(restaurante.precio_desde).toLocaleString("es-MX")}`
                        : "Consultar precio",
                    region: "",
                    imagen: restaurante.imagen || "",
                    lat: Number(restaurante.lat),
                    lon: Number(restaurante.lng)
                }));
                if (registrados.length || municipioConsulta) {
                    restaurantesCatalogo.splice(0, restaurantesCatalogo.length, ...registrados);
                }
            }

            if (Array.isArray(atraccionesApi) && atraccionesApi.length) {
                const clavesExistentes = new Set(lugaresDisponibles.map((l) => normalizarZona(l.nombre)));
                atraccionesApi.forEach((atr) => {
                    if (clavesExistentes.has(normalizarZona(atr.nombre))) return;
                    lugaresDisponibles.unshift({
                        id: atr.id,
                        registrado: true,
                        nombre: atr.nombre,
                        descripcion: atr.descripcion || atr.direccion || "Atracción registrada en Miravia.",
                        region: atr.municipio || municipioConsulta,
                        imagen: atr.imagen ? `../../${atr.imagen}` : "../../img/lugares/atractivo.png",
                        lat: Number(atr.lat),
                        lon: Number(atr.lng)
                    });
                });
                if (typeof tarjetasLugares !== "undefined" && tarjetasLugares) {
                    tarjetasLugares.replaceChildren();
                    pintarLugares();
                }
            }

            if (typeof actualizarOpcionesPorZona === "function") {
                actualizarOpcionesPorZona();
            }
        } catch (error) {
            console.error("No se pudieron cargar las opciones registradas del destino.", error);
        }
    }

    const hotelesDisponibles = hotelesCatalogo.filter((opcion) =>
        coincideConZona(opcion, lugarSeleccionado || { nombre: zonaInicial, region: regionSeleccionada }, valorMunicipio)
    );
    const restaurantesDisponibles = restaurantesCatalogo.filter((opcion) =>
        coincideConZona(opcion, lugarSeleccionado || { nombre: zonaInicial, region: regionSeleccionada }, valorMunicipio)
    );
    document.querySelector("#paso3 h2").textContent = `Paso 3 · Hospedaje para tu viaje por ${donde}`;
    document.querySelector("#paso4 h2").textContent = `Paso 4 · Comida para tu viaje por ${donde}`;
    const lugaresPrecargados = destinosIniciales.length
        ? destinosIniciales.map((nombre, indice) => {
            const lugar = lugaresDisponibles.find((opcion) =>
                normalizarZona(opcion.nombre) === normalizarZona(nombre)
            );
            if (lugar) return lugar;
            const lat = Number(latitudesDestinosIniciales[indice]);
            const lon = Number(longitudesDestinosIniciales[indice]);
            return {
                nombre,
                region: regionSeleccionada || regionInicial,
                ...(Number.isFinite(lat) ? { lat } : {}),
                ...(Number.isFinite(lon) ? { lon } : {})
            };
        })
        : (lugarInicial
            ? lugaresDisponibles.filter((lugar) =>
                normalizarZona(lugar.nombre) === normalizarZona(lugarInicial)
            )
            : []);
    if (lugarInicial && !destinosIniciales.length && !lugaresPrecargados.length) {
        lugaresPrecargados.push({
            nombre: lugarInicial,
            region: regionInicial,
            lat: parametros.has("lat") ? latitudInicial : undefined,
            lon: parametros.has("lon") ? longitudInicial : undefined
        });
    }
    const hotelPrecargado = hotelInicial
        ? hotelesDisponibles.find((hotel) => normalizarZona(hotel.nombre) === normalizarZona(hotelInicial)) || null
        : null;
    const restaurantePrecargado = restauranteInicial
        ? restaurantesDisponibles.find((restaurante) =>
            normalizarZona(restaurante.nombre) === normalizarZona(restauranteInicial)
        ) || null
        : null;

    /* ------------------------------------------
       SELECCIÓN DEL USUARIO
    ------------------------------------------ */

    const plan = {
        estado: valorEstado,
        nombre: datos.nombre,
        municipio: valorMunicipio,
        hotel: hotelPrecargado,
        dias: enteroGuardado(viajeEnEdicion && viajeEnEdicion.dias, 1, 1, 30),
        noches: enteroGuardado(
            viajeEnEdicion && viajeEnEdicion.noches,
            Math.max(1, enteroGuardado(viajeEnEdicion && viajeEnEdicion.dias, 1, 1, 30) - 1),
            1,
            30
        ),
        habitaciones: enteroGuardado(viajeEnEdicion && viajeEnEdicion.habitaciones, 1, 1, 10),
        restaurante: restaurantePrecargado,
        viajeros: enteroGuardado(viajeEnEdicion && viajeEnEdicion.viajeros, 1, 1, 20),
        comidas: enteroGuardado(viajeEnEdicion && viajeEnEdicion.comidas, 1, 1, 90),
        lugares: lugaresPrecargados
    };

    function actualizarOpcionesPorZona() {
        const zonas = plan.lugares.length
            ? plan.lugares
            : [{ nombre: zonaInicial || datos.nombre, region: regionSeleccionada }];
        const hotelesZona = hotelesCatalogo.filter((opcion) =>
            zonas.some((lugar) => coincideConZona(opcion, lugar, valorMunicipio))
        );
        const restaurantesZona = restaurantesCatalogo.filter((opcion) =>
            zonas.some((lugar) => coincideConZona(opcion, lugar, valorMunicipio))
        );
        if (plan.hotel && !hotelesZona.includes(plan.hotel)) plan.hotel = null;
        if (plan.restaurante && !restaurantesZona.includes(plan.restaurante)) plan.restaurante = null;
        if (viajeEnEdicion && hotelInicial && !plan.hotel) {
            plan.hotel = hotelesZona.find((hotel) => normalizarZona(hotel.nombre) === normalizarZona(hotelInicial)) || null;
        }
        if (viajeEnEdicion && restauranteInicial && !plan.restaurante) {
            plan.restaurante = restaurantesZona.find((restaurante) =>
                normalizarZona(restaurante.nombre) === normalizarZona(restauranteInicial)
            ) || null;
        }
        hotelesDisponibles.splice(0, hotelesDisponibles.length, ...hotelesZona);
        restaurantesDisponibles.splice(0, restaurantesDisponibles.length, ...restaurantesZona);
        tarjetasHoteles.replaceChildren();
        tarjetasRestaurantes.replaceChildren();
        pintarHoteles();
        pintarRestaurantes();
        const destinos = zonas.map((lugar) => lugar.nombre).join(", ");
        document.querySelector("#paso3 h2").textContent = `Paso 3 · Hospedaje cerca de ${destinos}`;
        document.querySelector("#paso4 h2").textContent = `Paso 4 · Comida cerca de ${destinos}`;
        actualizarTotal();
    }

    void cargarOpcionesRegistradas();

    /* ------------------------------------------
       PASOS
    ------------------------------------------ */

    const TOTAL_PASOS = 6;
    const pasoSolicitado = Number(parametros.get("paso"));
    let pasoActual = [1, 2, 3, 4, 5, 6].includes(pasoSolicitado) ? pasoSolicitado : 6;

    const indicadores = Array.from(document.querySelectorAll(".paso-ind[data-paso]"));
    const pasos = indicadores.map((indicador) =>
        document.getElementById(`paso${indicador.dataset.paso}`)
    );
    const btnAtras = document.getElementById("btnAtras");
    const btnSiguiente = document.getElementById("btnSiguiente");
    const avisoSeleccion = document.getElementById("avisoSeleccion");
    const itinerarioNavegacion = document.getElementById("itinerarioNavegacion");

    function actualizarIndicadorItinerario() {
        const cantidad = plan.lugares.length;
        if (itinerarioNavegacion) itinerarioNavegacion.textContent =
            `Itinerario: ${cantidad} lugar${cantidad === 1 ? "" : "es"}`;
    }

    /* ------------------------------------------
       PINTAR TARJETAS
    ------------------------------------------ */

    const tarjetasHoteles = document.getElementById("tarjetasHoteles");
    const tarjetasRestaurantes = document.getElementById("tarjetasRestaurantes");
    const tarjetasLugares = document.getElementById("tarjetasLugares");
    const contadorLugares = document.getElementById("contadorLugares");
    const nochesHospedaje = document.getElementById("nochesHospedaje");
    const calculoHospedaje = document.getElementById("calculoHospedaje");
    const modalEstablecimiento = document.getElementById("modalEstablecimiento");
    document.getElementById("cerrarModalEstablecimiento").addEventListener("click", () => {
        modalEstablecimiento.close();
    });
    modalEstablecimiento.addEventListener("click", (evento) => {
        if (evento.target === modalEstablecimiento) modalEstablecimiento.close();
    });

    function pintarHoteles() {
        if (!hotelesDisponibles.length) {
            tarjetasHoteles.textContent = `Todavía no hay hospedajes dados de alta cerca de ${nombreDestino}. Puedes continuar sin seleccionar uno.`;
            return;
        }
        hotelesDisponibles.forEach((hotel) => {
            const tarjeta = document.createElement("article");
            tarjeta.className = "tarjeta hospedaje-card";
            if (plan.hotel === hotel) tarjeta.classList.add("elegida");
            const selectorHotel = document.createElement("button");
            selectorHotel.className = "hospedaje-select";
            selectorHotel.type = "button";
            selectorHotel.setAttribute("aria-pressed", String(plan.hotel === hotel));
            const fotografia = document.createElement("div");
            fotografia.className = "hospedaje-foto";
            const imagen = document.createElement("img");
            imagen.src = hotel.imagen
                ? (hotel.imagen.startsWith("../") || /^https?:\/\//i.test(hotel.imagen)
                    ? hotel.imagen
                    : `../../${hotel.imagen}`)
                : "../../img/lugares/hotel.png";
            imagen.alt = `Hotel: ${hotel.nombre}`;
            imagen.loading = "lazy";
            const tipo = document.createElement("span");
            tipo.className = "tipo-etiqueta";
            tipo.textContent = hotel.tipo;
            fotografia.append(imagen, tipo);

            const cuerpo = document.createElement("div");
            cuerpo.className = "hospedaje-cuerpo";
            const nombre = document.createElement("h3");
            nombre.textContent = hotel.nombre;
            const ubicacion = document.createElement("p");
            ubicacion.className = "ubicacion";
            ubicacion.textContent = hotel.ubicacion;
            const descripcion = document.createElement("p");
            descripcion.className = "descripcion";
            descripcion.textContent = hotel.descripcion;
            const pie = document.createElement("div");
            pie.className = "hospedaje-pie";
            const calificacion = document.createElement("span");
            calificacion.className = "calificacion";
            calificacion.append(document.createTextNode("★ "));
            const valorCalificacion = document.createElement("strong");
            valorCalificacion.textContent = Number(hotel.calificacion || 0).toFixed(1);
            const etiquetaCalificacion = document.createElement("small");
            const cantidadResenas = Number(hotel.cantidadResenas) || 0;
            etiquetaCalificacion.textContent = ` ${cantidadResenas} ${cantidadResenas === 1 ? "reseña" : "reseñas"}`;
            calificacion.append(valorCalificacion, etiquetaCalificacion);
            const precio = document.createElement("span");
            precio.className = "precio";
            const etiquetaPrecio = document.createElement("small");
            etiquetaPrecio.textContent = "Desde / noche";
            const valorPrecio = document.createElement("strong");
            valorPrecio.textContent = hotel.precio;
            precio.append(etiquetaPrecio, valorPrecio);
            pie.append(calificacion, precio);
            cuerpo.append(nombre, ubicacion, descripcion, pie);

            if (hotel.registrado) {
                const botonDetalle = document.createElement("button");
                botonDetalle.className = "btn-ver-establecimiento";
                botonDetalle.type = "button";
                botonDetalle.textContent = "Ver establecimiento";
                botonDetalle.addEventListener("click", (evento) => {
                    evento.stopPropagation();
                    void mostrarDetalleEstablecimiento(hotel.id);
                });
                tarjeta.appendChild(botonDetalle);
            }

            selectorHotel.append(fotografia, cuerpo);
            tarjeta.prepend(selectorHotel);
            imagen.addEventListener("error", (evento) => {
                if (!evento.currentTarget.dataset.respaldo) {
                    evento.currentTarget.dataset.respaldo = "1";
                    evento.currentTarget.src = "../../img/lugares/hotel.png";
                }
            });

            const seleccionarHospedaje = () => {
                tarjetasHoteles.querySelectorAll(".hospedaje-select").forEach((item) =>
                    {
                        item.classList.remove("elegida");
                        item.closest(".hospedaje-card").classList.remove("elegida");
                        item.setAttribute("aria-pressed", "false");
                    }
                );
                tarjeta.classList.add("elegida");
                selectorHotel.classList.add("elegida");
                selectorHotel.setAttribute("aria-pressed", "true");
                plan.hotel = hotel;
                avisoSeleccion.textContent = "";
                actualizarTotal();
            };

            selectorHotel.addEventListener("click", seleccionarHospedaje);
            tarjetasHoteles.appendChild(tarjeta);
        });
    }

    async function mostrarDetalleEstablecimiento(id) {
        const contenido = document.getElementById("detalleEstablecimiento");
        contenido.replaceChildren();
        const cargando = document.createElement("p");
        cargando.className = "detalle-cargando";
        cargando.textContent = "Cargando información del establecimiento...";
        contenido.appendChild(cargando);
        modalEstablecimiento.showModal();

        try {
            const respuesta = await fetch(`../../api/establecimiento_publico.php?id=${encodeURIComponent(id)}`);
            const resultado = await respuesta.json();
            if (!respuesta.ok || !resultado.ok || !resultado.establecimiento) {
                throw new Error(resultado.error || "No se pudo cargar el establecimiento.");
            }
            const establecimiento = resultado.establecimiento;
            contenido.replaceChildren();

            const imagenPrincipal = establecimiento.imagen
                ? `../../${establecimiento.imagen}`
                : "../../img/lugares/hotel.png";
            const portada = document.createElement("img");
            portada.className = "detalle-portada";
            portada.src = imagenPrincipal;
            portada.alt = `Foto de ${establecimiento.nombre}`;
            portada.addEventListener("error", () => {
                portada.src = "../../img/lugares/hotel.png";
            }, { once: true });
            contenido.appendChild(portada);

            const encabezado = document.createElement("header");
            const tipoEstablecimiento = document.createElement("p");
            tipoEstablecimiento.className = "detalle-tipo";
            tipoEstablecimiento.textContent = establecimiento.tipo === "hotel" ? "Hotel" : establecimiento.tipo;
            const titulo = document.createElement("h2");
            titulo.id = "tituloDetalleEstablecimiento";
            titulo.textContent = establecimiento.nombre;
            const direccion = document.createElement("p");
            direccion.className = "detalle-ubicacion";
            const direccionCompleta = String(establecimiento.direccion || "");
            const ubicacionNormalizada = normalizarZona(direccionCompleta);
            const municipioCompleto = String(establecimiento.municipio || "");
            const estadoCompleto = String(establecimiento.estado || "");
            const partesUbicacion = [direccionCompleta];
            if (municipioCompleto && !ubicacionNormalizada.includes(normalizarZona(municipioCompleto))) {
                partesUbicacion.push(municipioCompleto);
            }
            if (estadoCompleto && !normalizarZona(partesUbicacion.join(", ")).includes(normalizarZona(estadoCompleto))) {
                partesUbicacion.push(estadoCompleto);
            }
            direccion.textContent = partesUbicacion.filter(Boolean).join(", ");
            encabezado.append(tipoEstablecimiento, titulo, direccion);
            contenido.appendChild(encabezado);

            const resumen = document.createElement("p");
            resumen.className = "detalle-resumen";
            const promedio = Number(establecimiento.calificacion_promedio) || 0;
            resumen.textContent = `★ ${promedio.toFixed(1)} · ${Number(establecimiento.cantidad_resenas) || 0} reseñas` +
                (Number(establecimiento.precio_desde) > 0
                    ? ` · Desde ${Number(establecimiento.precio_desde).toLocaleString("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 })} por noche`
                    : " · Precio: consultar");
            contenido.appendChild(resumen);

            if (establecimiento.descripcion) {
                const descripcionCompleta = document.createElement("p");
                descripcionCompleta.className = "detalle-descripcion";
                descripcionCompleta.textContent = establecimiento.descripcion;
                contenido.appendChild(descripcionCompleta);
            }

            const datosContacto = [
                ["Teléfono", establecimiento.telefono],
                ["Correo", establecimiento.correo],
                ["Sitio web", establecimiento.sitio_web]
            ].filter(([, valor]) => Boolean(valor));
            if (datosContacto.length) {
                const seccionContacto = document.createElement("section");
                seccionContacto.className = "detalle-seccion";
                const tituloContacto = document.createElement("h3");
                tituloContacto.textContent = "Información de contacto";
                seccionContacto.appendChild(tituloContacto);
                datosContacto.forEach(([etiqueta, valor]) => {
                    const linea = document.createElement("p");
                    const nombreCampo = document.createElement("strong");
                    nombreCampo.textContent = `${etiqueta}: `;
                    const valorCampo = document.createElement("span");
                    valorCampo.textContent = valor;
                    linea.append(nombreCampo, valorCampo);
                    seccionContacto.appendChild(linea);
                });
                contenido.appendChild(seccionContacto);
            }

            const imagenes = [...new Set([establecimiento.imagen, ...(establecimiento.imagenes || [])].filter(Boolean))];
            if (imagenes.length) {
                const seccionGaleria = document.createElement("section");
                seccionGaleria.className = "detalle-seccion";
                const tituloGaleria = document.createElement("h3");
                tituloGaleria.textContent = "Galería";
                const galeria = document.createElement("div");
                galeria.className = "detalle-galeria";
                imagenes.forEach((ruta, indice) => {
                    const foto = document.createElement("img");
                    foto.src = `../../${ruta}`;
                    foto.alt = `Foto ${indice + 1} de ${establecimiento.nombre}`;
                    foto.loading = "lazy";
                    galeria.appendChild(foto);
                });
                seccionGaleria.append(tituloGaleria, galeria);
                contenido.appendChild(seccionGaleria);
            }

            const seccionResenas = document.createElement("section");
            seccionResenas.className = "detalle-seccion";
            const tituloResenas = document.createElement("h3");
            tituloResenas.textContent = "Reseñas y calificaciones";
            seccionResenas.appendChild(tituloResenas);
            const listaResenas = document.createElement("div");
            listaResenas.className = "detalle-resenas";
            seccionResenas.appendChild(listaResenas);
            contenido.appendChild(seccionResenas);
            try {
                const respuestaResenas = await fetch(`../../api/resenas.php?establecimiento_id=${encodeURIComponent(id)}`);
                const resultadoResenas = await respuestaResenas.json();
                if (!respuestaResenas.ok || !Array.isArray(resultadoResenas.resenas)) {
                    throw new Error(resultadoResenas.error || "No se pudieron cargar las reseñas.");
                }
                if (resultadoResenas.resenas.length) {
                    resultadoResenas.resenas.forEach((resena) => {
                        const tarjetaResena = document.createElement("article");
                        tarjetaResena.className = "detalle-resena";
                        const autor = document.createElement("strong");
                        autor.textContent = resena.autor || "Visitante";
                        const fecha = document.createElement("small");
                        fecha.textContent = resena.creado_en
                            ? new Date(String(resena.creado_en).replace(" ", "T")).toLocaleDateString("es-MX")
                            : "";
                        const calificacionResena = document.createElement("p");
                        calificacionResena.className = "detalle-estrellas";
                        calificacionResena.textContent = `${"★".repeat(Math.max(0, Math.min(5, Number(resena.calificacion) || 0)))}${"☆".repeat(5 - Math.max(0, Math.min(5, Number(resena.calificacion) || 0)))}`;
                        const comentario = document.createElement("p");
                        comentario.textContent = resena.comentario || "";
                        tarjetaResena.append(autor, fecha, calificacionResena, comentario);
                        listaResenas.appendChild(tarjetaResena);
                    });
                } else {
                    listaResenas.textContent = "Todavía no hay reseñas para este establecimiento.";
                }
            } catch (error) {
                console.error("No se pudieron cargar las reseñas del establecimiento.", error);
                listaResenas.textContent = "No fue posible cargar las reseñas. Intenta de nuevo más tarde.";
            }
        } catch (error) {
            console.error("No se pudo cargar la información del establecimiento.", error);
            contenido.replaceChildren();
            const mensajeError = document.createElement("p");
            mensajeError.className = "detalle-error";
            mensajeError.textContent = "No pudimos cargar la información del establecimiento. Intenta de nuevo.";
            contenido.appendChild(mensajeError);
        }
    }

    function pintarRestaurantes() {
        if (!restaurantesDisponibles.length) {
            tarjetasRestaurantes.textContent = `Todavía no hay lugares de comida dados de alta cerca de ${nombreDestino}. Puedes continuar sin seleccionar uno.`;
            return;
        }
        restaurantesDisponibles.forEach((restaurante) => {
            const tarjeta = document.createElement("article");
            tarjeta.className = "tarjeta";
            if (plan.restaurante === restaurante) tarjeta.classList.add("elegida");
            tarjeta.innerHTML =
                `<span class="tipo-etiqueta">${restaurante.tipo}</span>` +
                `<h3>${restaurante.nombre}</h3>` +
                `<p class="ubicacion">📍 ${restaurante.ubicacion}</p>` +
                `<p class="descripcion" title="${restaurante.descripcion}">${resumirDescripcion(restaurante.descripcion)}</p>` +
                `<p class="pie"><span class="calificacion">★ <strong>${restaurante.calificacion}</strong></span>` +
                `<span class="precio">desde <strong>${restaurante.precio}</strong>/persona</span></p>`;
            if (restaurante.registrado) {
                const botonDetalle = document.createElement("button");
                botonDetalle.className = "btn-ver-establecimiento";
                botonDetalle.type = "button";
                botonDetalle.textContent = "Ver establecimiento";
                botonDetalle.addEventListener("click", (evento) => {
                    evento.stopPropagation();
                    void mostrarDetalleEstablecimiento(restaurante.id);
                });
                tarjeta.appendChild(botonDetalle);
            }
            tarjeta.addEventListener("click", () => {
                tarjetasRestaurantes.querySelectorAll(".tarjeta").forEach((item) =>
                    item.classList.remove("elegida")
                );
                tarjeta.classList.add("elegida");
                plan.restaurante = restaurante;
                avisoSeleccion.textContent = "";
                actualizarTotal();
            });
            tarjetasRestaurantes.appendChild(tarjeta);
        });
    }

    function pintarLugares() {
        if (!lugaresDisponibles.length) {
            tarjetasLugares.textContent = `Aún no hay destinos cargados cerca de ${nombreDestino}.`;
            return;
        }
        lugaresDisponibles.forEach((lugar) => {
            const tarjeta = document.createElement("article");
            tarjeta.className = "tarjeta lugar";
            tarjeta.tabIndex = 0;
            tarjeta.setAttribute("role", "button");
            tarjeta.setAttribute("aria-pressed", String(plan.lugares.includes(lugar)));
            if (plan.lugares.includes(lugar)) tarjeta.classList.add("elegida");
            const claveLugar = String(lugar.nombre || "")
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .toLocaleLowerCase("es")
                .trim();
            const imagenesLugar = {
                "monte alban": "../../img/lugares/monte-alban.png",
                "hierve el agua": "../../img/lugares/hierve-el-agua.png",
                "puerto escondido": "../../img/lugares/puerto-escondido.png",
                "mitla": "../../img/lugares/mitla.jpg",
                "zona arqueologica de mitla": "../../img/lugares/mitla.jpg",
                "arbol del tule": "../../img/lugares/arbol-del-tule.jpg",
                "mazunte": "../../img/lugares/mazunte.jpg",
                "zipolite": "../../img/lugares/zipolite.jpg",
                "bahias de huatulco": "../../img/lugares/huatulco.jpg",
                "ixtlan de juarez": "../../img/lugares/hierve-el-agua.png",
                "capulalpam de mendez": "../../img/lugares/hierve-el-agua.png",
                "guelatao de juarez": "../../img/lugares/atractivo.png",
                "pueblos mancomunados": "../../img/lugares/hierve-el-agua.png",
                "teotitlan del valle": "../../img/lugares/teotitlan-del-valle.jpg",
                "oaxaca de juarez": "../../img/lugares/oaxaca-de-juarez.jpg"
            };
            const imagenLugar = lugar.imagen || imagenesLugar[claveLugar] || datos.imagenPortada || "../../img/lugares/atractivo.png";
            tarjeta.innerHTML =
                `<div class="lugar-foto"><img src="${imagenLugar}" alt="${lugar.nombre}" loading="lazy">` +
                `${lugar.fuenteImagen ? `<a class="credito-imagen-hospedaje" href="${lugar.fuenteImagen}" target="_blank" rel="noopener noreferrer">${lugar.creditoImagen || "Crédito de la imagen"}</a>` : ""}</div>` +
                `<div class="lugar-cuerpo"><h3>${lugar.nombre}</h3>` +
                `<p class="descripcion">${lugar.descripcion || ""}</p>` +
                `<div class="lugar-meta">` +
                `${lugar.region ? `<p class="ubicacion">Región ${lugar.region}</p>` : "<span></span>"}` +
                `<span class="lugar-accion">${plan.lugares.includes(lugar) ? "✓ Seleccionado" : "+ Agregar a mi plan"}</span>` +
                `</div></div>`;
            tarjeta.querySelector(".lugar-foto img").addEventListener("error", (evento) => {
                if (!evento.currentTarget.dataset.respaldo) {
                    evento.currentTarget.dataset.respaldo = "1";
                    evento.currentTarget.src = "../../img/lugares/atractivo.png";
                }
            });
            const creditoImagen = tarjeta.querySelector(".credito-imagen-hospedaje");
            if (creditoImagen) creditoImagen.addEventListener("click", (evento) => evento.stopPropagation());
            const alternarLugar = () => {
                const indice = plan.lugares.indexOf(lugar);
                if (indice >= 0) {
                    plan.lugares.splice(indice, 1);
                    tarjeta.classList.remove("elegida");
                    tarjeta.setAttribute("aria-pressed", "false");
                    tarjeta.querySelector(".lugar-accion").textContent = "+ Agregar a mi plan";
                } else {
                    plan.lugares.push(lugar);
                    tarjeta.classList.add("elegida");
                    tarjeta.setAttribute("aria-pressed", "true");
                    tarjeta.querySelector(".lugar-accion").textContent = "✓ Seleccionado";
                }
                contadorLugares.textContent = `Lugares seleccionados: ${plan.lugares.length}`;
                actualizarIndicadorItinerario();
                actualizarDestinoRuta();
                avisoSeleccion.textContent = "";
                actualizarOpcionesPorZona();
            };
            tarjeta.addEventListener("click", alternarLugar);
            tarjeta.addEventListener("keydown", (evento) => {
                if (evento.target.closest("a")) return;
                if (evento.key === "Enter" || evento.key === " ") {
                    evento.preventDefault();
                    alternarLugar();
                }
            });
            tarjetasLugares.appendChild(tarjeta);
        });
        contadorLugares.textContent = `Lugares seleccionados: ${plan.lugares.length}`;
        actualizarIndicadorItinerario();
    }

    if (regionSeleccionada) {
        const descripcionPasoLugares = document.querySelector("#paso1 .paso-descripcion");
        if (descripcionPasoLugares) {
            descripcionPasoLugares.textContent =
                `Lugares disponibles en la región ${regionSeleccionada}. Puedes seleccionar varios para tu itinerario.`;
        }
    }

    pintarHoteles();
    pintarRestaurantes();
    pintarLugares();

    /* ------------------------------------------
       CÁLCULO DEL PRESUPUESTO EN VIVO
       (se actualiza mientras eliges)
    ------------------------------------------ */

    const duracionViaje = document.getElementById("duracionViaje");
    const viajerosDatosViaje = document.getElementById("viajerosDatosViaje");
    const cantidadViajeros = document.getElementById("cantidadViajeros");
    const cantidadHabitaciones = document.getElementById("cantidadHabitaciones");
    const cantidadComidas = document.getElementById("cantidadComidas");
    duracionViaje.value = String(plan.dias);
    viajerosDatosViaje.value = String(plan.viajeros);
    nochesHospedaje.value = String(plan.noches);
    cantidadViajeros.value = String(plan.viajeros);
    cantidadHabitaciones.value = String(plan.habitaciones);
    cantidadComidas.value = String(plan.comidas);

    const numero = (precio) =>
        parseFloat(String(precio || "").replace(/[^\d.]/g, "")) || 0;

    const dinero = (valor) =>
        "$" + Math.round(valor).toLocaleString("es-MX");

    function actualizarTotal() {
        if (plan.hotel) {
            const precioNoche = numero(plan.hotel.precio);
            const costoHospedaje = precioNoche * plan.noches * plan.habitaciones;
            calculoHospedaje.textContent =
                `${dinero(precioNoche)} por noche × ${plan.noches} ${plan.noches === 1 ? "noche" : "noches"} × ${plan.habitaciones} ${plan.habitaciones === 1 ? "habitación" : "habitaciones"} = ${dinero(costoHospedaje)} de hospedaje`;
        } else {
            calculoHospedaje.textContent = "Elige un hotel para calcular el costo de tu estancia.";
        }
        const costoTraslado = calcularCostoTraslado();
        actualizarCostoResumenRuta();

        const costoHospedaje = plan.hotel
            ? numero(plan.hotel.precio) * plan.noches * plan.habitaciones
            : 0;
        const costoComidas = plan.restaurante
            ? numero(plan.restaurante.precio) * plan.viajeros * plan.comidas
            : 0;
        const costoHotelResumen = document.getElementById("resumenCostoHotel");
        if (costoHotelResumen && plan.hotel) {
            costoHotelResumen.textContent =
                `${dinero(numero(plan.hotel.precio))} × ${plan.noches} noches × ${plan.habitaciones} hab. = ${dinero(costoHospedaje)}`;
        }
        const costoComidasResumen = document.getElementById("resumenCostoComidas");
        if (costoComidasResumen && plan.restaurante) {
            costoComidasResumen.textContent =
                `${dinero(numero(plan.restaurante.precio))} × ${plan.viajeros} viajeros × ${plan.comidas} comidas = ${dinero(costoComidas)}`;
        }
        const costoTotalResumen = document.getElementById("resumenCostoTotal");
        if (costoTotalResumen) {
            costoTotalResumen.textContent = dinero(costoHospedaje + costoComidas + costoTraslado);
        }
        const descripcionTotalResumen = document.getElementById("descripcionCostoTotal");
        if (descripcionTotalResumen) {
            descripcionTotalResumen.textContent =
                `${plan.noches} ${plan.noches === 1 ? "noche" : "noches"} · ${plan.viajeros} ${plan.viajeros === 1 ? "viajero" : "viajeros"} · ${plan.comidas} ${plan.comidas === 1 ? "comida" : "comidas"} por persona`;
        }

    }

    const aeropuertos = {
        aicm: { nombre: "Ciudad de México · AICM", coords: [19.4361, -99.0719] },
        nlu: { nombre: "Santa Lucía · AIFA", coords: [19.7553, -99.0164] },
        pbc: { nombre: "Puebla · Hermanos Serdán", coords: [19.1581, -98.3714] },
        gdl: { nombre: "Guadalajara · Aeropuerto Miguel Hidalgo", coords: [20.5218, -103.3112] },
        bjx: { nombre: "León · Aeropuerto del Bajío", coords: [20.9935, -101.4808] },
        qro: { nombre: "Querétaro · Aeropuerto Intercontinental", coords: [20.6173, -100.1857] },
        cun: { nombre: "Cancún · Aeropuerto Internacional", coords: [21.0365, -86.8771] },
        oax: { nombre: "Oaxaca · Aeropuerto Xoxocotlán", coords: [16.9999, -96.7266] },
        pxm: { nombre: "Puerto Escondido · Aeropuerto Internacional", coords: [15.8769, -97.0891] },
        hux: { nombre: "Huatulco · Aeropuerto Internacional", coords: [15.7753, -96.2626] },
        mty: { nombre: "Monterrey · Aeropuerto Mariano Escobedo", coords: [25.7785, -100.107] },
        tij: { nombre: "Tijuana · Aeropuerto Internacional", coords: [32.5411, -116.970] },
        pvr: { nombre: "Puerto Vallarta · Aeropuerto Internacional", coords: [20.6801, -105.2544] },
        mid: { nombre: "Mérida · Aeropuerto Internacional", coords: [20.9369, -89.6577] },
        ver: { nombre: "Veracruz · Aeropuerto Internacional", coords: [19.1459, -96.1873] },
        tgz: { nombre: "Tuxtla Gutiérrez · Aeropuerto Ángel Albino Corzo", coords: [16.5636, -93.0225] },
        aca: { nombre: "Acapulco · Aeropuerto Internacional", coords: [16.7571, -99.7537] },
        sjd: { nombre: "Los Cabos · Aeropuerto Internacional", coords: [23.1518, -109.721] }
    };
    let destinoCoordenadas = parametros.has("lat") && parametros.has("lon") &&
        Number.isFinite(latitudInicial) && Number.isFinite(longitudInicial)
        ? [latitudInicial, longitudInicial]
        : lugarSeleccionado && Number.isFinite(Number(lugarSeleccionado.lat)) &&
            Number.isFinite(Number(lugarSeleccionado.lon || lugarSeleccionado.lng))
            ? [Number(lugarSeleccionado.lat), Number(lugarSeleccionado.lon || lugarSeleccionado.lng)]
            : datos.coords;
    const planRuta = {
        origen: origenBaseInicial,
        puntoInicio: null,
        modo: modoGuardado,
        distanciaKm: 0,
        duracionHoras: 0,
        calculada: false,
        descripcionTransporte: "",
        tramos: [],
        paradas: [],
        opciones: [],
        rutaSeleccionada: null
    };
    const botonUbicacion = document.getElementById("btnUsarUbicacion");
    const aeropuertoLlegada = document.getElementById("aeropuertoLlegada");
    const inicioRecorrido = document.getElementById("inicioRecorrido");
    const modoTransporte = document.getElementById("modoTransporte");
    const recomendacionTransporte = document.getElementById("recomendacionTransporte");
    const opcionesRuta = document.getElementById("opcionesRuta");
    const textoOrigen = document.getElementById("rutaOrigen");
    const resultadoRuta = document.getElementById("rutaResultado");
    const panelGasolina = document.getElementById("panelGasolina");
    const panelTaxi = document.getElementById("panelTaxi");
    const panelColectivo = document.getElementById("panelColectivo");
    const rendimientoVehiculo = document.getElementById("rendimientoVehiculo");
    const precioGasolinaLitro = document.getElementById("precioGasolinaLitro");
    const viajeRedondo = document.getElementById("viajeRedondo");
    const resultadoGasolina = document.getElementById("costoGasolina");
    const gasolinaCostoTotal = document.getElementById("gasolinaCostoTotal");
    const gasolinaAlcance = document.getElementById("gasolinaAlcance");
    const tarifaTaxiBase = document.getElementById("tarifaTaxiBase");
    const tarifaTaxiKm = document.getElementById("tarifaTaxiKm");
    const costoTaxiResultado = document.getElementById("costoTaxi");
    const costoTaxiTotal = document.getElementById("costoTaxiTotal");
    const tarifaColectivo = document.getElementById("tarifaColectivo");
    const tarifaColectivoKm = document.getElementById("tarifaColectivoKm");
    const costoColectivoResultado = document.getElementById("costoColectivo");
    const costoColectivoTotal = document.getElementById("costoColectivoTotal");
    const alcancesTransporte = document.getElementById("alcancesTransporte");
    const rutaCoberturaAviso = document.getElementById("rutaCoberturaAviso");
    const tiposTransporte = document.getElementById("tiposTransporte");
    modoTransporte.value = modoGuardado;
    if (planRuta.origen) textoOrigen.textContent = planRuta.origen.nombre;

    function mostrarErrorRuta(mensaje) {
        resultadoRuta.textContent = mensaje;
        resultadoRuta.classList.add("ruta-resultado-error");
    }

    function limpiarErrorRuta() {
        resultadoRuta.classList.remove("ruta-resultado-error");
    }

    if (viajeEnEdicion) {
        [
            [rendimientoVehiculo, "rendimientoVehiculo"],
            [precioGasolinaLitro, "precioGasolinaLitro"],
            [tarifaTaxiBase, "tarifaTaxiBase"],
            [tarifaTaxiKm, "tarifaTaxiKm"],
            [tarifaColectivo, "tarifaColectivo"],
            [tarifaColectivoKm, "tarifaColectivoKm"]
        ].forEach(([control, propiedad]) => {
            const valor = Number(viajeEnEdicion[propiedad]);
            if (!Number.isFinite(valor)) return;
            const minimo = control.min ? Number(control.min) : -Infinity;
            const maximo = control.max ? Number(control.max) : Infinity;
            control.value = String(Math.max(minimo, Math.min(maximo, valor)));
        });
        if (typeof viajeEnEdicion.viajeRedondo === "boolean") {
            viajeRedondo.checked = viajeEnEdicion.viajeRedondo;
        }
    }
    const CLAVE_UBICACION_RUTA = "miravia_ubicacion_ruta";
    const VIGENCIA_UBICACION_MS = 30 * 60 * 1000;
    let solicitudUbicacionActiva = false;
    let solicitudAutomaticaUbicacionHecha = false;
    let solicitudNombreUbicacion = 0;
    let mapaRuta = null;
    let mapaRutaOpenStreetMap = null;
    let marcadoresBaseRutaOpenStreetMap = [];
    let lineasRutaOpenStreetMap = [];
    let lineaProgresoRutaOpenStreetMap = null;
    let marcadoresRutaOpenStreetMap = [];
    let mapaGooglePromise = null;
    let lineaRuta = null;
    let lineaProgresoRuta = null;
    let marcadorVehiculoRuta = null;
    let animacionRutaId = null;
    let marcadoresRuta = [];
    let marcadorBaseOrigen = null;
    let marcadorBaseDestino = null;

    function cargarGoogleMaps() {
        if (window.google && window.google.maps) return Promise.resolve();
        if (mapaGooglePromise) return mapaGooglePromise;

        mapaGooglePromise = fetch("../../api/google_routes.php?config=map", { cache: "no-store" })
            .then(async (respuesta) => {
                const configuracion = await respuesta.json();
                if (!respuesta.ok || !configuracion.mapKey) {
                    throw new Error(configuracion.error || "El mapa no está disponible en este momento.");
                }
                return configuracion.mapKey;
            })
            .then((clave) => new Promise((resolve, reject) => {
                const script = document.createElement("script");
                script.async = true;
                script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(clave)}&language=es&region=MX`;
                script.onload = () => {
                    if (window.google && window.google.maps) resolve();
                    else reject(new Error("No pudimos mostrar el mapa en este momento."));
                };
                script.onerror = () => reject(new Error("No pudimos cargar el mapa. Revisa tu conexión e inténtalo de nuevo."));
                document.head.appendChild(script);
            }))
            .catch((error) => {
                mapaGooglePromise = null;
                throw error;
            });
        return mapaGooglePromise;
    }

    async function inicializarMapaRuta() {
        const elemento = document.getElementById("miniMapa");
        const mapaInicial = document.getElementById("rutaMapaInicial");
        if (!elemento) return false;
        elemento.hidden = false;
        try {
            await cargarGoogleMaps();
        } catch (error) {
            if (mapaInicial) {
                mapaInicial.hidden = false;
                mapaInicial.classList.add("ruta-mapa-inicial--aviso");
                mapaInicial.querySelector("strong").textContent = "Mapa de ubicaciones disponible";
                mapaInicial.querySelector("small").textContent =
                    "Pulsa «Calcular rutas» para consultar el trayecto que elegiste.";
            }
            if (!window.L) return false;
            if (!mapaRutaOpenStreetMap) {
                mapaRutaOpenStreetMap = L.map(elemento, { zoomControl: true, scrollWheelZoom: false })
                    .setView(destinoCoordenadas, 8);
                L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
                    maxZoom: 18,
                    attribution: "&copy; OpenStreetMap contributors"
                }).addTo(mapaRutaOpenStreetMap);
            }
            actualizarMarcadoresBaseRuta();
            window.setTimeout(() => mapaRutaOpenStreetMap.invalidateSize(), 0);
            return false;
        }
        if (mapaRutaOpenStreetMap) {
            mapaRutaOpenStreetMap.remove();
            mapaRutaOpenStreetMap = null;
            marcadoresBaseRutaOpenStreetMap = [];
        }
        if (!mapaRuta) {
            mapaRuta = new google.maps.Map(elemento, {
                center: { lat: destinoCoordenadas[0], lng: destinoCoordenadas[1] },
                zoom: 8,
                zoomControl: true,
                mapTypeControl: false,
                streetViewControl: false,
                fullscreenControl: false,
                gestureHandling: "greedy"
            });
        }
        if (mapaInicial) {
            mapaInicial.hidden = true;
            mapaInicial.classList.remove("ruta-mapa-inicial--aviso");
        }
        actualizarMarcadoresBaseRuta();
        return true;
    }

    function obtenerPaddingMapaRuta() {
        const esMovil = window.innerWidth <= 700;
        const padding = {
            top: esMovil ? 150 : 80,
            right: 24,
            bottom: esMovil ? Math.round(window.innerHeight * 0.48) : 115,
            left: esMovil ? 24 : Math.min(390, Math.max(360, Math.round(window.innerWidth * 0.3)))
        };
        return {
            google: padding,
            leaflet: {
                paddingTopLeft: [padding.left, padding.top],
                paddingBottomRight: [padding.right, padding.bottom]
            }
        };
    }

    function actualizarMarcadoresBaseRuta() {
        const origen = obtenerOrigenRecorrido();
        if (mapaRuta) {
            if (marcadorBaseOrigen) marcadorBaseOrigen.setMap(null);
            if (marcadorBaseDestino) marcadorBaseDestino.setMap(null);
            if (origen) {
                marcadorBaseOrigen = new google.maps.Marker({
                    map: mapaRuta,
                    position: { lat: origen.coords[0], lng: origen.coords[1] },
                    title: `Salida: ${origen.nombre}`,
                    label: { text: "A", color: "#fff", fontWeight: "700" }
                });
            }
            marcadorBaseDestino = new google.maps.Marker({
                map: mapaRuta,
                position: { lat: destinoCoordenadas[0], lng: destinoCoordenadas[1] },
                title: `Destino: ${nombreDestino}`,
                label: { text: "B", color: "#fff", fontWeight: "700" }
            });
            if (origen) {
                const limites = new google.maps.LatLngBounds();
                limites.extend({ lat: origen.coords[0], lng: origen.coords[1] });
                limites.extend({ lat: destinoCoordenadas[0], lng: destinoCoordenadas[1] });
                mapaRuta.fitBounds(limites, obtenerPaddingMapaRuta().google);
            } else {
                mapaRuta.setCenter({ lat: destinoCoordenadas[0], lng: destinoCoordenadas[1] });
                mapaRuta.setZoom(8);
            }
            return;
        }
        if (!mapaRutaOpenStreetMap) return;
        marcadoresBaseRutaOpenStreetMap.forEach((marcador) => mapaRutaOpenStreetMap.removeLayer(marcador));
        const puntos = origen ? [origen.coords, destinoCoordenadas] : [destinoCoordenadas];
        marcadoresBaseRutaOpenStreetMap = puntos.map((coordenadas, indice) => {
            const esOrigen = Boolean(origen) && indice === 0;
            const marcador = L.circleMarker(coordenadas, {
                radius: 9,
                color: "#fff",
                weight: 3,
                fillColor: esOrigen ? "#168b78" : "#ed7148",
                fillOpacity: 1
            }).bindTooltip(esOrigen ? "A · Salida" : "B · Destino", {
                permanent: true,
                direction: "top"
            }).addTo(mapaRutaOpenStreetMap);
            return marcador;
        });
        if (origen) {
            mapaRutaOpenStreetMap.fitBounds(L.latLngBounds(puntos), {
                ...obtenerPaddingMapaRuta().leaflet,
                maxZoom: 11
            });
        } else {
            mapaRutaOpenStreetMap.setView(destinoCoordenadas, 8);
        }
    }

    function limpiarTrazoRuta(actualizarBase = true) {
        if (animacionRutaId !== null) {
            window.cancelAnimationFrame(animacionRutaId);
            animacionRutaId = null;
        }
        if (lineaRuta) lineaRuta.setMap(null);
        if (lineaProgresoRuta) lineaProgresoRuta.setMap(null);
        if (marcadorVehiculoRuta) {
            if (typeof marcadorVehiculoRuta.setMap === "function") marcadorVehiculoRuta.setMap(null);
            else if (mapaRutaOpenStreetMap) mapaRutaOpenStreetMap.removeLayer(marcadorVehiculoRuta);
        }
        marcadoresRuta.forEach((marcador) => marcador.setMap(null));
        lineaRuta = null;
        lineaProgresoRuta = null;
        marcadorVehiculoRuta = null;
        marcadoresRuta = [];
        if (mapaRutaOpenStreetMap) {
            if (lineaProgresoRutaOpenStreetMap) {
                mapaRutaOpenStreetMap.removeLayer(lineaProgresoRutaOpenStreetMap);
            }
            lineasRutaOpenStreetMap.forEach((linea) => mapaRutaOpenStreetMap.removeLayer(linea));
            marcadoresRutaOpenStreetMap.forEach((marcador) => mapaRutaOpenStreetMap.removeLayer(marcador));
        }
        lineasRutaOpenStreetMap = [];
        lineaProgresoRutaOpenStreetMap = null;
        marcadoresRutaOpenStreetMap = [];
        if (actualizarBase) actualizarMarcadoresBaseRuta();
        document.getElementById("animacionRuta").textContent = "";
    }

    function limpiarResumenRuta() {
        document.getElementById("rutaTiempoResumen").textContent = "Por calcular";
        document.getElementById("rutaDistanciaResumen").textContent = "Por calcular";
        const llegadaResumen = document.getElementById("rutaLlegadaResumen");
        if (llegadaResumen) llegadaResumen.textContent = "Por calcular";
        document.getElementById("rutaDuracionCabecera").textContent = "Pendiente";
    }

    function actualizarDestinoRuta() {
        const lugarPrincipal = plan.lugares[0] || null;
        nombreDestino = lugarPrincipal ? lugarPrincipal.nombre : valorMunicipio || datos.nombre;
        const destinoReferencia = document.getElementById("rutaDestinoResumen");
        const ciudadDestinoReferencia = document.getElementById("rutaCiudadDestino");
        if (destinoReferencia) destinoReferencia.textContent = `${nombreDestino}, ${datos.nombre}`;
        if (ciudadDestinoReferencia) ciudadDestinoReferencia.textContent = nombreDestino;
        actualizarTituloRecorrido();
        const latitud = Number(lugarPrincipal && lugarPrincipal.lat);
        const longitud = Number(lugarPrincipal && (lugarPrincipal.lon || lugarPrincipal.lng));
        if (lugarPrincipal && Number.isFinite(latitud) && Number.isFinite(longitud)) {
            destinoCoordenadas = [latitud, longitud];
        } else if (!lugarPrincipal && !lugarInicial && parametros.has("lat") && parametros.has("lon") &&
            Number.isFinite(latitudInicial) && Number.isFinite(longitudInicial)) {
            destinoCoordenadas = [latitudInicial, longitudInicial];
        } else {
            destinoCoordenadas = datos.coords;
        }
        destinoElegido.textContent = `📍 ${nombreDestino} · ${datos.nombre}`;
        planRuta.calculada = false;
        planRuta.puntoInicio = null;
        planRuta.descripcionTransporte = "";
        planRuta.tramos = [];
        planRuta.paradas = [];
        limpiarResumenRuta();
        limpiarErrorRuta();
        resultadoRuta.textContent = "";
        recomendacionTransporte.textContent = "";
        opcionesRuta.textContent = "";
        actualizarOpcionesInicio();
        limpiarTrazoRuta();
    }

    function actualizarTituloRecorrido() {
        const tituloRecorrido = document.getElementById("rutaTituloRecorrido");
        if (!tituloRecorrido) return;
        const origen = obtenerOrigenRecorrido();
        const nombreOrigen = origen ? origen.nombre : "Elige un origen";
        tituloRecorrido.textContent = `${nombreOrigen} → ${nombreDestino}`;
        document.body.classList.toggle(
            "ruta-ubicacion-detectada",
            Boolean(origen && origen.esUbicacionActual)
        );
    }

    function actualizarOpcionesInicio() {
        const lugarActual = inicioRecorrido.value.startsWith("lugar:")
            ? inicioRecorrido.value.slice(6)
            : "";
        const opciones = [new Option(
            `Desde donde llegué${planRuta.origen ? ` · ${planRuta.origen.nombre}` : ""}`,
            "llegada"
        )];
        plan.lugares.forEach((lugar) => {
            opciones.push(new Option(`Desde ${lugar.nombre}`, `lugar:${lugar.nombre}`));
        });
        inicioRecorrido.replaceChildren(...opciones);
        inicioRecorrido.value = lugarActual && plan.lugares.some((lugar) => lugar.nombre === lugarActual)
            ? `lugar:${lugarActual}`
            : "llegada";
    }

    function coordenadasDeLugar(lugar) {
        const latitud = Number(lugar && lugar.lat);
        const longitud = Number(lugar && (lugar.lon || lugar.lng));
        return Number.isFinite(latitud) && Number.isFinite(longitud)
            ? [latitud, longitud]
            : datos.coords;
    }

    function obtenerOrigenRecorrido() {
        if (inicioRecorrido.value.startsWith("lugar:")) {
            const nombre = inicioRecorrido.value.slice(6);
            const lugar = plan.lugares.find((opcion) => opcion.nombre === nombre);
            if (lugar) {
                return {
                    nombre: lugar.nombre,
                    coords: coordenadasDeLugar(lugar),
                    esPuntoDeVisita: true
                };
            }
        }
        return planRuta.origen;
    }

    function ordenarParadasDesde(origen) {
        const pendientes = plan.lugares
            .filter((lugar) => !origen.esPuntoDeVisita || lugar.nombre !== origen.nombre)
            .map((lugar) => ({ ...lugar, coords: coordenadasDeLugar(lugar) }));
        const ordenadas = [];
        let coordenadasActuales = origen.coords;
        while (pendientes.length) {
            let indiceCercano = 0;
            for (let indice = 1; indice < pendientes.length; indice += 1) {
                if (distanciaEnKm(coordenadasActuales, pendientes[indice].coords) <
                    distanciaEnKm(coordenadasActuales, pendientes[indiceCercano].coords)) {
                    indiceCercano = indice;
                }
            }
            const siguiente = pendientes.splice(indiceCercano, 1)[0];
            ordenadas.push(siguiente);
            coordenadasActuales = siguiente.coords;
        }
        return ordenadas;
    }

    actualizarOpcionesInicio();
    if (viajeEnEdicion) {
        const inicioGuardado = viajeEnEdicion.inicioRecorrido || "";
        const nombreInicioGuardado = viajeEnEdicion.origenRuta || viajeEnEdicion.origen || "";
        const lugarInicioGuardado = plan.lugares.find((lugar) =>
            normalizarZona(lugar.nombre) === normalizarZona(nombreInicioGuardado)
        );
        const inicioRestaurado = inicioGuardado ||
            (lugarInicioGuardado ? `lugar:${lugarInicioGuardado.nombre}` : "llegada");
        if (Array.from(inicioRecorrido.options).some((opcion) => opcion.value === inicioRestaurado)) {
            inicioRecorrido.value = inicioRestaurado;
        }
        const origenRestaurado = obtenerOrigenRecorrido();
        if (origenRestaurado) textoOrigen.textContent = origenRestaurado.nombre;
        actualizarTituloRecorrido();
    }

    function distanciaEnKm(origen, destino) {
        const radianes = (grados) => grados * Math.PI / 180;
        const latitud = radianes(destino[0] - origen[0]);
        const longitud = radianes(destino[1] - origen[1]);
        const a = Math.sin(latitud / 2) ** 2 +
            Math.cos(radianes(origen[0])) * Math.cos(radianes(destino[0])) *
            Math.sin(longitud / 2) ** 2;
        return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    function formatearDuracion(horas) {
        const minutosTotales = Math.max(0, Math.round(horas * 60));
        const horasCompletas = Math.floor(minutosTotales / 60);
        const minutosRestantes = minutosTotales % 60;
        if (horasCompletas === 0) return `${minutosRestantes} min`;
        return minutosRestantes
            ? `${horasCompletas} h ${minutosRestantes} min`
            : `${horasCompletas} h`;
    }

    function esModoConduccion() {
        return planRuta.modo === "carro" || planRuta.modo === "DRIVE";
    }

    function obtenerDistanciaPresupuestada(origen) {
        if (planRuta.calculada && Number.isFinite(planRuta.distanciaKm) && planRuta.distanciaKm > 0) {
            return planRuta.distanciaKm;
        }
        const destinos = ordenarParadasDesde(origen);
        if (!destinos.length) return 0;
        const puntos = [origen.coords, ...destinos.map((lugar) => lugar.coords)];
        return puntos.slice(1).reduce((total, punto, indice) =>
            total + distanciaEnKm(puntos[indice], punto) * 1.3, 0);
    }

    function calcularCostoGasolina() {
        const origen = obtenerOrigenRecorrido();
        if (!esModoConduccion() || !origen) {
            resultadoGasolina.textContent = "";
            gasolinaCostoTotal.textContent = "$—";
            return 0;
        }
        const rendimiento = Number(rendimientoVehiculo.value);
        if (!Number.isFinite(rendimiento) || rendimiento < 4 || rendimiento > 40) {
            resultadoGasolina.textContent = "Escribe un rendimiento entre 4 y 40 km por litro.";
            gasolinaCostoTotal.textContent = "$—";
            return 0;
        }
        const precioPorLitro = Number(precioGasolinaLitro.value);
        if (!Number.isFinite(precioPorLitro) || precioPorLitro < 1 || precioPorLitro > 100) {
            resultadoGasolina.textContent = "Escribe un precio por litro entre $1 y $100 MXN.";
            gasolinaCostoTotal.textContent = "$—";
            return 0;
        }
        const distanciaIdaKm = obtenerDistanciaPresupuestada(origen);
        if (!Number.isFinite(distanciaIdaKm) || distanciaIdaKm <= 0) {
            resultadoGasolina.textContent = "Calcula la ruta para estimar la gasolina.";
            gasolinaCostoTotal.textContent = "$—";
            return 0;
        }
        const multiplicadorRecorrido = viajeRedondo.checked ? 2 : 1;
        const distanciaPresupuestadaKm = distanciaIdaKm * multiplicadorRecorrido;
        const litros = distanciaPresupuestadaKm / rendimiento;
        const costo = litros * precioPorLitro;
        const precioTexto = `$${precioPorLitro.toLocaleString("es-MX", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        })} MXN/L`;
        gasolinaAlcance.textContent = viajeRedondo.checked
            ? "Estimado de ida y vuelta"
            : "Estimado de ida";
        gasolinaCostoTotal.textContent = dinero(costo);
        resultadoGasolina.textContent =
            `${Math.round(distanciaPresupuestadaKm)} km ${planRuta.calculada ? "de ruta" : "aproximados"} · ` +
            `${litros.toFixed(1)} L · ${precioTexto}`;
        return costo;
    }

    function calcularCostoTaxi(origen) {
        const base = Number(tarifaTaxiBase.value);
        const costoKm = Number(tarifaTaxiKm.value);
        if (!Number.isFinite(base) || base < 0 || base > 1000 ||
            !Number.isFinite(costoKm) || costoKm < 0 || costoKm > 200) {
            costoTaxiResultado.textContent = "Usa una tarifa base de $0 a $1,000 y un costo por km de $0 a $200.";
            costoTaxiTotal.textContent = "$—";
            return 0;
        }
        const distancia = obtenerDistanciaPresupuestada(origen);
        if (!Number.isFinite(distancia) || distancia <= 0) {
            costoTaxiResultado.textContent = "Agrega un destino para estimar el costo del taxi.";
            costoTaxiTotal.textContent = "$—";
            return 0;
        }
        const viajes = viajeRedondo.checked ? 2 : 1;
        const costo = (base + distancia * costoKm) * viajes;
        costoTaxiTotal.textContent = dinero(costo);
        costoTaxiResultado.textContent =
            `${distancia.toFixed(1)} km ${planRuta.calculada ? "de ruta" : "aproximados"} × $${costoKm}/km + $${base} de tarifa base${viajes === 2 ? " · ida y vuelta" : " · solo ida"}.`;
        return costo;
    }

    function calcularCostoColectivo(origen) {
        const tarifa = Number(tarifaColectivo.value);
        const tarifaKm = Number(tarifaColectivoKm.value);
        if (!Number.isFinite(tarifa) || tarifa < 1 || tarifa > 1000 ||
            !Number.isFinite(tarifaKm) || tarifaKm < 0 || tarifaKm > 200) {
            costoColectivoResultado.textContent = "Revisa la base ($1–$1,000) y el costo por km ($0–$200 MXN).";
            costoColectivoTotal.textContent = "$—";
            return 0;
        }
        const tramos = Math.max(1, ordenarParadasDesde(origen).length);
        const distancia = obtenerDistanciaPresupuestada(origen);
        if (!Number.isFinite(distancia) || distancia <= 0) {
            costoColectivoResultado.textContent = "Agrega un destino para estimar el costo del colectivo.";
            costoColectivoTotal.textContent = "$—";
            return 0;
        }
        const viajes = viajeRedondo.checked ? 2 : 1;
        const costo = (tarifa * tramos + distancia * tarifaKm) * plan.viajeros * viajes;
        costoColectivoTotal.textContent = dinero(costo);
        costoColectivoResultado.textContent =
            `$${tarifa} × ${tramos} ${tramos === 1 ? "tramo" : "tramos"} + ${distancia.toFixed(1)} km × $${tarifaKm}/km · ${plan.viajeros} ${plan.viajeros === 1 ? "pasajero" : "pasajeros"}${viajes === 2 ? " · ida y vuelta" : " · solo ida"}.`;
        return costo;
    }

    function calcularCostoTraslado() {
        const origen = obtenerOrigenRecorrido();
        [panelGasolina, panelTaxi, panelColectivo].forEach((panel) => {
            panel.hidden = true;
        });
        if (!origen) return 0;
        let costo = 0;
        if (esModoConduccion()) {
            panelGasolina.hidden = false;
            costo = calcularCostoGasolina();
        } else if (planRuta.modo === "TAXI") {
            panelTaxi.hidden = false;
            costo = calcularCostoTaxi(origen);
        } else if (planRuta.modo === "TRANSIT") {
            panelColectivo.hidden = false;
            costo = calcularCostoColectivo(origen);
        } else {
            return 0;
        }
        return costo;
    }

    function actualizarCostoResumenRuta() {
        const resumenCosto = document.getElementById("rutaCostoResumen");
        if (!resumenCosto) return;
        if (!obtenerOrigenRecorrido()) {
            resumenCosto.textContent = "Por calcular";
            return;
        }
        if (planRuta.modo === "WALK" || planRuta.modo === "BICYCLE") {
            resumenCosto.textContent = "Sin tarifa";
            return;
        }
        if (planRuta.modo === "AIRPLANE") {
            resumenCosto.textContent = "No disponible";
            return;
        }
        const totalPorModo = {
            DRIVE: gasolinaCostoTotal,
            TAXI: costoTaxiTotal,
            TRANSIT: costoColectivoTotal
        };
        const costo = totalPorModo[planRuta.modo];
        const valor = costo ? costo.textContent.trim() : "";
        resumenCosto.textContent = valor && valor !== "$—" ? valor : "Revisa los datos";
    }

    function nombreTransporte(modo) {
        return {
            DRIVE: "Auto propio",
            carro: "Auto propio",
            TAXI: "Taxi",
            TRANSIT: "Colectivo / urbano",
            BICYCLE: "Bicicleta",
            WALK: "A pie"
        }[modo] || "Transporte";
    }

    function iconoTransporte(modo) {
        return {
            DRIVE: "🚘",
            carro: "🚘",
            TAXI: "🚕",
            TRANSIT: "🚌",
            BICYCLE: "🚲",
            WALK: "🚶"
        }[modo] || "📍";
    }

    function colorRutaTransporte(modo) {
        return {
            TRANSIT: "#E47735",
            TAXI: "#D99A19",
            BICYCLE: "#65A30D",
            WALK: "#2563EB"
        }[modo] || "#168B78";
    }

    function ilustracionVehiculo(modo) {
        const color = {
            urbano: "#ffb347",
            camion: "#e47735",
            taxi: "#f4c542",
            app: "#8a70c4",
            carro: "#3986c7",
            bicicleta: "#65a30d",
            caminar: "#2563eb"
        }[modo] || "#3986c7";
        if (modo === "bicicleta") {
            return `<svg viewBox="0 0 72 56" aria-hidden="true">
                <circle cx="17" cy="39" r="10" fill="none" stroke="${color}" stroke-width="3"/>
                <circle cx="55" cy="39" r="10" fill="none" stroke="${color}" stroke-width="3"/>
                <path d="M17 39l12-17 11 17H17l9-13h16l13 13M34 17h-8m19 0h8" fill="none" stroke="#174c66" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
                <circle cx="34" cy="8" r="4" fill="#f3ba8c"/>
                <path d="M34 13l-6 8 10 5 5-7m-13-3 10 1" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>`;
        }
        if (modo === "caminar") {
            return `<svg viewBox="0 0 72 56" aria-hidden="true">
                <circle cx="38" cy="9" r="5" fill="#f3ba8c"/>
                <path d="M35 16l-7 12 9 6 8-10 7 5m-24-1-8 12m17-6-4 14m11-15 9 12" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>`;
        }
        const esAutobus = modo === "camion" || modo === "urbano";
        const carroceria = esAutobus
            ? `<path d="M9 24h48l-3-11a5 5 0 0 0-5-4H18a5 5 0 0 0-5 4z" fill="${color}" stroke="#174c66" stroke-width="2"/>
                <path d="M17 13h13v9H15zm17 0h13l3 9H34z" fill="#d8f4fb" stroke="#174c66" stroke-width="1.5"/>
                <path d="M15 27h42v9H15z" fill="${color}" stroke="#174c66" stroke-width="2"/>`
            : `<path d="M8 29l4-10a6 6 0 0 1 6-4h23l11 9 8 2 4 7v5H8z" fill="${color}" stroke="#174c66" stroke-width="2" stroke-linejoin="round"/>
                <path d="M19 18h20l9 8H16z" fill="#d8f4fb" stroke="#174c66" stroke-width="1.5"/>
                <path d="M47 27h8l5 5H47z" fill="#d8f4fb" stroke="#174c66" stroke-width="1.5"/>`;
        return `<svg viewBox="0 0 72 56" aria-hidden="true">
            <ellipse cx="37" cy="45" rx="28" ry="4" fill="#123b36" opacity=".16"/>
            ${carroceria}
            <circle cx="29" cy="19" r="4" fill="#f3ba8c" stroke="#174c66" stroke-width="1"/>
            <path d="M25 18c1-5 8-5 9 0z" fill="#34495e"/>
            <path d="M28 24l7 4" stroke="#174c66" stroke-width="2" stroke-linecap="round"/>
            <circle cx="20" cy="39" r="6" fill="#23323a" stroke="#fff" stroke-width="2"/>
            <circle cx="51" cy="39" r="6" fill="#23323a" stroke="#fff" stroke-width="2"/>
            <circle cx="20" cy="39" r="2" fill="#cbd5d8"/><circle cx="51" cy="39" r="2" fill="#cbd5d8"/>
            <path d="M59 30h5v5h-5" fill="#fff1a6"/>
            ${modo === "taxi" || modo === "app" ? `<rect x="29" y="8" width="14" height="5" rx="2" fill="#fff" stroke="#174c66"/><text x="36" y="12" text-anchor="middle" font-size="4" font-weight="bold" fill="#174c66">${modo === "app" ? "APP" : "TAXI"}</text>` : ""}
        </svg>`;
    }

    function decodificarPolilinea(codificada) {
        const coordenadas = [];
        let indice = 0;
        let latitud = 0;
        let longitud = 0;

        while (indice < codificada.length) {
            const leerDelta = () => {
                let resultado = 0;
                let desplazamiento = 0;
                let byte;
                do {
                    if (indice >= codificada.length || desplazamiento > 30) {
                        throw new Error("La ruta recibida tiene una geometría inválida.");
                    }
                    byte = codificada.charCodeAt(indice++) - 63;
                    resultado |= (byte & 0x1f) << desplazamiento;
                    desplazamiento += 5;
                } while (byte >= 0x20);
                return resultado & 1 ? ~(resultado >> 1) : resultado >> 1;
            };
            latitud += leerDelta();
            longitud += leerDelta();
            coordenadas.push({ lat: latitud * 1e-5, lng: longitud * 1e-5 });
        }
        return coordenadas;
    }

    function decodificarRutas(encodedPolylines) {
        const coordenadas = [];
        encodedPolylines.forEach((polilinea) => {
            decodificarPolilinea(polilinea).forEach((punto) => {
                const anterior = coordenadas[coordenadas.length - 1];
                if (!anterior || anterior.lat !== punto.lat || anterior.lng !== punto.lng) {
                    coordenadas.push(punto);
                }
            });
        });
        if (coordenadas.length < 2) {
            throw new Error("El servicio de rutas no devolvió un trazo válido.");
        }
        return coordenadas;
    }

    function animarVehiculo(coordenadas, modo, nombreLlegada = nombreDestino) {
        const textoAnimacion = document.getElementById("animacionRuta");
        const modoVehiculo = modo === "TRANSIT"
            ? "camion"
            : modo === "TAXI"
                ? "taxi"
                : modo === "BICYCLE"
                    ? "bicicleta"
                    : modo === "WALK"
                        ? "caminar"
                        : "carro";
        const svg = ilustracionVehiculo(modoVehiculo).replace(
            '<svg viewBox="0 0 72 56" aria-hidden="true">',
            '<svg xmlns="http://www.w3.org/2000/svg" width="56" height="44" viewBox="0 0 72 56">'
        );
        const usarGoogleMaps = Boolean(mapaRuta);
        if (usarGoogleMaps) {
            marcadorVehiculoRuta = new google.maps.Marker({
                map: mapaRuta,
                position: coordenadas[0],
                title: nombreTransporte(modo),
                clickable: false,
                zIndex: 1000,
                icon: {
                    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
                    scaledSize: new google.maps.Size(56, 44),
                    anchor: new google.maps.Point(28, 22)
                }
            });
        } else if (mapaRutaOpenStreetMap) {
            marcadorVehiculoRuta = L.marker(
                [coordenadas[0].lat, coordenadas[0].lng],
                {
                    interactive: false,
                    zIndexOffset: 1000,
                    icon: L.divIcon({
                        className: "ruta-marcador-vehiculo",
                        html: svg,
                        iconSize: [56, 44],
                        iconAnchor: [28, 22]
                    })
                }
            ).addTo(mapaRutaOpenStreetMap);
        } else {
            return;
        }
        const moverVehiculo = (posicion) => {
            if (usarGoogleMaps) marcadorVehiculoRuta.setPosition(posicion);
            else marcadorVehiculoRuta.setLatLng([posicion.lat, posicion.lng]);
        };
        const mostrarProgreso = (puntos) => {
            if (usarGoogleMaps) lineaProgresoRuta.setPath(puntos);
            else lineaProgresoRutaOpenStreetMap.setLatLngs(puntos.map((punto) => [punto.lat, punto.lng]));
        };

        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            moverVehiculo(coordenadas[coordenadas.length - 1]);
            mostrarProgreso(coordenadas);
            textoAnimacion.textContent = "Ruta trazada. La animación se desactivó por tu preferencia de movimiento reducido.";
            return;
        }

        const coordenadasArray = coordenadas.map((punto) => [punto.lat, punto.lng]);
        const distanciasAcumuladas = [0];
        for (let indice = 1; indice < coordenadas.length; indice += 1) {
            distanciasAcumuladas.push(
                distanciasAcumuladas[indice - 1] +
                distanciaEnKm(coordenadasArray[indice - 1], coordenadasArray[indice])
            );
        }
        const distanciaTotal = distanciasAcumuladas[distanciasAcumuladas.length - 1];
        const duracionAnimacion = 8000;
        let instanteInicio = null;
        textoAnimacion.textContent = `Mostrando el recorrido hacia ${nombreLlegada}.`;

        if (distanciaTotal === 0) {
            moverVehiculo(coordenadas[coordenadas.length - 1]);
            mostrarProgreso(coordenadas);
            textoAnimacion.textContent = `Recorrido hasta ${nombreLlegada}.`;
            return;
        }

        const avanzar = (instante) => {
            if (instanteInicio === null) instanteInicio = instante;
            const avance = Math.min((instante - instanteInicio) / duracionAnimacion, 1);
            const distanciaActual = distanciaTotal * avance;
            let bajo = 0;
            let alto = distanciasAcumuladas.length - 1;
            while (bajo < alto) {
                const medio = Math.ceil((bajo + alto) / 2);
                if (distanciasAcumuladas[medio] < distanciaActual) bajo = medio;
                else alto = medio - 1;
            }
            const indiceSiguiente = Math.min(bajo + 1, coordenadas.length - 1);
            const tramo = distanciasAcumuladas[indiceSiguiente] - distanciasAcumuladas[bajo];
            const proporcion = tramo > 0
                ? Math.min((distanciaActual - distanciasAcumuladas[bajo]) / tramo, 1)
                : 0;
            const posicion = {
                lat: coordenadas[bajo].lat +
                    (coordenadas[indiceSiguiente].lat - coordenadas[bajo].lat) * proporcion,
                lng: coordenadas[bajo].lng +
                    (coordenadas[indiceSiguiente].lng - coordenadas[bajo].lng) * proporcion
            };
            moverVehiculo(posicion);
            mostrarProgreso(coordenadas.slice(0, bajo + 1).concat([posicion]));

            if (avance < 1) {
                animacionRutaId = window.requestAnimationFrame(avanzar);
            } else {
                animacionRutaId = null;
                textoAnimacion.textContent = `Recorrido hasta ${nombreLlegada}.`;
            }
        };
        animacionRutaId = window.requestAnimationFrame(avanzar);
    }

    function dibujarRuta(origen, coordenadasRuta, rutaElegida) {
        if (!mapaRuta && !mapaRutaOpenStreetMap) return false;
        limpiarTrazoRuta(false);
        document.getElementById("miniMapa").hidden = false;
        const mapaInicial = document.getElementById("rutaMapaInicial");
        if (mapaInicial) mapaInicial.hidden = true;
        if (mapaRutaOpenStreetMap) {
            marcadoresBaseRutaOpenStreetMap.forEach((marcador) =>
                mapaRutaOpenStreetMap.removeLayer(marcador)
            );
            marcadoresBaseRutaOpenStreetMap = [];
            const puntos = coordenadasRuta.map((punto) => [punto.lat, punto.lng]);
            lineasRutaOpenStreetMap = [
                L.polyline(puntos, {
                    color: "#fff",
                    opacity: 0.96,
                    weight: 10,
                    lineCap: "round",
                    lineJoin: "round"
                }).addTo(mapaRutaOpenStreetMap),
                L.polyline(puntos, {
                    color: colorRutaTransporte(rutaElegida.mode),
                    opacity: 0.34,
                    weight: 5,
                    lineCap: "round",
                    lineJoin: "round"
                }).addTo(mapaRutaOpenStreetMap)
            ];
            lineaProgresoRutaOpenStreetMap = L.polyline([puntos[0]], {
                color: colorRutaTransporte(rutaElegida.mode),
                opacity: 1,
                weight: 6,
                lineCap: "round",
                lineJoin: "round",
                interactive: false
            }).addTo(mapaRutaOpenStreetMap);
            const destinos = rutaElegida.destinations;
            marcadoresRutaOpenStreetMap = [
                L.circleMarker(origen.coords, {
                    radius: 9,
                    color: "#fff",
                    weight: 3,
                    fillColor: "#168b78",
                    fillOpacity: 1
                }).bindTooltip("A · Salida", { permanent: true, direction: "top" })
                    .addTo(mapaRutaOpenStreetMap),
                L.circleMarker(destinos[destinos.length - 1].coords, {
                    radius: 9,
                    color: "#fff",
                    weight: 3,
                    fillColor: "#ed7148",
                    fillOpacity: 1
                }).bindTooltip("B · Destino", { permanent: true, direction: "top" })
                    .addTo(mapaRutaOpenStreetMap)
            ];
            mapaRutaOpenStreetMap.fitBounds(L.latLngBounds(puntos), {
                ...obtenerPaddingMapaRuta().leaflet,
                maxZoom: 12
            });
            animarVehiculo(
                coordenadasRuta,
                rutaElegida.mode,
                destinos[destinos.length - 1].nombre
            );
            return true;
        }
        if (marcadorBaseOrigen) marcadorBaseOrigen.setMap(null);
        if (marcadorBaseDestino) marcadorBaseDestino.setMap(null);
        marcadorBaseOrigen = null;
        marcadorBaseDestino = null;

        const colorRuta = colorRutaTransporte(rutaElegida.mode);
        lineaRuta = new google.maps.Polyline({
            map: mapaRuta,
            path: coordenadasRuta,
            strokeColor: colorRuta,
            strokeOpacity: 0.34,
            strokeWeight: 6
        });
        lineaProgresoRuta = new google.maps.Polyline({
            map: mapaRuta,
            path: [coordenadasRuta[0]],
            strokeColor: colorRuta,
            strokeOpacity: 1,
            strokeWeight: 6
        });

        const destinos = rutaElegida.destinations;
        marcadoresRuta = [{
            map: mapaRuta,
            position: { lat: origen.coords[0], lng: origen.coords[1] },
            title: `Salida: ${origen.nombre}`,
            label: { text: "A", color: "#fff", fontWeight: "700" }
        }];
        destinos.forEach((destino, indice) => {
            marcadoresRuta.push({
                map: mapaRuta,
                position: { lat: destino.coords[0], lng: destino.coords[1] },
                title: destino.nombre,
                label: {
                    text: indice === destinos.length - 1 ? "B" : String(indice + 1),
                    color: "#fff",
                    fontWeight: "700"
                }
            });
        });
        marcadoresRuta = marcadoresRuta.map((opciones) => new google.maps.Marker(opciones));

        const limites = new google.maps.LatLngBounds();
        coordenadasRuta.forEach((punto) => limites.extend(punto));
        mapaRuta.fitBounds(limites, obtenerPaddingMapaRuta().google);
        animarVehiculo(
            coordenadasRuta,
            rutaElegida.mode,
            destinos[destinos.length - 1].nombre
        );
        return true;
    }

    async function consultarRutasGoogle(mode, points) {
        const respuesta = await fetch("../../api/google_routes.php", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-Requested-With": "XMLHttpRequest"
            },
            body: JSON.stringify({ mode, points }),
            signal: AbortSignal.timeout(25000)
        });
        let datosRespuesta;
        try {
            datosRespuesta = await respuesta.json();
        } catch {
            throw new Error("No pudimos consultar esta ruta en este momento. Inténtalo más tarde.");
        }
        if (!respuesta.ok) {
            console.error("La consulta de rutas no se pudo completar.", respuesta.status);
            throw new Error(datosRespuesta.error ||
                "No pudimos consultar esta ruta en este momento. Inténtalo más tarde.");
        }
        if (!Array.isArray(datosRespuesta.routes)) {
            console.error("La respuesta de rutas no contiene una lista de opciones.");
            throw new Error("No pudimos consultar esta ruta en este momento. Inténtalo más tarde.");
        }
        return datosRespuesta.routes;
    }

    function mensajeErrorRutaParaUsuario(error) {
        const mensaje = error instanceof Error ? error.message : "";
        if (mensaje === "No se encontró una ruta vial para este recorrido.") {
            return planRuta.modo === "TAXI"
                ? "No encontramos un camino para este trayecto. Confirma si el taxi llega a tu zona o prueba auto."
                : "No encontramos una ruta en auto para este trayecto. Prueba con taxi o colectivo.";
        }
        if (mensaje.startsWith("El mapa no está disponible")) {
            return "El mapa no está disponible ahora. Inténtalo de nuevo más tarde.";
        }
        const mensajesPorTransporte = {
            TAXI: "No pudimos calcular el camino del taxi en este momento. Inténtalo de nuevo o elige auto.",
            TRANSIT: "No podemos consultar colectivos para este trayecto ahora. Pregunta en una parada cercana o prueba taxi.",
            BICYCLE: "No podemos consultar una ruta para bicicleta ahora. Inténtalo más tarde o elige otro transporte.",
            WALK: "No podemos consultar una ruta a pie ahora. Inténtalo más tarde o revisa otro recorrido.",
            DRIVE: "No pudimos calcular la ruta en auto ahora. Revisa el origen y destino, o inténtalo más tarde."
        };
        return mensajesPorTransporte[planRuta.modo] ||
            "No pudimos calcular la ruta en este momento. Inténtalo más tarde o elige otro transporte.";
    }

    async function consultarRutasOpenStreetMap(points) {
        const coordenadas = points.map((punto) => {
            const latitud = Number(punto && punto[0]);
            const longitud = Number(punto && punto[1]);
            if (!Number.isFinite(latitud) || !Number.isFinite(longitud) ||
                latitud < 14 || latitud > 33 || longitud < -119 || longitud > -86) {
                throw new Error("Las coordenadas para calcular la ruta no son válidas.");
            }
            return `${longitud},${latitud}`;
        });
        if (coordenadas.length < 2 || coordenadas.length > 11) {
            throw new Error("Se requieren entre 2 y 11 puntos para calcular la ruta.");
        }

        const url = "https://router.project-osrm.org/route/v1/driving/" +
            `${coordenadas.join(";")}?alternatives=true&overview=full&geometries=geojson&steps=false`;
        const respuesta = await fetch(url, {
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(25000)
        });
        let datos;
        try {
            datos = await respuesta.json();
        } catch {
            throw new Error("El servicio de rutas devolvió una respuesta inválida.");
        }
        if (!respuesta.ok || !datos || datos.code !== "Ok" || !Array.isArray(datos.routes)) {
            throw new Error("No se encontró una ruta vial para este recorrido.");
        }

        return datos.routes.map((ruta, indice) => {
            const puntosRuta = ruta.geometry && ruta.geometry.coordinates;
            const distancia = Number(ruta.distance);
            const duracion = Number(ruta.duration);
            if (!Array.isArray(puntosRuta) || puntosRuta.length < 2 ||
                !Number.isFinite(distancia) || distancia <= 0 ||
                !Number.isFinite(duracion) || duracion <= 0 ||
                puntosRuta.some((punto) => !Array.isArray(punto) || punto.length < 2)) {
                return null;
            }
            const coordenadas = puntosRuta.map(([longitud, latitud]) => ({
                lat: Number(latitud),
                lng: Number(longitud)
            }));
            if (coordenadas.some((punto) =>
                !Number.isFinite(punto.lat) || !Number.isFinite(punto.lng)
            )) {
                return null;
            }
            return {
                distanceMeters: Math.round(distancia),
                durationSeconds: Math.round(duracion),
                coordinates: coordenadas,
                busLines: [],
                label: indice === 0 ? "Ruta más rápida" : `Ruta alternativa ${indice}`,
            };
        }).filter(Boolean);
    }

    function horaEstimadaLlegada(duracionSegundos) {
        return new Date(Date.now() + duracionSegundos * 1000).toLocaleTimeString("es-MX", {
            hour: "numeric",
            minute: "2-digit"
        });
    }

    function seleccionarRuta(ruta) {
        try {
            const origen = obtenerOrigenRecorrido();
            if (!origen) throw new Error("Selecciona un punto de salida para mostrar la ruta.");
            const coordenadas = Array.isArray(ruta.coordinates)
                ? ruta.coordinates
                : decodificarRutas(ruta.encodedPolylines);
            if (coordenadas.length < 2) throw new Error("La ruta recibida no contiene un trazo válido.");
            planRuta.rutaSeleccionada = ruta;
            planRuta.modo = ruta.mode;
            planRuta.distanciaKm = ruta.distanceMeters / 1000;
            planRuta.duracionHoras = ruta.durationSeconds / 3600;
            planRuta.calculada = true;
            modoTransporte.value = ruta.mode;
            planRuta.paradas = Array.isArray(ruta.stops) ? ruta.stops : [];
            tiposTransporte.querySelectorAll(".ruta-tipo-transporte[data-modo]").forEach((boton) => {
                const seleccionada = boton.dataset.modo === ruta.mode;
                boton.classList.toggle("seleccionado", seleccionada);
                boton.setAttribute("aria-pressed", String(seleccionada));
            });
            const lineasAutobus = Array.isArray(ruta.busLines) ? ruta.busLines : [];
            planRuta.descripcionTransporte =
                `${nombreTransporte(ruta.mode)}${lineasAutobus.length ? ` · ${lineasAutobus.join(", ")}` : ""}`;
            planRuta.tramos = lineasAutobus;

            alcancesTransporte.querySelectorAll(".opcion-transporte").forEach((tarjeta) => {
                const seleccionada = tarjeta.dataset.rutaId === ruta.id;
                tarjeta.classList.toggle("seleccionada", seleccionada);
                tarjeta.setAttribute("aria-pressed", String(seleccionada));
            });

            document.getElementById("rutaTiempoResumen").textContent =
                formatearDuracion(planRuta.duracionHoras);
            document.getElementById("rutaDistanciaResumen").textContent =
                `${Math.round(planRuta.distanciaKm)} km`;
            const llegadaResumen = document.getElementById("rutaLlegadaResumen");
            if (llegadaResumen) {
                llegadaResumen.textContent = horaEstimadaLlegada(ruta.durationSeconds);
            }
            document.getElementById("rutaDuracionCabecera").textContent =
                formatearDuracion(planRuta.duracionHoras);

            const destinos = ruta.destinations;
            const inicioTexto = `${nombreTransporte(ruta.mode)} · ` +
                `${Math.round(planRuta.distanciaKm)} km · ${formatearDuracion(planRuta.duracionHoras)} · ` +
                `llegada estimada ${horaEstimadaLlegada(ruta.durationSeconds)}`;
            const lineasTexto = lineasAutobus.length ? ` · líneas ${lineasAutobus.join(", ")}` : "";
            const paradasTexto = planRuta.paradas.length
                ? ` · paradas ${planRuta.paradas.slice(0, 4).join(" → ")}${planRuta.paradas.length > 4 ? " → …" : ""}`
                : "";
            limpiarErrorRuta();
            resultadoRuta.textContent =
                `${origen.nombre} → ${destinos.map((destino) => destino.nombre).join(" → ")}. ` +
                `${inicioTexto}${lineasTexto}${paradasTexto}` +
                `${ruta.source === "OSM" ? " La ruta vial es aproximada; el tiempo puede variar." : ""}`;
            if (ruta.mode === "TRANSIT") {
                rutaCoberturaAviso.textContent = planRuta.paradas.length
                    ? `Puedes abordar cerca de ${planRuta.paradas[0]} y seguir ${lineasAutobus.length ? `la línea ${lineasAutobus.join(", ")}` : "el recorrido señalado"} hasta ${planRuta.paradas[planRuta.paradas.length - 1]}. Confirma horarios y tarifa antes de subir.`
                    : "Encontramos un recorrido. Revisa las paradas y confirma horarios y tarifa antes de salir.";
            } else if (ruta.mode === "TAXI") {
                rutaCoberturaAviso.textContent =
                    `${ruta.source === "OSM" ? "El recorrido es aproximado. " : ""}Antes de salir, confirma con el conductor que te lleve a ${destinos[destinos.length - 1].nombre} y pregunta la tarifa.`;
            } else if (ruta.mode === "BICYCLE") {
                rutaCoberturaAviso.textContent =
                    "Antes de salir, revisa que el camino sea seguro para bicicleta y lleva equipo de protección.";
            } else if (ruta.mode === "WALK") {
                rutaCoberturaAviso.textContent =
                    "Antes de salir, revisa los cruces y las banquetas del recorrido.";
            } else {
                rutaCoberturaAviso.textContent =
                    `${ruta.source === "OSM" ? "El recorrido y el tiempo son aproximados. " : ""}La gasolina es un aproximado. Ajusta el rendimiento y el precio por litro según tu vehículo y tu zona.`;
            }
            const mapaDisponible = dibujarRuta(origen, coordenadas, ruta);
            if (!mapaDisponible) {
                resultadoRuta.textContent += " No se pudo mostrar el mapa de la ruta.";
            }
            actualizarTotal();
        } catch (error) {
            planRuta.calculada = false;
            console.error("No se pudo mostrar la ruta seleccionada.", error);
            mostrarErrorRuta("No pudimos mostrar el recorrido. Vuelve a calcularlo o elige otro transporte.");
        }
    }

    async function presentarRuta() {
        const origen = obtenerOrigenRecorrido();
        if (!origen) {
            mostrarErrorRuta("Elige dónde iniciar el recorrido o selecciona una llegada.");
            return;
        }

        const modoElegido = modoTransporte.value || "DRIVE";
        if (modoElegido === "AIRPLANE") {
            planRuta.calculada = false;
            planRuta.puntoInicio = origen;
            planRuta.rutaSeleccionada = null;
            planRuta.opciones = [];
            planRuta.distanciaKm = 0;
            planRuta.duracionHoras = 0;
            planRuta.descripcionTransporte = "";
            planRuta.tramos = [];
            planRuta.paradas = [];
            alcancesTransporte.replaceChildren();
            opcionesRuta.replaceChildren();
            limpiarResumenRuta();
            limpiarTrazoRuta();
            mostrarErrorRuta("No podemos confirmar vuelos para este viaje. Elige auto, taxi, colectivo o caminar.");
            rutaCoberturaAviso.textContent =
                "No mostramos rutas ni precios de avión porque no podemos verificar vuelos disponibles para este destino.";
            actualizarTotal();
            return;
        }
        const destinos = ordenarParadasDesde(origen);
        if (origen.esPuntoDeVisita && !destinos.length) {
            planRuta.calculada = false;
            mostrarErrorRuta(`Agrega otra parada para calcular el recorrido desde ${origen.nombre}.`);
            limpiarTrazoRuta();
            return;
        }
        if (destinos.length === 0) {
            mostrarErrorRuta("Elige al menos un destino para calcular la ruta.");
            return;
        }
        if (destinos.length > 10) {
            mostrarErrorRuta("Este planificador permite hasta 10 destinos por recorrido.");
            return;
        }

        const googleDisponible = await inicializarMapaRuta();
        if (!googleDisponible && !mapaRutaOpenStreetMap) {
            throw new Error("No se pudo cargar un mapa para mostrar la ruta.");
        }
        planRuta.calculada = false;
        planRuta.puntoInicio = origen;
        planRuta.opciones = [];
        planRuta.rutaSeleccionada = null;
        planRuta.tramos = [];
        planRuta.paradas = [];
        alcancesTransporte.replaceChildren();
        opcionesRuta.replaceChildren();
        limpiarResumenRuta();
        limpiarTrazoRuta();
        const points = [origen.coords, ...destinos.map((destino) => destino.coords)];

        let rutas = [];
        let rutaVialAlternativa = false;
        const modoConsulta = modoElegido === "TAXI" ? "DRIVE" : modoElegido;
        if (modoConsulta === "DRIVE" && !googleDisponible) {
            rutas = await consultarRutasOpenStreetMap(points);
            rutaVialAlternativa = true;
        } else if (modoConsulta === "DRIVE") {
            try {
                rutas = await consultarRutasGoogle(modoConsulta, points);
            } catch (error) {
                console.warn("No se pudo usar Google Routes; se probará la ruta vial alternativa.", error);
                rutas = await consultarRutasOpenStreetMap(points);
                rutaVialAlternativa = true;
            }
        } else {
            rutas = await consultarRutasGoogle(modoConsulta, points);
        }
        rutas = rutas.map((ruta, indice) => ({
                ...ruta,
                id: `${modoElegido.toLowerCase()}-${indice}`,
                mode: modoElegido,
                source: rutaVialAlternativa ? "OSM" : "Google",
                destinations: destinos
            }));

        if (rutas.length === 0) {
            planRuta.calculada = false;
            limpiarResumenRuta();
            limpiarTrazoRuta();
            if (modoElegido === "TRANSIT") {
                mostrarErrorRuta(
                    `No encontramos una opción de colectivo para llegar a ${destinos[destinos.length - 1].nombre}. Puede haber rutas locales que no aparecen aquí; pregunta en una parada cercana o prueba otra alternativa.`
                );
                rutaCoberturaAviso.textContent =
                    "Revisa las rutas en una parada cercana. Si no cubren todo el trayecto, puedes combinar colectivo y taxi.";
            } else {
                mostrarErrorRuta(
                    `No encontramos una ruta en ${nombreTransporte(modoElegido).toLowerCase()} para este trayecto. Prueba otro medio de transporte.`
                );
            }
            opcionesRuta.textContent = "Puedes cambiar el transporte o revisar los puntos de salida y destino.";
            return;
        }

        rutas.sort((primera, segunda) => primera.durationSeconds - segunda.durationSeconds);
        planRuta.opciones = rutas;
        recomendacionTransporte.textContent =
            `Ruta calculada para ${nombreTransporte(modoElegido).toLowerCase()}; revisa el trayecto y la estimación antes de salir.`;

        rutas.forEach((ruta) => {
            const tarjeta = document.createElement("button");
            tarjeta.type = "button";
            tarjeta.className = "opcion-transporte";
            tarjeta.dataset.rutaId = ruta.id;
            tarjeta.dataset.modo = ruta.mode;
            tarjeta.setAttribute("aria-pressed", "false");

            const icono = document.createElement("span");
            const nombre = document.createElement("strong");
            const detalle = document.createElement("small");
            icono.setAttribute("aria-hidden", "true");
            icono.textContent = iconoTransporte(ruta.mode);
            nombre.textContent =
                `${nombreTransporte(ruta.mode)}${ruta.busLines && ruta.busLines.length ? ` · ${ruta.busLines.join(", ")}` : ""}`;
            detalle.textContent =
                `${formatearDuracion(ruta.durationSeconds / 3600)} · ` +
                `${(ruta.distanceMeters / 1000).toFixed(1)} km · llega ${horaEstimadaLlegada(ruta.durationSeconds)}`;
            tarjeta.append(icono, nombre, detalle);
            tarjeta.addEventListener("click", () => seleccionarRuta(ruta));
            alcancesTransporte.appendChild(tarjeta);
        });

        const precisionDestino = plan.lugares.length || parametros.has("lat") || lugarSeleccionado
            ? destinos.some((destino) =>
                !Number.isFinite(Number(destino.lat)) ||
                !Number.isFinite(Number(destino.lon || destino.lng))
            )
                ? " Algunos destinos usan una ubicación aproximada."
                : ""
            : " (ubicación aproximada al centro del estado)";
        opcionesRuta.setAttribute("aria-label", "Alternativas de ruta");
        const rutaMasRapida = rutas[0];
        seleccionarRuta(rutaMasRapida);
        if (precisionDestino) resultadoRuta.textContent += precisionDestino;
    }

    function recomendarTransporte() {
        const origen = obtenerOrigenRecorrido();
        planRuta.opciones = [];
        planRuta.rutaSeleccionada = null;
        planRuta.calculada = false;
        alcancesTransporte.replaceChildren();
        limpiarResumenRuta();
        limpiarTrazoRuta();
        calcularCostoTraslado();
        actualizarTotal();

        document.querySelectorAll(".ruta-tipo-transporte[data-modo]").forEach((boton) => {
            const seleccionado = boton.dataset.modo === modoTransporte.value;
            boton.classList.toggle("seleccionado", seleccionado);
            boton.setAttribute("aria-pressed", String(seleccionado));
        });
        const mensajesCobertura = {
            DRIVE: "Calcularemos el recorrido por carretera y un aproximado de gasolina.",
            TAXI: "Consulta el camino y un estimado; confirma cobertura y tarifa con el conductor.",
            TRANSIT: "Mostraremos líneas y paradas cuando haya información para este recorrido. Confirma la tarifa local.",
            BICYCLE: "Revisa las condiciones y la seguridad del camino antes de salir.",
            WALK: "Revisa los cruces y las banquetas del camino antes de salir.",
            AIRPLANE: "No podemos confirmar vuelos para este viaje; elige otro medio de transporte."
        };
        rutaCoberturaAviso.textContent =
            mensajesCobertura[modoTransporte.value] || "Elige un transporte para consultar su recorrido.";
        recomendacionTransporte.textContent = modoTransporte.value === "AIRPLANE"
            ? "No podemos confirmar vuelos para este viaje; elige otro medio de transporte."
            : origen
                ? `Pulsa «Calcular rutas» para ver el recorrido en ${nombreTransporte(modoTransporte.value).toLowerCase()} desde ${origen.nombre}.`
                : "";
        opcionesRuta.textContent = modoTransporte.value === "AIRPLANE"
            ? "Selecciona auto, taxi, colectivo, bicicleta o caminar para ver opciones disponibles."
            : origen
                ? "El mapa mostrará el trayecto, la distancia y el tiempo si el servicio ofrece esa ruta."
                : "";
    }

    function leerUbicacionGuardada() {
        try {
            const valor = localStorage.getItem(CLAVE_UBICACION_RUTA);
            if (!valor) return null;
            const ubicacion = JSON.parse(valor);
            if (!ubicacion || typeof ubicacion !== "object") {
                localStorage.removeItem(CLAVE_UBICACION_RUTA);
                console.error("Se descartó una ubicación guardada con datos inválidos.");
                return null;
            }
            const latitud = Number(ubicacion.latitud);
            const longitud = Number(ubicacion.longitud);
            const guardadaEn = Number(ubicacion.guardadaEn);
            const coordenadasValidas = Number.isFinite(latitud) && Number.isFinite(longitud) &&
                latitud >= 14 && latitud <= 33 && longitud >= -119 && longitud <= -86;
            if (!coordenadasValidas || !Number.isFinite(guardadaEn) || guardadaEn > Date.now()) {
                localStorage.removeItem(CLAVE_UBICACION_RUTA);
                console.error("Se descartó una ubicación guardada con datos inválidos.");
                return null;
            }
            if (Date.now() - guardadaEn > VIGENCIA_UBICACION_MS) {
                localStorage.removeItem(CLAVE_UBICACION_RUTA);
                return null;
            }
            return [latitud, longitud];
        } catch (error) {
            console.error("No se pudo leer la ubicación guardada en este dispositivo.", error);
            return null;
        }
    }

    function leerNombreUbicacionGuardada(coords) {
        try {
            const ubicacion = JSON.parse(localStorage.getItem(CLAVE_UBICACION_RUTA) || "null");
            if (!ubicacion || Number(ubicacion.latitud) !== coords[0] ||
                Number(ubicacion.longitud) !== coords[1] ||
                typeof ubicacion.nombreLugar !== "string") {
                return "";
            }
            return ubicacion.nombreLugar;
        } catch (error) {
            console.error("No se pudo leer el nombre de la ubicación guardada.", error);
            return "";
        }
    }

    async function consultarNombrePoblacion(coords) {
        const parametros = new URLSearchParams({
            format: "jsonv2",
            lat: String(coords[0]),
            lon: String(coords[1]),
            zoom: "14",
            addressdetails: "1",
            "accept-language": "es"
        });
        const respuesta = await fetch(
            `https://nominatim.openstreetmap.org/reverse?${parametros.toString()}`,
            { signal: AbortSignal.timeout(8000) }
        );
        if (!respuesta.ok) {
            throw new Error(`Nominatim respondió con ${respuesta.status}.`);
        }
        const resultado = await respuesta.json();
        const direccion = resultado.address && typeof resultado.address === "object"
            ? resultado.address
            : {};
        const zonaCercana = direccion.neighbourhood || direccion.quarter || direccion.suburb ||
            direccion.village || direccion.town || direccion.city || direccion.hamlet ||
            direccion.locality || direccion.municipality || direccion.county ||
            direccion.state_district;
        const municipio = direccion.city || direccion.town || direccion.municipality ||
            direccion.county || direccion.state_district;
        const nombres = [zonaCercana, municipio]
            .filter((nombre) => typeof nombre === "string" && nombre.trim())
            .map((nombre) => nombre.trim())
            .filter((nombre, indice, lista) =>
                lista.findIndex((otro) => normalizarZona(otro) === normalizarZona(nombre)) === indice
            );
        if (nombres.length) {
            return nombres.join(", ");
        }
        const nombreVisible = resultado.name || resultado.display_name;
        if (typeof nombreVisible !== "string" || !nombreVisible.trim()) {
            throw new Error("No se encontró el nombre de una ciudad o pueblo cercano.");
        }
        return nombreVisible.split(",").slice(0, 2).map((parte) => parte.trim()).filter(Boolean).join(", ");
    }

    async function actualizarNombrePoblacion(coords, nombreGuardado = "") {
        const solicitud = ++solicitudNombreUbicacion;
        if (nombreGuardado) {
            aplicarNombrePoblacion(coords, nombreGuardado);
            return;
        }

        textoOrigen.textContent = "Buscando el nombre de la ciudad o pueblo...";
        try {
            const nombre = await consultarNombrePoblacion(coords);
            if (solicitud !== solicitudNombreUbicacion || !planRuta.origen ||
                planRuta.origen.coords !== coords) {
                return;
            }
            aplicarNombrePoblacion(coords, nombre);
            try {
                const ubicacion = JSON.parse(localStorage.getItem(CLAVE_UBICACION_RUTA) || "{}");
                if (Number(ubicacion.latitud) === coords[0] &&
                    Number(ubicacion.longitud) === coords[1]) {
                    ubicacion.nombreLugar = nombre;
                    localStorage.setItem(CLAVE_UBICACION_RUTA, JSON.stringify(ubicacion));
                }
            } catch (error) {
                console.error("No se pudo guardar el nombre de la ubicación localmente.", error);
            }
        } catch (error) {
            if (solicitud !== solicitudNombreUbicacion) return;
            console.warn("No se pudo identificar la ciudad o pueblo de la ubicación.", error);
            textoOrigen.textContent =
                `Ubicación detectada (${coords[0].toFixed(4)}, ${coords[1].toFixed(4)}); no se pudo obtener el nombre del lugar.`;
        }
    }

    function aplicarNombrePoblacion(coords, nombre) {
        if (!planRuta.origen || planRuta.origen.coords !== coords) return;
        planRuta.origen.nombre = nombre;
        textoOrigen.textContent = nombre;
        actualizarTituloRecorrido();
        actualizarOpcionesInicio();
        actualizarMarcadoresBaseRuta();
    }

    function aplicarUbicacion(coords, guardada) {
        aeropuertoLlegada.value = "";
        const nombreGuardado = guardada ? leerNombreUbicacionGuardada(coords) : "";
        planRuta.origen = {
            nombre: nombreGuardado || "Tu ubicación actual",
            coords,
            esUbicacionActual: true
        };
        actualizarTituloRecorrido();
        planRuta.calculada = false;
        planRuta.puntoInicio = null;
        actualizarOpcionesInicio();
        textoOrigen.textContent = nombreGuardado || (guardada
            ? "Ubicación guardada localmente (máximo 30 minutos)."
            : "Ubicación detectada.");
        resultadoRuta.textContent = "";
        limpiarErrorRuta();
        limpiarTrazoRuta();
        recomendarTransporte();
        actualizarMarcadoresBaseRuta();
        actualizarNombrePoblacion(coords, nombreGuardado);
    }

    function solicitarUbicacionUsuario(forzarActualizacion = false) {
        if (solicitudUbicacionActiva) return;
        if (!forzarActualizacion) {
            if (inicioRecorrido.value.startsWith("lugar:")) return;
            if (planRuta.origen) return;
            const ubicacionGuardada = leerUbicacionGuardada();
            if (ubicacionGuardada) {
                aplicarUbicacion(ubicacionGuardada, true);
                return;
            }
            if (solicitudAutomaticaUbicacionHecha) return;
        }
        solicitudAutomaticaUbicacionHecha = true;
        if (!navigator.geolocation) {
            textoOrigen.textContent = "Este navegador no permite detectar la ubicación. Actívala para calcular la ruta desde aquí.";
            actualizarTituloRecorrido();
            return;
        }
        solicitudUbicacionActiva = true;
        botonUbicacion.disabled = true;
        textoOrigen.textContent = "Buscando tu ubicación...";
        const tituloRecorrido = document.getElementById("rutaTituloRecorrido");
        if (tituloRecorrido) tituloRecorrido.textContent = `Detectando ubicación → ${nombreDestino}`;
        navigator.geolocation.getCurrentPosition((posicion) => {
            const coords = [posicion.coords.latitude, posicion.coords.longitude];
            const estaEnMexico = coords[0] >= 14 && coords[0] <= 33 &&
                coords[1] >= -119 && coords[1] <= -86;
            solicitudUbicacionActiva = false;
            botonUbicacion.disabled = false;
            if (!estaEnMexico) {
                textoOrigen.textContent = "La ubicación detectada está fuera de México; este planificador calcula rutas dentro del país.";
                actualizarTituloRecorrido();
                return;
            }
            let guardada = false;
            try {
                localStorage.setItem(CLAVE_UBICACION_RUTA, JSON.stringify({
                    latitud: coords[0],
                    longitud: coords[1],
                    guardadaEn: Date.now()
                }));
                guardada = true;
            } catch (error) {
                console.error("No se pudo guardar la ubicación temporalmente.", error);
            }
            aplicarUbicacion(coords, false);
            if (!guardada) {
                textoOrigen.textContent = "Ubicación detectada solo para esta sesión; no se pudo guardar en el dispositivo.";
            }
        }, (error) => {
            solicitudUbicacionActiva = false;
            botonUbicacion.disabled = false;
            console.warn("No se pudo obtener la ubicación del dispositivo.", error);
            textoOrigen.textContent = error.code === error.PERMISSION_DENIED
                ? "No se autorizó la ubicación. Permite el acceso en tu navegador y vuelve a intentarlo."
                : "No se pudo detectar la ubicación. Comprueba los permisos y vuelve a intentarlo.";
            actualizarTituloRecorrido();
        }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60_000 });
    }

    botonUbicacion.addEventListener("click", () => solicitarUbicacionUsuario(true));

    aeropuertoLlegada.addEventListener("change", () => {
        const aeropuerto = aeropuertos[aeropuertoLlegada.value];
        planRuta.origen = aeropuerto
            ? { nombre: aeropuerto.nombre, coords: aeropuerto.coords }
            : null;
        actualizarTituloRecorrido();
        planRuta.calculada = false;
        planRuta.puntoInicio = null;
        actualizarOpcionesInicio();
        limpiarTrazoRuta();
        textoOrigen.textContent = aeropuerto
            ? `Punto de salida seleccionado: ${aeropuerto.nombre}.`
            : "También puedes elegir un aeropuerto de llegada.";
        resultadoRuta.textContent = "";
        limpiarErrorRuta();
        recomendarTransporte();
    });

    inicioRecorrido.addEventListener("change", () => {
        actualizarTituloRecorrido();
        planRuta.calculada = false;
        planRuta.puntoInicio = null;
        planRuta.descripcionTransporte = "";
        planRuta.tramos = [];
        planRuta.paradas = [];
        limpiarResumenRuta();
        resultadoRuta.textContent = "";
        limpiarErrorRuta();
        limpiarTrazoRuta();
        recomendarTransporte();
    });

    modoTransporte.addEventListener("change", () => {
        resultadoRuta.textContent = "";
        limpiarErrorRuta();
        recomendacionTransporte.textContent = "";
        planRuta.modo = modoTransporte.value;
        planRuta.calculada = false;
        planRuta.rutaSeleccionada = null;
        planRuta.opciones = [];
        limpiarResumenRuta();
        limpiarTrazoRuta();
        alcancesTransporte.replaceChildren();
        document.getElementById("btnCalcularRuta").textContent = "Calcular rutas";
        recomendacionTransporte.textContent = "";
        opcionesRuta.replaceChildren();
        document.querySelectorAll(".ruta-tipo-transporte[data-modo]").forEach((boton) => {
            const seleccionado = boton.dataset.modo === modoTransporte.value;
            boton.classList.toggle("seleccionado", seleccionado);
            boton.setAttribute("aria-pressed", String(seleccionado));
        });
        rutaCoberturaAviso.textContent = modoTransporte.value === "AIRPLANE"
            ? "No podemos confirmar vuelos para este viaje; elige otro medio de transporte."
            : `Pulsa «Calcular rutas» para ver el recorrido en ${nombreTransporte(modoTransporte.value).toLowerCase()}.`;
        if (modoTransporte.value === "AIRPLANE") {
            document.getElementById("btnCalcularRuta").textContent = "Vuelos no disponibles";
            recomendacionTransporte.textContent =
                "No podemos confirmar vuelos para este viaje; elige otro medio de transporte.";
            opcionesRuta.textContent =
                "Selecciona auto, taxi, colectivo, bicicleta o caminar para ver opciones disponibles.";
        }
        calcularCostoTraslado();
        actualizarTotal();
    });

    rendimientoVehiculo.addEventListener("input", actualizarTotal);
    precioGasolinaLitro.addEventListener("input", actualizarTotal);
    [tarifaTaxiBase, tarifaTaxiKm, tarifaColectivo, tarifaColectivoKm].forEach((input) => {
        input.addEventListener("input", actualizarTotal);
    });
    viajeRedondo.addEventListener("change", actualizarTotal);

    const botonCalcularRuta = document.getElementById("btnCalcularRuta");
    botonCalcularRuta.addEventListener("click", async () => {
        if (!obtenerOrigenRecorrido()) {
            mostrarErrorRuta("Activa la ubicación del navegador o pulsa «Usar mi ubicación» para iniciar.");
            return;
        }
        limpiarErrorRuta();
        resultadoRuta.textContent = "";
        botonCalcularRuta.disabled = true;
        botonCalcularRuta.textContent = "Buscando alternativas...";
        try {
            await presentarRuta();
        } catch (error) {
            planRuta.calculada = false;
            console.error("No se pudieron consultar las rutas.", error);
            mostrarErrorRuta(mensajeErrorRutaParaUsuario(error));
        } finally {
            botonCalcularRuta.disabled = false;
            botonCalcularRuta.textContent = "Calcular rutas";
        }
    });

    tiposTransporte.querySelectorAll(".ruta-tipo-transporte[data-modo]").forEach((boton) => {
        boton.addEventListener("click", () => {
            if (boton.disabled) return;
            const modo = boton.dataset.modo;
            modoTransporte.value = modo;
            modoTransporte.dispatchEvent(new Event("change", { bubbles: true }));
        });
    });

    nochesHospedaje.addEventListener("input", () => {
        const cantidad = Number(nochesHospedaje.value);
        if (nochesHospedaje.value === "" || !Number.isFinite(cantidad)) {
            return;
        }

        plan.noches = Math.max(1, Math.min(30, Math.trunc(cantidad)));
        nochesHospedaje.value = String(plan.noches);
        actualizarTotal();
    });

    duracionViaje?.addEventListener("input", () => {
        const cantidad = Number(duracionViaje.value);
        if (duracionViaje.value === "" || !Number.isFinite(cantidad)) return;

        plan.dias = Math.max(1, Math.min(30, Math.trunc(cantidad)));
        plan.noches = Math.max(1, plan.dias - 1);
        duracionViaje.value = String(plan.dias);
        nochesHospedaje.value = String(plan.noches);
        actualizarTotal();
    });

    viajerosDatosViaje?.addEventListener("input", () => {
        const cantidad = Number(viajerosDatosViaje.value);
        if (viajerosDatosViaje.value === "" || !Number.isFinite(cantidad)) return;

        plan.viajeros = Math.max(1, Math.min(20, Math.trunc(cantidad)));
        viajerosDatosViaje.value = String(plan.viajeros);
        cantidadViajeros.value = String(plan.viajeros);
        actualizarTotal();
    });

    [
        [cantidadViajeros, "viajeros", 20],
        [cantidadHabitaciones, "habitaciones", 10],
        [cantidadComidas, "comidas", 90]
    ].forEach(([control, propiedad, maximo]) => {
        control.addEventListener("input", () => {
            const cantidad = Number(control.value);
            if (control.value === "" || !Number.isFinite(cantidad)) {
                return;
            }

            plan[propiedad] = Math.max(1, Math.min(maximo, Math.trunc(cantidad)));
            control.value = String(plan[propiedad]);
            if (control === cantidadViajeros && viajerosDatosViaje) {
                viajerosDatosViaje.value = String(plan.viajeros);
            }
            actualizarTotal();
        });
    });

    /* ------------------------------------------
       RESUMEN
    ------------------------------------------ */

    const resumenEstado = document.getElementById("resumenEstado");
    const itinerario = document.getElementById("itinerario");
    let mapaResumen = null;
    let marcadoresResumen = [];

    function pintarMapaResumen() {
        const elemento = document.getElementById("mapaResumenViaje");
        const lugaresConCoordenadas = plan.lugares.filter((lugar) =>
            lugar.lat !== undefined && lugar.lon !== undefined &&
            Number.isFinite(Number(lugar.lat)) && Number.isFinite(Number(lugar.lon))
        );
        const centro = lugaresConCoordenadas.length
            ? [Number(lugaresConCoordenadas[0].lat), Number(lugaresConCoordenadas[0].lon)]
            : datos.coords || [17.0732, -96.7266];

        if (!mapaResumen) {
            mapaResumen = L.map(elemento, { zoomControl: false, attributionControl: false }).setView(centro, 8);
            L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
                maxZoom: 18,
                attribution: "&copy; OpenStreetMap contributors"
            }).addTo(mapaResumen);
        }

        marcadoresResumen.forEach((marcador) => mapaResumen.removeLayer(marcador));
        marcadoresResumen = lugaresConCoordenadas.map((lugar) =>
            L.circleMarker([Number(lugar.lat), Number(lugar.lon)], {
                radius: 7,
                color: "#fff",
                weight: 2,
                fillColor: "#0e8e77",
                fillOpacity: 1
            }).bindPopup(lugar.nombre).addTo(mapaResumen)
        );
        if (marcadoresResumen.length > 1) {
            const limites = L.latLngBounds(marcadoresResumen.map((marcador) => marcador.getLatLng()));
            mapaResumen.fitBounds(limites.pad(0.25), { maxZoom: 11 });
        } else {
            mapaResumen.setView(centro, lugaresConCoordenadas.length ? 10 : 8);
        }
        document.getElementById("resumenMapaTexto").textContent = lugaresConCoordenadas.length
            ? `${lugaresConCoordenadas.length} destinos seleccionados`
            : "El mapa se actualizará al elegir destinos";
        window.setTimeout(() => mapaResumen.invalidateSize(), 120);
    }

    function pintarResumen() {
        resumenEstado.textContent = nombreDestino;

        if (duracionViaje) duracionViaje.value = String(plan.dias);
        if (viajerosDatosViaje) viajerosDatosViaje.value = String(plan.viajeros);
        cantidadViajeros.value = String(plan.viajeros);
        cantidadHabitaciones.value = String(plan.habitaciones);
        cantidadComidas.value = String(plan.comidas);
        document.getElementById("resumenTotalLugares").textContent = String(plan.lugares.length);
        document.getElementById("resumenHotel").textContent = plan.hotel ? plan.hotel.nombre : "Pendiente";
        document.getElementById("resumenRestaurante").textContent = plan.restaurante
            ? plan.restaurante.nombre
            : "Pendiente";
        document.getElementById("resumenTransporte").textContent = planRuta.calculada
            ? planRuta.descripcionTransporte || modoTransporte.options[modoTransporte.selectedIndex].text
            : "Por elegir";

        const costoHotel = plan.hotel
            ? numero(plan.hotel.precio) * plan.noches * plan.habitaciones
            : 0;
        const costoComida = plan.restaurante
            ? numero(plan.restaurante.precio) * plan.viajeros * plan.comidas
            : 0;
        const origenResumen = planRuta.puntoInicio || planRuta.origen;

        itinerario.innerHTML =
            `<div class="bloque itinerario-hospedaje">` +
            `  <span class="icono">🏨</span>` +
            `  <div><h3>Hospedaje</h3>` +
            `  <p>${plan.hotel ? `${plan.hotel.nombre} — ${plan.hotel.ubicacion}` : "Sin hospedaje seleccionado"}</p></div>` +
            `  <span class="costo" id="resumenCostoHotel">${plan.hotel ? `${dinero(numero(plan.hotel.precio))} × ${plan.noches} noches × ${plan.habitaciones} hab. = ` : ""}${dinero(costoHotel)}</span>` +
            `</div>` +
            `<div class="bloque itinerario-comida">` +
            `  <span class="icono">🍴</span>` +
            `  <div><h3>Comida</h3>` +
            `  <p>${plan.restaurante ? `${plan.restaurante.nombre} — ${plan.restaurante.ubicacion}` : "Sin lugar de comida seleccionado"}</p></div>` +
            `  <span class="costo" id="resumenCostoComidas">${plan.restaurante ? `${dinero(numero(plan.restaurante.precio))} × ${plan.viajeros} viajeros × ${plan.comidas} comidas = ` : ""}${dinero(costoComida)}</span>` +
            `</div>` +
            `<div class="bloque itinerario-lugares">` +
            `  <span class="icono">✨</span>` +
            `  <div><h3>Lugares a conocer</h3>` +
            `  <p>${plan.lugares.map((lugar) => lugar.nombre).join(" · ")}</p></div>` +
            `  <span class="costo">${plan.lugares.length} lugares</span>` +
            `</div>` +
            `<div class="bloque itinerario-ruta">` +
            `  <span class="icono">🧭</span>` +
            `  <div><h3>Recorrido planeado</h3>` +
            `  <p>${origenResumen ? `${origenResumen.nombre} · ${planRuta.descripcionTransporte || modoTransporte.options[modoTransporte.selectedIndex].text} · ${Math.round(planRuta.distanciaKm)} km${planRuta.tramos.length ? ` · ${planRuta.tramos.join(" · ")}` : ""}` : "Sin ruta calculada"}</p></div>` +
            `</div>` +
            `<div class="bloque itinerario-total">` +
            `  <span class="icono">💰</span>` +
            `  <div><h3>Presupuesto estimado</h3>` +
            `  <p id="descripcionCostoTotal">${plan.dias} ${plan.dias === 1 ? "día" : "días"} · ${plan.noches} ${plan.noches === 1 ? "noche" : "noches"} · ${plan.viajeros} ${plan.viajeros === 1 ? "viajero" : "viajeros"} · ${plan.comidas} ${plan.comidas === 1 ? "comida" : "comidas"} por persona</p></div>` +
            `  <span class="costo total" id="resumenCostoTotal">${dinero(costoHotel + costoComida + calcularCostoTraslado())}</span>` +
            `</div>`;

        actualizarTotal();
        pintarMapaResumen();

    }

    /* ------------------------------------------
       CAMBIO DE PASO
    ------------------------------------------ */

    const ETIQUETA_SIGUIENTE = {
        1: "Siguiente · Datos del viaje",
        2: "Siguiente · Elegir hospedaje",
        3: "Siguiente · Elegir comida",
        4: "Siguiente · Calcular ruta",
        5: "Siguiente · Ver mi resumen"
    };

    function pintarPaso() {
        document.body.classList.toggle("ruta-inmersiva", pasoActual === 5);
        pasos.forEach((paso, indice) => {
            paso.hidden = paso.id !== `paso${pasoActual}`;
        });
        indicadores.forEach((ind, indice) => {
            const seleccionado = Number(ind.dataset.paso) === pasoActual;
            ind.classList.toggle("activo", seleccionado);
            ind.classList.toggle("actual", seleccionado);
        });
        btnAtras.disabled = pasoActual === 1 || pasoActual === 6;
        btnSiguiente.textContent = ETIQUETA_SIGUIENTE[pasoActual];
        btnSiguiente.hidden = pasoActual === TOTAL_PASOS;
        if (pasoActual === 2) {
            if (duracionViaje) duracionViaje.value = String(plan.dias);
            if (viajerosDatosViaje) viajerosDatosViaje.value = String(plan.viajeros);
        }
        if (pasoActual === 6) {
            pintarResumen();
        }
        if (pasoActual === 5) {
            actualizarTituloRecorrido();
            if (obtenerOrigenRecorrido()) {
                recomendarTransporte();
            } else {
                solicitarUbicacionUsuario();
            }
            window.setTimeout(async () => {
                await inicializarMapaRuta();
                if (mapaRuta) google.maps.event.trigger(mapaRuta, "resize");
                if (mapaRutaOpenStreetMap) mapaRutaOpenStreetMap.invalidateSize({ pan: false });
            }, 100);
        }
        btnSiguiente.disabled = false;
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    indicadores.forEach((indicador) => {
        indicador.addEventListener("click", () => {
            pasoActual = Number(indicador.dataset.paso);
            avisoSeleccion.textContent = "";
            pintarPaso();
        });
    });

    document.querySelectorAll("[data-paso]:not(.paso-ind)").forEach((boton) => {
        boton.addEventListener("click", () => {
            pasoActual = Number(boton.dataset.paso);
            avisoSeleccion.textContent = "";
            pintarPaso();
        });
    });

    function guardarViajeEnLista() {
        const costoHotel = plan.hotel ? numero(plan.hotel.precio) * plan.noches * plan.habitaciones : 0;
        const costoComida = plan.restaurante ? numero(plan.restaurante.precio) * plan.viajeros * plan.comidas : 0;
        const origenRecorrido = obtenerOrigenRecorrido();
        const destinosRecorrido = origenRecorrido ? ordenarParadasDesde(origenRecorrido) : [];
        const destinoRecorrido = destinosRecorrido.length
            ? destinosRecorrido[destinosRecorrido.length - 1].nombre
            : plan.lugares.length
                ? plan.lugares[plan.lugares.length - 1].nombre
                : valorMunicipio;
        const costoTraslado = calcularCostoTraslado();
        const viaje = {
            id: idViajeEnEdicion || `viaje-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            estado: valorEstado,
            nombre: datos.nombre,
            municipio: valorMunicipio,
            region: regionSeleccionada || (plan.lugares[0] && plan.lugares[0].region) || regionInicial || "",
            hotel: plan.hotel ? plan.hotel.nombre : "",
            dias: plan.dias,
            noches: plan.noches,
            habitaciones: plan.habitaciones,
            precioPorNoche: plan.hotel ? dinero(numero(plan.hotel.precio)) : "",
            costoHospedaje: dinero(costoHotel),
            restaurante: plan.restaurante ? plan.restaurante.nombre : "",
            costoComidas: dinero(costoComida),
            viajeros: plan.viajeros,
            comidas: plan.comidas,
            origen: origenRecorrido ? origenRecorrido.nombre : "",
            origenRuta: origenRecorrido ? origenRecorrido.nombre : "",
            destinoRuta: destinoRecorrido || "",
            origenBaseRuta: planRuta.origen
                ? {
                    nombre: planRuta.origen.nombre,
                    coords: planRuta.origen.coords.slice(),
                    esUbicacionActual: Boolean(planRuta.origen.esUbicacionActual)
                }
                : null,
            inicioRecorrido: inicioRecorrido.value,
            puntoLlegada: destinoRecorrido || "",
            modo: planRuta.modo,
            transporte: origenRecorrido ? nombreTransporte(planRuta.modo) : "",
            costoGasolina: esModoConduccion() ? calcularCostoGasolina() : 0,
            costoTraslado: dinero(costoTraslado),
            rendimientoVehiculo: Number(rendimientoVehiculo.value),
            precioGasolinaLitro: Number(precioGasolinaLitro.value),
            tarifaTaxiBase: Number(tarifaTaxiBase.value),
            tarifaTaxiKm: Number(tarifaTaxiKm.value),
            tarifaColectivo: Number(tarifaColectivo.value),
            tarifaColectivoKm: Number(tarifaColectivoKm.value),
            viajeRedondo: viajeRedondo.checked,
            distanciaKm: planRuta.distanciaKm,
            duracionRutaHoras: planRuta.duracionHoras,
            lugares: plan.lugares.map((lugar) => lugar.nombre),
            total: dinero(costoHotel + costoComida + costoTraslado),
            fecha: new Date().toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })
        };
        const contenido = localStorage.getItem("miravia_viajes");
        const viajes = contenido ? JSON.parse(contenido) : [];
        if (!Array.isArray(viajes)) {
            throw new Error("La lista de viajes guardados tiene un formato inválido.");
        }
        if (viajeEnEdicion) {
            const indice = idViajeEnEdicion
                ? viajes.findIndex((guardado) => guardado && String(guardado.id) === idViajeEnEdicion)
                : indiceViajeEnEdicion;
            if (indice < 0 || indice >= viajes.length || !viajes[indice]) {
                throw new Error("El viaje que quieres actualizar ya no está en la lista.");
            }
            viajes[indice] = { ...viajes[indice], ...viaje };
            indiceViajeEnEdicion = indice;
            idViajeEnEdicion = String(viaje.id);
        } else {
            viajes.push(viaje);
        }
        localStorage.setItem("miravia_viajes", JSON.stringify(viajes));
    }

    function validarPaso() {
        if (pasoActual === 1 && plan.lugares.length === 0) {
            avisoSeleccion.textContent = "Elige al menos un destino para continuar";
            return false;
        }
        if (pasoActual === 2 && (
            !Number.isInteger(plan.dias) || plan.dias < 1 || plan.dias > 30 ||
            !Number.isInteger(plan.viajeros) || plan.viajeros < 1 || plan.viajeros > 20
        )) {
            avisoSeleccion.textContent = "Indica una duración y una cantidad válida de viajeros para continuar.";
            return false;
        }
        if (pasoActual === 3 && !plan.hotel) {
            if (hotelesDisponibles.length) {
                avisoSeleccion.textContent = "Elige un hospedaje para continuar";
                return false;
            }
        }
        if (pasoActual === 4 && !plan.restaurante) {
            if (restaurantesDisponibles.length) {
                avisoSeleccion.textContent = "Elige un lugar para comer o continúa sin seleccionar uno";
                return false;
            }
        }
        if (pasoActual === 5 && !obtenerOrigenRecorrido()) {
            avisoSeleccion.textContent = "Activa la ubicación y calcula tu ruta antes de continuar.";
            return false;
        }
        if (pasoActual === 5 && !planRuta.calculada) {
            avisoSeleccion.textContent = "Calcula la ruta antes de continuar";
            return false;
        }
        return true;
    }

    btnSiguiente.addEventListener("click", () => {
        if (!validarPaso()) {
            return;
        }
        pasoActual += 1;
        pintarPaso();
    });

    btnAtras.addEventListener("click", () => {
        if (pasoActual > 1) {
            pasoActual -= 1;
            pintarPaso();
        }
    });

    /* ------------------------------------------
       BOTONES FINALES
    ------------------------------------------ */

    let viajeGuardado = false;
    const btnGuardarViaje = document.getElementById("btnGuardarViaje");
    btnGuardarViaje.addEventListener("click", () => {
        if (viajeGuardado || errorEdicionViaje) return;
        try {
            guardarViajeEnLista();
            viajeGuardado = true;
            btnGuardarViaje.textContent = viajeEnEdicion ? "Viaje actualizado ✓" : "Viaje guardado ✓";
            btnGuardarViaje.disabled = true;
            document.getElementById("mensajeGuardarViaje").textContent =
                viajeEnEdicion
                    ? "Los cambios de tu viaje se actualizaron en Viajes guardados."
                    : "Tu viaje quedó guardado en Viajes guardados.";
        } catch (error) {
            console.error("No se pudo guardar el viaje.", error);
            document.getElementById("mensajeGuardarViaje").textContent =
                viajeEnEdicion
                    ? "No se pudo actualizar el viaje. Revisa el almacenamiento del navegador e inténtalo de nuevo."
                    : "No se pudo guardar el viaje. Revisa el almacenamiento del navegador e inténtalo de nuevo.";
        }
    });

    document.getElementById("btnVerEstado").addEventListener("click", () => {
        localStorage.setItem("miravia_estado", valorEstado);
        window.location.href =
            `../estados/estado.html?estado=${encodeURIComponent(valorEstado)}`;
    });

    if (errorEdicionViaje) {
        btnGuardarViaje.disabled = true;
        avisoSeleccion.textContent = errorEdicionViaje;
        document.getElementById("mensajeGuardarViaje").textContent = errorEdicionViaje;
    } else if (viajeEnEdicion) {
        btnGuardarViaje.textContent = "Actualizar viaje";
        document.getElementById("mensajeGuardarViaje").textContent =
            "Puedes cambiar los pasos que necesites y después actualizar este viaje.";
        modoTransporte.dispatchEvent(new Event("change", { bubbles: true }));
    }

    pintarPaso();

});
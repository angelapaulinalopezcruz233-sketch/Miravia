// ==========================================
// MIRAVIA · ARMAR VIAJE PASO A PASO
// Lugares → Hospedaje → Comida → Ruta → Resumen
// ==========================================

document.addEventListener("DOMContentLoaded", () => {

    /* ------------------------------------------
       ESTADO ELEGIDO (de la URL)
    ------------------------------------------ */

    const parametros = new URLSearchParams(window.location.search);
    const valorEstado = parametros.get("estado") || localStorage.getItem("miravia_estado") || "oaxaca";
    const valorMunicipio = parametros.get("municipio") || "";
    const lugarInicial = parametros.get("lugar") || "";
    const regionInicial = parametros.get("region") || "";
    const destinosIniciales = parametros.getAll("destino");
    const latitudesDestinosIniciales = parametros.getAll("destino_lat");
    const longitudesDestinosIniciales = parametros.getAll("destino_lon");
    const hotelInicial = parametros.get("hotel") || "";
    const restauranteInicial = parametros.get("restaurante") || "";
    const latitudInicial = Number(parametros.get("lat"));
    const longitudInicial = Number(parametros.get("lon"));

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
    document.querySelector("#paso2 h2").textContent = `Paso 2 · Hospedaje para tu viaje por ${donde}`;
    document.querySelector("#paso3 h2").textContent = `Paso 3 · Comida para tu viaje por ${donde}`;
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
        ? hotelesDisponibles.find((hotel) => hotel.nombre.toLocaleLowerCase("es").trim() === hotelInicial.toLocaleLowerCase("es").trim()) || null
        : null;
    const restaurantePrecargado = restauranteInicial
        ? restaurantesDisponibles.find((restaurante) => restaurante.nombre.toLocaleLowerCase("es").trim() === restauranteInicial.toLocaleLowerCase("es").trim()) || null
        : null;

    /* ------------------------------------------
       SELECCIÓN DEL USUARIO
    ------------------------------------------ */

    const plan = {
        estado: valorEstado,
        nombre: datos.nombre,
        municipio: valorMunicipio,
        hotel: hotelPrecargado,
        noches: 1,
        habitaciones: 1,
        restaurante: restaurantePrecargado,
        viajeros: 1,
        comidas: 1,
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
        hotelesDisponibles.splice(0, hotelesDisponibles.length, ...hotelesZona);
        restaurantesDisponibles.splice(0, restaurantesDisponibles.length, ...restaurantesZona);
        tarjetasHoteles.replaceChildren();
        tarjetasRestaurantes.replaceChildren();
        pintarHoteles();
        pintarRestaurantes();
        const destinos = zonas.map((lugar) => lugar.nombre).join(", ");
        document.querySelector("#paso2 h2").textContent = `Paso 2 · Hospedaje cerca de ${destinos}`;
        document.querySelector("#paso3 h2").textContent = `Paso 3 · Comida cerca de ${destinos}`;
        actualizarTotal();
    }

    void cargarOpcionesRegistradas();

    /* ------------------------------------------
       PASOS
    ------------------------------------------ */

    const TOTAL_PASOS = 5;
    const pasoSolicitado = Number(parametros.get("paso"));
    let pasoActual = [1, 2, 3, 4, 5].includes(pasoSolicitado) ? pasoSolicitado : 5;

    const indicadores = Array.from(document.querySelectorAll(".paso-ind[data-paso]"));
    const pasos = indicadores.map((indicador) =>
        document.getElementById(`paso${indicador.dataset.paso}`)
    );
    const btnAtras = document.getElementById("btnAtras");
    const btnSiguiente = document.getElementById("btnSiguiente");
    const avisoSeleccion = document.getElementById("avisoSeleccion");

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
                `<p class="descripcion">${restaurante.descripcion}</p>` +
                `<p class="pie"><span class="calificacion">★ <strong>${restaurante.calificacion}</strong></span>` +
                `<span class="precio">desde <strong>${restaurante.precio}</strong>/persona</span></p>`;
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

    const totalBarra = document.getElementById("totalBarra");
    const calculadoraViaje = document.getElementById("calculadoraViaje");
    const cantidadViajeros = document.getElementById("cantidadViajeros");
    const cantidadHabitaciones = document.getElementById("cantidadHabitaciones");
    const cantidadComidas = document.getElementById("cantidadComidas");

    const numero = (precio) =>
        parseFloat(String(precio || "").replace(/[^\d.]/g, "")) || 0;

    const dinero = (valor) =>
        "$" + Math.round(valor).toLocaleString("es-MX");

    function actualizarTotal() {
        if (!totalBarra) {
            return;
        }
        let total = 0;
        if (plan.hotel) {
            const precioNoche = numero(plan.hotel.precio);
            const costoHospedaje = precioNoche * plan.noches * plan.habitaciones;
            total += costoHospedaje;
            calculoHospedaje.textContent =
                `${dinero(precioNoche)} por noche × ${plan.noches} ${plan.noches === 1 ? "noche" : "noches"} × ${plan.habitaciones} ${plan.habitaciones === 1 ? "habitación" : "habitaciones"} = ${dinero(costoHospedaje)} de hospedaje`;
        } else {
            calculoHospedaje.textContent = "Elige un hotel para calcular el costo de tu estancia.";
        }
        if (plan.restaurante) {
            total += numero(plan.restaurante.precio) * plan.viajeros * plan.comidas;
        }
        const costoGasolina = calcularCostoGasolina();
        total += costoGasolina;
        totalBarra.textContent =
            "💰 Total hasta ahora: " + dinero(total) +
            (plan.lugares.length ? ` · ${plan.lugares.length} lugar${plan.lugares.length > 1 ? "es" : ""}` : "");

        const costoHospedaje = plan.hotel
            ? numero(plan.hotel.precio) * plan.noches * plan.habitaciones
            : 0;
        const costoComidas = plan.restaurante
            ? numero(plan.restaurante.precio) * plan.viajeros * plan.comidas
            : 0;
        const costoTraslado = costoGasolina;
        document.getElementById("filaGasolina").hidden =
            planRuta.modo !== "carro" || !obtenerOrigenRecorrido();
        document.getElementById("costoCalculadoHotel").textContent = dinero(costoHospedaje);
        document.getElementById("costoCalculadoComidas").textContent = dinero(costoComidas);
        document.getElementById("costoCalculadoGasolina").textContent = dinero(costoTraslado);
        document.getElementById("costoCalculadoTotal").textContent =
            dinero(costoHospedaje + costoComidas + costoTraslado);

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
    const terminalesAutobus = [
        { nombre: "Terminal TAPO", coords: [19.4259, -99.1131] },
        { nombre: "Central del Norte", coords: [19.4780, -99.1400] },
        { nombre: "Terminal CAPU · Puebla", coords: [19.0760, -98.2067] },
        { nombre: "Central Nueva · Guadalajara", coords: [20.6408, -103.3100] },
        { nombre: "Central de Autobuses · León", coords: [21.1220, -101.6820] },
        { nombre: "Central de Autobuses · Querétaro", coords: [20.5930, -100.3920] },
        { nombre: "Central de Autobuses · Monterrey", coords: [25.6790, -100.3160] },
        { nombre: "Central de Autobuses · Tijuana", coords: [32.5020, -116.9730] },
        { nombre: "Central de Autobuses · Puerto Vallarta", coords: [20.6520, -105.2360] },
        { nombre: "Terminal ADO · Cancún", coords: [21.1619, -86.8515] },
        { nombre: "Central de Autobuses · Oaxaca", coords: [17.0666, -96.7267] },
        { nombre: "Terminal de Autobuses · Puerto Escondido", coords: [15.8615, -97.0730] },
        { nombre: "Terminal de Autobuses · Huatulco", coords: [15.7696, -96.1280] },
        { nombre: "Central de Autobuses · Mérida", coords: [20.9750, -89.6260] },
        { nombre: "Central de Autobuses · Veracruz", coords: [19.2030, -96.1380] },
        { nombre: "Central de Autobuses · Tuxtla Gutiérrez", coords: [16.7520, -93.1170] },
        { nombre: "Central de Autobuses · Acapulco", coords: [16.8630, -99.8960] },
        { nombre: "Central de Autobuses · San José del Cabo", coords: [23.0620, -109.6970] }
    ];
    let destinoCoordenadas = parametros.has("lat") && parametros.has("lon") &&
        Number.isFinite(latitudInicial) && Number.isFinite(longitudInicial)
        ? [latitudInicial, longitudInicial]
        : lugarSeleccionado && Number.isFinite(Number(lugarSeleccionado.lat)) &&
            Number.isFinite(Number(lugarSeleccionado.lon || lugarSeleccionado.lng))
            ? [Number(lugarSeleccionado.lat), Number(lugarSeleccionado.lon || lugarSeleccionado.lng)]
            : datos.coords;
    const planRuta = {
        origen: null,
        puntoInicio: null,
        modo: "urbano",
        distanciaKm: 0,
        duracionHoras: 0,
        calculada: false,
        descripcionTransporte: "",
        tramos: [],
        paradas: []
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
    const rendimientoVehiculo = document.getElementById("rendimientoVehiculo");
    const resultadoGasolina = document.getElementById("costoGasolina");
    const alcancesTransporte = document.getElementById("alcancesTransporte");
    const PRECIO_GASOLINA_POR_LITRO = 24.5;
    const CLAVE_UBICACION_RUTA = "miravia_ubicacion_ruta";
    const VIGENCIA_UBICACION_MS = 30 * 60 * 1000;
    let solicitudUbicacionActiva = false;
    let solicitudAutomaticaUbicacionHecha = false;
    let solicitudNombreUbicacion = 0;
    let mapaRuta = null;
    let lineaRuta = null;
    let lineaProgresoRuta = null;
    let marcadorVehiculoRuta = null;
    let animacionRutaId = null;
    let marcadoresRuta = [];
    let marcadorBaseOrigen = null;
    let marcadorBaseDestino = null;

    function inicializarMapaRuta() {
        const elemento = document.getElementById("miniMapa");
        const mapaInicial = document.getElementById("rutaMapaInicial");
        if (!elemento) return;

        elemento.hidden = false;
        if (mapaInicial) mapaInicial.hidden = true;

        if (!mapaRuta) {
            mapaRuta = L.map(elemento, {
                scrollWheelZoom: true,
                dragging: true,
                zoomControl: true
            });
            L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
                maxZoom: 19,
                attribution: "&copy; OpenStreetMap contributors"
            }).addTo(mapaRuta);
        }

        const origen = obtenerOrigenRecorrido();
        const centro = origen ? origen.coords : destinoCoordenadas;
        mapaRuta.setView(centro, origen ? 12 : 8);

        if (marcadorBaseOrigen) mapaRuta.removeLayer(marcadorBaseOrigen);
        if (marcadorBaseDestino) mapaRuta.removeLayer(marcadorBaseDestino);

        const iconoBase = (tipo) => L.divIcon({
            className: `marcador-ruta marcador-base-${tipo}`,
            html: `<span>${tipo === "origen" ? "A" : "B"}</span>`,
            iconSize: [32, 32],
            iconAnchor: [16, 16]
        });

        if (origen) {
            marcadorBaseOrigen = L.marker(origen.coords, { icon: iconoBase("origen") })
                .addTo(mapaRuta)
                .bindPopup(`Salida: ${origen.nombre}`);
        }
        marcadorBaseDestino = L.marker(destinoCoordenadas, { icon: iconoBase("destino") })
            .addTo(mapaRuta)
            .bindPopup(`Destino: ${nombreDestino}`);

        if (origen) {
            mapaRuta.fitBounds(L.latLngBounds([origen.coords, destinoCoordenadas]), {
                padding: [45, 45],
                maxZoom: 12
            });
        }
        window.setTimeout(() => mapaRuta.invalidateSize(), 150);
    }

    function limpiarTrazoRuta() {
        if (!mapaRuta) return;
        if (animacionRutaId !== null) {
            window.cancelAnimationFrame(animacionRutaId);
            animacionRutaId = null;
        }
        if (lineaRuta) mapaRuta.removeLayer(lineaRuta);
        if (lineaProgresoRuta) mapaRuta.removeLayer(lineaProgresoRuta);
        if (marcadorVehiculoRuta) mapaRuta.removeLayer(marcadorVehiculoRuta);
        marcadoresRuta.forEach((marcador) => mapaRuta.removeLayer(marcador));
        lineaRuta = null;
        lineaProgresoRuta = null;
        marcadorVehiculoRuta = null;
        marcadoresRuta = [];
        const mapaInicial = document.getElementById("rutaMapaInicial");
        if (mapaInicial && !mapaRuta) mapaInicial.hidden = false;
        document.getElementById("animacionRuta").textContent = "";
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

    function calcularCostoGasolina() {
        const origen = obtenerOrigenRecorrido();
        if (planRuta.modo !== "carro" || !origen) {
            panelGasolina.hidden = true;
            resultadoGasolina.textContent = "";
            return 0;
        }
        panelGasolina.hidden = false;
        const rendimiento = Number(rendimientoVehiculo.value);
        if (!Number.isFinite(rendimiento) || rendimiento < 4 || rendimiento > 40) {
            resultadoGasolina.textContent = "Escribe un rendimiento entre 4 y 40 km por litro.";
            return 0;
        }
        const destinos = ordenarParadasDesde(origen);
        const puntos = [origen.coords, ...destinos.map((lugar) => lugar.coords)];
        const distanciaEstimacion = puntos.slice(1).reduce((total, punto, indice) =>
            total + distanciaEnKm(puntos[indice], punto) * 1.3, 0);
        const distanciaKm = planRuta.calculada && planRuta.modo === "carro"
            ? planRuta.distanciaKm
            : distanciaEstimacion;
        planRuta.distanciaKm = distanciaKm;
        const litros = distanciaKm / rendimiento;
        const costo = litros * PRECIO_GASOLINA_POR_LITRO;
        resultadoGasolina.textContent =
            `${Math.round(distanciaKm)} km aproximados · ${litros.toFixed(1)} litros · ${dinero(costo)} de gasolina`;
        return costo;
    }

    function ilustracionVehiculo(modo) {
        const color = {
            urbano: "#ffb347",
            camion: "#e47735",
            taxi: "#f4c542",
            app: "#8a70c4",
            carro: "#3986c7"
        }[modo] || "#3986c7";
        if (modo === "avion") {
            return `<svg viewBox="0 0 72 56" aria-hidden="true">
                <path d="M34 4c2-3 6-3 8 0l5 20 19 10c3 2 2 6-2 6H48l-4 12-5-1-3-11H22l-5 7-4-1 2-10-9-3c-3-1-3-5 0-6l24-3z" fill="${color}" stroke="#174c66" stroke-width="2" stroke-linejoin="round"/>
                <path d="M34 18c2-4 8-4 10 0l1 7H33z" fill="#bdefff" stroke="#174c66" stroke-width="1.5"/>
                <circle cx="39" cy="18" r="3.5" fill="#f3ba8c"/><path d="M35 17c1-5 8-5 9 0z" fill="#fff"/>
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

    function animarVehiculo(coordenadas, modo, nombreLlegada = nombreDestino) {
        const textoAnimacion = document.getElementById("animacionRuta");
        const iconoVehiculo = L.divIcon({
            className: "vehiculo-ruta",
            html: `<span class="vehiculo-arte" role="img" aria-label="${modoTransporte.options[modoTransporte.selectedIndex].text}">${ilustracionVehiculo(modo)}</span>`,
            iconSize: [60, 52],
            iconAnchor: [30, 26]
        });
        marcadorVehiculoRuta = L.marker(coordenadas[0], {
            icon: iconoVehiculo,
            interactive: false,
            zIndexOffset: 1000
        }).addTo(mapaRuta);

        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            marcadorVehiculoRuta.setLatLng(coordenadas[coordenadas.length - 1]);
            lineaProgresoRuta.setLatLngs(coordenadas);
            textoAnimacion.textContent = "Ruta trazada. La animación está desactivada por la preferencia de movimiento reducido.";
            return;
        }

        const distanciasAcumuladas = [0];
        for (let indice = 1; indice < coordenadas.length; indice += 1) {
            distanciasAcumuladas.push(
                distanciasAcumuladas[indice - 1] +
                distanciaEnKm(coordenadas[indice - 1], coordenadas[indice])
            );
        }
        const distanciaTotal = distanciasAcumuladas[distanciasAcumuladas.length - 1];
        const duracionAnimacion = 8000;
        let instanteInicio = null;
        textoAnimacion.textContent = `Tu transporte va recorriendo la ruta hacia ${nombreLlegada}.`;

        if (distanciaTotal === 0) {
            marcadorVehiculoRuta.setLatLng(coordenadas[coordenadas.length - 1]);
            lineaProgresoRuta.setLatLngs(coordenadas);
            textoAnimacion.textContent = `Tu transporte llegó a ${nombreLlegada}.`;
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
            const posicion = [
                coordenadas[bajo][0] + (coordenadas[indiceSiguiente][0] - coordenadas[bajo][0]) * proporcion,
                coordenadas[bajo][1] + (coordenadas[indiceSiguiente][1] - coordenadas[bajo][1]) * proporcion
            ];
            marcadorVehiculoRuta.setLatLng(posicion);
            const puntoActual = mapaRuta.latLngToLayerPoint(coordenadas[bajo]);
            const puntoSiguiente = mapaRuta.latLngToLayerPoint(coordenadas[indiceSiguiente]);
            const rotacion = Math.atan2(
                puntoSiguiente.y - puntoActual.y,
                puntoSiguiente.x - puntoActual.x
            ) * 180 / Math.PI;
            const elementoVehiculo = marcadorVehiculoRuta.getElement();
            if (elementoVehiculo) {
                const arte = elementoVehiculo.querySelector(".vehiculo-arte");
                if (arte) arte.style.transform = `rotate(${rotacion}deg)`;
            }
            lineaProgresoRuta.setLatLngs(coordenadas.slice(0, bajo + 1).concat([posicion]));

            if (avance < 1) {
                animacionRutaId = window.requestAnimationFrame(avanzar);
            } else {
                animacionRutaId = null;
                textoAnimacion.textContent = `Tu transporte llegó a ${nombreLlegada}.`;
            }
        };
        animacionRutaId = window.requestAnimationFrame(avanzar);
    }

    function dibujarRuta(origen, destino, coordenadasRuta, esAerea = false, nombreDestinoRuta = nombreDestino, paradasRuta = []) {
        document.getElementById("miniMapa").hidden = false;
        const mapaInicial = document.getElementById("rutaMapaInicial");
        if (mapaInicial) mapaInicial.hidden = true;
        const resumenDistancia = document.getElementById("rutaDistanciaResumen");
        const resumenTiempo = document.getElementById("rutaTiempoResumen");
        const resumenCabecera = document.getElementById("rutaDuracionCabecera");
        if (resumenDistancia) resumenDistancia.textContent =
            `${Math.max(1, Math.round(planRuta.distanciaKm))} km`;
        if (resumenTiempo) resumenTiempo.textContent =
            formatearDuracion(planRuta.duracionHoras);
        if (resumenCabecera) resumenCabecera.textContent =
            formatearDuracion(planRuta.duracionHoras);
        const rutaSuavizada = coordenadasRuta.filter((_, indice) =>
            indice === 0 || indice === coordenadasRuta.length - 1 ||
            indice % Math.max(1, Math.ceil(coordenadasRuta.length / 300)) === 0
        );
        if (!mapaRuta) {
            mapaRuta = L.map("miniMapa", {
                scrollWheelZoom: false,
                dragging: true,
                zoomControl: true
            });
            L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
                maxZoom: 19,
                attribution: "&copy; OpenStreetMap contributors"
            }).addTo(mapaRuta);
        }
        if (lineaRuta) mapaRuta.removeLayer(lineaRuta);
        if (lineaProgresoRuta) mapaRuta.removeLayer(lineaProgresoRuta);
        if (marcadorVehiculoRuta) mapaRuta.removeLayer(marcadorVehiculoRuta);
        if (animacionRutaId !== null) {
            window.cancelAnimationFrame(animacionRutaId);
            animacionRutaId = null;
        }
        marcadoresRuta.forEach((marcador) => mapaRuta.removeLayer(marcador));
        const tarjetaSeleccionada = alcancesTransporte.querySelector(
            `.opcion-transporte[data-modo="${planRuta.modo}"]`
        );
        const esRecomendada = tarjetaSeleccionada?.classList.contains("recomendada") ?? false;
        const modosEconomicos = ["urbano", "camion"];
        const colorRuta = esRecomendada
            ? "#22C55E"
            : modosEconomicos.includes(planRuta.modo)
                ? "#F59E0B"
                : "#2563EB";
        lineaRuta = L.polyline(rutaSuavizada, {
            color: colorRuta,
            opacity: 0.25,
            weight: 5,
            dashArray: esAerea ? "8 8" : null
        }).addTo(mapaRuta);
        lineaProgresoRuta = L.polyline([rutaSuavizada[0]], {
            color: colorRuta,
            weight: 6,
            dashArray: esAerea ? "8 8" : null
        }).addTo(mapaRuta);
        const iconoMarcador = (clase, etiqueta) => L.divIcon({
            className: `marcador-ruta ${clase}`,
            html: `<span>${etiqueta}</span>`,
            iconSize: [32, 32],
            iconAnchor: [16, 16]
        });
        marcadoresRuta = [
            L.marker(origen.coords, { icon: iconoMarcador("marcador-salida", "A") })
                .addTo(mapaRuta).bindPopup(`Salida: ${origen.nombre}`),
            L.marker(destino, { icon: iconoMarcador("marcador-destino", "B") })
                .addTo(mapaRuta).bindPopup(`Destino: ${nombreDestinoRuta}`),
            ...paradasRuta.map((parada, indice) =>
                L.marker(parada.coords, {
                    icon: iconoMarcador(parada.tipo === "visita" ? "marcador-visita" : "marcador-transbordo", String(indice + 1))
                }).addTo(mapaRuta).bindPopup(`${parada.tipo === "visita" ? "Parada" : "Transbordo"}: ${parada.nombre}`)
            )
        ];
        mapaRuta.fitBounds(lineaRuta.getBounds(), { padding: [32, 32] });
        window.setTimeout(() => mapaRuta.invalidateSize(), 200);
        animarVehiculo(rutaSuavizada, planRuta.modo, nombreDestinoRuta);
    }

    async function obtenerRutaVialPuntos(puntos) {
        if (puntos.length < 2) {
            return { coordenadas: puntos, distanciaKm: 0, duracionHoras: 0 };
        }
        const coordenadas = puntos
            .map((punto) => `${punto[1].toFixed(6)},${punto[0].toFixed(6)}`)
            .join(";");
        const respuesta = await fetch(
            `https://router.project-osrm.org/route/v1/driving/${coordenadas}?overview=full&geometries=geojson`,
            { signal: AbortSignal.timeout(15000) }
        );
        if (!respuesta.ok) {
            throw new Error(`El servicio de rutas respondió con ${respuesta.status}.`);
        }
        const datosRuta = await respuesta.json();
        const ruta = datosRuta.routes && datosRuta.routes[0];
        if (datosRuta.code !== "Ok" || !ruta || !Array.isArray(ruta.geometry?.coordinates) ||
            ruta.geometry.coordinates.length < 2 || !Number.isFinite(ruta.distance) ||
            !Number.isFinite(ruta.duration)) {
            throw new Error("El servicio no devolvió una ruta vial válida.");
        }
        return {
            coordenadas: ruta.geometry.coordinates.map(([longitud, latitud]) => [latitud, longitud]),
            distanciaKm: ruta.distance / 1000,
            duracionHoras: ruta.duration / 3600
        };
    }

    async function obtenerRutaVial(origen, destino) {
        return obtenerRutaVialPuntos([origen.coords, destino]);
    }

    function puntoCercano(opciones, coordenadas) {
        return opciones
            .map((opcion) => ({
                ...opcion,
                distancia: distanciaEnKm(opcion.coords, coordenadas)
            }))
            .sort((primero, segundo) => primero.distancia - segundo.distancia)[0];
    }

    async function obtenerTramoDeConexion(origen, destino) {
        if (distanciaEnKm(origen.coords, destino) < 0.5) {
            return { coordenadas: [origen.coords, destino], distanciaKm: 0, duracionHoras: 0 };
        }
        try {
            return await obtenerRutaVial(origen, destino);
        } catch (error) {
            const distanciaKm = distanciaEnKm(origen.coords, destino) * 1.3;
            return {
                coordenadas: [origen.coords, destino],
                distanciaKm,
                duracionHoras: distanciaKm / 45,
                aproximada: true
            };
        }
    }

    async function calcularRutaConTerminales(origen, destino, modoLocal, nombrePuntoDestino) {
        const terminalSalida = puntoCercano(terminalesAutobus, origen.coords);
        let terminalLlegada = puntoCercano(terminalesAutobus, destino);
        if (distanciaEnKm(terminalSalida.coords, terminalLlegada.coords) < 3 &&
            distanciaEnKm(origen.coords, destino) > 15) {
            terminalLlegada = {
                nombre: `Punto de descenso cercano a ${nombrePuntoDestino} (aproximado)`,
                coords: destino
            };
        }
        const origenTerminal = { nombre: terminalSalida.nombre, coords: terminalSalida.coords };
        const llegadaTerminal = { nombre: terminalLlegada.nombre, coords: terminalLlegada.coords };
        const tramos = await Promise.all([
            obtenerTramoDeConexion(origen, terminalSalida.coords),
            obtenerTramoDeConexion(origenTerminal, terminalLlegada.coords),
            obtenerTramoDeConexion(llegadaTerminal, destino)
        ]);
        const coordenadas = tramos.flatMap((tramo, indice) =>
            indice === 0 ? tramo.coordenadas : tramo.coordenadas.slice(1)
        );
        const distanciaKm = tramos.reduce((total, tramo) => total + tramo.distanciaKm, 0);
        const duracionHoras = tramos.reduce((total, tramo) => total + tramo.duracionHoras, 0) + 0.5;
        const nombreLocal = modoLocal === "taxi"
            ? "taxi local"
            : modoLocal === "app"
                ? "app de movilidad (si tiene cobertura)"
                : "combi/microbús";
        const aeropuertoLlegada = puntoCercano(Object.values(aeropuertos), destino);
        const descripcion = `${nombreLocal} + autobús + ${nombreLocal}`;
        const resumenTramos = [
            `${nombreLocal} a ${terminalSalida.nombre} (~${Math.round(tramos[0].distanciaKm)} km, ~${formatearDuracion(tramos[0].duracionHoras)})`,
            `autobús a ${terminalLlegada.nombre} (~${Math.round(tramos[1].distanciaKm)} km, ~${formatearDuracion(tramos[1].duracionHoras)})`,
            `${nombreLocal} hasta ${nombrePuntoDestino} (~${Math.round(tramos[2].distanciaKm)} km, ~${formatearDuracion(tramos[2].duracionHoras)})`
        ];
        const aeropuertoAlternativo = `${aeropuertoLlegada.nombre}, a unos ${Math.round(aeropuertoLlegada.distancia)} km del destino`;
        return {
            coordenadas,
            distanciaKm,
            duracionHoras,
            descripcion,
            resumenTramos,
            paradas: [origenTerminal, llegadaTerminal],
            mensaje: `Conexión sugerida: ${resumenTramos.join(" → ")}. Si prefieres volar, el aeropuerto cercano es ${aeropuertoAlternativo}. Los puntos son aproximados; líneas de combi y horarios por confirmar.`
        };
    }

    async function calcularRutaCompleta(origen, destinos, modo) {
        const limiteLocal = { urbano: 35, app: 60, taxi: 60 }[modo];
        const nombreLocal = {
            urbano: "combi/microbús",
            app: "app de movilidad (si tiene cobertura)",
            taxi: "taxi local",
            camion: "combi/microbús",
            carro: "auto propio"
        }[modo];
        const velocidadLocal = modo === "taxi" || modo === "app" ? 35 : 25;
        const tramos = [];
        let puntoActual = origen;

        for (const destino of destinos) {
            const origenTramo = { nombre: puntoActual.nombre, coords: puntoActual.coords };
            let tramo;
            let conexion = false;
            const distanciaDirecta = distanciaEnKm(origenTramo.coords, destino.coords);
            const requiereConexion = (limiteLocal && distanciaDirecta > limiteLocal) ||
                (modo === "camion" && distanciaDirecta > 100);
            if (requiereConexion) {
                tramo = await calcularRutaConTerminales(
                    origenTramo,
                    destino.coords,
                    modo === "camion" ? "urbano" : modo,
                    destino.nombre
                );
                conexion = true;
            } else {
                const rutaVial = await obtenerRutaVial(origenTramo, destino.coords);
                const requiereConexionPorCarretera = (limiteLocal && rutaVial.distanciaKm > limiteLocal) ||
                    (modo === "camion" && rutaVial.distanciaKm > 100);
                if (requiereConexionPorCarretera) {
                    tramo = await calcularRutaConTerminales(
                        origenTramo,
                        destino.coords,
                        modo === "camion" ? "urbano" : modo,
                        destino.nombre
                    );
                    conexion = true;
                } else {
                    const esTramoLocal = Boolean(limiteLocal) ||
                        (modo === "camion" && distanciaDirecta <= 35);
                    const duracionTramo = esTramoLocal
                        ? rutaVial.distanciaKm / velocidadLocal
                        : rutaVial.duracionHoras;
                    const transporteTramo = modo === "camion" && distanciaDirecta <= 35
                        ? "combi"
                        : modo === "camion"
                            ? "autobús"
                            : modo === "carro"
                                ? "carro"
                                : nombreLocal;
                    tramo = {
                        coordenadas: rutaVial.coordenadas,
                        distanciaKm: rutaVial.distanciaKm,
                        duracionHoras: duracionTramo,
                        resumenTramos: [
                            `${transporteTramo} hasta ${destino.nombre} (~${Math.round(rutaVial.distanciaKm)} km, ~${formatearDuracion(duracionTramo)})`
                        ],
                        paradas: []
                    };
                }
            }
            tramos.push({ ...tramo, conexion });
            puntoActual = destino;
        }

        const distanciaKm = tramos.reduce((total, tramo) => total + tramo.distanciaKm, 0);
        const duracionHoras = tramos.reduce((total, tramo) => total + tramo.duracionHoras, 0);
        const coordenadas = tramos.flatMap((tramo, indice) =>
            indice === 0 ? tramo.coordenadas : tramo.coordenadas.slice(1)
        );
        const resumenTramos = tramos.flatMap((tramo) => tramo.resumenTramos);
        const paradas = tramos.flatMap((tramo) => tramo.paradas);
        const hayConexiones = tramos.some((tramo) => tramo.conexion);
        const visitasIntermedias = destinos.slice(0, -1).map((lugar, indice) => ({
            nombre: lugar.nombre,
            coords: lugar.coords,
            tipo: "visita",
            indice: indice + 1
        }));

        return {
            coordenadas: coordenadas.length ? coordenadas : [origen.coords],
            distanciaKm,
            duracionHoras,
            resumenTramos,
            paradas: paradas.concat(visitasIntermedias),
            descripcion: hayConexiones
                ? `${nombreLocal} + autobús + ${nombreLocal} entre paradas`
                : limiteLocal
                    ? `${nombreLocal} entre paradas`
                    : modoTransporte.options[modoTransporte.selectedIndex].text,
            mensaje: hayConexiones
                ? `Recorrido completo desde ${origen.nombre}: ${resumenTramos.join(" → ")}. Los puntos son aproximados; líneas y horarios por confirmar.`
                : `Recorrido completo desde ${origen.nombre}: ${resumenTramos.join(" → ")}. ${modo === "camion"
                    ? "Los tiempos son estimaciones viales; no incluyen esperas ni horarios de autobús."
                    : "El tiempo es aproximado y puede variar por tráfico y condiciones de carretera."}`
        };
    }

    async function presentarRuta() {
        const origen = obtenerOrigenRecorrido();
        if (!origen) {
            resultadoRuta.textContent = "Elige dónde iniciar el recorrido o selecciona una llegada.";
            return;
        }

        planRuta.modo = modoTransporte.value;
        planRuta.tramos = [];
        planRuta.paradas = [];
        planRuta.descripcionTransporte = "";
        planRuta.puntoInicio = origen;
        const destinosRuta = ordenarParadasDesde(origen);
        const destinoFinal = destinosRuta[destinosRuta.length - 1] || {
            nombre: origen.nombre,
            coords: origen.coords
        };
        opcionesRuta.textContent = "";
        if (origen.esPuntoDeVisita && !destinosRuta.length) {
            planRuta.calculada = false;
            resultadoRuta.textContent = `Agrega otra parada para calcular el recorrido desde ${origen.nombre}.`;
            limpiarTrazoRuta();
            return;
        }
        if (origen.esUbicacionActual) {
            if (!destinosRuta.length) {
                resultadoRuta.textContent = "Agrega al menos un destino a tu itinerario para estimar la ruta desde tu ubicación.";
                planRuta.calculada = false;
                limpiarTrazoRuta();
                return;
            }
            const puntos = [origen.coords, ...destinosRuta.map((lugar) => lugar.coords)];
            const distanciaKm = puntos.slice(1).reduce((total, punto, indice) =>
                total + distanciaEnKm(puntos[indice], punto) * 1.3, 0);
            const velocidades = {
                urbano: 25,
                taxi: 35,
                app: 35,
                camion: 55,
                avion: 700,
                carro: 45
            };
            const tiempoConexion = planRuta.modo === "camion" ? 0.75 : planRuta.modo === "avion" ? 2 : 0;
            const nombreModo = {
                urbano: "Combi/microbús local",
                taxi: "Taxi local",
                app: "App de movilidad (si hay cobertura)",
                camion: "Autobús/líneas foráneas y traslados locales",
                avion: "Avión y traslados locales",
                carro: "Auto propio"
            }[planRuta.modo];
            planRuta.distanciaKm = distanciaKm;
            planRuta.duracionHoras = distanciaKm / velocidades[planRuta.modo] + tiempoConexion;
            planRuta.calculada = true;
            planRuta.descripcionTransporte = `${nombreModo} · estimación local`;
            planRuta.tramos = destinosRuta.map((lugar) => `${nombreModo} hacia ${lugar.nombre}`);
            planRuta.paradas = [];
            resultadoRuta.textContent =
                `Desde tu ubicación hasta ${destinosRuta.map((lugar) => lugar.nombre).join(" → ")}: ` +
                `${Math.round(distanciaKm)} km y ${formatearDuracion(planRuta.duracionHoras)} aproximados.`;
            const mapaInicial = document.getElementById("rutaMapaInicial");
            if (mapaInicial) mapaInicial.hidden = true;
            const resumenDistancia = document.getElementById("rutaDistanciaResumen");
            const resumenTiempo = document.getElementById("rutaTiempoResumen");
            const resumenCabecera = document.getElementById("rutaDuracionCabecera");
            if (resumenDistancia) resumenDistancia.textContent =
                `${Math.max(1, Math.round(distanciaKm))} km`;
            if (resumenTiempo) resumenTiempo.textContent =
                formatearDuracion(planRuta.duracionHoras);
            if (resumenCabecera) resumenCabecera.textContent =
                formatearDuracion(planRuta.duracionHoras);
            opcionesRuta.textContent =
                "La distancia se estimó en este dispositivo; la ubicación se consultó con OpenStreetMap para identificar la localidad. Confirma con proveedores locales rutas, horarios y tarifas.";
            limpiarTrazoRuta();
            calcularCostoGasolina();
            actualizarTotal();
            return;
        }

        let distancia = 0;
        let horas = 0;
        let coordenadasRuta = [origen.coords];
        let puntoLlegada = destinoFinal.coords;
        let etiquetaLlegada = destinoFinal.nombre;
        let esAerea = false;
        let modoDescripcion = modoTransporte.options[modoTransporte.selectedIndex].text;
        let detalleTramos = "";
        if (planRuta.modo === "avion" && !origen.esPuntoDeVisita && destinosRuta.length) {
            const aeropuertoCercano = Object.values(aeropuertos)
                .map((aeropuerto) => ({
                    ...aeropuerto,
                    distancia: distanciaEnKm(aeropuerto.coords, destinosRuta[0].coords)
                }))
                .sort((primero, segundo) => primero.distancia - segundo.distancia)[0];
            const distanciaVuelo = distanciaEnKm(origen.coords, aeropuertoCercano.coords);
            if (distanciaVuelo < 25) {
                const rutaLocal = await calcularRutaCompleta(origen, destinosRuta, "urbano");
                distancia = rutaLocal.distanciaKm;
                horas = rutaLocal.duracionHoras;
                coordenadasRuta = rutaLocal.coordenadas;
                planRuta.tramos = rutaLocal.resumenTramos;
                planRuta.paradas = rutaLocal.paradas;
                opcionesRuta.textContent = rutaLocal.mensaje;
                modoDescripcion = "traslado local por carretera";
                detalleTramos = ` No hace falta otro vuelo: ya estás en ${aeropuertoCercano.nombre}.`;
            } else {
                const origenAterrizaje = { nombre: aeropuertoCercano.nombre, coords: aeropuertoCercano.coords };
                const rutaTerrestre = await calcularRutaCompleta(origenAterrizaje, destinosRuta, "urbano");
                distancia = distanciaVuelo + rutaTerrestre.distanciaKm;
                horas = 2 + distanciaVuelo / 700 + rutaTerrestre.duracionHoras;
                coordenadasRuta = [origen.coords, aeropuertoCercano.coords, ...rutaTerrestre.coordenadas.slice(1)];
                esAerea = true;
                planRuta.tramos = [
                    `Vuelo aproximado a ${aeropuertoCercano.nombre} (~${Math.round(distanciaVuelo)} km)`,
                    ...rutaTerrestre.resumenTramos
                ];
                planRuta.paradas = [origenAterrizaje, ...rutaTerrestre.paradas];
                opcionesRuta.textContent = `Vuelo aproximado al aeropuerto más cercano a ${destinosRuta[0].nombre}; después, traslados por carretera entre las paradas. Vuelos y horarios por confirmar.`;
            }
        } else {
            const modoCalculo = planRuta.modo === "avion" ? "urbano" : planRuta.modo;
            const rutaCompleta = await calcularRutaCompleta(origen, destinosRuta, modoCalculo);
            distancia = rutaCompleta.distanciaKm;
            horas = rutaCompleta.duracionHoras;
            coordenadasRuta = rutaCompleta.coordenadas;
            modoDescripcion = planRuta.modo === "avion" ? `recorrido terrestre desde ${origen.nombre}` : rutaCompleta.descripcion;
            planRuta.tramos = rutaCompleta.resumenTramos;
            planRuta.paradas = rutaCompleta.paradas;
            opcionesRuta.textContent = rutaCompleta.mensaje;
        }
        planRuta.distanciaKm = distancia;
        planRuta.duracionHoras = horas;
        planRuta.calculada = true;
        planRuta.descripcionTransporte = modoDescripcion;
        const duracion = formatearDuracion(horas);
        const precisionDestino = plan.lugares.length || parametros.has("lat") || lugarSeleccionado
            ? ""
            : " (ubicación aproximada al centro del estado)";
        const detalleRuta = esAerea
            ? `recorrido total aproximado de ${Math.round(distancia)} km (vuelo + carretera)`
            : `recorrido total aproximado de ${Math.round(distancia)} km por carretera`;
        const notaTransporte = planRuta.modo === "camion"
            ? " El tiempo es una estimación del trayecto vial; no incluye espera ni confirma horarios del autobús."
            : planRuta.modo === "urbano" || planRuta.modo === "taxi" || planRuta.modo === "app"
                ? " El tiempo y el trayecto son orientativos; no representan horarios ni tarifas del servicio."
                : "";
        resultadoRuta.textContent =
            `${origen.nombre} → ${destinosRuta.map((lugar) => lugar.nombre).join(" → ") || etiquetaLlegada}${precisionDestino}: ${detalleRuta}. ` +
            `En ${modoDescripcion}: alrededor de ${duracion}.${notaTransporte}${detalleTramos}`;
        if (origen.esUbicacionActual) {
            limpiarTrazoRuta();
        } else {
            dibujarRuta(origen, puntoLlegada, coordenadasRuta, esAerea, etiquetaLlegada, planRuta.paradas);
        }
        calcularCostoGasolina();
        actualizarTotal();
    }

    function estaCercaDeCentroUrbano(coords) {
        return Object.values(DATOS_ESTADOS).some((estado) =>
            estado && Array.isArray(estado.coords) &&
            distanciaEnKm(coords, estado.coords) <= 25
        );
    }

    function actualizarOpcionesTransporte(distancia, zonaUrbana) {
        const catalogo = [
            {
                value: "urbano",
                icono: "🚐",
                nombre: "Combi / microbús",
                detalle: "Colectivo local; valida cobertura y paradas."
            },
            {
                value: "taxi",
                icono: "🚕",
                nombre: "Taxi local",
                detalle: "Servicio local estimado; confirma tarifa."
            },
            {
                value: "app",
                icono: "📱",
                nombre: "Uber / app de movilidad",
                detalle: "Sugerido cerca de ciudades; confirma cobertura."
            },
            {
                value: "camion",
                icono: "🚌",
                nombre: "Autobús / líneas",
                detalle: "Para trayectos entre ciudades; horarios por confirmar."
            },
            {
                value: "avion",
                icono: "✈️",
                nombre: "Avión + traslado local",
                detalle: "Solo sugerido para distancias largas."
            },
            {
                value: "carro",
                icono: "🚗",
                nombre: "Auto propio",
                detalle: "Incluye estimado de distancia y gasolina."
            }
        ];
        const disponibles = new Set(["urbano", "taxi", "carro"]);
        if (zonaUrbana && distancia <= 60) disponibles.add("app");
        if (distancia > 35) disponibles.add("camion");
        if (distancia > 650) disponibles.add("avion");

        Array.from(modoTransporte.options).forEach((opcion) => {
            const disponible = disponibles.has(opcion.value);
            opcion.hidden = !disponible;
            opcion.disabled = !disponible;
        });

        alcancesTransporte.replaceChildren();
        catalogo.filter((opcion) => disponibles.has(opcion.value)).forEach((opcion) => {
            const tarjeta = document.createElement("button");
            tarjeta.type = "button";
            tarjeta.className = "opcion-transporte";
            tarjeta.dataset.modo = opcion.value;
            tarjeta.setAttribute("aria-pressed", String(modoTransporte.value === opcion.value));
            if (modoTransporte.value === opcion.value) tarjeta.classList.add("seleccionada");
            const icono = document.createElement("span");
            const nombre = document.createElement("strong");
            const detalle = document.createElement("small");
            icono.setAttribute("aria-hidden", "true");
            icono.textContent = opcion.icono;
            nombre.textContent = opcion.nombre;
            detalle.textContent = opcion.detalle;
            tarjeta.append(icono, nombre, detalle);
            tarjeta.addEventListener("click", () => {
                modoTransporte.value = opcion.value;
                modoTransporte.dispatchEvent(new Event("change", { bubbles: true }));
                alcancesTransporte.querySelectorAll(".opcion-transporte").forEach((elemento) => {
                    const seleccionado = elemento.dataset.modo === opcion.value;
                    elemento.classList.toggle("seleccionada", seleccionado);
                    elemento.setAttribute("aria-pressed", String(seleccionado));
                });
            });
            alcancesTransporte.appendChild(tarjeta);
        });

        return disponibles;
    }

    function recomendarTransporte() {
        const origen = obtenerOrigenRecorrido();
        if (!origen) {
            recomendacionTransporte.textContent = "";
            alcancesTransporte.replaceChildren();
            return;
        }
        const destinos = ordenarParadasDesde(origen);
        const puntos = [origen.coords, ...destinos.map((lugar) => lugar.coords)];
        const distancia = puntos.slice(1).reduce((total, punto, indice) =>
            total + distanciaEnKm(puntos[indice], punto), 0) * 1.3;
        const zonaUrbana = estaCercaDeCentroUrbano(origen.coords) ||
            estaCercaDeCentroUrbano(destinoCoordenadas);
        const disponibles = actualizarOpcionesTransporte(distancia, zonaUrbana);
        const recomendado = distancia > 650
            ? "avion"
            : distancia > 45
                ? "camion"
                : "taxi";
        const modoRecomendado = disponibles.has(recomendado) ? recomendado : "carro";
        modoTransporte.value = modoRecomendado;
        planRuta.modo = modoRecomendado;
        alcancesTransporte.querySelectorAll(".opcion-transporte").forEach((tarjeta) => {
            const seleccionado = tarjeta.dataset.modo === modoRecomendado;
            tarjeta.classList.toggle("recomendada", seleccionado);
            tarjeta.classList.toggle("seleccionada", seleccionado);
            tarjeta.setAttribute("aria-pressed", String(seleccionado));
        });
        planRuta.calculada = false;
        calcularCostoGasolina();
        const nombreModo = modoTransporte.options[modoTransporte.selectedIndex].text;
        const zona = regionSeleccionada || datos.nombre;
        recomendacionTransporte.textContent =
            `Para tu viaje hacia ${zona}, sugerimos ${nombreModo}. Las opciones de la zona son estimadas y no confirman cobertura en vivo.`;
        opcionesRuta.textContent = distancia > 35
            ? "Puedes combinar transporte local con autobús; para trayectos muy largos también se sugiere avión. Confirma rutas y horarios."
            : "Trayecto local estimado: compara taxi, transporte colectivo y auto propio. Las apps dependen de la cobertura local.";
        actualizarTotal();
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
            zoom: "10",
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
        const direccion = resultado.address;
        if (!direccion || typeof direccion !== "object") {
            throw new Error("Nominatim no devolvió los datos de población.");
        }
        const nombre = direccion.city || direccion.town || direccion.village ||
            direccion.municipality || direccion.hamlet || direccion.locality;
        if (typeof nombre !== "string" || !nombre.trim()) {
            throw new Error("No se encontró el nombre de una ciudad o pueblo cercano.");
        }
        return nombre.trim();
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
            textoOrigen.textContent = "No se pudo identificar la ciudad; se conserva la ubicación actual.";
        }
    }

    function aplicarNombrePoblacion(coords, nombre) {
        if (!planRuta.origen || planRuta.origen.coords !== coords) return;
        planRuta.origen.nombre = nombre;
        textoOrigen.textContent = nombre;
        actualizarTituloRecorrido();
        actualizarOpcionesInicio();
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
        limpiarTrazoRuta();
        recomendarTransporte();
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
            textoOrigen.textContent = "Este navegador no permite detectar la ubicación. Elige manualmente una ciudad o aeropuerto.";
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
                textoOrigen.textContent = "La ubicación detectada está fuera de México. Elige manualmente una ciudad o aeropuerto.";
                actualizarTituloRecorrido();
                aeropuertoLlegada.focus();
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
                ? "No se autorizó la ubicación. Permítela en el navegador o elige manualmente una ciudad o aeropuerto."
                : "No se pudo detectar la ubicación. Intenta actualizarla o elige manualmente una ciudad o aeropuerto.";
            actualizarTituloRecorrido();
        }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 60_000 });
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
        recomendarTransporte();
    });

    inicioRecorrido.addEventListener("change", () => {
        actualizarTituloRecorrido();
        planRuta.calculada = false;
        planRuta.puntoInicio = null;
        planRuta.descripcionTransporte = "";
        planRuta.tramos = [];
        planRuta.paradas = [];
        resultadoRuta.textContent = "";
        limpiarTrazoRuta();
        recomendarTransporte();
    });

    modoTransporte.addEventListener("change", () => {
        resultadoRuta.textContent = "";
        planRuta.modo = modoTransporte.value;
        planRuta.calculada = false;
        limpiarTrazoRuta();
        document.getElementById("btnCalcularRuta").textContent =
            planRuta.modo === "carro" ? "Ver ruta por carretera (opcional)" : "Calcular ruta aproximada";
        if (planRuta.modo === "carro" && obtenerOrigenRecorrido()) {
            resultadoRuta.textContent =
                "Puedes continuar sin trazar el mapa; te mostramos una estimación de gasolina.";
        }
        calcularCostoGasolina();
        actualizarTotal();
    });

    rendimientoVehiculo.addEventListener("input", actualizarTotal);

    const botonCalcularRuta = document.getElementById("btnCalcularRuta");
    botonCalcularRuta.addEventListener("click", async () => {
        if (!obtenerOrigenRecorrido()) {
            resultadoRuta.textContent = "Elige donde llegaste o una parada seleccionada para iniciar.";
            return;
        }
        botonCalcularRuta.disabled = true;
        botonCalcularRuta.textContent = "Trazando la ruta...";
        try {
            await presentarRuta();
        } catch (error) {
            planRuta.calculada = false;
            console.error("No se pudo calcular la ruta por carretera.", error);
            resultadoRuta.textContent =
                "No se pudo trazar la ruta por carretera. Revisa tu conexión e inténtalo de nuevo.";
        } finally {
            botonCalcularRuta.disabled = false;
            botonCalcularRuta.textContent =
                planRuta.modo === "carro" ? "Ver ruta por carretera (opcional)" : "Calcular ruta aproximada";
        }
    });

    document.querySelectorAll(".ruta-modo[data-modo]").forEach((boton) => {
        boton.addEventListener("click", () => {
            const modo = boton.dataset.modo;
            modoTransporte.value = modo;
            modoTransporte.dispatchEvent(new Event("change", { bubbles: true }));
            document.querySelectorAll(".ruta-modo[data-modo]").forEach((item) => {
                item.classList.toggle("activa", item === boton);
            });
        });
    });

    const controlesMapa = document.querySelectorAll(".ruta-mapa-controles button");
    if (controlesMapa[0]) {
        controlesMapa[0].addEventListener("click", () => {
            const origen = obtenerOrigenRecorrido();
            if (origen && mapaRuta) {
                mapaRuta.setView(origen.coords, 12);
            } else {
                solicitarUbicacionUsuario(true);
            }
        });
    }
    if (controlesMapa[1]) {
        controlesMapa[1].addEventListener("click", () => mapaRuta && mapaRuta.zoomIn());
    }
    if (controlesMapa[2]) {
        controlesMapa[2].addEventListener("click", () => mapaRuta && mapaRuta.zoomOut());
    }

    nochesHospedaje.addEventListener("input", () => {
        const cantidad = Number(nochesHospedaje.value);
        if (nochesHospedaje.value === "" || !Number.isFinite(cantidad)) {
            return;
        }

        plan.noches = Math.max(1, Math.min(30, Math.trunc(cantidad)));
        nochesHospedaje.value = String(plan.noches);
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
            `  <p>${origenResumen ? `${origenResumen.nombre} · ${planRuta.descripcionTransporte || modoTransporte.options[modoTransporte.selectedIndex].text} · ${Math.round(planRuta.distanciaKm)} km aproximados${planRuta.tramos.length ? ` · ${planRuta.tramos.join(" · ")}` : ""}${planRuta.modo === "carro" ? ` · gasolina: ${dinero(calcularCostoGasolina())}` : ""}` : "Sin ruta calculada"}</p></div>` +
            `</div>` +
            `<div class="bloque itinerario-total">` +
            `  <span class="icono">💰</span>` +
            `  <div><h3>Presupuesto estimado</h3>` +
            `  <p id="descripcionCostoTotal">${plan.noches} ${plan.noches === 1 ? "noche" : "noches"} · ${plan.viajeros} ${plan.viajeros === 1 ? "viajero" : "viajeros"} · ${plan.comidas} ${plan.comidas === 1 ? "comida" : "comidas"} por persona</p></div>` +
            `  <span class="costo total" id="resumenCostoTotal">${dinero(costoHotel + costoComida + calcularCostoGasolina())}</span>` +
            `</div>`;

        actualizarTotal();
        pintarMapaResumen();

    }

    /* ------------------------------------------
       CAMBIO DE PASO
    ------------------------------------------ */

    const ETIQUETA_SIGUIENTE = {
        1: "Siguiente · Elegir hospedaje",
        2: "Siguiente · Elegir comida",
        3: "Siguiente · Calcular ruta",
        4: "Siguiente · Ver mi resumen"
    };

    function pintarPaso() {
        pasos.forEach((paso, indice) => {
            paso.hidden = paso.id !== `paso${pasoActual}`;
        });
        indicadores.forEach((ind, indice) => {
            const seleccionado = Number(ind.dataset.paso) === pasoActual;
            ind.classList.toggle("activo", seleccionado);
            ind.classList.toggle("actual", seleccionado);
        });
        btnAtras.disabled = pasoActual === 1 || pasoActual === 5;
        btnSiguiente.textContent = ETIQUETA_SIGUIENTE[pasoActual];
        btnSiguiente.hidden = pasoActual === TOTAL_PASOS;
        if (pasoActual === 5) {
            pintarResumen();
        }
        if (pasoActual === 4) {
            if (obtenerOrigenRecorrido()) {
                recomendarTransporte();
            } else {
                solicitarUbicacionUsuario();
            }
            window.setTimeout(inicializarMapaRuta, 100);
        }
        if (pasoActual === 4 && mapaRuta) window.setTimeout(() => mapaRuta.invalidateSize(), 200);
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
        const origenRecorrido = planRuta.puntoInicio || planRuta.origen;
        const viaje = {
            estado: valorEstado,
            nombre: datos.nombre,
            municipio: valorMunicipio,
            hotel: plan.hotel ? plan.hotel.nombre : "",
            noches: plan.noches,
            habitaciones: plan.habitaciones,
            precioPorNoche: plan.hotel ? dinero(numero(plan.hotel.precio)) : "",
            costoHospedaje: dinero(costoHotel),
            restaurante: plan.restaurante ? plan.restaurante.nombre : "",
            viajeros: plan.viajeros,
            comidas: plan.comidas,
            origen: origenRecorrido ? origenRecorrido.nombre : "",
            puntoLlegada: planRuta.origen ? planRuta.origen.nombre : "",
            transporte: origenRecorrido ? planRuta.descripcionTransporte || modoTransporte.value : "",
            tramos: planRuta.tramos,
            distanciaAproximadaKm: origenRecorrido ? Math.round(planRuta.distanciaKm) : 0,
            costoGasolina: planRuta.modo === "carro" ? calcularCostoGasolina() : 0,
            lugares: plan.lugares.map((lugar) => lugar.nombre),
            total: dinero(costoHotel + costoComida + calcularCostoGasolina()),
            fecha: new Date().toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })
        };
        const contenido = localStorage.getItem("miravia_viajes");
        const viajes = contenido ? JSON.parse(contenido) : [];
        if (!Array.isArray(viajes)) {
            throw new Error("La lista de viajes guardados tiene un formato inválido.");
        }
        viajes.push(viaje);
        localStorage.setItem("miravia_viajes", JSON.stringify(viajes));
    }

    function validarPaso() {
        if (pasoActual === 1 && plan.lugares.length === 0) {
            avisoSeleccion.textContent = "Elige al menos un destino para continuar";
            return false;
        }
        if (pasoActual === 2 && !plan.hotel) {
            if (hotelesDisponibles.length) {
                avisoSeleccion.textContent = "Elige un hospedaje para continuar";
                return false;
            }
        }
        if (pasoActual === 3 && !plan.restaurante) {
            if (restaurantesDisponibles.length) {
                avisoSeleccion.textContent = "Elige un lugar para comer o continúa sin seleccionar uno";
                return false;
            }
        }
        if (pasoActual === 4 && planRuta.modo === "carro" && !obtenerOrigenRecorrido()) {
            avisoSeleccion.textContent = "Elige donde llegaste o una parada para iniciar el recorrido.";
            return false;
        }
        if (pasoActual === 4 && planRuta.modo === "carro" &&
            (!Number.isFinite(Number(rendimientoVehiculo.value)) ||
                Number(rendimientoVehiculo.value) < 4 || Number(rendimientoVehiculo.value) > 40)) {
            avisoSeleccion.textContent = "Escribe un rendimiento válido entre 4 y 40 km por litro.";
            return false;
        }
        if (pasoActual === 4 && planRuta.modo !== "carro" && !planRuta.calculada) {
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
        if (viajeGuardado) return;
        try {
            guardarViajeEnLista();
            viajeGuardado = true;
            btnGuardarViaje.textContent = "Viaje guardado ✓";
            btnGuardarViaje.disabled = true;
            document.getElementById("mensajeGuardarViaje").textContent =
                "Tu viaje quedó guardado en Mis viajes. El total es un estimado de hospedaje y comidas.";
        } catch (error) {
            console.error("No se pudo guardar el viaje.", error);
            document.getElementById("mensajeGuardarViaje").textContent =
                "No se pudo guardar el viaje. Revisa el almacenamiento del navegador e inténtalo de nuevo.";
        }
    });

    document.getElementById("btnVerEstado").addEventListener("click", () => {
        localStorage.setItem("miravia_estado", valorEstado);
        window.location.href =
            `../estados/estado.html?estado=${encodeURIComponent(valorEstado)}`;
    });

    pintarPaso();

});
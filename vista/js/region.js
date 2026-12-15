(() => {
    const parametros = new URLSearchParams(location.search);
    const estado = parametros.get("estado") || "oaxaca";
    const nombreRegion = parametros.get("region") || "Sierra Norte";
    const municipioParam = parametros.get("municipio") || "";
    const lugarInicial = parametros.get("lugar") || "";
    const municipioObjetivo = municipioParam || lugarInicial;
    const estadoDatos = DATOS_ESTADOS.obtener(estado);
    const claveRegion = (texto) => String(texto || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .toLocaleLowerCase("es");
    const regionReal = estadoDatos && estadoDatos.nombre ? estadoDatos.nombre : "Oaxaca";
    const urlEstado = `../estados/estado.html?estado=${encodeURIComponent(estado)}`;

    document.title = `MIRAVIA | ${municipioObjetivo || nombreRegion}`;
    document.getElementById("tituloRegion").textContent = `Explora ${municipioObjetivo || nombreRegion}`;
    document.getElementById("migaRegion").textContent = municipioObjetivo || nombreRegion;
    document.getElementById("migaEstado").textContent = regionReal;
    document.getElementById("migaEstado").href = urlEstado;
    document.getElementById("volverEstado").href = urlEstado;

    const regionesBase = {
        "Cañada": { center: [17.96, -96.92], places: [["Huautla de Jiménez", 18.1316, -96.8406], ["Teotitlán de Flores Magón", 18.1327, -97.0703], ["San Juan Bautista Cuicatlán", 17.8, -96.96]] },
        "Costa": { center: [15.78, -96.56], places: [["Puerto Escondido", 15.8719, -97.0767], ["Bahías de Huatulco", 15.7835, -96.1336], ["Mazunte", 15.665, -96.555], ["Zipolite", 15.666, -96.515]] },
        "Istmo": { center: [16.35, -95.18], places: [["Juchitán de Zaragoza", 16.4431, -95.0225], ["Santo Domingo Tehuantepec", 16.326, -95.241], ["Salina Cruz", 16.174, -95.193]] },
        "Mixteca": { center: [17.48, -97.45], places: [["Huajuapan de León", 17.8079, -97.7796], ["Santiago Apoala", 17.651, -97.136], ["Santo Domingo Yanhuitlán", 17.523, -97.344], ["Tlaxiaco", 17.269, -97.678]] },
        "Papaloapan": { center: [18.08, -96.27], places: [["San Juan Bautista Tuxtepec", 18.0883, -96.1255], ["Presa Miguel Alemán", 18.24, -96.4], ["Valle Nacional", 17.775, -96.304]] },
        "Sierra Norte": { center: [17.32, -96.46], places: [["Capulálpam de Méndez", 17.3078, -96.446], ["Ixtlán de Juárez", 17.331, -96.486], ["Guelatao de Juárez", 17.317, -96.497], ["Pueblos Mancomunados", 17.233, -96.52]] },
        "Sierra Sur": { center: [16.5, -96.65], places: [["San José del Pacífico", 16.182, -96.495], ["Miahuatlán de Porfirio Díaz", 16.331, -96.596], ["Putla Villa de Guerrero", 17.026, -97.929]] },
        "Valles Centrales": { center: [17.03, -96.56], places: [["Monte Albán", 17.043, -96.767], ["Oaxaca de Juárez", 17.0732, -96.7266], ["Mitla", 16.928, -96.359], ["Hierve el Agua", 16.863, -96.275]] }
    };
    const regionKey = Object.keys(regionesBase).find((key) => claveRegion(key) === claveRegion(nombreRegion)) || "Sierra Norte";
    const region = regionesBase[regionKey] || regionesBase["Sierra Norte"];
    let catalogoGuardado = [];
    try {
        const guardado = JSON.parse(localStorage.getItem("miravia_destinos_oaxaca") || "{}");
        catalogoGuardado = Array.isArray(guardado.lugares) ? guardado.lugares : [];
    } catch (error) {
        console.error("No se pudo leer el catálogo regional guardado.", error);
    }

    const lugaresCatalogo = [
        ...catalogoGuardado,
        ...((estadoDatos && estadoDatos.lugares) || [])
    ].filter((lugar) => {
        const tiposCatalogo = claveRegion([
            lugar.tipoCodigo,
            lugar.tipo,
            lugar.categoria,
            lugar.categoriaLugar
        ].filter(Boolean).join(" "));
        const esHospedajeOComida = /\b(hotel|hoteles|hospedaje|hospedajes|restaurante|restaurantes|comedor|comedores|comida)\b/.test(tiposCatalogo);
        return !esHospedajeOComida && claveRegion(lugar.region) === claveRegion(regionKey);
    });
    const lugaresUnicos = new Map();
    lugaresCatalogo.forEach((lugar) => {
        const clave = claveRegion(lugar.nombre);
        if (clave) lugaresUnicos.set(clave, { ...lugaresUnicos.get(clave), ...lugar });
    });
    region.places.forEach(([nombre, lat, lon]) => {
        const clave = claveRegion(nombre);
        const lugar = lugaresUnicos.get(clave) || { nombre, descripcion: `Descubre ${nombre} y sus experiencias.` };
        lugar.lat = Number.isFinite(Number(lugar.lat)) ? Number(lugar.lat) : lat;
        lugar.lon = Number.isFinite(Number(lugar.lon)) ? Number(lugar.lon) : lon;
        lugar.municipio = lugar.municipio || nombre;
        lugaresUnicos.set(clave, lugar);
    });
    const atraccionesLocales = Array.from(lugaresUnicos.values()).map((lugar) => ({
        ...lugar,
        tipoCodigo: "atraccion",
        tipo: "Atracción",
        categoria: "actividades",
        imagen: lugar.imagen || "../../img/lugares/atractivo.png"
    }));

    const etiquetasTipo = {
        hotel: "Hotel",
        restaurante: "Restaurante",
        atraccion: "Atracción"
    };
    const categoriasTipo = {
        hotel: "hospedaje",
        restaurante: "comida",
        atraccion: "actividades"
    };

    function imagenPorDefecto(tipo) {
        if (tipo === "hotel") return "../../img/lugares/hotel.png";
        if (tipo === "restaurante") return "../../img/lugares/comedor.png";
        return "../../img/lugares/atractivo.png";
    }

    function resolverImagenEstablecimiento(item) {
        if (item.imagen) {
            if (/^https?:\/\//i.test(item.imagen) || item.imagen.startsWith("../")) {
                return item.imagen;
            }
            return `../../${item.imagen}`;
        }
        return imagenPorDefecto(item.tipo);
    }

    function escapar(texto) {
        return String(texto || "").replace(/[&<>"']/g, (caracter) => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        })[caracter]);
    }

    function distanciaEdicion(a, b) {
        if (Math.abs(a.length - b.length) > 2) return 3;
        const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
        for (let i = 0; i <= a.length; i++) dp[i][0] = i;
        for (let j = 0; j <= b.length; j++) dp[0][j] = j;
        for (let i = 1; i <= a.length; i++) {
            for (let j = 1; j <= b.length; j++) {
                const costo = a[i - 1] === b[j - 1] ? 0 : 1;
                dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + costo);
            }
        }
        return dp[a.length][b.length];
    }

    function coincideBusquedaDifusa(consulta, texto) {
        const q = claveRegion(consulta);
        if (!q) return true;
        const t = claveRegion(texto);
        if (t.includes(q)) return true;
        const terminos = q.split(/\s+/).filter(Boolean);
        const tokens = t.split(/\s+/).filter(Boolean);
        return terminos.every((termino) =>
            tokens.some((token) =>
                token === termino ||
                (termino.length >= 3 && token.startsWith(termino)) ||
                (termino.length >= 4 && token.length >= 4 && distanciaEdicion(termino, token) <= (termino.length >= 8 ? 2 : 1))
            )
        );
    }

    const tieneCentroParam = parametros.has("lat") && parametros.has("lon");
    const latCentroParam = tieneCentroParam ? Number(parametros.get("lat")) : NaN;
    const lonCentroParam = tieneCentroParam ? Number(parametros.get("lon")) : NaN;
    const centroInicial = Number.isFinite(latCentroParam) && Number.isFinite(lonCentroParam)
        ? [latCentroParam, lonCentroParam]
        : region.center;

    const iconoMarcador = L.divIcon({
        className: "marcador-region",
        html: "<span></span>",
        iconSize: [20, 20],
        iconAnchor: [10, 10]
    });
    const mapa = L.map("mapaRegion", { zoomControl: false }).setView(centroInicial, municipioObjetivo ? 12 : 10);
    L.control.zoom({ position: "topright" }).addTo(mapa);
    const capaCalles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap contributors"
    }).addTo(mapa);
    capaCalles.on("tileerror", function (evento) {
        const tile = evento.tile;
        if (!tile || tile.dataset.respaldoMapa) return;
        tile.dataset.respaldoMapa = "1";
        const coords = evento.coords;
        tile.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${coords.z}/${coords.y}/${coords.x}`;
    });
    const capaSatelite = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
        maxZoom: 19,
        attribution: "Tiles &copy; Esri"
    });

    const marcadores = new Map();
    let lugares = municipioParam
        ? atraccionesLocales.filter((lugar) =>
            claveRegion(lugar.municipio) === claveRegion(municipioParam)
        )
        : atraccionesLocales;
    const atracciones = atraccionesLocales;
    const lista = document.getElementById("tarjetasRegion");
    const buscador = document.getElementById("buscarRegion");
    const sinResultados = document.getElementById("sinResultados");
    let seleccionActual = null;
    const destinosSeleccionados = new Set();
    let seleccionItinerarioManual = false;
    const destinoInicial = atracciones.find((lugar) =>
        claveRegion(lugar.nombre) === claveRegion(lugarInicial)
    );
    if (destinoInicial) destinosSeleccionados.add(destinoInicial);
    let ordenAscendente = true;
    let favoritos = [];
    try {
        favoritos = JSON.parse(localStorage.getItem("miravia_favoritos") || "[]");
        if (!Array.isArray(favoritos)) favoritos = [];
    } catch (error) {
        console.error("No se pudieron leer los destinos favoritos.", error);
    }

    function reconstruirMarcadores() {
        marcadores.forEach((marker) => {
            if (mapa.hasLayer(marker)) mapa.removeLayer(marker);
        });
        marcadores.clear();

        lugares.forEach((lugar) => {
            if (lugar.lat === null || lugar.lat === undefined || lugar.lon === null || lugar.lon === undefined) return;
            const lat = Number(lugar.lat);
            const lon = Number(lugar.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
            const marker = lugar.registrado
                ? L.circleMarker([lat, lon], {
                    radius: 8,
                    color: "#FFFFFF",
                    weight: 2,
                    fillColor: lugar.tipoCodigo === "hotel"
                        ? "#0F9D9A"
                        : lugar.tipoCodigo === "restaurante"
                            ? "#E76F51"
                            : "#457B9D",
                    fillOpacity: 0.95
                })
                : L.marker([lat, lon], { icon: iconoMarcador });
            marker.bindPopup(
                `<strong>${escapar(lugar.nombre)}</strong><br>${escapar(lugar.tipo || "")}` +
                `${lugar.municipio ? `<br>${escapar(lugar.municipio)}` : ""}`
            );
            marker.addTo(mapa);
            marker.on("click", () => seleccionarLugar(lugar, false));
            marcadores.set(lugar, marker);
        });
    }

    async function cargarEstablecimientosReales() {
        try {
            let establecimientos = [];
            if (municipioObjetivo) {
                const parametrosApi = new URLSearchParams({
                    estado,
                    municipio: municipioObjetivo
                });
                const respuesta = await fetch(`../../api/establecimientos_municipio.php?${parametrosApi}`);
                if (!respuesta.ok) throw new Error("No se pudieron consultar los establecimientos.");
                const datosApi = await respuesta.json();
                establecimientos = datosApi.ok && Array.isArray(datosApi.establecimientos)
                    ? datosApi.establecimientos
                    : [];
            } else {
                const [respuestaApi, respuestaIndice] = await Promise.all([
                    fetch(`../../api/establecimientos_municipio.php?estado=${encodeURIComponent(estado)}&todos=1`),
                    estado === "oaxaca"
                        ? fetch("../../datos/municipios/oaxaca-regiones.json")
                        : Promise.resolve(null)
                ]);
                if (!respuestaApi.ok) throw new Error("No se pudieron consultar los establecimientos.");
                const datosApi = await respuestaApi.json();
                const todos = datosApi.ok && Array.isArray(datosApi.establecimientos)
                    ? datosApi.establecimientos
                    : [];

                if (respuestaIndice && respuestaIndice.ok) {
                    const indice = await respuestaIndice.json();
                    const municipiosRegion = new Set(
                        Object.entries(indice.regionsByCvegeo || {})
                            .filter(([, regionNombre]) => claveRegion(regionNombre) === claveRegion(regionKey))
                            .map(([codigo]) => claveRegion(indice.namesByCvegeo[codigo]))
                    );
                    establecimientos = todos.filter((item) =>
                        municipiosRegion.has(claveRegion(item.municipio))
                    );
                } else {
                    establecimientos = todos;
                }
            }

            const registrados = establecimientos
                .filter((item) => item.tipo === "atraccion")
                .map((item) => {
                    const imagen = item.imagen
                        ? (/^https?:\/\//i.test(item.imagen) || item.imagen.startsWith("../")
                            ? item.imagen
                            : `../../${item.imagen}`)
                        : imagenPorDefecto("atraccion");

                    return {
                        nombre: item.nombre,
                        descripcion: item.descripcion || "Establecimiento registrado en Miravia.",
                        ubicacion: item.direccion || item.municipio || regionKey,
                        municipio: item.municipio || "",
                        region: regionKey,
                        tipoCodigo: "atraccion",
                        tipo: "Atracción",
                        categoria: "actividades",
                        imagen,
                        lat: Number(item.lat),
                        lon: Number(item.lng),
                        precio_desde: item.precio_desde,
                        calificacion_promedio: item.calificacion_promedio
                    };
                });

            const lugaresPorNombre = new Map(
                lugares.map((lugar) => [claveRegion(lugar.nombre), lugar])
            );
            registrados.forEach((lugar) => {
                const clave = claveRegion(lugar.nombre);
                if (!clave) return;
                const previo = lugaresPorNombre.get(clave);
                lugaresPorNombre.set(clave, previo ? { ...previo, ...lugar } : lugar);
            });
            lugares = Array.from(lugaresPorNombre.values());
            reconstruirMarcadores();
            renderizar();
        } catch (error) {
            console.warn("No se pudieron cargar los establecimientos registrados.", error);
        }
    }

    function renderizar() {
        const consulta = buscador.value;
        let visibles = lugares.filter((lugar) =>
            coincideBusquedaDifusa(consulta, `${lugar.nombre} ${lugar.descripcion} ${lugar.ubicacion} ${lugar.tipo} ${lugar.municipio || ""}`)
        );
        visibles.sort((a, b) => ordenAscendente
            ? a.nombre.localeCompare(b.nombre, "es")
            : b.nombre.localeCompare(a.nombre, "es"));

        lista.innerHTML = "";
        visibles.forEach((lugar) => {
            const tarjeta = document.createElement("article");
            tarjeta.className = "tarjeta-lugar-region";
            if (seleccionActual === lugar) tarjeta.classList.add("seleccionada");
            tarjeta.tabIndex = 0;
            tarjeta.setAttribute("role", "button");
            tarjeta.setAttribute("aria-label", `Planear un viaje a ${lugar.nombre}`);
            const guardado = favoritos.includes(lugar.nombre);
            const precioTexto = Number(lugar.precio_desde) > 0
                ? ` · Desde $${Number(lugar.precio_desde).toLocaleString("es-MX")}`
                : "";
            const califTexto = Number(lugar.calificacion_promedio) > 0
                ? ` · ★ ${Number(lugar.calificacion_promedio).toFixed(1)}`
                : "";
            const metaTexto = `${lugar.ubicacion || lugar.municipio || regionKey}${precioTexto}${califTexto}`;

            tarjeta.innerHTML = `
                <img src="${escapar(lugar.imagen)}" alt="${escapar(lugar.nombre)}" loading="lazy">
                <div class="info-lugar">
                    <span class="tipo-lugar">${escapar(lugar.tipo || lugar.categoria)}</span>
                    <h3>${escapar(lugar.nombre)}</h3>
                    <p>${escapar(lugar.descripcion || "Establecimiento registrado en Miravia.")}</p>
                    <span class="meta-lugar">${escapar(metaTexto)}</span>
                </div>
                <button class="favorito-region${guardado ? " guardado" : ""}" type="button" aria-label="${guardado ? "Quitar de" : "Agregar a"} favoritos">${guardado ? "♥" : "♡"}</button>`;
            tarjeta.addEventListener("click", (evento) => {
                if (evento.target.closest(".favorito-region")) return;
                seleccionarLugar(lugar);
            });
            tarjeta.addEventListener("keydown", (evento) => {
                if (evento.key === "Enter" || evento.key === " ") {
                    evento.preventDefault();
                    irAPlanearViaje(lugar);
                }
            });
            const creditoImagen = tarjeta.querySelector(".credito-imagen-destino");
            if (creditoImagen) creditoImagen.addEventListener("click", (evento) => evento.stopPropagation());
            tarjeta.querySelector(".favorito-region").addEventListener("click", (evento) => {
                evento.stopPropagation();
                alternarFavorito(lugar.nombre);
                renderizar();
            });
            const botonAgregar = tarjeta.querySelector(".agregar-itinerario");
            if (botonAgregar) {
                botonAgregar.addEventListener("click", (evento) => {
                    evento.stopPropagation();
                    seleccionItinerarioManual = true;
                    if (destinosSeleccionados.has(lugar)) destinosSeleccionados.delete(lugar);
                    else destinosSeleccionados.add(lugar);
                    renderizar();
                });
            }
            tarjeta.querySelector("img").addEventListener("error", (evento) => {
                if (!evento.currentTarget.dataset.respaldo) {
                    evento.currentTarget.dataset.respaldo = "1";
                    evento.currentTarget.src = imagenPorDefecto(lugar.tipoCodigo);
                }
            });
            lista.appendChild(tarjeta);
        });

        sinResultados.hidden = visibles.length > 0;
        if (visibles.length === 0 && !buscador.value.trim() && municipioObjetivo) {
            sinResultados.textContent = `Aún no hay atracciones registradas por administradores en ${municipioObjetivo}.`;
        } else {
            sinResultados.textContent = "No encontramos lugares con esa búsqueda. Prueba con otro nombre.";
        }

        const totalTexto = visibles.length === 1 ? "lugar" : "lugares";
        document.getElementById("conteoLugares").textContent = `${visibles.length} ${totalTexto}`;
        document.getElementById("resumenConteo").textContent = `${visibles.length} ${totalTexto} para explorar`;
        document.getElementById("subtituloRegion").textContent = municipioObjetivo
            ? `Registrados en ${municipioObjetivo}`
            : `Lugares en ${regionKey}`;

        if (seleccionActual && !visibles.includes(seleccionActual)) seleccionActual = null;
        marcadores.forEach((marker, lugar) => {
            if (visibles.includes(lugar)) {
                if (!mapa.hasLayer(marker)) marker.addTo(mapa);
            } else if (mapa.hasLayer(marker)) {
                mapa.removeLayer(marker);
            }
        });
        if (seleccionActual) {
            seleccionarLugar(seleccionActual, false);
        } else {
            document.getElementById("resumenNombre").textContent = municipioObjetivo || regionKey || nombreRegion;
            document.getElementById("resumenDescripcion").textContent = municipioObjetivo
                ? `Atracciones registradas específicamente en ${municipioObjetivo}.`
                : "Lugares, experiencias y destinos para explorar.";
            document.getElementById("verTodosMapa").textContent = "Ver lugares →";
            document.getElementById("verTodosMapa").onclick = null;
        }
    }

    function alternarFavorito(nombre) {
        const indice = favoritos.indexOf(nombre);
        if (indice >= 0) favoritos.splice(indice, 1);
        else favoritos.push(nombre);
        try {
            localStorage.setItem("miravia_favoritos", JSON.stringify(favoritos));
        } catch (error) {
            console.error("No se pudo guardar el destino favorito.", error);
        }
    }

    function irAPlanearViaje(lugar) {
        const munDestino = lugar.municipio || municipioObjetivo || "";
        const params = new URLSearchParams({
            estado,
            region: regionKey,
            municipio: munDestino || lugar.nombre,
            lugar: lugar.tipoCodigo === "hotel" || lugar.tipoCodigo === "restaurante" ? munDestino || lugar.nombre : lugar.nombre,
            lat: String(lugar.lat || centroInicial[0]),
            lon: String(lugar.lon || centroInicial[1]),
            paso: lugar.tipoCodigo === "hotel" ? "3" : (lugar.tipoCodigo === "restaurante" ? "4" : "1")
        });
        if (lugar.tipoCodigo === "hotel") params.set("hotel", lugar.nombre);
        if (lugar.tipoCodigo === "restaurante") params.set("restaurante", lugar.nombre);
        location.href = `../viaje/armar-viaje.html?${params.toString()}`;
    }

    function seleccionarLugar(lugar, enfocar = true) {
        seleccionActual = lugar;
        if (enfocar && Number.isFinite(Number(lugar.lat)) && Number.isFinite(Number(lugar.lon))) {
            mapa.flyTo([Number(lugar.lat), Number(lugar.lon)], 15, { duration: 0.6 });
            marcadores.get(lugar)?.openPopup();
        }
        document.querySelectorAll(".tarjeta-lugar-region").forEach((tarjeta) => {
            tarjeta.classList.toggle("seleccionada", tarjeta.querySelector("h3").textContent === lugar.nombre);
        });
        document.getElementById("resumenNombre").textContent = lugar.nombre;
        document.getElementById("resumenDescripcion").textContent = lugar.descripcion || lugar.ubicacion || "";
        document.getElementById("verTodosMapa").textContent = "Planea tu viaje →";
        document.getElementById("verTodosMapa").onclick = () => {
            const params = new URLSearchParams({
                estado,
                region: regionKey,
                lugar: lugar.nombre,
                lat: String(lugar.lat),
                lon: String(lugar.lon),
                paso: "1"
            });
            location.href = `../viaje/armar-viaje.html?${params.toString()}`;
        };
    }

    async function cargarEstablecimientosReales() {
        try {
            let registrados = [];
            if (municipioObjetivo) {
                const paramsApi = new URLSearchParams({
                    estado,
                    municipio: municipioObjetivo
                });
                const respuesta = await fetch(`../../api/establecimientos_municipio.php?${paramsApi}`);
                if (respuesta.ok) {
                    const datosApi = await respuesta.json();
                    if (datosApi.ok && Array.isArray(datosApi.establecimientos)) {
                        registrados = datosApi.establecimientos;
                    }
                }
            } else {
                const [respApi, respIndice] = await Promise.all([
                    fetch(`../../api/establecimientos_municipio.php?estado=${encodeURIComponent(estado)}&todos=1`),
                    estado === "oaxaca" ? fetch("../../datos/municipios/oaxaca-regiones.json") : Promise.resolve(null)
                ]);
                let municipiosDeRegion = null;
                if (respIndice && respIndice.ok) {
                    const indice = await respIndice.json();
                    if (indice && indice.namesByCvegeo && indice.regionsByCvegeo) {
                        municipiosDeRegion = new Set();
                        Object.entries(indice.regionsByCvegeo).forEach(([cvegeo, reg]) => {
                            if (claveRegion(reg) === claveRegion(regionKey)) {
                                municipiosDeRegion.add(claveRegion(indice.namesByCvegeo[cvegeo]));
                            }
                        });
                    }
                }
                if (respApi.ok) {
                    const datosApi = await respApi.json();
                    if (datosApi.ok && Array.isArray(datosApi.establecimientos)) {
                        registrados = municipiosDeRegion
                            ? datosApi.establecimientos.filter((item) => municipiosDeRegion.has(claveRegion(item.municipio)))
                            : datosApi.establecimientos;
                    }
                }
            }

            const atraccionesRegistradas = registrados
                .filter((item) => item.tipo === "atraccion")
                .map((item) => ({
                id: item.id,
                registrado: true,
                tipoCodigo: "atraccion",
                tipo: etiquetasTipo.atraccion,
                categoria: categoriasTipo.atraccion,
                nombre: item.nombre,
                descripcion: item.descripcion || "",
                ubicacion: item.direccion || [item.municipio, item.estado].filter(Boolean).join(", "),
                municipio: item.municipio || municipioObjetivo,
                precio_desde: item.precio_desde,
                calificacion_promedio: item.calificacion_promedio,
                cantidad_resenas: item.cantidad_resenas,
                imagen: resolverImagenEstablecimiento(item),
                lat: item.lat !== null && Number.isFinite(Number(item.lat)) ? Number(item.lat) : null,
                lon: item.lng !== null && Number.isFinite(Number(item.lng)) ? Number(item.lng) : null
                }));
            lugares = [
                ...atraccionesLocales.filter((lugar) =>
                    !municipioParam ||
                    claveRegion(lugar.municipio) === claveRegion(municipioParam)
                ),
                ...atraccionesRegistradas
            ];

            reconstruirMarcadores();
            renderizar();
            if (marcadores.size > 0) {
                const bounds = L.latLngBounds([]);
                marcadores.forEach((marker) => bounds.extend(marker.getLatLng()));
                if (bounds.isValid()) mapa.fitBounds(bounds.pad(0.22), { maxZoom: 14 });
            }
        } catch (error) {
            console.error("No se pudieron cargar los establecimientos registrados:", error);
            renderizar();
        }
    }

    buscador.addEventListener("input", renderizar);
    document.getElementById("ordenarLugares").addEventListener("click", () => {
        ordenAscendente = !ordenAscendente;
        renderizar();
    });
    document.getElementById("verTodosMapa").addEventListener("click", () => {
        if (seleccionActual || destinosSeleccionados.size || seleccionItinerarioManual) return;
        const bounds = L.latLngBounds([]);
        marcadores.forEach((marker) => {
            if (mapa.hasLayer(marker)) bounds.extend(marker.getLatLng());
        });
        if (bounds.isValid()) mapa.fitBounds(bounds.pad(0.18), { maxZoom: 13 });
    });
    document.querySelectorAll(".capas-mapa button").forEach((boton) => {
        boton.addEventListener("click", () => {
            document.querySelector(".capas-mapa .activo").classList.remove("activo");
            boton.classList.add("activo");
            if (boton.dataset.capa === "satelite") {
                mapa.removeLayer(capaCalles);
                capaSatelite.addTo(mapa);
            } else {
                mapa.removeLayer(capaSatelite);
                capaCalles.addTo(mapa);
            }
        });
    });

    document.getElementById("resumenNombre").textContent = municipioObjetivo || regionKey || nombreRegion;
    document.getElementById("resumenDescripcion").textContent = municipioObjetivo
        ? `Cargando lugares registrados en ${municipioObjetivo}...`
        : "Cargando lugares registrados...";
    document.getElementById("resumenConteo").textContent = "Cargando lugares...";
    reconstruirMarcadores();
    renderizar();
    void cargarEstablecimientosReales();
    window.setTimeout(() => mapa.invalidateSize(), 100);
})();

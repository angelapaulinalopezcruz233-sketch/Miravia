(() => {
    const parametros = new URLSearchParams(location.search);
    const estado = parametros.get("estado") || "oaxaca";
    const nombreRegion = parametros.get("region") || "Sierra Norte";
    const lugarInicial = parametros.get("lugar") || "";
    const estadoDatos = DATOS_ESTADOS.obtener(estado);
    const claveRegion = (texto) => String(texto || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .toLocaleLowerCase("es");
    const regionReal = estadoDatos && estadoDatos.nombre ? estadoDatos.nombre : "Oaxaca";
    const urlEstado = `../estados/estado.html?estado=${encodeURIComponent(estado)}`;

    document.title = `MIRAVIA | ${nombreRegion}`;
    document.getElementById("tituloRegion").textContent = `Explora ${nombreRegion}`;
    document.getElementById("migaRegion").textContent = nombreRegion;
    document.getElementById("migaEstado").textContent = regionReal;
    document.getElementById("migaEstado").href = urlEstado;
    document.getElementById("volverEstado").href = urlEstado;

    let catalogoGuardado = [];
    try {
        const guardado = JSON.parse(localStorage.getItem("miravia_destinos_oaxaca") || "{}");
        catalogoGuardado = Array.isArray(guardado.lugares) ? guardado.lugares : [];
    } catch (error) {
        console.error("No se pudo leer el catálogo regional guardado.", error);
    }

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
    const regionKey = Object.keys(regionesBase).find((key) => claveRegion(key) === claveRegion(nombreRegion));
    const region = regionKey ? regionesBase[regionKey] : regionesBase["Sierra Norte"];
    const claveDestino = (nombre) => claveRegion(nombre)
        .replace(/^heroica ciudad de /, "")
        .replace(/^zona arqueologica de /, "")
        .replace(/^presa miguel aleman, temascal$/, "presa miguel aleman");
    const lugarFuente = [
        ...catalogoGuardado.filter((lugar) => claveRegion(lugar.region) === claveRegion(regionKey)),
        ...((estadoDatos && estadoDatos.lugares) || []).filter((lugar) => claveRegion(lugar.region) === claveRegion(regionKey))
    ];
    const unicos = new Map();
    lugarFuente.forEach((lugar) => {
        const llave = claveDestino(lugar.nombre);
        if (llave) unicos.set(llave, { ...unicos.get(llave), ...lugar });
    });
    region.places.forEach(([nombre, lat, lon]) => {
        const llave = claveDestino(nombre);
        if (!unicos.has(llave)) unicos.set(llave, { nombre, lat, lon, region: regionKey, descripcion: `Descubre ${nombre} y sus experiencias de la región ${regionKey}.` });
        const item = unicos.get(llave);
        item.region = item.region || regionKey;
        if (!Number.isFinite(Number(item.lat)) || !Number.isFinite(Number(item.lon))) {
            item.lat = lat;
            item.lon = lon;
        }
    });

    const atracciones = [...unicos.values()].map((item) => ({
        ...item,
        categoria: categorizar(item),
        tipo: "Destino",
        imagen: IMAGENES_REGIONES_OAXACA[claveRegion(item.region)] ||
            item.imagen ||
            imagenDestino(item.nombre, item.region)
    }));
    const establecimientos = (tipo, registros, categoria, imagen) =>
        (registros || [])
            .filter((item) => claveRegion(item.region) === claveRegion(regionKey))
            .map((item) => ({
                ...item,
                categoria,
                tipo,
                imagen: item.imagen || imagen,
                descripcion: item.descripcion || item.ubicacion || "",
                lat: region.center[0],
                lon: region.center[1]
            }));

    function imagenDestino(nombre, nombreRegion = "") {
        const clave = claveRegion(nombre);
        const imagenes = {
            "monte alban": "../../img/lugares/monte-alban.png",
            "hierve el agua": "../../img/lugares/hierve-el-agua.png",
            "puerto escondido": "../../img/lugares/puerto-escondido.png",
            "mitla": "../../img/lugares/mitla.jpg",
            "arbol del tule": "../../img/lugares/arbol-del-tule.jpg",
            "mazunte": "../../img/lugares/puerto-escondido.png",
            "bahias de huatulco": "../../img/lugares/puerto-escondido.png",
            "oaxaca de juarez": "../../img/lugares/oaxaca-de-juarez.jpg"
        };
        return IMAGENES_REGIONES_OAXACA[claveRegion(nombreRegion)] ||
            imagenes[clave] ||
            "../../img/lugares/atractivo.png";
    }
    function imagenPortadaRegion(nombre) {
        return IMAGENES_REGIONES_OAXACA[claveRegion(nombre)] ||
            imagenDestino(region.places[0][0], nombre);
    }
    const lugares = [
        ...atracciones,
        ...establecimientos("Hospedaje", estadoDatos && estadoDatos.hoteles, "hospedaje", "../../img/lugares/hotel.png"),
        ...establecimientos("Comida", estadoDatos && estadoDatos.restaurantes, "comida", "../../img/lugares/comedor.png")
    ];

    function categorizar(lugar) {
        const texto = `${lugar.nombre || ""} ${lugar.descripcion || ""}`.toLocaleLowerCase("es");
        if (/(comida|mercado|gastronom|cocina|restaurante|mole|tlayuda)/.test(texto)) return "comida";
        if (/(hotel|hospedaje|hostal|posada)/.test(texto)) return "hospedaje";
        if (/(senderismo|ruta de sender|recorrido|aventura|actividades)/.test(texto)) return "actividades";
        if (/(cultura|tradici|historia|históric|arquitectura|pueblo mágico|lugar de nacimiento)/.test(texto)) return "cultura";
        if (/(playa|cascada|bosque|sendero|laguna|naturaleza|montaña|montana|parque|mirador)/.test(texto)) return "naturaleza";
        return "cultura";
    }

    function escapar(texto) {
        return String(texto || "").replace(/[&<>"']/g, (caracter) => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        })[caracter]);
    }

    const iconoMarcador = L.divIcon({
        className: "marcador-region",
        html: "<span></span>",
        iconSize: [20, 20],
        iconAnchor: [10, 10]
    });
    const mapa = L.map("mapaRegion", { zoomControl: false }).setView(region.center, 10);
    L.control.zoom({ position: "topright" }).addTo(mapa);
    const capaCalles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap contributors"
    }).addTo(mapa);
    const capaSatelite = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
        maxZoom: 19,
        attribution: "Tiles &copy; Esri"
    });
    const marcadores = new Map();
    lugares.forEach((lugar) => {
        const marker = L.marker([Number(lugar.lat), Number(lugar.lon)], { icon: iconoMarcador });
        marker.bindPopup(escapar(lugar.nombre));
        marker.addTo(mapa);
        marker.on("click", () => seleccionarLugar(lugar, false));
        marcadores.set(lugar, marker);
    });

    const lista = document.getElementById("tarjetasRegion");
    const buscador = document.getElementById("buscarRegion");
    const sinResultados = document.getElementById("sinResultados");
    const estadoFavorito = document.getElementById("estadoFavorito");
    const resumenImagen = document.getElementById("resumenImagen");
    const resumenEtiqueta = document.getElementById("resumenEtiqueta");
    const guardarLugarMapa = document.getElementById("guardarLugarMapa");
    let seleccionActual = null;
    let ordenAscendente = true;
    let favoritos = [];
    try {
        favoritos = JSON.parse(localStorage.getItem("miravia_favoritos") || "[]");
        if (!Array.isArray(favoritos)) favoritos = [];
    } catch (error) {
        console.error("No se pudieron leer los destinos favoritos.", error);
    }
    try {
        const plan = JSON.parse(localStorage.getItem("miravia_plan") || "[]");
        if (!Array.isArray(plan)) throw new Error("La lista Guardados tiene un formato inválido.");
        plan.forEach((lugar) => {
            if (lugar && lugar.titulo && !favoritos.some((favorito) =>
                claveRegion(favorito) === claveRegion(lugar.titulo)
            )) {
                favoritos.push(lugar.titulo);
            }
        });
    } catch (error) {
        console.error("No se pudieron sincronizar los lugares guardados.", error);
    }
    resumenImagen.addEventListener("error", () => {
        if (resumenImagen.dataset.respaldo) return;
        resumenImagen.dataset.respaldo = "1";
        resumenImagen.src = "../../img/lugares/atractivo.png";
    });

    function renderizar() {
        const consulta = claveRegion(buscador.value);
        let visibles = lugares.filter((lugar) =>
            claveRegion(`${lugar.nombre} ${lugar.descripcion} ${lugar.ubicacion}`).includes(consulta)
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
            const guardado = favoritos.some((favorito) =>
                claveRegion(favorito) === claveRegion(lugar.nombre)
            );
            tarjeta.innerHTML = `
                <img src="${escapar(lugar.imagen)}" alt="${escapar(lugar.nombre)}" loading="lazy">
                <div class="info-lugar">
                    <span class="tipo-lugar">${escapar(lugar.tipo || lugar.categoria)}</span>
                    <h3>${escapar(lugar.nombre)}</h3>
                    <p>${escapar(lugar.descripcion)}</p>
                    <span class="meta-lugar">${escapar(lugar.ubicacion || regionKey)}</span>
                </div>
                <button class="favorito-region${guardado ? " guardado" : ""}" type="button" aria-label="${guardado ? "Quitar de" : "Agregar a"} favoritos">${guardado ? "♥" : "♡"}</button>`;
            tarjeta.addEventListener("click", (evento) => {
                if (evento.target.closest(".favorito-region")) return;
                irAPlanearViaje(lugar);
            });
            tarjeta.addEventListener("keydown", (evento) => {
                if (evento.target.closest(".favorito-region")) return;
                if (evento.key === "Enter" || evento.key === " ") {
                    evento.preventDefault();
                    irAPlanearViaje(lugar);
                }
            });
            tarjeta.querySelector(".favorito-region").addEventListener("click", (evento) => {
                evento.stopPropagation();
                try {
                    const agregado = alternarFavorito(lugar);
                    estadoFavorito.textContent = agregado
                        ? `${lugar.nombre} se guardó en Guardados.`
                        : `${lugar.nombre} se quitó de Guardados.`;
                } catch (error) {
                    console.error("No se pudo actualizar Guardados.", error);
                    estadoFavorito.textContent = "No se pudo actualizar Guardados. Inténtalo de nuevo.";
                }
                renderizar();
            });
            tarjeta.querySelector("img").addEventListener("error", (evento) => {
                if (!evento.currentTarget.dataset.respaldo) {
                    evento.currentTarget.dataset.respaldo = "1";
                    evento.currentTarget.src = "../../img/lugares/atractivo.png";
                }
            });
            lista.appendChild(tarjeta);
        });
        sinResultados.hidden = visibles.length > 0;
        const totalTexto = visibles.length === 1 ? "lugar" : "lugares";
        document.getElementById("conteoLugares").textContent = `${visibles.length} ${totalTexto}`;
        document.getElementById("resumenConteo").textContent = `${visibles.length} ${totalTexto} para explorar`;
        document.getElementById("subtituloRegion").textContent = "Lugares destacados";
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
            resumenImagen.dataset.respaldo = "";
            resumenImagen.src = imagenPortadaRegion(regionKey);
            resumenImagen.alt = `Paisaje de ${regionKey}`;
            resumenEtiqueta.textContent = `${regionKey} · ${regionReal}`;
            document.getElementById("resumenNombre").textContent = regionKey || nombreRegion;
            document.getElementById("resumenDescripcion").textContent = "Lugares, experiencias y destinos para explorar.";
            document.getElementById("verTodosMapa").textContent = "Ver lugares →";
            document.getElementById("verTodosMapa").onclick = null;
            guardarLugarMapa.hidden = true;
            guardarLugarMapa.classList.remove("guardado");
            guardarLugarMapa.setAttribute("aria-pressed", "false");
            guardarLugarMapa.setAttribute("aria-label", "Guardar lugar en favoritos");
        }
    }

    function alternarFavorito(lugar) {
        const nombre = lugar.nombre;
        const nombreNormalizado = claveRegion(nombre);
        const agregado = !favoritos.some((favorito) => claveRegion(favorito) === nombreNormalizado);
        const favoritosActualizados = agregado
            ? [...favoritos, nombre]
            : favoritos.filter((favorito) => claveRegion(favorito) !== nombreNormalizado);
        const contenidoPlanAnterior = localStorage.getItem("miravia_plan");
        const contenidoFavoritosAnterior = localStorage.getItem("miravia_favoritos");
        const plan = contenidoPlanAnterior ? JSON.parse(contenidoPlanAnterior) : [];
        if (!Array.isArray(plan)) {
            throw new Error("La lista Guardados tiene un formato inválido.");
        }
        const indicePlan = plan.findIndex((item) =>
            claveRegion(item && item.titulo) === nombreNormalizado
        );
        const planActualizado = [...plan];
        if (agregado && indicePlan < 0) {
            planActualizado.push({
                titulo: nombre,
                categoria: lugar.categoria === "hospedaje"
                    ? "hotel"
                    : lugar.categoria === "comida"
                        ? "restaurante"
                        : "atraccion",
                estado,
                descripcion: lugar.descripcion || "",
                imagen: lugar.imagen || "",
                lat: Number.isFinite(Number(lugar.lat)) ? Number(lugar.lat) : null,
                lon: Number.isFinite(Number(lugar.lon)) ? Number(lugar.lon) : null,
                region: regionKey,
                municipio: lugar.municipio || ""
            });
        } else if (!agregado && indicePlan >= 0) {
            planActualizado.splice(indicePlan, 1);
        }

        try {
            localStorage.setItem("miravia_plan", JSON.stringify(planActualizado));
            localStorage.setItem("miravia_favoritos", JSON.stringify(favoritosActualizados));
        } catch (error) {
            try {
                if (contenidoPlanAnterior === null) localStorage.removeItem("miravia_plan");
                else localStorage.setItem("miravia_plan", contenidoPlanAnterior);
                if (contenidoFavoritosAnterior === null) localStorage.removeItem("miravia_favoritos");
                else localStorage.setItem("miravia_favoritos", contenidoFavoritosAnterior);
            } catch (errorRestauracion) {
                console.error("No se pudieron restaurar las listas guardadas tras el error.", errorRestauracion);
            }
            throw error;
        }
        favoritos = favoritosActualizados;
        return agregado;
    }

    function irAPlanearViaje(lugar) {
        const params = new URLSearchParams({
            estado,
            region: regionKey,
            lugar: lugar.nombre,
            lat: String(lugar.lat),
            lon: String(lugar.lon),
            paso: "1"
        });
        location.href = `../viaje/armar-viaje.html?${params.toString()}`;
    }

    function seleccionarLugar(lugar, enfocar = true) {
        seleccionActual = lugar;
        if (enfocar) {
            mapa.flyTo([Number(lugar.lat), Number(lugar.lon)], 12, { duration: 0.6 });
            marcadores.get(lugar).openPopup();
        }
        document.querySelectorAll(".tarjeta-lugar-region").forEach((tarjeta) => {
            tarjeta.classList.toggle("seleccionada", tarjeta.querySelector("h3").textContent === lugar.nombre);
        });
        document.getElementById("resumenNombre").textContent = lugar.nombre;
        document.getElementById("resumenDescripcion").textContent = lugar.descripcion || lugar.ubicacion || "";
        const etiquetasCategoria = {
            actividades: "Aventura",
            comida: "Gastronomía",
            cultura: "Cultura",
            hospedaje: "Hospedaje",
            naturaleza: "Naturaleza"
        };
        const etiquetaLugar = lugar.tipo && lugar.tipo !== "Destino"
            ? lugar.tipo
            : (etiquetasCategoria[lugar.categoria] || "Destino");
        resumenEtiqueta.textContent = `${etiquetaLugar} · ${regionReal}`;
        resumenImagen.dataset.respaldo = "";
        resumenImagen.src = lugar.imagen || imagenDestino(lugar.nombre, lugar.region);
        resumenImagen.alt = `Paisaje de ${lugar.nombre}`;
        document.getElementById("verTodosMapa").textContent = "Planea tu viaje →";
        document.getElementById("verTodosMapa").onclick = () => irAPlanearViaje(lugar);
        const guardado = favoritos.some((favorito) =>
            claveRegion(favorito) === claveRegion(lugar.nombre)
        );
        guardarLugarMapa.hidden = false;
        guardarLugarMapa.classList.toggle("guardado", guardado);
        guardarLugarMapa.setAttribute("aria-pressed", String(guardado));
        guardarLugarMapa.setAttribute("aria-label", `${guardado ? "Quitar" : "Guardar"} ${lugar.nombre} ${guardado ? "de" : "en"} favoritos`);
    }

    buscador.addEventListener("input", renderizar);
    guardarLugarMapa.addEventListener("click", () => {
        if (!seleccionActual) return;
        alternarFavorito(seleccionActual.nombre);
        renderizar();
    });
    document.getElementById("ordenarLugares").addEventListener("click", () => {
        ordenAscendente = !ordenAscendente;
        renderizar();
    });
    document.getElementById("verTodosMapa").addEventListener("click", () => {
        if (seleccionActual) return;
        const bounds = L.latLngBounds([]);
        marcadores.forEach((marker) => {
            if (mapa.hasLayer(marker)) bounds.extend(marker.getLatLng());
        });
        if (bounds.isValid()) mapa.fitBounds(bounds.pad(0.18), { maxZoom: 12 });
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
    resumenEtiqueta.textContent = `${regionKey || nombreRegion} · ${regionReal}`;
    resumenImagen.src = imagenPortadaRegion(regionKey);
    resumenImagen.alt = `Paisaje de ${regionKey || nombreRegion}`;
    document.getElementById("resumenNombre").textContent = regionKey || nombreRegion;
    document.getElementById("resumenDescripcion").textContent = "Lugares, experiencias y destinos para explorar.";
    document.getElementById("resumenConteo").textContent = `${lugares.length} lugares para explorar`;
    renderizar();
    if (marcadores.size > 1) {
        const bounds = L.latLngBounds([]);
        marcadores.forEach((marker) => bounds.extend(marker.getLatLng()));
        mapa.fitBounds(bounds.pad(0.22), { maxZoom: 11 });
    }
    if (lugarInicial) {
        const lugarPrecargado = lugares.find((lugar) =>
            claveRegion(lugar.nombre) === claveRegion(lugarInicial)
        );
        if (lugarPrecargado) seleccionarLugar(lugarPrecargado);
    }
    window.setTimeout(() => mapa.invalidateSize(), 100);
})();

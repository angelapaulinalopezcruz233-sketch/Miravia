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
    const lugarFuente = [
        ...catalogoGuardado.filter((lugar) => claveRegion(lugar.region) === claveRegion(regionKey)),
        ...((estadoDatos && estadoDatos.lugares) || []).filter((lugar) => claveRegion(lugar.region) === claveRegion(regionKey))
    ];
    const unicos = new Map();
    lugarFuente.forEach((lugar) => {
        const llave = claveRegion(lugar.nombre);
        if (llave) unicos.set(llave, { ...unicos.get(llave), ...lugar });
    });
    region.places.forEach(([nombre, lat, lon]) => {
        const llave = claveRegion(nombre);
        if (!unicos.has(llave)) unicos.set(llave, { nombre, lat, lon, descripcion: `Descubre ${nombre} y sus experiencias de la región ${regionKey}.` });
        const item = unicos.get(llave);
        if (!Number.isFinite(Number(item.lat)) || !Number.isFinite(Number(item.lon))) {
            item.lat = lat;
            item.lon = lon;
        }
    });

    const atracciones = [...unicos.values()].map((item) => ({
        ...item,
        categoria: categorizar(item),
        tipo: "Destino",
        imagen: item.imagen || imagenDestino(item.nombre)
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

    function imagenDestino(nombre) {
        const clave = claveRegion(nombre);
        const imagenes = {
            "monte alban": "../../img/lugares/monte-alban.png",
            "hierve el agua": "../../img/lugares/hierve-el-agua.png",
            "puerto escondido": "../../img/lugares/puerto-escondido.png",
            "mitla": "../../img/lugares/mitla.jpg",
            "arbol del tule": "../../img/lugares/arbol-del-tule.jpg",
            "mazunte": "../../img/lugares/mazunte.jpg",
            "zipolite": "../../img/lugares/zipolite.jpg",
            "bahias de huatulco": "../../img/lugares/huatulco.jpg",
            "oaxaca de juarez": "../../img/lugares/oaxaca-de-juarez.jpg"
        };
        return imagenes[clave] || "../../img/lugares/atractivo.png";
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

    function abrirPlanificador(lugarActual) {
        const destinos = seleccionItinerarioManual
            ? Array.from(destinosSeleccionados)
            : (destinosSeleccionados.size
                ? Array.from(destinosSeleccionados)
                : (lugarActual ? [lugarActual] : []));
        const principal = destinos[0] || (seleccionItinerarioManual ? null : lugarActual);
        const params = new URLSearchParams({ estado, region: regionKey, paso: "1" });
        if (principal) {
            params.set("lugar", principal.nombre);
            params.set("lat", String(principal.lat));
            params.set("lon", String(principal.lon));
        }
        destinos.forEach((destino) => {
            params.append("destino", destino.nombre);
            params.append("destino_lat", String(destino.lat));
            params.append("destino_lon", String(destino.lon));
        });
        location.href = `../viaje/armar-viaje.html?${params.toString()}`;
    }

    function actualizarBotonPlanificador(lugarActual = seleccionActual) {
        const boton = document.getElementById("verTodosMapa");
        if (seleccionItinerarioManual) {
            boton.textContent = destinosSeleccionados.size
                ? `Planea tu viaje (${destinosSeleccionados.size}) →`
                : "Planea tu viaje →";
            boton.onclick = () => abrirPlanificador(lugarActual);
            return;
        }
        if (destinosSeleccionados.size) {
            boton.textContent = `Planea tu viaje (${destinosSeleccionados.size}) →`;
            boton.onclick = () => abrirPlanificador(lugarActual);
        } else if (lugarActual) {
            boton.textContent = "Planea tu viaje →";
            boton.onclick = () => abrirPlanificador(lugarActual);
        } else {
            boton.textContent = "Ver lugares →";
            boton.onclick = null;
        }
    }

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
            const guardado = favoritos.includes(lugar.nombre);
            const destinoSeleccionado = destinosSeleccionados.has(lugar);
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
            document.getElementById("resumenNombre").textContent = regionKey || nombreRegion;
            document.getElementById("resumenDescripcion").textContent = "Lugares, experiencias y destinos para explorar.";
            actualizarBotonPlanificador();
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

    document.querySelectorAll(".filtro").forEach((boton) => {
        boton.addEventListener("click", () => {
            document.querySelector(".filtro.activo").classList.remove("activo");
            boton.classList.add("activo");
            filtroActual = boton.dataset.filtro;
            seleccionActual = null;
            renderizar();
        });
    });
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

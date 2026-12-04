const CONFIGURACION_TIPO = {
    hotel: {
        nombre: 'Hotel',
        icono: 'fa-hotel',
        etiqueta: 'Espacio de hospedaje',
        titulo: 'Información del hotel',
        descripcion: 'Habitaciones, servicios y comodidades',
        ayuda: 'Describe las habitaciones y comodidades que encontrarán tus huéspedes.',
        precio: 'Tarifa desde por noche',
        guia: 'Resalta las habitaciones, amenidades y servicios que ayudan a los viajeros a elegir tu hotel.'
    },
    restaurante: {
        nombre: 'Restaurante',
        icono: 'fa-utensils',
        etiqueta: 'Espacio gastronómico',
        titulo: 'Información del restaurante',
        descripcion: 'Cocina, platillos y especialidades',
        ayuda: 'Cuéntales a tus clientes qué cocina y experiencia encontrarán.',
        precio: 'Precio desde por persona',
        guia: 'Describe tu tipo de cocina, especialidades, ambiente y opciones para tus comensales.'
    },
    atraccion: {
        nombre: 'Atracción turística',
        icono: 'fa-ticket',
        etiqueta: 'Espacio de experiencias',
        titulo: 'Información de la atracción',
        descripcion: 'Actividades y experiencia',
        ayuda: 'Explica qué actividades y recorridos pueden disfrutar tus visitantes.',
        precio: 'Precio desde por persona',
        guia: 'Destaca las actividades, duración, recomendaciones y lo que hace especial esta experiencia.'
    }
};

const elemento = (id) => document.getElementById(id);
const idEstablecimiento = Number(new URLSearchParams(window.location.search).get('id'));
let datosEstablecimiento;
let urlsTemporales = [];

function escaparHTML(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, caracter => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[caracter]);
}

function mostrarEstrellas(calificacion) {
    const completas = Math.max(0, Math.min(5, Math.round(Number(calificacion) || 0)));
    return '★'.repeat(completas) + '☆'.repeat(5 - completas);
}

function configurarTipo(establecimiento) {
    const config = CONFIGURACION_TIPO[establecimiento.tipo] || {
        nombre: establecimiento.tipo || 'Establecimiento',
        icono: 'fa-location-dot',
        etiqueta: 'Espacio de trabajo',
        titulo: 'Información del establecimiento',
        descripcion: 'Describe los servicios y la experiencia que ofreces.',
        ayuda: 'Cuéntales a tus clientes qué encontrarán en tu establecimiento.',
        precio: 'Precio desde',
        guia: 'Mantén la información de tu establecimiento completa y actualizada.'
    };

    document.body.dataset.tipo = establecimiento.tipo;
    elemento('type-icon').innerHTML = `<i class="fa-solid ${config.icono}"></i>`;
    elemento('profile-type-mark').innerHTML = `<i class="fa-solid ${config.icono}"></i>`;
    elemento('type-label').textContent = config.etiqueta;
    elemento('workbench-name').textContent = establecimiento.nombre;
    elemento('workbench-subtitle').textContent = `${config.nombre} · ${establecimiento.municipio || 'Ubicación'}, ${establecimiento.estado || 'México'}`;
    elemento('info-title').textContent = config.titulo;
    elemento('description-label').textContent = config.descripcion;
    elemento('info-hint').textContent = config.ayuda;
    elemento('price-label').textContent = config.precio;
    elemento('type-guidance').textContent = config.guia;
    elemento('summary-type').textContent = config.nombre;
}

function renderizarFotoPerfil(ruta) {
    const imagen = elemento('profile-photo');
    const placeholder = elemento('profile-placeholder');
    if (ruta) {
        imagen.src = `../${ruta}`;
        imagen.hidden = false;
        placeholder.hidden = true;
    } else {
        imagen.removeAttribute('src');
        imagen.hidden = true;
        placeholder.hidden = false;
    }
}

function renderizarGaleria(imagenes = []) {
    const galeria = elemento('gallery-track');
    galeria.replaceChildren();

    if (imagenes.length === 0) {
        const vacio = document.createElement('div');
        vacio.className = 'gallery-empty';
        vacio.innerHTML = '<div><i class="fa-regular fa-images"></i>Aún no hay fotos en la galería.</div>';
        galeria.appendChild(vacio);
    } else {
        imagenes.forEach((foto, indice) => {
            const tarjeta = document.createElement('figure');
            tarjeta.className = 'gallery-item';
            const imagen = document.createElement('img');
            imagen.src = foto.url;
            imagen.alt = `Foto ${indice + 1} del establecimiento`;
            tarjeta.appendChild(imagen);
            if (foto.pendiente) {
                const etiqueta = document.createElement('span');
                etiqueta.className = 'gallery-pending';
                etiqueta.textContent = 'Pendiente de guardar';
                tarjeta.appendChild(etiqueta);
            }
            galeria.appendChild(tarjeta);
        });
    }

    actualizarControlesGaleria();
}

function actualizarControlesGaleria() {
    const galeria = elemento('gallery-track');
    elemento('gallery-prev').disabled = galeria.scrollLeft <= 2;
    elemento('gallery-next').disabled =
        galeria.scrollLeft + galeria.clientWidth >= galeria.scrollWidth - 2;
}

function renderizarResenas(resenas, promedio) {
    const media = Number(promedio) || 0;
    elemento('rating-number').textContent = media.toFixed(1);
    elemento('rating-stars').textContent = mostrarEstrellas(media);
    elemento('rating-stars').setAttribute('aria-label', `${media.toFixed(1)} de 5 estrellas`);
    elemento('rating-count').textContent = resenas.length === 1
        ? '1 reseña'
        : `${resenas.length} reseñas`;

    const lista = elemento('review-list');
    lista.replaceChildren();
    if (resenas.length === 0) {
        const vacio = document.createElement('p');
        vacio.className = 'empty-state';
        vacio.textContent = 'Todavía no hay reseñas para este establecimiento.';
        lista.appendChild(vacio);
        return;
    }

    resenas.forEach((resena) => {
        const tarjeta = document.createElement('article');
        tarjeta.className = 'review-item';
        const linea = document.createElement('div');
        linea.className = 'review-topline';
        const autor = document.createElement('span');
        autor.className = 'review-author';
        autor.textContent = resena.autor || 'Cliente';
        const fecha = document.createElement('time');
        fecha.className = 'review-date';
        fecha.textContent = resena.creado_en ? new Date(String(resena.creado_en).replace(' ', 'T')).toLocaleDateString('es-MX') : '';
        linea.append(autor, fecha);

        const estrellas = document.createElement('div');
        estrellas.className = 'rating-stars';
        estrellas.textContent = mostrarEstrellas(resena.calificacion);
        estrellas.setAttribute('aria-label', `${resena.calificacion} de 5 estrellas`);

        const comentario = document.createElement('p');
        comentario.className = 'review-comment';
        comentario.textContent = resena.comentario || '';

        tarjeta.append(linea, estrellas, comentario);
        lista.appendChild(tarjeta);
    });
}

function cargarDatosEnFormulario(establecimiento) {
    elemento('establishment-id').value = establecimiento.id;
    elemento('field-name').value = establecimiento.nombre || '';
    elemento('field-description').value = establecimiento.descripcion || '';
    elemento('field-address').value = establecimiento.direccion || '';
    elemento('field-phone').value = establecimiento.telefono || '';
    elemento('field-email').value = establecimiento.correo || '';
    elemento('field-website').value = establecimiento.sitio_web || '';
    elemento('field-price').value = establecimiento.precio_desde ?? '';
    elemento('field-active').checked = Boolean(establecimiento.activo);

    const estado = elemento('status-pill');
    estado.textContent = establecimiento.activo ? 'Publicado / Visible' : 'Oculto';
    estado.classList.toggle('inactive', !establecimiento.activo);

    elemento('summary-location').textContent =
        [establecimiento.municipio, establecimiento.estado].filter(Boolean).join(', ') || establecimiento.direccion || 'Sin ubicación';
    elemento('summary-bookings').textContent = establecimiento.reservaciones || 0;
    elemento('summary-commission').textContent = `${Number(establecimiento.comision) || 0}%`;
    renderizarFotoPerfil(establecimiento.imagen);
    renderizarGaleria((establecimiento.imagenes || []).map(ruta => ({
        url: `../${ruta}`,
        pendiente: false
    })));
}

async function cargarEstablecimiento() {
    if (!Number.isInteger(idEstablecimiento) || idEstablecimiento < 1) {
        throw new Error('Falta el identificador del establecimiento en la dirección.');
    }

    const respuesta = await fetch(`../api/establecimiento_detalle.php?id=${encodeURIComponent(idEstablecimiento)}`);
    const resultado = await respuesta.json();
    if (!respuesta.ok || !resultado.ok) {
        throw new Error(resultado.error || 'No se pudo cargar el establecimiento.');
    }

    datosEstablecimiento = resultado.establecimiento;
    configurarTipo(datosEstablecimiento);
    cargarDatosEnFormulario(datosEstablecimiento);
    elemento('workbench-loading').hidden = true;
    elemento('workbench-content').hidden = false;

    try {
        const respuestaResenas = await fetch(`../api/resenas.php?establecimiento_id=${encodeURIComponent(idEstablecimiento)}`);
        const resultadoResenas = await respuestaResenas.json();
        if (!respuestaResenas.ok) {
            throw new Error(resultadoResenas.error || 'No se pudieron cargar las reseñas.');
        }
        renderizarResenas(resultadoResenas.resenas || [], datosEstablecimiento.calificacion);
    } catch (error) {
        console.error('Error cargando reseñas:', error);
        renderizarResenas([], datosEstablecimiento.calificacion);
    }
}

function previsualizarCambiosDeImagen() {
    urlsTemporales.forEach(url => URL.revokeObjectURL(url));
    urlsTemporales = [];

    const perfil = elemento('profile-input').files[0];
    if (perfil) {
        const url = URL.createObjectURL(perfil);
        urlsTemporales.push(url);
        renderizarFotoPerfil(url);
    }

    const galeriaSeleccionada = Array.from(elemento('gallery-input').files);
    const imagenesActuales = (datosEstablecimiento.imagenes || []).map(ruta => ({
        url: `../${ruta}`,
        pendiente: false
    }));
    const imagenesNuevas = galeriaSeleccionada.map(archivo => {
        const url = URL.createObjectURL(archivo);
        urlsTemporales.push(url);
        return { url, pendiente: true };
    });
    renderizarGaleria([...imagenesActuales, ...imagenesNuevas]);
}

async function guardarCambios(evento) {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    const boton = elemento('save-button');
    const mensaje = elemento('form-message');
    const textoOriginal = boton.innerHTML;

    if (!formulario.reportValidity()) {
        return;
    }

    boton.disabled = true;
    boton.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Guardando...';
    mensaje.textContent = '';
    elemento('save-state').textContent = 'Guardando cambios...';

    const datos = new FormData(formulario);
    datos.set('activo', elemento('field-active').checked ? '1' : '0');

    try {
        const respuesta = await fetch('../api/actualizar_establecimiento.php', {
            method: 'POST',
            body: datos
        });
        const resultado = await respuesta.json();
        if (!respuesta.ok || !resultado.ok) {
            throw new Error(resultado.error || 'No se pudieron guardar los cambios.');
        }

        elemento('profile-input').value = '';
        elemento('gallery-input').value = '';
        urlsTemporales.forEach(url => URL.revokeObjectURL(url));
        urlsTemporales = [];
        await cargarEstablecimiento();
        mensaje.textContent = resultado.mensaje || 'Cambios guardados.';
        elemento('save-state').textContent = 'Guardado';
    } catch (error) {
        console.error('Error guardando establecimiento:', error);
        mensaje.textContent = error.message || 'No se pudieron guardar los cambios.';
        elemento('save-state').textContent = 'No se guardaron los cambios';
    } finally {
        boton.innerHTML = textoOriginal;
        boton.disabled = false;
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    elemento('form-workbench').addEventListener('submit', guardarCambios);
    elemento('profile-input').addEventListener('change', previsualizarCambiosDeImagen);
    elemento('gallery-input').addEventListener('change', () => {
        if (elemento('gallery-input').files.length > 5) {
            elemento('gallery-input').value = '';
            elemento('form-message').textContent = 'Puedes agregar hasta 5 fotos por vez.';
        }
        previsualizarCambiosDeImagen();
    });
    elemento('gallery-prev').addEventListener('click', () => {
        elemento('gallery-track').scrollBy({ left: -elemento('gallery-track').clientWidth * 0.8, behavior: 'smooth' });
    });
    elemento('gallery-next').addEventListener('click', () => {
        elemento('gallery-track').scrollBy({ left: elemento('gallery-track').clientWidth * 0.8, behavior: 'smooth' });
    });
    elemento('gallery-track').addEventListener('scroll', actualizarControlesGaleria);

    try {
        await cargarEstablecimiento();
    } catch (error) {
        console.error('Error cargando el espacio de trabajo:', error);
        elemento('workbench-loading').textContent = error.message || 'No se pudo cargar el establecimiento.';
    }
});

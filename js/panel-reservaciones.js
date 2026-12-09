// ============================================
// LÓGICA DE RESERVACIONES (datos reales)
// ============================================

let reservacionesDisponibles = [];

async function renderReservaciones() {
    const tbody = document.getElementById('tabla-reservaciones');
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="10" style="text-align:center;padding:30px;color:#6b7280;">Cargando reservaciones...</td></tr>`;

    const datos = await obtenerComisiones();

    if (!datos || !datos.comisiones || datos.comisiones.length === 0) {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align:center;padding:30px;color:#6b7280;">No hay reservaciones registradas.</td></tr>`;
        return;
    }

    reservacionesDisponibles = datos.comisiones;
    renderFiltradasReservaciones();

    // Actualizamos las tarjetas de resumen
    renderTarjetasReservaciones(datos.comisiones);
}

function escaparReservacion(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, caracter => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[caracter]);
}

function renderFiltradasReservaciones() {
    const tbody = document.getElementById('tabla-reservaciones');
    if (!tbody) return;

    const establecimiento = document.getElementById('filtro-establecimiento')?.value || '';
    const estado = document.getElementById('filtro-estado')?.value || '';
    const fecha = document.getElementById('filtro-fecha')?.value || '';
    const busqueda = (document.getElementById('busqueda-reservaciones')?.value || '').trim().toLowerCase();

    const filtradas = reservacionesDisponibles.filter((r) => {
        const coincideEstablecimiento = !establecimiento || r.establecimiento === establecimiento;
        const coincideEstado = !estado || r.estado === estado;
        const coincideFecha = !fecha || formatearFecha(r.fecha_inicio) === fecha;
        const coincideBusqueda = !busqueda || [
            r.reservacion_id,
            r.cliente,
            r.establecimiento,
            r.estado
        ].some((valor) => String(valor).toLowerCase().includes(busqueda));
        return coincideEstablecimiento && coincideEstado && coincideFecha && coincideBusqueda;
    });

    if (filtradas.length === 0) {
        tbody.innerHTML = `<tr><td colspan="10" style="text-align:center;padding:30px;color:#6b7280;">No hay reservaciones que coincidan con los filtros.</td></tr>`;
        return;
    }

    tbody.innerHTML = filtradas.map(r => `
        <tr>
            <td>#${escaparReservacion(r.reservacion_id)}</td>
            <td>${escaparReservacion(r.cliente)}</td>
            <td>${escaparReservacion(r.establecimiento)}</td>
            <td>${formatearFecha(r.fecha_inicio)}</td>
            <td>${formatearFecha(r.fecha_fin)}</td>
            <td>2</td>
            <td>$${formatearMonto(r.monto_base)}</td>
            <td>$${formatearMonto(r.monto_comision)}</td>
            <td>$${formatearMonto(r.monto_propietario)}</td>
            <td><span class="badge ${escaparReservacion(r.estado)}">${escaparReservacion(r.estado)}</span></td>
        </tr>
    `).join('');
}

function renderTarjetasReservaciones(reservaciones) {
    let total = reservaciones.length;
    let confirmadas = reservaciones.filter(r => r.estado === 'confirmada').length;
    let pendientes = reservaciones.filter(r => r.estado === 'pendiente').length;
    let completadas = reservaciones.filter(r => r.estado === 'completada').length;

    const cards = document.querySelectorAll('.cards .card-value');
    if (cards.length >= 4) {
        cards[0].textContent = total;
        cards[1].textContent = confirmadas;
        cards[2].textContent = pendientes;
        cards[3].textContent = completadas;
    }
} // <-- Esta llave cierra la función renderTarjetasReservaciones

document.addEventListener('DOMContentLoaded', () => {
    renderReservaciones();
    ['filtro-establecimiento', 'filtro-estado', 'filtro-fecha', 'busqueda-reservaciones']
        .forEach((id) => document.getElementById(id)?.addEventListener('input', renderFiltradasReservaciones));

    document.getElementById('exportar-reservaciones')?.addEventListener('click', exportarReservacionesCSV);
});

function exportarReservacionesCSV() {
    if (reservacionesDisponibles.length === 0) {
        mostrarToast('No hay reservaciones para exportar.', 'error');
        return;
    }

    const filas = [['ID', 'Cliente', 'Establecimiento', 'Inicio', 'Fin', 'Total', 'Comisión', 'Neto', 'Estado']];
    reservacionesDisponibles.forEach((r) => {
        filas.push([
            r.reservacion_id,
            r.cliente,
            r.establecimiento,
            formatearFecha(r.fecha_inicio),
            formatearFecha(r.fecha_fin),
            r.monto_base,
            r.monto_comision,
            r.monto_propietario,
            r.estado
        ]);
    });

    const contenido = filas.map((fila) => fila.map((valor) => `"${String(valor ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const enlace = document.createElement('a');
    enlace.href = URL.createObjectURL(new Blob(['\ufeff' + contenido], { type: 'text/csv;charset=utf-8' }));
    enlace.download = `reservaciones-miravia-${new Date().toISOString().slice(0, 10)}.csv`;
    enlace.click();
    URL.revokeObjectURL(enlace.href);
    mostrarToast('Reservaciones exportadas correctamente.');
}
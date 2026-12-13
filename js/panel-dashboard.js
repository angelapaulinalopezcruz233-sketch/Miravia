// ============================================
// LÓGICA DEL DASHBOARD (datos reales)
// ============================================

const CLAVE_CACHE_DASHBOARD = 'miravia-dashboard-cache';
let porMesActual = [];

function escaparHTML(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, (caracter) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[caracter]);
}

function leerCacheDashboard() {
    try {
        const datos = JSON.parse(sessionStorage.getItem(CLAVE_CACHE_DASHBOARD));
        return datos && datos.usuario && Array.isArray(datos.por_mes) ? datos : null;
    } catch {
        return null;
    }
}

function guardarCacheDashboard(datos) {
    try {
        sessionStorage.setItem(CLAVE_CACHE_DASHBOARD, JSON.stringify(datos));
    } catch (error) {
        console.warn('No se pudo guardar la caché del dashboard.', error);
    }
}

function obtenerIniciales(nombre) {
    return String(nombre || 'Propietario')
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((parte) => parte.charAt(0).toUpper())
        .join('') || 'P';
}

function actualizarUsuario(usuario) {
    if (!usuario) return;

    const nombre = String(usuario.nombre || 'Propietario');
    const correo = String(usuario.correo || '—');
    document.getElementById('nombre-panel').textContent = nombre;
    document.getElementById('nombre-perfil').textContent = nombre;
    document.getElementById('correo-perfil').textContent = correo;
    document.getElementById('avatar-btn').textContent = obtenerIniciales(nombre);
}

function calcularTotalesResumen(resumen) {
    return (Array.isArray(resumen) ? resumen : []).reduce((totales, fila) => {
        totales.facturado += Number.parseFloat(fila.total_facturado) || 0;
        totales.comision += Number.parseFloat(fila.total_comision) || 0;
        totales.neto += Number.parseFloat(fila.total_neto) || 0;
        return totales;
    }, { facturado: 0, comision: 0, neto: 0 });
}

function renderTarjetas(datos) {
    const totales = calcularTotalesResumen(datos.resumen);
    const saldoPendiente = Number.parseFloat(datos.estado_cuenta?.saldo_pendiente) || 0;

    document.getElementById('kpi-establecimientos').textContent =
        String(Number(datos.total_establecimientos) || 0);
    document.getElementById('kpi-reservaciones').textContent =
        String(Number(datos.reservas_mes) || 0);
    document.getElementById('kpi-comision').textContent =
        `$${formatearMonto(totales.comision)}`;
    document.getElementById('kpi-neto').textContent =
        `$${formatearMonto(saldoPendiente)}`;
}

function renderChart(periodo = 'seis') {
    const chart = document.getElementById('chart');
    if (!chart) return;

    const porMes = Array.isArray(porMesActual) ? [...porMesActual] : [];
    porMes.sort((a, b) => String(a.periodo).localeCompare(String(b.periodo)));

    const datosVisibles = periodo === 'anio'
        ? porMes.filter((fila) => String(fila.periodo).startsWith(String(new Date().getFullYear())))
        : porMes.slice(-6);

    if (datosVisibles.length === 0) {
        chart.innerHTML = `
            <div style="text-align: center; padding: 40px; width: 100%;">
                <i class="fa-solid fa-chart-line" style="font-size: 2.5rem; color: #cbd5e1; margin-bottom: 15px;"></i>
                <h4 style="color: var(--texto); font-size: 1.1rem; margin-bottom: 5px;">Aún no hay comisiones registradas</h4>
                <p style="color: var(--gris-texto); font-size: 0.9rem; margin-bottom: 15px;">
                    Cuando tus establecimientos generen reservas, verás aquí el resumen mensual.
                </p>
            </div>
        `;
        return;
    }

    const valores = datosVisibles.map((fila) => Number.parseFloat(fila.total_comision) || 0);
    const maximo = Math.max(...valores);

    chart.innerHTML = datosVisibles.map((fila, indice) => {
        const valor = valores[indice];
        const altura = maximo > 0 ? Math.max((valor / maximo) * 70, 15) : 15;
        return `
            <div class="barra" style="height: ${altura}%" data-valor="$${formatearMonto(valor)}">
                <span>${escaparHTML(fila.mes)}</span>
            </div>
        `;
    }).join('');
}

function claseEstadoSeguro(estado) {
    return String(estado || 'pendiente').replace(/[^a-z0-9_-]/gi, '');
}

function renderUltimasReservaciones(comisiones) {
    const tbody = document.getElementById('tabla-reservas');
    if (!tbody) return;

    if (!Array.isArray(comisiones) || comisiones.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:30px;color:#6b7280;">No hay reservaciones recientes.</td></tr>';
        return;
    }

    tbody.innerHTML = comisiones.map((reserva) => {
        const estado = claseEstadoSeguro(reserva.estado);
        return `
            <tr>
                <td>#${Number(reserva.reservacion_id) || 0}</td>
                <td>${escaparHTML(reserva.cliente)}</td>
                <td>${escaparHTML(reserva.establecimiento)}</td>
                <td>${escaparHTML(formatearFecha(reserva.creado_en))}</td>
                <td>$${formatearMonto(reserva.monto_base)}</td>
                <td>$${formatearMonto(reserva.monto_comision)}</td>
                <td><span class="badge ${estado}">${escaparHTML(reserva.estado)}</span></td>
            </tr>
        `;
    }).join('');
}

function renderDashboardDatos(datos) {
    actualizarUsuario(datos.usuario);
    renderTarjetas(datos);
    porMesActual = Array.isArray(datos.por_mes) ? datos.por_mes : [];
    renderChart(document.getElementById('periodo-chart')?.value || 'seis');
    renderUltimasReservaciones(datos.comisiones);
}

function mostrarErrorDashboard(error) {
    const chart = document.getElementById('chart');
    const tbody = document.getElementById('tabla-reservas');
    if (chart) {
        chart.innerHTML = '<p style="padding:30px;text-align:center;color:#b91c1c;">No se pudo cargar la gráfica.</p>';
    }
    if (tbody) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:30px;color:#b91c1c;">No se pudo cargar la información.</td></tr>';
    }
    mostrarToast(error.message || 'No se pudo cargar el dashboard.', 'error');
}

async function renderDashboard() {
    const datosEnCache = leerCacheDashboard();
    if (datosEnCache) {
        renderDashboardDatos(datosEnCache);
    }

    try {
        const datos = await obtenerDashboard();
        guardarCacheDashboard(datos);
        renderDashboardDatos(datos);
    } catch (error) {
        console.error('Error cargando el dashboard:', error);
        if (!datosEnCache) {
            mostrarErrorDashboard(error);
        } else {
            mostrarToast('No se pudo actualizar el dashboard. Se muestran datos guardados.', 'error');
        }
    }
}

function initMenuPerfil() {
    const avatarBtn = document.getElementById('avatar-btn');
    const dropdown = document.getElementById('perfil-dropdown');
    if (!avatarBtn || !dropdown) return;

    avatarBtn.addEventListener('click', (evento) => {
        evento.stopPropagation();
        dropdown.classList.toggle('show');
    });

    document.addEventListener('click', (evento) => {
        if (!dropdown.contains(evento.target) && evento.target !== avatarBtn) {
            dropdown.classList.remove('show');
        }
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    initMenuPerfil();
    document.getElementById('periodo-chart')?.addEventListener('change', (evento) => {
        renderChart(evento.target.value);
    });

    const sesionValida = await verificarSesionPanel();
    if (!sesionValida) return;

    await renderDashboard();
});

window.addEventListener('pageshow', (evento) => {
    if (evento.persisted) {
        void renderDashboard();
    }
});

document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
        void renderDashboard();
    }
});

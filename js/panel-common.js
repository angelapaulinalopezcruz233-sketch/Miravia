// ==========================================
// UTILIDADES COMPARTIDAS DEL PANEL
// ==========================================

function mostrarToast(mensaje, tipo = 'exito') {
    let contenedor = document.getElementById('panel-toast');
    if (!contenedor) {
        contenedor = document.createElement('div');
        contenedor.id = 'panel-toast';
        contenedor.className = 'panel-toast';
        contenedor.setAttribute('aria-live', 'polite');
        contenedor.setAttribute('aria-atomic', 'true');
        document.body.appendChild(contenedor);
    }

    contenedor.textContent = mensaje;
    contenedor.className = `panel-toast visible ${tipo === 'error' ? 'panel-toast-error' : 'panel-toast-exito'}`;

    window.clearTimeout(mostrarToast.tiempo);
    mostrarToast.tiempo = window.setTimeout(() => {
        contenedor.className = 'panel-toast';
    }, 3500);
}

function initNavegacionMovil() {
    const sidebar = document.querySelector('.sidebar');
    if (!sidebar) return;

    let boton = document.querySelector('.menu-toggle');
    if (!boton) {
        boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'menu-toggle';
        boton.setAttribute('aria-label', 'Abrir menú de navegación');
        boton.setAttribute('aria-expanded', 'false');
        boton.innerHTML = '<i class="fa-solid fa-bars" aria-hidden="true"></i>';
        document.body.appendChild(boton);
    }

    const cerrarMenu = () => {
        document.body.classList.remove('panel-menu-open');
        boton.setAttribute('aria-expanded', 'false');
        boton.setAttribute('aria-label', 'Abrir menú de navegación');
    };

    boton.addEventListener('click', () => {
        const abierto = document.body.classList.toggle('panel-menu-open');
        boton.setAttribute('aria-expanded', abierto ? 'true' : 'false');
        boton.setAttribute('aria-label', abierto ? 'Cerrar menú de navegación' : 'Abrir menú de navegación');
    });

    sidebar.querySelectorAll('a').forEach((enlace) => {
        enlace.addEventListener('click', cerrarMenu);
    });

    document.addEventListener('keydown', (evento) => {
        if (evento.key === 'Escape') cerrarMenu();
    });
}

function initAccesibilidadAvatar() {
    const avatar = document.getElementById('avatar-btn');
    const dropdown = document.getElementById('perfil-dropdown');
    if (!avatar || !dropdown) return;

    avatar.setAttribute('role', 'button');
    avatar.setAttribute('tabindex', '0');
    avatar.setAttribute('aria-haspopup', 'menu');
    avatar.setAttribute('aria-expanded', 'false');

    const alternar = () => {
        const abierto = dropdown.classList.toggle('show');
        avatar.setAttribute('aria-expanded', abierto ? 'true' : 'false');
    };

    avatar.addEventListener('click', (evento) => {
        evento.stopPropagation();
        alternar();
    });
    avatar.addEventListener('keydown', (evento) => {
        if (evento.key === 'Enter' || evento.key === ' ') {
            evento.preventDefault();
            alternar();
        }
    });
    document.addEventListener('click', (evento) => {
        if (!dropdown.contains(evento.target) && evento.target !== avatar) {
            dropdown.classList.remove('show');
            avatar.setAttribute('aria-expanded', 'false');
        }
    });
    document.addEventListener('keydown', (evento) => {
        if (evento.key === 'Escape') {
            dropdown.classList.remove('show');
            avatar.setAttribute('aria-expanded', 'false');
            avatar.focus();
        }
    });
}

document.addEventListener('DOMContentLoaded', () => {
    initNavegacionMovil();
    initAccesibilidadAvatar();
});

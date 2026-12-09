// ============================================
// LÓGICA DE PERFIL
// ============================================

// Por ahora no hay lógica dinámica: los formularios
// son mock y se manejan con onsubmit.
// Este archivo queda listo para cuando integremos PHP.

document.addEventListener('DOMContentLoaded', () => {
    const formularios = document.querySelectorAll('.formulario');
    const formularioDatos = formularios[0];
    const formularioClave = formularios[1];

    formularioDatos?.addEventListener('submit', (evento) => {
        evento.preventDefault();
        if (!formularioDatos.reportValidity()) return;
        mostrarToast('Datos personales actualizados correctamente.');
    });

    formularioClave?.addEventListener('submit', (evento) => {
        evento.preventDefault();
        if (!formularioClave.reportValidity()) return;

        const nuevas = formularioClave.querySelectorAll('input[type="password"]');
        if (nuevas.length < 3) return;
        if (nuevas[1].value !== nuevas[2].value) {
            nuevas[2].setCustomValidity('Las contraseñas no coinciden.');
            nuevas[2].reportValidity();
            nuevas[2].setCustomValidity('');
            return;
        }
        if (nuevas[1].value.length < 8) {
            nuevas[1].setCustomValidity('La nueva contraseña debe tener al menos 8 caracteres.');
            nuevas[1].reportValidity();
            nuevas[1].setCustomValidity('');
            return;
        }

        formularioClave.reset();
        mostrarToast('Contraseña actualizada correctamente.');
    });
});
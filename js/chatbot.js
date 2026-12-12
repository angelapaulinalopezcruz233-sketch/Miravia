// ==========================================
// MIRAVIA · CHATBOT DE AYUDA AL USUARIO
// Widget autónomo: solo incluir este script.
// ==========================================

(function () {

  const RAIZ = location.pathname.includes('/vista/') ? '../../' : '';

  /* ------------------------------------------
     ESTILOS DEL WIDGET
  ------------------------------------------ */
  const estilos = document.createElement('style');
  estilos.textContent = `
    .chat-flotante{position:fixed;left:22px;bottom:22px;z-index:9990;width:60px;height:60px;border:none;border-radius:50%;
      background:#14B8A6;color:#fff;font-size:26px;cursor:pointer;
      box-shadow:0 10px 28px rgba(20,184,166,.4);transition:transform .2s ease}
    .chat-flotante:hover{transform:scale(1.08)}
    .chat-flotante::after{content:'MIRI';position:absolute;right:-12px;bottom:-2px;background:#113a40;color:#fff;font-size:9px;font-weight:800;
      line-height:1;padding:4px 6px;border-radius:99px;border:2px solid #fff}
    .chat-panel{position:fixed;left:22px;bottom:94px;z-index:9991;width:min(340px,calc(100vw - 44px));height:440px;
      max-height:calc(100vh - 130px);background:rgba(255,255,255,.75);backdrop-filter:blur(20px);border-radius:20px;box-shadow:0 24px 64px rgba(0,0,0,.3);
      display:flex;flex-direction:column;overflow:hidden;opacity:0;pointer-events:none;transform:translateY(16px);transition:.25s ease}
    .chat-panel.abierto{opacity:1;pointer-events:auto;transform:translateY(0)}
    .chat-cabecera{background:#14B8A6;color:#fff;padding:14px 16px;display:flex;align-items:center;gap:10px}
    .chat-cabecera .chat-avatar{width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.22);display:flex;align-items:center;justify-content:center;font-size:20px}
    .chat-cabecera strong{display:block;font-size:15px}
    .chat-cabecera small{opacity:.85;font-size:12px}
    .chat-cabecera .chat-cerrar{margin-left:auto;background:rgba(255,255,255,.2);border:none;color:#fff;width:28px;height:28px;border-radius:50%;cursor:pointer;font-weight:800}
    .chat-mensajes{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;background:#f4faf8}
    .chat-msg{max-width:82%;padding:10px 13px;border-radius:14px;font-size:13.5px;line-height:1.5}
    .chat-msg.bot{background:#fff;color:#1d3f3a;border-bottom-left-radius:4px;box-shadow:0 2px 8px rgba(0,0,0,.06);white-space:pre-line}
    .chat-msg.usuario{background:#14B8A6;color:#fff;align-self:flex-end;border-bottom-right-radius:4px}
    .chat-sugerencias{display:flex;flex-wrap:wrap;gap:6px;padding:0 14px 10px;background:#f4faf8}
    .chat-sugerencias button{border:1.5px solid #99F6E4;background:#fff;color:#0F766E;font-weight:700;font-size:12px;
      padding:6px 11px;border-radius:99px;cursor:pointer}
    .chat-sugerencias button:hover{background:#e2f6ef}
    .chat-entrada{display:flex;gap:8px;padding:10px;border-top:1.5px solid #e4f1ec;background:#fff}
    .chat-entrada input{flex:1;padding:10px 13px;border:1.5px solid #cfe5df;border-radius:99px;font-family:inherit;font-size:13.5px;outline:none}
    .chat-entrada input:focus{border-color:#14B8A6}
    .chat-entrada button{width:42px;height:42px;border:none;border-radius:50%;background:#14B8A6;color:#fff;font-size:17px;cursor:pointer}
  `;
  document.head.appendChild(estilos);

  /* ------------------------------------------
     ESTRUCTURA HTML
  ------------------------------------------ */
  const botonFlotante = document.createElement('button');
  botonFlotante.className = 'chat-flotante';
  botonFlotante.type = 'button';
  botonFlotante.setAttribute('aria-label', 'Abrir chat de ayuda');
  botonFlotante.textContent = '🤖';

  const panel = document.createElement('div');
  panel.className = 'chat-panel';
  panel.innerHTML = `
    <div class="chat-cabecera">
      <div class="chat-avatar">🤖</div>
      <div><strong>MIRI · Asistente MIRAVIA</strong><small>En línea · conoce todo el sistema</small></div>
      <button class="chat-cerrar" type="button" aria-label="Cerrar chat">✕</button>
    </div>
    <div class="chat-mensajes"></div>
    <div class="chat-sugerencias"></div>
    <form class="chat-entrada">
      <input type="text" placeholder="Escribe tu pregunta..." aria-label="Mensaje para el asistente">
      <button type="submit" aria-label="Enviar">➤</button>
    </form>
  `;

  const mensajes = panel.querySelector('.chat-mensajes');
  const sugerencias = panel.querySelector('.chat-sugerencias');
  const campo = panel.querySelector('input');

  const agregarMensaje = (texto, esUsuario) => {
    const burbuja = document.createElement('div');
    burbuja.className = `chat-msg ${esUsuario ? 'usuario' : 'bot'}`;
    burbuja.textContent = texto;
    mensajes.appendChild(burbuja);
    mensajes.scrollTop = mensajes.scrollHeight;
  };

  /* ------------------------------------------
     BASE DE CONOCIMIENTO DEL ASISTENTE
  ------------------------------------------ */
  const responder = async (pregunta) => {
    try {
      const respuesta = await fetch(RAIZ + 'api/chatbot.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pregunta })
      });
      const datos = await respuesta.json();
      if (!respuesta.ok || !datos.ok) throw new Error(datos.error || 'MIRI no pudo responder.');
      return {
        texto: datos.respuesta,
        redirigir: datos.redirigir,
        botonRedireccion: datos.boton_redireccion,
        preguntarRedireccion: Boolean(datos.preguntar_redireccion)
      };
    } catch (error) {
      console.error(error);
      return {
        texto: 'Ahora mismo no puedo consultar la información del sistema. Revisa tu conexión e inténtalo de nuevo.',
        redirigir: null,
        botonRedireccion: null,
        preguntarRedireccion: false
      };
    }
  };

  const SUGERENCIAS = [
    { texto: '🏨 Hoteles', accion: () => { location.href = RAIZ + (location.pathname.includes('/vista/') ? '' : 'vista/') + 'pagina/hoteles.html'; } },
    { texto: '🍴 Comida', accion: () => { location.href = RAIZ + (location.pathname.includes('/vista/') ? '' : 'vista/') + 'pagina/comida.html'; } },
    { texto: '🗺️ Destinos', accion: () => { location.href = RAIZ + 'inicio.html?destinos=1'; } },
    { texto: '🧳 Mis viajes', accion: () => { document.querySelector('.perfil')?.click() || document.querySelector('.btn-usuario')?.click(); } },
    { texto: '❓ ¿Qué puedes hacer?', accion: null }
  ];

  const responderYAgregar = async (pregunta) => {
    agregarMensaje(pregunta, true);
    const cargando = document.createElement('div');
    cargando.className = 'chat-msg bot';
    cargando.textContent = 'MIRI está revisando MIRAVIA…';
    mensajes.appendChild(cargando);
    mensajes.scrollTop = mensajes.scrollHeight;

    const resultado = await responder(pregunta);
    const respuesta = resultado.texto;
    cargando.remove();
    agregarMensaje(respuesta, false);

    if (resultado.preguntarRedireccion) {
      const acciones = document.createElement('div');
      acciones.className = 'chat-sugerencias';
      acciones.style.padding = '0';
      ['Sí', 'No'].forEach((respuestaBoton) => {
        const boton = document.createElement('button');
        boton.type = 'button';
        boton.textContent = 'Sí, llévame ➜';
        boton.style.cssText = 'align-self:flex-start;border:none;background:#0e7c6b;color:#fff;font-weight:700;font-size:12.5px;padding:7px 13px;border-radius:99px;cursor:pointer';
        boton.addEventListener('click', () => {
          acciones.remove();
          responderYAgregar(respuestaBoton);
        });
        acciones.appendChild(boton);
      });
      mensajes.appendChild(acciones);
      mensajes.scrollTop = mensajes.scrollHeight;
    } else if (resultado.redirigir) {
      const acciones = document.createElement('div');
      acciones.className = 'chat-sugerencias';
      acciones.style.padding = '0';
      const boton = document.createElement('button');
      boton.type = 'button';
      boton.textContent = resultado.botonRedireccion || 'Visitar destino';
      boton.addEventListener('click', () => {
        window.location.href = RAIZ + resultado.redirigir;
      });
      acciones.appendChild(boton);
      mensajes.appendChild(acciones);
      mensajes.scrollTop = mensajes.scrollHeight;
    }
  };

  const pintarSugerencias = () => {
    sugerencias.innerHTML = '';
    SUGERENCIAS.forEach((item) => {
      const boton = document.createElement('button');
      boton.type = 'button';
      boton.textContent = item.texto;
      boton.addEventListener('click', () => {
        if (item.accion) { item.accion(); panel.classList.remove('abierto'); return; }
        responderYAgregar(item.texto.replace(/^[^\w]+\s*/, ''));
      });
      sugerencias.appendChild(boton);
    });
  };

  panel.querySelector('form').addEventListener('submit', (evento) => {
    evento.preventDefault();
    const texto = campo.value.trim();
    if (!texto) return;
    campo.value = '';
    responderYAgregar(texto);
  });

  panel.querySelector('.chat-cerrar').addEventListener('click', () => panel.classList.remove('abierto'));
  botonFlotante.addEventListener('click', () => {
    panel.classList.toggle('abierto');
    if (panel.classList.contains('abierto')) { pintarSugerencias(); campo.focus(); }
  });

  const bienvenida = () => {
    agregarMensaje('¡Hola! 👋 Soy MIRI, tu asistente de MIRAVIA.\nConozco los destinos, municipios, hoteles, restaurantes, atracciones y funciones del sistema. ¿Qué te gustaría revisar? 😊', false);
  };

  document.body.appendChild(botonFlotante);
  document.body.appendChild(panel);
  bienvenida();

})();

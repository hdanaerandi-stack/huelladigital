
/* =========================================================
   HUELLA DIGITAL - PANEL DEL PROPIETARIO
   Conexión con sesión, mascotas y apariencia
   ========================================================= */

(() => {
    "use strict";

    const API = {
        sesion: "/api/sesion",
        mascotas: "/api/mascotas",
        cerrarSesion: "/api/logout"
    };

    let usuarioActual = null;
    let mascotasActuales = [];

    const elemento = (id) => document.getElementById(id);

    /* =====================================================
       UTILIDADES
       ===================================================== */

    function escaparHTML(valor) {
        return String(valor ?? "").replace(/[&<>"']/g, caracter => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[caracter]);
    }

    async function consultarAPI(url, opciones = {}) {
        const respuesta = await fetch(url, {
            credentials: "same-origin",
            ...opciones,
            headers: {
                "Content-Type": "application/json",
                ...(opciones.headers || {})
            }
        });

        let datos = {};

        try {
            datos = await respuesta.json();
        } catch {
            datos = {};
        }

        if (!respuesta.ok) {
            const error = new Error(
                datos.mensaje ||
                datos.error ||
                `Error HTTP ${respuesta.status}`
            );

            error.status = respuesta.status;
            throw error;
        }

        return datos;
    }

    function mostrarMensaje(contenedor, mensaje) {
        if (!contenedor) return;

        contenedor.textContent = mensaje;
        contenedor.classList.remove("hidden");
    }

    /* =====================================================
       SESIÓN DEL USUARIO
       ===================================================== */

    async function cargarSesion() {
        const datos = await consultarAPI(API.sesion);

        if (!datos.ok || !datos.sesion || !datos.usuario) {
            window.location.replace("/login");
            return false;
        }

        usuarioActual = datos.usuario;

        const nombre = usuarioActual.nombre || "Propietario";
        const correo = usuarioActual.correo || "";

        if (elemento("nombreUsuario")) {
            elemento("nombreUsuario").textContent = nombre;
        }

        if (elemento("correoUsuario")) {
            elemento("correoUsuario").textContent = correo;
        }

        if (elemento("saludoUsuario")) {
            elemento("saludoUsuario").textContent =
                `¡Hola, ${nombre}!`;
        }

        return true;
    }

    /* =====================================================
       MASCOTAS
       ===================================================== */

    function obtenerEdad(mascota) {
        const edad = mascota.edad ?? mascota.age;

        if (edad === null || edad === undefined || edad === "") {
            return "Edad no registrada";
        }

        return `${edad} años`;
    }

    function obtenerFoto(mascota) {
        const foto = mascota.foto || mascota.photo || "";

        if (!foto) return "";

        try {
            const url = new URL(foto, window.location.origin);

            if (url.origin !== window.location.origin) {
                return "";
            }

            return url.pathname + url.search;
        } catch {
            return "";
        }
    }

    function crearTarjetaMascota(mascota) {
        const nombre = escaparHTML(mascota.nombre || mascota.name || "Sin nombre");
        const especie = escaparHTML(mascota.especie || mascota.species || "No registrada");
        const raza = escaparHTML(mascota.raza || mascota.breed || "No registrada");
        const edad = escaparHTML(obtenerEdad(mascota));
        const identificador = escaparHTML(mascota.huella_id || mascota.huellaId || "No asignado");
        const foto = obtenerFoto(mascota);

        const imagen = foto
            ? `<img src="${escaparHTML(foto)}" alt="Fotografía de ${nombre}" loading="lazy">`
            : `<span aria-hidden="true">🐾</span>`;

        return `
            <article class="pet-card">
                <div class="pet-photo">
                    ${imagen}
                </div>

                <div class="pet-info">
                    <h3>${nombre}</h3>

                    <p><strong>Especie:</strong> ${especie}</p>
                    <p><strong>Raza:</strong> ${raza}</p>
                    <p><strong>Edad:</strong> ${edad}</p>
                    <p><strong>ID Huella:</strong> ${identificador}</p>

                    <span class="pet-chip">
                        Registrada en Huella
                    </span>
                </div>
            </article>
        `;
    }

    function mostrarMascotas() {
        const resumen = elemento("mascotasResumen");
        const lista = elemento("listaMascotas");

        const tarjetas = mascotasActuales.length
            ? mascotasActuales.map(crearTarjetaMascota).join("")
            : `
                <div class="card loading-card">
                    <p>Aún no tienes mascotas registradas.</p>
                    <p class="muted">
                        Cuando registres una mascota, aparecerá aquí.
                    </p>
                </div>
            `;

        if (resumen) {
            resumen.innerHTML = mascotasActuales.length
                ? mascotasActuales.slice(0, 3)
                    .map(crearTarjetaMascota).join("")
                : tarjetas;
        }

        if (lista) {
            lista.innerHTML = tarjetas;
        }

        if (elemento("totalMascotas")) {
            elemento("totalMascotas").textContent =
                mascotasActuales.length;
        }

        const conTemperatura = mascotasActuales.filter(mascota =>
            mascota.temperatura !== null &&
            mascota.temperatura !== undefined &&
            mascota.temperatura !== ""
        ).length;

        if (elemento("mascotasTemperatura")) {
            elemento("mascotasTemperatura").textContent =
                conTemperatura;
        }

        const identificadas = mascotasActuales.filter(mascota =>
            mascota.huella_id || mascota.huellaId
        ).length;

        if (elemento("totalIdentificadores")) {
            elemento("totalIdentificadores").textContent =
                identificadas;
        }

        const mensaje = elemento("mensajeMascotas");

        if (mensaje) {
            mensaje.classList.add("hidden");
            mensaje.textContent = "";
        }
    }

    async function cargarMascotas() {
        try {
            const datos = await consultarAPI(API.mascotas);

            mascotasActuales = Array.isArray(datos.mascotas)
                ? datos.mascotas
                : [];

            mostrarMascotas();

        } catch (error) {
            console.error("Error al cargar mascotas:", error);

            const mensaje =
                error.status === 401
                    ? "Tu sesión ha expirado. Inicia sesión nuevamente."
                    : "No fue posible cargar las mascotas. Inténtalo nuevamente.";

            mostrarMensaje(elemento("mensajeMascotas"), mensaje);

            if (error.status === 401) {
                window.location.replace("/login");
            }
        }
    }

    /* =====================================================
       NAVEGACIÓN
       ===================================================== */

    function cambiarSeccion(nombre) {
        document.querySelectorAll(".owner-view").forEach(seccion => {
            seccion.classList.add("hidden");
        });

        const destino = elemento(`section-${nombre}`);

        if (destino) {
            destino.classList.remove("hidden");
        }

        document.querySelectorAll(".nav button[data-section]")
            .forEach(boton => {
                boton.classList.toggle(
                    "active",
                    boton.dataset.section === nombre
                );
            });

        elemento("sidebar")?.classList.remove("open");

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });
    }

    function configurarNavegacion() {
        document.querySelectorAll(".nav button[data-section]")
            .forEach(boton => {
                boton.addEventListener("click", () => {
                    cambiarSeccion(boton.dataset.section);
                });
            });

        elemento("btnMenu")?.addEventListener("click", () => {
            elemento("sidebar")?.classList.toggle("open");
        });
    }

    /* =====================================================
       CERRAR SESIÓN
       ===================================================== */

    async function cerrarSesion() {
        const boton = elemento("btnCerrarSesion");

        if (boton) {
            boton.disabled = true;
            boton.textContent = "Cerrando sesión...";
        }

        try {
            await consultarAPI(API.cerrarSesion, {
                method: "POST"
            });

            window.location.replace("/login");

        } catch (error) {
            console.error("Error al cerrar sesión:", error);

            if (boton) {
                boton.disabled = false;
                boton.textContent = "↪ Cerrar sesión";
            }

            alert("No fue posible cerrar la sesión. Inténtalo nuevamente.");
        }
    }

    /* =====================================================
       APARIENCIA
       ===================================================== */

    function configurarApariencia() {
        const apariencia = window.HuellaAppearance;

        if (!apariencia) {
            console.warn("HuellaAppearance todavía no está disponible.");
            return;
        }

        const selector = elemento("selectorTema");
        const animaciones = elemento("activarAnimaciones");

        function sincronizar() {
            const configuracion = apariencia.get();

            if (selector && configuracion?.theme) {
                selector.value = configuracion.theme;
            }

            if (animaciones && configuracion) {
                animaciones.checked =
                    configuracion.motion !== "reduced";
            }
        }

        selector?.addEventListener("change", () => {
            apariencia.setTheme(selector.value);
        });

        animaciones?.addEventListener("change", () => {
           apariencia.setMotion(
    animaciones.checked
);
        });

        sincronizar();
    }

    /* =====================================================
       INICIALIZACIÓN
       ===================================================== */

    async function iniciarPanel() {
        configurarNavegacion();

        elemento("btnCerrarSesion")?.addEventListener(
            "click",
            cerrarSesion
        );

        const sesionValida = await cargarSesion();

        if (!sesionValida) return;

        configurarApariencia();

        await cargarMascotas();

        console.info("Panel de propietario inicializado correctamente.");
    }

    document.addEventListener("DOMContentLoaded", iniciarPanel);

})();

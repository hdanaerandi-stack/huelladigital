
document.addEventListener("DOMContentLoaded", () => {
    const API = "/api/redes-sociales";

    const formCuenta = document.getElementById("formCuentaSocial");
    const formPublicacion = document.getElementById("formPublicacion");

    const listaCuentas = document.getElementById("listaCuentas");
    const listaPublicaciones = document.getElementById("listaPublicaciones");
    const listaConexionesMeta = document.getElementById("listaConexionesMeta");
    const mensajeConexionMeta = document.getElementById("mensajeConexionMeta");


    const mensajeCuenta = document.getElementById("mensajeCuenta");
    const mensajePublicacion = document.getElementById("mensajePublicacion");

    const btnGuardarCuenta = document.getElementById("btnGuardarCuenta");
    const btnGuardarPublicacion = document.getElementById("btnGuardarPublicacion");

    let cuentasActuales = [];

    const inputArchivosPublicacion =
        document.getElementById("archivosPublicacion");

    const vistaPreviaArchivos =
        document.getElementById("vistaPreviaArchivos");

    let archivosSeleccionados = [];
    let urlsPrevisualizacion = [];

    function limpiarUrlsPrevisualizacion() {
        urlsPrevisualizacion.forEach((url) => {
            URL.revokeObjectURL(url);
        });

        urlsPrevisualizacion = [];
    }

    function renderizarVistaPreviaArchivos() {
        limpiarUrlsPrevisualizacion();
        vistaPreviaArchivos.replaceChildren();

        archivosSeleccionados.forEach((archivo, indice) => {
            const tarjeta = document.createElement("div");
            tarjeta.className = "redes-archivo-previo";

            const url = URL.createObjectURL(archivo);
            urlsPrevisualizacion.push(url);

            let medio;

            if (archivo.type.startsWith("image/")) {
                medio = document.createElement("img");
                medio.src = url;
                medio.alt = archivo.name;
            } else {
                medio = document.createElement("video");
                medio.src = url;
                medio.controls = true;
                medio.preload = "metadata";
            }

            medio.className = "redes-archivo-medio";

            const nombre = document.createElement("span");
            nombre.className = "redes-archivo-nombre";
            nombre.textContent = archivo.name;

            const quitar = document.createElement("button");
            quitar.type = "button";
            quitar.className = "redes-archivo-quitar";
            quitar.textContent = "Quitar";
            quitar.addEventListener("click", () => {
                archivosSeleccionados.splice(indice, 1);
                sincronizarInputArchivos();
                renderizarVistaPreviaArchivos();
            });

            tarjeta.append(medio, nombre, quitar);
            vistaPreviaArchivos.appendChild(tarjeta);
        });
    }

    function sincronizarInputArchivos() {
        const transferencia = new DataTransfer();

        archivosSeleccionados.forEach((archivo) => {
            transferencia.items.add(archivo);
        });

        inputArchivosPublicacion.files = transferencia.files;
    }

    inputArchivosPublicacion.addEventListener("change", () => {
        const nuevos = Array.from(inputArchivosPublicacion.files);

        archivosSeleccionados = nuevos;

        if (archivosSeleccionados.length > 10) {
            archivosSeleccionados = archivosSeleccionados.slice(0, 10);

            mostrarMensaje(
                mensajePublicacion,
                "Puedes seleccionar como máximo 10 archivos.",
                "error"
            );
        }

        renderizarVistaPreviaArchivos();
        sincronizarInputArchivos();
    });

    async function solicitar(url, opciones = {}) {
        const esFormData = opciones.body instanceof FormData;

        const respuesta = await fetch(url, {
            credentials: "same-origin",
            ...opciones,
            headers: {
                ...(opciones.body && !esFormData ? {
                    "Content-Type": "application/json"
                } : {}),
                ...(opciones.headers || {})
            }
        });

        const datos = await respuesta.json().catch(() => ({}));

        if (!respuesta.ok || !datos.ok) {
            throw new Error(
                datos.mensaje || "No fue posible completar la operación."
            );
        }

        return datos;
    }

    function mostrarMensaje(elemento, texto, tipo = "info") {
        elemento.textContent = texto;

        elemento.style.color =
            tipo === "error" ? "#b42318" :
            tipo === "success" ? "#24834b" : "#666";
    }

    function crearElemento(etiqueta, texto, clase = "") {
        const elemento = document.createElement(etiqueta);
        elemento.textContent = texto ?? "";

        if (clase) {
            elemento.className = clase;
        }

        return elemento;
    }

    function formatoNumero(numero) {
        return Number(numero || 0).toLocaleString("es-MX");
    }

    function formatoFecha(fecha) {
        if (!fecha) return "No programada";

        const valor = new Date(fecha);

        if (Number.isNaN(valor.getTime())) {
            return "Fecha no disponible";
        }

        return valor.toLocaleString("es-MX", {
            dateStyle: "short",
            timeStyle: "short"
        });
    }

    function crearBoton(texto, accion, clase = "") {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.textContent = texto;

        if (clase) {
            boton.className = clase;
        }

        boton.addEventListener("click", accion);

        return boton;
    }

    function renderizarCuentas(cuentas) {
        listaCuentas.replaceChildren();

        if (!cuentas.length) {
            listaCuentas.appendChild(
                crearElemento("p", "Todavía no tienes cuentas registradas.")
            );
            return;
        }

        cuentas.forEach((cuenta) => {
            const tarjeta = crearElemento(
                "article",
                "",
                "redes-cuenta-card"
            );

            tarjeta.appendChild(
                crearElemento("h3", cuenta.plataforma)
            );

            tarjeta.appendChild(
                crearElemento("p", `Cuenta: ${cuenta.nombre_cuenta}`)
            );

            tarjeta.appendChild(
                crearElemento(
                    "p",
                    `Usuario o enlace: ${cuenta.identificador || "No especificado"}`
                )
            );

            const seguidores = crearElemento(
                "p",
                `Seguidores: ${formatoNumero(cuenta.seguidores)}`
            );

            const numero = crearElemento(
                "strong",
                formatoNumero(cuenta.seguidores)
            );

            seguidores.replaceChildren(
                document.createTextNode("Seguidores: "),
                numero
            );

            tarjeta.appendChild(seguidores);

            tarjeta.appendChild(
                crearElemento(
                    "p",
                    `Estado: ${cuenta.estado_conexion || "Registro manual"}`
                )
            );

            const acciones = crearElemento(
                "div",
                "",
                "redes-cuenta-acciones"
            );

            acciones.appendChild(
                crearBoton("Actualizar seguidores", () => {
                    actualizarSeguidores(cuenta);
                })
            );

            acciones.appendChild(
                crearBoton("Editar nombre", () => {
                    editarNombreCuenta(cuenta);
                })
            );

            acciones.appendChild(
                crearBoton("Eliminar", () => {
                    eliminarCuenta(cuenta);
                })
            );

            tarjeta.appendChild(acciones);
            listaCuentas.appendChild(tarjeta);
        });
    }

    function renderizarPublicaciones(publicaciones) {
        listaPublicaciones.replaceChildren();

        if (!publicaciones.length) {
            const fila = document.createElement("tr");
            const celda = crearElemento(
                "td",
                "Todavía no tienes publicaciones registradas."
            );

            celda.colSpan = 5;
            fila.appendChild(celda);
            listaPublicaciones.appendChild(fila);
            return;
        }

        publicaciones.forEach((publicacion) => {
            const fila = document.createElement("tr");

            fila.appendChild(
                crearElemento("td", publicacion.plataforma)
            );

            const celdaContenido = crearElemento(
                "td",
                publicacion.contenido
            );

            (publicacion.archivos || []).forEach((archivo) => {
                const enlace = document.createElement("a");
                enlace.href = archivo.url;
                enlace.target = "_blank";
                enlace.rel = "noopener noreferrer";
                enlace.className = "redes-archivo-historial";
                enlace.textContent = archivo.nombre_original;

                if (archivo.tipo === "imagen") {
                    const imagen = document.createElement("img");
                    imagen.src = archivo.url;
                    imagen.alt = archivo.nombre_original;
                    imagen.className = "redes-imagen-historial";
                    celdaContenido.appendChild(imagen);
                } else {
                    const video = document.createElement("video");
                    video.src = archivo.url;
                    video.controls = true;
                    video.preload = "metadata";
                    video.className = "redes-video-historial";
                    celdaContenido.appendChild(video);
                }

                celdaContenido.appendChild(enlace);
            });

            fila.appendChild(celdaContenido);

            fila.appendChild(
                crearElemento("td", publicacion.estado)
            );

            fila.appendChild(
                crearElemento(
                    "td",
                    formatoFecha(publicacion.programada_para)
                )
            );

            const acciones = crearElemento("td", "");

            acciones.appendChild(
                crearBoton("Editar", () => {
                    editarPublicacion(publicacion);
                })
            );

            acciones.appendChild(
                crearBoton("Eliminar", () => {
                    eliminarPublicacion(publicacion);
                })
            );

            fila.appendChild(acciones);
            listaPublicaciones.appendChild(fila);
        });
    }


    function mostrarResultadoConexion() {
        const parametros = new URLSearchParams(window.location.search);
        const resultado = parametros.get("resultado");

        if (!resultado || !mensajeConexionMeta) return;

        const mensajes = {
            conectada: ["Cuenta conectada correctamente.", "success"],
            autorizacion_cancelada: ["La autorización fue cancelada.", "info"],
            estado_invalido: ["No se pudo validar la autorización. Intenta nuevamente.", "error"],
            configuracion_incompleta: ["Falta completar la configuración de Meta en el servidor.", "error"],
            sin_paginas: ["No se encontraron páginas de Facebook disponibles para esta cuenta.", "info"],
            error: ["No fue posible completar la conexión. Revisa la configuración y los permisos de Meta.", "error"]
        };

        const [texto, tipo] = mensajes[resultado] || [
            "No se pudo completar la conexión.",
            "error"
        ];

        mostrarMensaje(mensajeConexionMeta, texto, tipo);

        parametros.delete("conexion");
        parametros.delete("resultado");

        const nuevaUrl = window.location.pathname +
            (parametros.toString() ? "?" + parametros.toString() : "") +
            window.location.hash;

        window.history.replaceState({}, document.title, nuevaUrl);
    }

    function renderizarConexionesMeta(conexiones) {
        if (!listaConexionesMeta) return;

        listaConexionesMeta.replaceChildren();

        if (!conexiones.length) {
            listaConexionesMeta.appendChild(
                crearElemento(
                    "p",
                    "Todavía no hay cuentas conectadas mediante Meta."
                )
            );
            return;
        }

        conexiones.forEach((conexion) => {
            const tarjeta = crearElemento(
                "article",
                "",
                "redes-cuenta-card"
            );

            tarjeta.appendChild(
                crearElemento("h3", conexion.plataforma)
            );

            tarjeta.appendChild(
                crearElemento("p", "Cuenta: " + conexion.nombre_cuenta)
            );

            if (conexion.nombre_usuario) {
                tarjeta.appendChild(
                    crearElemento("p", "Usuario: @" + conexion.nombre_usuario)
                );
            }

            tarjeta.appendChild(
                crearElemento(
                    "p",
                    "Estado: " + (conexion.estado_conexion || "Conectada")
                )
            );

            if (conexion.conectada_en) {
                tarjeta.appendChild(
                    crearElemento(
                        "p",
                        "Conectada: " + formatoFecha(conexion.conectada_en)
                    )
                );
            }

            const acciones = crearElemento(
                "div",
                "",
                "redes-cuenta-acciones"
            );

            acciones.appendChild(
                crearBoton("Desconectar", async () => {
                    const confirmar = window.confirm(
                        "¿Deseas desconectar esta cuenta de Huella?"
                    );

                    if (!confirmar) return;

                    try {
                        await solicitar(
                            `${API}/conexiones/${conexion.id}`,
                            { method: "DELETE" }
                        );

                        mostrarMensaje(
                            mensajeConexionMeta,
                            "Cuenta desconectada correctamente.",
                            "success"
                        );

                        await cargarResumen();

                    } catch (error) {
                        mostrarMensaje(
                            mensajeConexionMeta,
                            error.message,
                            "error"
                        );
                    }
                })
            );

            tarjeta.appendChild(acciones);
            listaConexionesMeta.appendChild(tarjeta);
        });
    }

    async function cargarResumen() {
        listaCuentas.textContent = "Cargando cuentas...";
        listaPublicaciones.textContent = "Cargando publicaciones...";

        try {
            const datos = await solicitar(API);

            cuentasActuales = datos.cuentas || [];
            const publicaciones = datos.publicaciones || [];
            renderizarConexionesMeta(datos.conexiones || []);


            renderizarCuentas(cuentasActuales);
            renderizarPublicaciones(publicaciones);

            document.getElementById("totalCuentas").textContent =
                cuentasActuales.length;

            const totalSeguidores = cuentasActuales.reduce(
                (total, cuenta) =>
                    total + Number(cuenta.seguidores || 0),
                0
            );

            document.getElementById("totalSeguidores").textContent =
                formatoNumero(totalSeguidores);

            document.getElementById("totalPublicaciones").textContent =
                publicaciones.length;

        } catch (error) {
            listaCuentas.textContent =
                "No fue posible cargar las cuentas.";

            listaPublicaciones.textContent =
                "No fue posible cargar las publicaciones.";

            mostrarMensaje(mensajeCuenta, error.message, "error");
        }
    }

    async function actualizarSeguidores(cuenta) {
        const nuevoValor = prompt(
            `Ingresa el número actual de seguidores de ${cuenta.nombre_cuenta}:`,
            cuenta.seguidores
        );

        if (nuevoValor === null) return;

        if (!/^\d+$/.test(nuevoValor.trim())) {
            alert("Ingresa un número entero igual o mayor que cero.");
            return;
        }

        try {
            await solicitar(`${API}/cuentas/${cuenta.id}`, {
                method: "PATCH",
                body: JSON.stringify({
                    seguidores: Number(nuevoValor)
                })
            });

            mostrarMensaje(
                mensajeCuenta,
                "Seguidores actualizados correctamente.",
                "success"
            );

            await cargarResumen();

        } catch (error) {
            mostrarMensaje(mensajeCuenta, error.message, "error");
        }
    }

    async function editarNombreCuenta(cuenta) {
        const nuevoNombre = prompt(
            "Escribe el nuevo nombre de la cuenta:",
            cuenta.nombre_cuenta
        );

        if (nuevoNombre === null) return;

        if (!nuevoNombre.trim()) {
            alert("El nombre de la cuenta no puede estar vacío.");
            return;
        }

        try {
            await solicitar(`${API}/cuentas/${cuenta.id}`, {
                method: "PATCH",
                body: JSON.stringify({
                    nombre_cuenta: nuevoNombre.trim()
                })
            });

            mostrarMensaje(
                mensajeCuenta,
                "Nombre de cuenta actualizado.",
                "success"
            );

            await cargarResumen();

        } catch (error) {
            mostrarMensaje(mensajeCuenta, error.message, "error");
        }
    }

    async function eliminarCuenta(cuenta) {
        if (!confirm(
            `¿Deseas eliminar la cuenta ${cuenta.nombre_cuenta}?`
        )) {
            return;
        }

        try {
            await solicitar(`${API}/cuentas/${cuenta.id}`, {
                method: "DELETE"
            });

            mostrarMensaje(
                mensajeCuenta,
                "Cuenta eliminada correctamente.",
                "success"
            );

            await cargarResumen();

        } catch (error) {
            mostrarMensaje(mensajeCuenta, error.message, "error");
        }
    }

    async function editarPublicacion(publicacion) {
        const nuevaPlataforma = prompt(
            "Plataforma de la publicación:",
            publicacion.plataforma
        );

        if (nuevaPlataforma === null) return;

        const nuevoContenido = prompt(
            "Contenido de la publicación:",
            publicacion.contenido
        );

        if (nuevoContenido === null) return;

        const fechaActual = publicacion.programada_para
            ? publicacion.programada_para.slice(0, 16)
            : "";

        const nuevaFecha = prompt(
            "Fecha y hora (AAAA-MM-DDTHH:MM). Deja vacío para guardar como borrador:",
            fechaActual
        );

        if (nuevaFecha === null) return;

        if (nuevaFecha.trim() &&
            !/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}$/.test(nuevaFecha.trim())) {
            alert("La fecha debe tener el formato AAAA-MM-DDTHH:MM.");
            return;
        }

        try {
            await solicitar(`${API}/publicaciones/${publicacion.id}`, {
                method: "PATCH",
                body: JSON.stringify({
                    plataforma: nuevaPlataforma.trim(),
                    contenido: nuevoContenido.trim(),
                    programada_para: nuevaFecha.trim()
                })
            });

            mostrarMensaje(
                mensajePublicacion,
                "Publicación actualizada correctamente.",
                "success"
            );

            await cargarResumen();

        } catch (error) {
            mostrarMensaje(
                mensajePublicacion,
                error.message,
                "error"
            );
        }
    }

    async function eliminarPublicacion(publicacion) {
        if (!confirm("¿Deseas eliminar esta publicación?")) {
            return;
        }

        try {
            await solicitar(
                `${API}/publicaciones/${publicacion.id}`,
                { method: "DELETE" }
            );

            mostrarMensaje(
                mensajePublicacion,
                "Publicación eliminada correctamente.",
                "success"
            );

            await cargarResumen();

        } catch (error) {
            mostrarMensaje(
                mensajePublicacion,
                error.message,
                "error"
            );
        }
    }

    formCuenta.addEventListener("submit", async (evento) => {
        evento.preventDefault();

        const datos = {
            plataforma: formCuenta.elements.plataforma.value,
            nombre_cuenta: formCuenta.elements.nombre_cuenta.value.trim(),
            identificador: formCuenta.elements.identificador.value.trim(),
            seguidores: Number(formCuenta.elements.seguidores.value || 0)
        };

        btnGuardarCuenta.disabled = true;
        btnGuardarCuenta.textContent = "Registrando...";

        try {
            await solicitar(`${API}/cuentas`, {
                method: "POST",
                body: datos
            });

            formCuenta.reset();
            formCuenta.elements.seguidores.value = 0;

            mostrarMensaje(
                mensajeCuenta,
                "Cuenta registrada correctamente.",
                "success"
            );

            await cargarResumen();

        } catch (error) {
            mostrarMensaje(mensajeCuenta, error.message, "error");

        } finally {
            btnGuardarCuenta.disabled = false;
            btnGuardarCuenta.innerHTML = `
                <span class="material-symbols-outlined">add_circle</span>
                Registrar cuenta
            `;
        }
    });

    formPublicacion.addEventListener("submit", async (evento) => {
        evento.preventDefault();

        const datos = new FormData();

        datos.append(
            "plataforma",
            formPublicacion.elements.plataforma.value
        );

        datos.append(
            "contenido",
            formPublicacion.elements.contenido.value.trim()
        );

        datos.append(
            "programada_para",
            formPublicacion.elements.programada_para.value
                ? new Date(
                    formPublicacion.elements.programada_para.value
                ).toISOString()
                : ""
        );

        archivosSeleccionados.forEach((archivo) => {
            datos.append("archivos", archivo);
        });

        btnGuardarPublicacion.disabled = true;
        btnGuardarPublicacion.textContent = "Guardando...";

        try {
            await solicitar(`${API}/publicaciones`, {
                method: "POST",
                body: datos
            });

            formPublicacion.reset();
            archivosSeleccionados = [];
            renderizarVistaPreviaArchivos();

            mostrarMensaje(
                mensajePublicacion,
                "Publicación guardada correctamente.",
                "success"
            );

            await cargarResumen();

        } catch (error) {
            mostrarMensaje(
                mensajePublicacion,
                error.message,
                "error"
            );

        } finally {
            btnGuardarPublicacion.disabled = false;
            btnGuardarPublicacion.innerHTML = `
                <span class="material-symbols-outlined">edit_square</span>
                Guardar publicación
            `;
        }
    });

    document.getElementById("btnActualizarCuentas")
        .addEventListener("click", cargarResumen);

    mostrarResultadoConexion();
    cargarResumen();
});

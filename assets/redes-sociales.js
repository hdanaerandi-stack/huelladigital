
document.addEventListener("DOMContentLoaded", () => {
    const API = "/api/redes-sociales";

    const formCuenta = document.getElementById("formCuentaSocial");
    const formPublicacion = document.getElementById("formPublicacion");

    const listaCuentas = document.getElementById("listaCuentas");
    const listaPublicaciones = document.getElementById("listaPublicaciones");

    const mensajeCuenta = document.getElementById("mensajeCuenta");
    const mensajePublicacion = document.getElementById("mensajePublicacion");

    const btnGuardarCuenta = document.getElementById("btnGuardarCuenta");
    const btnGuardarPublicacion = document.getElementById("btnGuardarPublicacion");

    let cuentasActuales = [];

    async function solicitar(url, opciones = {}) {
        const respuesta = await fetch(url, {
            credentials: "same-origin",
            ...opciones,
            headers: {
                ...(opciones.body ? {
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

            fila.appendChild(
                crearElemento("td", publicacion.contenido)
            );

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
                crearBoton("Eliminar", () => {
                    eliminarPublicacion(publicacion);
                })
            );

            fila.appendChild(acciones);
            listaPublicaciones.appendChild(fila);
        });
    }

    async function cargarResumen() {
        listaCuentas.textContent = "Cargando cuentas...";
        listaPublicaciones.textContent = "Cargando publicaciones...";

        try {
            const datos = await solicitar(API);

            cuentasActuales = datos.cuentas || [];
            const publicaciones = datos.publicaciones || [];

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
                body: JSON.stringify(datos)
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

        const datos = {
            plataforma: formPublicacion.elements.plataforma.value,
            contenido: formPublicacion.elements.contenido.value.trim(),
            programada_para:
                formPublicacion.elements.programada_para.value
                    ? new Date(
                        formPublicacion.elements.programada_para.value
                    ).toISOString()
                    : ""
        };

        btnGuardarPublicacion.disabled = true;
        btnGuardarPublicacion.textContent = "Guardando...";

        try {
            await solicitar(`${API}/publicaciones`, {
                method: "POST",
                body: JSON.stringify(datos)
            });

            formPublicacion.reset();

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

    cargarResumen();
});

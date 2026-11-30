
document.addEventListener("DOMContentLoaded", () => {
    const API = "/api/facturacion";

    const formulario = document.getElementById("formFactura");
    const subtotalInput = document.getElementById("subtotal");
    const ivaCalculado = document.getElementById("ivaCalculado");
    const totalCalculado = document.getElementById("totalCalculado");
    const mensaje = document.getElementById("mensajeFactura");
    const botonRegistrar = document.getElementById("btnRegistrar");
    const botonActualizar = document.getElementById("btnActualizar");
    const listaFacturas = document.getElementById("listaFacturas");

    const formatoMoneda = (cantidad) =>
        Number(cantidad || 0).toLocaleString("es-MX", {
            style: "currency",
            currency: "MXN"
        });

    function mostrarMensaje(texto, tipo = "info") {
        mensaje.textContent = texto;
        mensaje.style.color =
            tipo === "error" ? "#b42318" :
            tipo === "success" ? "#24834b" : "#666";
    }

    function calcularImportes() {
        const subtotal = Number(subtotalInput.value) || 0;
        const iva = Math.round(subtotal * 16) / 100;
        const total = subtotal + iva;

        ivaCalculado.textContent = formatoMoneda(iva);
        totalCalculado.textContent = formatoMoneda(total);
    }

    subtotalInput.addEventListener("input", calcularImportes);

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
                datos.mensaje || "Ocurrió un error al procesar la solicitud."
            );
        }

        return datos;
    }

    function crearCelda(texto) {
        const celda = document.createElement("td");
        celda.textContent = texto ?? "";
        return celda;
    }

    function crearBoton(texto, estado, id) {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.textContent = texto;

        boton.addEventListener("click", () => {
            cambiarEstado(id, estado);
        });

        return boton;
    }

    function renderizarFacturas(facturas) {
        listaFacturas.replaceChildren();

        if (!facturas.length) {
            const fila = document.createElement("tr");
            const celda = crearCelda("Todavía no tienes registros de facturación.");
            celda.colSpan = 7;
            fila.appendChild(celda);
            listaFacturas.appendChild(fila);
            return;
        }

        facturas.forEach((factura) => {
            const fila = document.createElement("tr");

            fila.appendChild(crearCelda(factura.folio));
            fila.appendChild(crearCelda(factura.cliente_nombre));
            fila.appendChild(crearCelda(factura.concepto));
            fila.appendChild(crearCelda(formatoMoneda(factura.total)));

            const fecha = factura.creado_en
                ? new Date(factura.creado_en).toLocaleDateString("es-MX")
                : "Sin fecha";

            fila.appendChild(crearCelda(fecha));
            fila.appendChild(crearCelda(factura.estado));

            const acciones = document.createElement("td");

            if (factura.estado !== "Pagada") {
                acciones.appendChild(
                    crearBoton("Marcar pagada", "Pagada", factura.id)
                );
            }

            if (factura.estado !== "Cancelada") {
                acciones.appendChild(
                    crearBoton("Cancelar", "Cancelada", factura.id)
                );
            }

            const botonEliminar = document.createElement("button");
            botonEliminar.type = "button";
            botonEliminar.textContent = "Eliminar";
            botonEliminar.addEventListener("click", () => {
                eliminarFactura(factura.id);
            });
            acciones.appendChild(botonEliminar);

            fila.appendChild(acciones);
            listaFacturas.appendChild(fila);
        });
    }

    async function cargarFacturas() {
        listaFacturas.innerHTML = `
            <tr><td colspan="7">Cargando registros...</td></tr>
        `;

        try {
            const datos = await solicitar(API);
            const facturas = datos.facturas || [];

            renderizarFacturas(facturas);

            document.getElementById("totalFacturas").textContent =
                facturas.length;

            document.getElementById("facturasPendientes").textContent =
                facturas.filter(f => f.estado === "Pendiente").length;

            const monto = facturas.reduce(
                (acumulado, factura) =>
                    acumulado + Number(factura.total || 0),
                0
            );

            document.getElementById("montoFacturado").textContent =
                formatoMoneda(monto);

        } catch (error) {
            listaFacturas.innerHTML = `
                <tr>
                    <td colspan="7">No fue posible cargar los registros.</td>
                </tr>
            `;
            mostrarMensaje(error.message, "error");
        }
    }

    async function eliminarFactura(id) {
        if (!confirm("¿Estás seguro de eliminar esta factura? Esta acción no se puede deshacer.")) {
            return;
        }

        try {
            await solicitar(`${API}/${id}`, {
                method: "DELETE"
            });

            mostrarMensaje(
                "Factura eliminada correctamente.",
                "success"
            );

            await cargarFacturas();

        } catch (error) {
            mostrarMensaje(error.message, "error");
        }
    }

    async function cambiarEstado(id, estado) {
        if (!confirm(`¿Deseas cambiar el estado a "${estado}"?`)) {
            return;
        }

        try {
            await solicitar(`${API}/${id}`, {
                method: "PATCH",
                body: JSON.stringify({ estado })
            });

            mostrarMensaje("Estado actualizado correctamente.", "success");
            await cargarFacturas();

        } catch (error) {
            mostrarMensaje(error.message, "error");
        }
    }

    formulario.addEventListener("submit", async (evento) => {
        evento.preventDefault();

        const datos = {
            cliente_nombre: formulario.elements.cliente_nombre.value.trim(),
            cliente_rfc: formulario.elements.cliente_rfc.value.trim(),
            codigo_postal: formulario.elements.codigo_postal.value.trim(),
            regimen_fiscal: formulario.elements.regimen_fiscal.value.trim(),
            uso_cfdi: formulario.elements.uso_cfdi.value.trim(),
            subtotal: formulario.elements.subtotal.value,
            concepto: formulario.elements.concepto.value.trim()
        };

        botonRegistrar.disabled = true;
        botonRegistrar.textContent = "Registrando...";

        try {
            await solicitar(API, {
                method: "POST",
                body: JSON.stringify(datos)
            });

            formulario.reset();
            calcularImportes();

            mostrarMensaje(
                "Registro interno creado correctamente.",
                "success"
            );

            await cargarFacturas();

        } catch (error) {
            mostrarMensaje(error.message, "error");

        } finally {
            botonRegistrar.disabled = false;
            botonRegistrar.innerHTML = `
                <span class="material-symbols-outlined">save</span>
                Registrar factura interna
            `;
        }
    });

    botonActualizar.addEventListener("click", cargarFacturas);

    calcularImportes();
    cargarFacturas();
});

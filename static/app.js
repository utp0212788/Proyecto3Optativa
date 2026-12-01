const API = "/paradas";
const API_RECORRIDO = "https://routing.openstreetmap.de/routed-foot/route/v1/driving";

const form = document.getElementById("form-parada");
const lista = document.getElementById("lista-paradas");
const mensaje = document.getElementById("mensaje");
const btnCancelar = document.getElementById("btn-cancelar");
const btnGuardar = document.getElementById("btn-guardar");
const titulo = document.getElementById("titulo-formulario");
const latitud = document.getElementById("latitud");
const longitud = document.getElementById("longitud");
const btnSeleccionar = document.getElementById("btn-seleccionar");
const btnVolver = document.getElementById("btn-volver");
const ayudaMapa = document.getElementById("ayuda-mapa");
const contenedorMapa = document.getElementById("mapa");
const mensajeMapa = "Explora las paradas registradas en Puebla.";
const formRecorrido = document.getElementById("form-recorrido");
const origen = document.getElementById("origen");
const destino = document.getElementById("destino");
const btnTrazar = document.getElementById("btn-trazar");
const btnLimpiarRecorrido = document.getElementById("btn-limpiar-recorrido");
const estadoRecorrido = document.getElementById("estado-recorrido");

// ============================================
// Mapa con Leaflet centrado en Puebla
// ============================================
const mapa = L.map("mapa").setView([19.0414, -98.2063], 13);

L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(mapa);

let marcadorSeleccionado = null;
const capaParadas = L.layerGroup().addTo(mapa);
const capaRecorrido = L.layerGroup().addTo(mapa);
const paradasGuardadas = new Map();
let solicitudRecorrido = null;
let ultimaConsultaRecorrido = 0;
const capaPuntoFormulario = mapa.createPane("puntoFormulario");
capaPuntoFormulario.style.zIndex = "625";
capaPuntoFormulario.style.pointerEvents = "none";
const puntoFormulario = L.circleMarker([0, 0], {
    pane: "puntoFormulario",
    radius: 9,
    color: "#fff",
    weight: 3,
    fillColor: "#087548",
    fillOpacity: 1,
    interactive: false
});
let seleccionandoPunto = false;

function limpiarRecorrido() {
    solicitudRecorrido?.abort();
    solicitudRecorrido = null;
    capaRecorrido.clearLayers();
    btnLimpiarRecorrido.classList.add("oculto");
    btnTrazar.disabled = paradasGuardadas.size < 2;
    estadoRecorrido.textContent = btnTrazar.disabled ? "Se necesitan dos paradas guardadas." : "";
}

function actualizarOpcionesRecorrido(paradas) {
    const habiaSuficientesParadas = paradasGuardadas.size >= 2;
    const anteriores = [origen, destino].map(campo => paradasGuardadas.get(campo.value));
    paradasGuardadas.clear();
    for (const parada of paradas) {
        paradasGuardadas.set(String(parada.id), parada);
    }

    for (const campo of [origen, destino]) {
        const anterior = campo.value;
        campo.options.length = 1;
        for (const [id, parada] of paradasGuardadas) {
            campo.add(new Option(`${parada.nombre} · ${parada.colonia} (#${id})`, id));
        }
        campo.value = paradasGuardadas.has(anterior) ? anterior : "";
        campo.disabled = paradasGuardadas.size < 2;
    }

    const cambiaronCoordenadas = [origen, destino].some((campo, indice) => {
        const anterior = anteriores[indice];
        const actual = paradasGuardadas.get(campo.value);
        return anterior?.id !== actual?.id || anterior?.latitud !== actual?.latitud ||
            anterior?.longitud !== actual?.longitud;
    });
    if (cambiaronCoordenadas || habiaSuficientesParadas !== (paradasGuardadas.size >= 2)) {
        limpiarRecorrido();
    }
}

formRecorrido.addEventListener("change", limpiarRecorrido);
btnLimpiarRecorrido.addEventListener("click", () => {
    limpiarRecorrido();
    btnTrazar.focus();
});

formRecorrido.addEventListener("submit", async evento => {
    evento.preventDefault();
    if (solicitudRecorrido) return;

    limpiarRecorrido();
    const inicio = paradasGuardadas.get(origen.value);
    const final = paradasGuardadas.get(destino.value);
    if (!inicio || !final || inicio === final) {
        estadoRecorrido.textContent = "Elige dos paradas distintas.";
        return;
    }
    if (Date.now() - ultimaConsultaRecorrido < 1000) {
        estadoRecorrido.textContent = "Espera un segundo y vuelve a trazar el recorrido.";
        return;
    }

    activarSeleccion(false);
    mapa.closePopup();
    const solicitud = new AbortController();
    solicitudRecorrido = solicitud;
    ultimaConsultaRecorrido = Date.now();
    btnTrazar.disabled = true;
    estadoRecorrido.textContent = "Calculando recorrido a pie…";
    const tiempoLimite = setTimeout(() => solicitud.abort(), 12000);

    try {
        const puntos = [inicio, final].map(parada => `${parada.longitud},${parada.latitud}`).join(";");
        const respuesta = await fetch(`${API_RECORRIDO}/${puntos}?geometries=geojson&overview=full`, {
            signal: solicitud.signal
        });
        const datos = await respuesta.json();
        if (solicitudRecorrido !== solicitud) return;

        if (datos.code === "NoRoute" || datos.code === "NoSegment") {
            estadoRecorrido.textContent = "No se encontró un recorrido a pie entre estas paradas.";
            return;
        }
        const recorrido = datos.routes?.[0];
        const geometria = recorrido?.geometry;
        if (!respuesta.ok || datos.code !== "Ok" || geometria?.type !== "LineString" || geometria.coordinates.length < 2) {
            throw new Error("Respuesta de recorrido inválida.");
        }

        const linea = L.geoJSON(geometria, {
            interactive: false,
            style: { color: "#087548", weight: 6, opacity: 0.9 },
            attribution: '<a href="https://routing.openstreetmap.de/about.html">OSRM / FOSSGIS</a> · <a href="https://www.openstreetmap.org/fixthemap">Corregir el mapa</a>'
        }).addTo(capaRecorrido);
        const limites = linea.getBounds()
            .extend([inicio.latitud, inicio.longitud])
            .extend([final.latitud, final.longitud]);
        mapa.fitBounds(limites, { padding: [28, 28], maxZoom: 17 });

        const distancia = new Intl.NumberFormat("es-MX", {
            style: "unit", unit: "kilometer", maximumFractionDigits: 2
        }).format(recorrido.distance / 1000);
        const minutos = Math.max(1, Math.round(recorrido.duration / 60));
        estadoRecorrido.textContent = `${distancia} · ${minutos} min a pie aprox.`;
        btnLimpiarRecorrido.classList.remove("oculto");
    } catch (error) {
        if (solicitudRecorrido === solicitud) {
            estadoRecorrido.textContent = "No se pudo calcular el recorrido. Intenta de nuevo.";
        }
    } finally {
        clearTimeout(tiempoLimite);
        if (solicitudRecorrido === solicitud) {
            solicitudRecorrido = null;
            btnTrazar.disabled = false;
        }
    }
});

function actualizarPuntoFormulario() {
    if (!latitud.validity.valid || !longitud.validity.valid) {
        puntoFormulario.remove();
        return;
    }

    puntoFormulario.setLatLng([latitud.valueAsNumber, longitud.valueAsNumber])
        .addTo(mapa)
        .bringToFront();
}

function activarSeleccion(activa, texto = mensajeMapa) {
    seleccionandoPunto = activa;
    btnSeleccionar.setAttribute("aria-pressed", String(activa));
    contenedorMapa.classList.toggle("seleccionando-punto", activa);
    btnVolver.classList.toggle("oculto", !activa);
    ayudaMapa.textContent = texto;
}

btnSeleccionar.addEventListener("click", () => {
    actualizarPuntoFormulario();
    mapa.closePopup();
    if (mapa.hasLayer(puntoFormulario)) {
        mapa.setView(puntoFormulario.getLatLng(), Math.max(mapa.getZoom(), 16));
    }
    activarSeleccion(true, "Haz clic o toca el mapa para rellenar las coordenadas.");
    contenedorMapa.closest(".panel-mapa").scrollIntoView({ block: "nearest" });
    contenedorMapa.focus({ preventScroll: true });
});

btnVolver.addEventListener("click", () => {
    activarSeleccion(false);
    btnSeleccionar.focus();
});

mapa.on("click", ({ latlng }) => {
    if (!seleccionandoPunto) return;

    const punto = mapa.wrapLatLng(latlng);
    latitud.value = punto.lat.toFixed(6);
    longitud.value = punto.lng.toFixed(6);
    actualizarPuntoFormulario();
    activarSeleccion(true, "Coordenadas actualizadas. Puedes elegir otro punto o volver al formulario.");
});

latitud.addEventListener("input", actualizarPuntoFormulario);
longitud.addEventListener("input", actualizarPuntoFormulario);

function mostrarMensaje(texto, tipo) {
    mensaje.textContent = texto;
    mensaje.className = tipo;
}

function limpiarFormulario() {
    form.reset();
    activarSeleccion(false);
    puntoFormulario.remove();
    document.getElementById("parada-id").value = "";
    btnCancelar.classList.add("oculto");
    btnGuardar.textContent = "Guardar";
    titulo.textContent = "Registrar parada";
}

async function cargarParadas() {
    try {
        const respuesta = await fetch(API);
        if (!respuesta.ok) {
            throw new Error("No se pudo obtener la lista de paradas");
        }
        const datos = await respuesta.json();
        const paradas = datos.paradas || [];

        lista.innerHTML = "";
        capaParadas.clearLayers();
        actualizarOpcionesRecorrido(paradas);

        if (paradas.length === 0) {
            lista.innerHTML = "<p>No hay paradas registradas.</p>";
            return;
        }

        paradas.forEach(parada => {
            const tarjeta = document.createElement("article");
            tarjeta.className = "parada";
            tarjeta.innerHTML = `
                <h3>${parada.nombre}</h3>
                <p><strong>ID:</strong> ${parada.id}</p>
                <p><strong>Colonia:</strong> ${parada.colonia}</p>
                <p><strong>Municipio:</strong> ${parada.municipio}</p>
                <p><strong>Coordenadas:</strong> ${parada.latitud}, ${parada.longitud}</p>
                <p><strong>Rutas:</strong> ${parada.rutas.length > 0 ? parada.rutas.join(", ") : "Sin rutas"}</p>
                <p><strong>Estado:</strong> ${parada.activa ? "Activa" : "Inactiva"}</p>
                <div class="acciones">
                    <button type="button" class="btn-editar" data-id="${parada.id}">Editar</button>
                    <button type="button" class="btn-eliminar" data-id="${parada.id}">Eliminar</button>
                    <button type="button" class="btn-ubicar" data-id="${parada.id}">Ver en mapa</button>
                </div>
            `;
            lista.appendChild(tarjeta);

            const marcador = L.marker([parada.latitud, parada.longitud]).addTo(capaParadas);
            marcador.bindPopup(`
                <strong>${parada.nombre}</strong><br>
                ${parada.colonia}<br>
                Rutas: ${parada.rutas.join(", ") || "Sin rutas"}
            `);
            marcador.bindTooltip(parada.nombre);
        });
    } catch (error) {
        mostrarMensaje(error.message || "No se pudieron cargar las paradas.", "error");
    }
}

async function cargarParadaParaEditar(id) {
    try {
        const respuesta = await fetch(`${API}/${id}`);
        if (!respuesta.ok) {
            throw new Error("No se encontró la parada");
        }
        const parada = await respuesta.json();

        document.getElementById("parada-id").value = parada.id;
        document.getElementById("nombre").value = parada.nombre;
        document.getElementById("colonia").value = parada.colonia;
        document.getElementById("latitud").value = parada.latitud;
        document.getElementById("longitud").value = parada.longitud;
        document.getElementById("rutas").value = parada.rutas.join(", ");
        document.getElementById("activa").value = parada.activa.toString();

        btnCancelar.classList.remove("oculto");
        btnGuardar.textContent = "Actualizar";
        titulo.textContent = "Editar parada";
        activarSeleccion(false);
        actualizarPuntoFormulario();
        document.getElementById("nombre").focus();
    } catch (error) {
        mostrarMensaje(error.message, "error");
    }
}

async function eliminarParada(id) {
    const confirmar = confirm("¿Deseas eliminar esta parada?");
    if (!confirmar) return;

    try {
        const respuesta = await fetch(`${API}/${id}`, {
            method: "DELETE"
        });
        if (!respuesta.ok) {
            throw new Error("No se pudo eliminar la parada.");
        }
        mostrarMensaje("Parada eliminada correctamente.", "exito");
        cargarParadas();
    } catch (error) {
        mostrarMensaje(error.message, "error");
    }
}

async function ubicarParadaEnMapa(id) {
    try {
        const respuesta = await fetch(`${API}/${id}`);
        if (!respuesta.ok) {
            throw new Error("No se encontró la parada");
        }
        const parada = await respuesta.json();

        activarSeleccion(false);
        if (marcadorSeleccionado) {
            mapa.removeLayer(marcadorSeleccionado);
        }

        marcadorSeleccionado = L.marker([parada.latitud, parada.longitud]).addTo(mapa);
        marcadorSeleccionado
            .bindPopup(`
                <strong>${parada.nombre}</strong><br>
                ${parada.colonia}<br>
                Rutas: ${parada.rutas.join(", ") || "Sin rutas"}
            `)
            .openPopup();

        mapa.setView([parada.latitud, parada.longitud], 16);
        document.querySelector(".panel-mapa").scrollIntoView({ behavior: "smooth" });
    } catch (error) {
        mostrarMensaje(error.message, "error");
    }
}

form.addEventListener("submit", async evento => {
    evento.preventDefault();

    const id = document.getElementById("parada-id").value;
    const rutas = document.getElementById("rutas").value
        .split(",")
        .map(ruta => ruta.trim())
        .filter(ruta => ruta !== "");

    const datos = {
        nombre: document.getElementById("nombre").value,
        colonia: document.getElementById("colonia").value,
        municipio: "Puebla",
        latitud: parseFloat(document.getElementById("latitud").value),
        longitud: parseFloat(document.getElementById("longitud").value),
        rutas,
        activa: document.getElementById("activa").value === "true"
    };

    const url = id ? `${API}/${id}` : API;
    const metodo = id ? "PUT" : "POST";

    try {
        const respuesta = await fetch(url, {
            method: metodo,
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(datos)
        });

        if (!respuesta.ok) {
            const error = await respuesta.json();
            throw new Error(error.detail || "Error al guardar");
        }

        mostrarMensaje(
            id ? "Parada actualizada correctamente." : "Parada registrada correctamente.",
            "exito"
        );
        limpiarFormulario();
        cargarParadas();
    } catch (error) {
        mostrarMensaje(error.message, "error");
    }
});

lista.addEventListener("click", evento => {
    const boton = evento.target;
    const id = boton.dataset.id;

    if (!id) return;

    if (boton.classList.contains("btn-editar")) {
        cargarParadaParaEditar(id);
    } else if (boton.classList.contains("btn-eliminar")) {
        eliminarParada(id);
    } else if (boton.classList.contains("btn-ubicar")) {
        ubicarParadaEnMapa(id);
    }
});

btnCancelar.addEventListener("click", limpiarFormulario);
document.getElementById("btn-recargar").addEventListener("click", cargarParadas);

cargarParadas();

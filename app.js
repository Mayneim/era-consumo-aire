// ---------- Estado global ----------
const state = {
    binomios: [],     // [{ id, miembros: [{nombre, litrosBotella, presionInicio, presionFinal}, {...}], crono: {segundos, intervalId, corriendo} }]
    nextId: 1,
};

const INITIAL_BINOMIOS = 10;
const DEFAULT_LITROS_BOTELLA = 7;
let presionReserva = 55; // bar — umbral de retirada, modificable desde la cabecera

// Paleta de colores para los binomios (se repite cíclicamente si hay más de 10)
const PALETA_COLORES = [
    { fuerte: '#e63946', suave: '#fde2e4' },  // Rojo
    { fuerte: '#f4a261', suave: '#fdecd6' },  // Naranja
    { fuerte: '#e9c46a', suave: '#fcf3d2' },  // Amarillo
    { fuerte: '#2a9d8f', suave: '#d6efec' },  // Verde agua
    { fuerte: '#1d8bf2', suave: '#d8ecfd' },  // Azul
    { fuerte: '#6a4c93', suave: '#e5dcf0' },  // Morado
    { fuerte: '#d62898', suave: '#fbd9ed' },  // Rosa fucsia
    { fuerte: '#4a7c59', suave: '#dfece2' },  // Verde bosque
    { fuerte: '#9d8189', suave: '#ece2e4' },  // Malva
    { fuerte: '#264653', suave: '#d4dee2' },  // Azul pizarra
];

// ---------- Inicialización ----------
document.addEventListener('DOMContentLoaded', () => {
    for (let i = 0; i < INITIAL_BINOMIOS; i++) {
        addBinomio();
    }
    document.getElementById('addBinomio').addEventListener('click', addBinomio);
    document.getElementById('exportExcel').addEventListener('click', exportToExcel);
    document.getElementById('exportPDF').addEventListener('click', exportToPDF);
    document.getElementById('resetAll').addEventListener('click', resetAll);

    const inputReserva = document.getElementById('presionReserva');
    inputReserva.addEventListener('input', () => {
        const valor = parseFloat(inputReserva.value);
        presionReserva = (isNaN(valor) || valor < 0) ? 0 : valor;
        state.binomios.forEach(b => recalcularBinomio(b));
    });
});

// ---------- Crear binomio ----------
function addBinomio() {
    const id = state.nextId++;
    const binomio = {
        id,
        numero: state.binomios.length + 1,
        miembros: [
            crearMiembro(),
            crearMiembro(),
        ],
        crono: { acumuladoMs: 0, startTime: null, intervalId: null, corriendo: false },
    };
    state.binomios.push(binomio);
    renderBinomio(binomio);
}

function crearMiembro() {
    return {
        nombre: '',
        litrosBotella: DEFAULT_LITROS_BOTELLA,
        presionInicio: '',
        presionFinal: '',
    };
}

// ---------- Render ----------
function renderBinomio(binomio) {
    const tbody = document.getElementById('tableBody');
    const tr1 = document.createElement('tr');
    const tr2 = document.createElement('tr');
    tr1.dataset.binomioId = binomio.id;
    tr2.dataset.binomioId = binomio.id;

    const color = PALETA_COLORES[(binomio.numero - 1) % PALETA_COLORES.length];
    tr1.style.setProperty('--color-fuerte', color.fuerte);
    tr1.style.setProperty('--color-suave', color.suave);
    tr2.style.setProperty('--color-fuerte', color.fuerte);
    tr2.style.setProperty('--color-suave', color.suave);

    // Columna 1 — Binomio (rowspan 2)
    const tdNum = document.createElement('td');
    tdNum.className = 'binomio-cell';
    tdNum.rowSpan = 2;
    tdNum.innerHTML = `
        <div>${binomio.numero}</div>
        <button class="delete-btn" title="Eliminar binomio">✕</button>
    `;
    tdNum.querySelector('.delete-btn').addEventListener('click', () => eliminarBinomio(binomio.id));
    tr1.appendChild(tdNum);

    // Columnas 2-8 — una celda por miembro
    binomio.miembros.forEach((miembro, idx) => {
        const tr = idx === 0 ? tr1 : tr2;

        tr.appendChild(crearInputCell('text', miembro.nombre, (v) => {
            miembro.nombre = v;
        }, 'Nombre y apellidos'));

        tr.appendChild(crearInputCell('number', miembro.litrosBotella, (v) => {
            miembro.litrosBotella = parseFloat(v) || 0;
            recalcularFila(binomio, idx);
        }, '7'));

        tr.appendChild(crearInputCell('number', miembro.presionInicio, (v) => {
            miembro.presionInicio = parseFloat(v) || 0;
            recalcularFila(binomio, idx);
        }, 'bar'));

        tr.appendChild(crearInputCell('number', miembro.presionFinal, (v) => {
            miembro.presionFinal = parseFloat(v) || 0;
            recalcularFila(binomio, idx);
        }, 'bar'));

        // Consumo de Bares (calculado)
        const tdConsumoBares = document.createElement('td');
        tdConsumoBares.className = 'calc-cell consumo-bares';
        tdConsumoBares.textContent = '-';
        tr.appendChild(tdConsumoBares);

        // Litros Consumidos (calculado)
        const tdLitrosCons = document.createElement('td');
        tdLitrosCons.className = 'calc-cell litros-consumidos';
        tdLitrosCons.textContent = '-';
        tr.appendChild(tdLitrosCons);

        // Litros/Minuto (calculado)
        const tdLitrosMin = document.createElement('td');
        tdLitrosMin.className = 'calc-cell litros-minuto';
        tdLitrosMin.textContent = '-';
        tr.appendChild(tdLitrosMin);

        // Autonomía Restante (calculado)
        const tdAutonomia = document.createElement('td');
        tdAutonomia.className = 'calc-cell autonomia';
        tdAutonomia.textContent = '-';
        tr.appendChild(tdAutonomia);

        // Tiempo para la Reserva (calculado)
        const tdReserva = document.createElement('td');
        tdReserva.className = 'calc-cell reserva';
        tdReserva.textContent = '-';
        tr.appendChild(tdReserva);
    });

    // Columna 9 — Cronómetro (rowspan 2)
    const tdCrono = document.createElement('td');
    tdCrono.className = 'crono-cell';
    tdCrono.rowSpan = 2;
    const inputCrono = document.createElement('input');
    inputCrono.type = 'text';
    inputCrono.className = 'crono-display';
    inputCrono.value = formatTime(0);
    inputCrono.addEventListener('change', () => {
        const ms = parseTime(inputCrono.value);
        if (ms !== null) {
            pausarCrono(binomio);
            binomio.crono.acumuladoMs = ms;
            inputCrono.value = formatTime(ms);
            recalcularBinomio(binomio);
        } else {
            inputCrono.value = formatTime(getCronoMs(binomio));
        }
    });
    tdCrono.appendChild(inputCrono);
    tr1.appendChild(tdCrono);

    // Columna 10 — Botones Crono (rowspan 2)
    const tdBotones = document.createElement('td');
    tdBotones.rowSpan = 2;
    tdBotones.innerHTML = `
        <div class="crono-buttons">
            <button class="btn btn-start btn-small">Inicio</button>
            <button class="btn btn-pause btn-small">Pausa</button>
            <button class="btn btn-reset btn-small">Reset</button>
        </div>
    `;
    const [btnStart, btnPause, btnReset] = tdBotones.querySelectorAll('button');
    btnStart.addEventListener('click', () => iniciarCrono(binomio, inputCrono));
    btnPause.addEventListener('click', () => pausarCrono(binomio));
    btnReset.addEventListener('click', () => resetCrono(binomio, inputCrono));
    tr1.appendChild(tdBotones);

    tbody.appendChild(tr1);
    tbody.appendChild(tr2);
}

function crearInputCell(type, value, onChange, placeholder = '') {
    const td = document.createElement('td');
    const input = document.createElement('input');
    input.type = type;
    input.value = value;
    input.placeholder = placeholder;
    if (type === 'number') {
        input.step = 'any';
        input.min = '0';
    }
    input.addEventListener('input', () => onChange(input.value));
    td.appendChild(input);
    return td;
}

// ---------- Recálculos ----------
function recalcularFila(binomio, idx) {
    const miembro = binomio.miembros[idx];
    const fila = document.querySelectorAll(`tr[data-binomio-id="${binomio.id}"]`)[idx];
    if (!fila) return;

    const pi = parseFloat(miembro.presionInicio) || 0;
    const pf = parseFloat(miembro.presionFinal) || 0;
    const litros = parseFloat(miembro.litrosBotella) || 0;

    const consumoBares = pi - pf;
    const litrosConsumidos = consumoBares * litros;
    const minutos = getCronoMs(binomio) / 60000;
    const litrosMinuto = minutos > 0 ? litrosConsumidos / minutos : 0;

    fila.querySelector('.consumo-bares').textContent = pi && pf ? consumoBares.toFixed(0) : '-';
    fila.querySelector('.litros-consumidos').textContent = pi && pf ? litrosConsumidos.toFixed(0) : '-';
    fila.querySelector('.litros-minuto').textContent = (pi && pf && minutos > 0) ? litrosMinuto.toFixed(2) : '-';

    // Autonomía restante = aire que queda en botella / consumo por minuto
    const litrosRestantes = pf * litros;
    const msAutonomia = litrosMinuto > 0 ? (litrosRestantes / litrosMinuto) * 60000 : 0;
    fila.querySelector('.autonomia').textContent =
        (pf > 0 && litrosMinuto > 0) ? formatTime(Math.round(msAutonomia)) : '-';

    // Tiempo para la Reserva = aire por encima del umbral de 55 bar / consumo
    const celdaReserva = fila.querySelector('.reserva');
    if (pf > 0 && litrosMinuto > 0) {
        if (pf <= presionReserva) {
            celdaReserva.textContent = 'EN RESERVA';
        } else {
            const litrosHastaReserva = (pf - presionReserva) * litros;
            const msHastaReserva = (litrosHastaReserva / litrosMinuto) * 60000;
            celdaReserva.textContent = formatTime(Math.round(msHastaReserva));
        }
    } else {
        celdaReserva.textContent = '-';
    }
}

function recalcularBinomio(binomio) {
    binomio.miembros.forEach((_, idx) => recalcularFila(binomio, idx));
}

// ---------- Cronómetro ----------
function getCronoMs(binomio) {
    let total = binomio.crono.acumuladoMs;
    if (binomio.crono.corriendo) {
        total += Date.now() - binomio.crono.startTime;
    }
    return total;
}

function iniciarCrono(binomio, inputDisplay) {
    if (binomio.crono.corriendo) return;
    binomio.crono.corriendo = true;
    binomio.crono.startTime = Date.now();
    binomio.crono.intervalId = setInterval(() => {
        inputDisplay.value = formatTime(getCronoMs(binomio));
        recalcularBinomio(binomio);
    }, 50); // refresca 20 veces por segundo
}

function pausarCrono(binomio) {
    if (!binomio.crono.corriendo) return;
    binomio.crono.acumuladoMs += Date.now() - binomio.crono.startTime;
    binomio.crono.startTime = null;
    clearInterval(binomio.crono.intervalId);
    binomio.crono.intervalId = null;
    binomio.crono.corriendo = false;
}

function resetCrono(binomio, inputDisplay) {
    pausarCrono(binomio);
    binomio.crono.acumuladoMs = 0;
    inputDisplay.value = formatTime(0);
    recalcularBinomio(binomio);
}

function formatTime(totalMs) {
    if (totalMs < 0) totalMs = 0;
    const totalCs = Math.floor(totalMs / 10);
    const cs = totalCs % 100;
    const totalSec = Math.floor(totalCs / 100);
    const s = totalSec % 60;
    const m = Math.floor(totalSec / 60) % 60;
    const h = Math.floor(totalSec / 3600);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function parseTime(texto) {
    // Acepta HH:MM:SS o HH:MM:SS.cc
    const match = texto.trim().match(/^(\d{1,2}):(\d{1,2}):(\d{1,2})(?:\.(\d{1,2}))?$/);
    if (!match) return null;
    const h = parseInt(match[1], 10);
    const m = parseInt(match[2], 10);
    const s = parseInt(match[3], 10);
    const cs = match[4] ? parseInt(match[4].padEnd(2, '0'), 10) : 0;
    if (m >= 60 || s >= 60 || cs >= 100) return null;
    return ((h * 3600 + m * 60 + s) * 100 + cs) * 10;
}

// ---------- Eliminar / Reset ----------
function eliminarBinomio(id) {
    if (!confirm('¿Eliminar este binomio?')) return;
    const binomio = state.binomios.find(b => b.id === id);
    if (binomio) pausarCrono(binomio);
    state.binomios = state.binomios.filter(b => b.id !== id);
    document.querySelectorAll(`tr[data-binomio-id="${id}"]`).forEach(tr => tr.remove());
    renumerarBinomios();
}

function renumerarBinomios() {
    state.binomios.forEach((b, i) => {
        b.numero = i + 1;
        const filas = document.querySelectorAll(`tr[data-binomio-id="${b.id}"]`);
        const color = PALETA_COLORES[(b.numero - 1) % PALETA_COLORES.length];
        filas.forEach(tr => {
            tr.style.setProperty('--color-fuerte', color.fuerte);
            tr.style.setProperty('--color-suave', color.suave);
        });
        if (filas[0]) {
            const cell = filas[0].querySelector('.binomio-cell div');
            if (cell) cell.textContent = b.numero;
        }
    });
}

function resetAll() {
    if (!confirm('¿Reiniciar toda la tabla? Se perderán todos los datos.')) return;
    state.binomios.forEach(b => pausarCrono(b));
    state.binomios = [];
    state.nextId = 1;
    document.getElementById('tableBody').innerHTML = '';
    for (let i = 0; i < INITIAL_BINOMIOS; i++) addBinomio();
}

// ---------- Exportar ----------
function obtenerDatosTabla() {
    const filas = [];
    filas.push([
        'Binomio', 'Nombre', 'Litros Botella', 'Presión Inicio',
        'Presión Final', 'Consumo Bares', 'Litros Consumidos',
        'Litros/Minuto', 'Autonomía Restante Aprox',
        `Tiempo para la Reserva (${presionReserva} bar)`,
        'Cronómetro'
    ]);
    state.binomios.forEach(b => {
        b.miembros.forEach((m, idx) => {
            const pi = parseFloat(m.presionInicio) || 0;
            const pf = parseFloat(m.presionFinal) || 0;
            const litros = parseFloat(m.litrosBotella) || 0;
            const consumoBares = pi - pf;
            const litrosConsumidos = consumoBares * litros;
            const minutos = getCronoMs(b) / 60000;
            const litrosMinuto = minutos > 0 ? litrosConsumidos / minutos : 0;
            const litrosRestantes = pf * litros;
            const msAutonomia = litrosMinuto > 0 ? (litrosRestantes / litrosMinuto) * 60000 : 0;

            let textoReserva = '';
            if (pf > 0 && litrosMinuto > 0) {
                if (pf <= presionReserva) {
                    textoReserva = 'EN RESERVA';
                } else {
                    const litrosHastaReserva = (pf - presionReserva) * litros;
                    const msHastaReserva = (litrosHastaReserva / litrosMinuto) * 60000;
                    textoReserva = formatTime(Math.round(msHastaReserva));
                }
            }

            filas.push([
                idx === 0 ? b.numero : '',
                m.nombre,
                litros,
                pi || '',
                pf || '',
                (pi && pf) ? consumoBares.toFixed(0) : '',
                (pi && pf) ? litrosConsumidos.toFixed(0) : '',
                (pi && pf && minutos > 0) ? litrosMinuto.toFixed(2) : '',
                (pf > 0 && litrosMinuto > 0) ? formatTime(Math.round(msAutonomia)) : '',
                textoReserva,
                idx === 0 ? formatTime(getCronoMs(b)) : '',
            ]);
        });
    });
    return filas;
}

function exportToExcel() {
    const datos = obtenerDatosTabla();
    const ws = XLSX.utils.aoa_to_sheet(datos);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Consumo de Aire');
    const fecha = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `consumo-aire-${fecha}.xlsx`);
}

function exportToPDF() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape' });
    const datos = obtenerDatosTabla();
    doc.setFontSize(14);
    doc.text('Control de Consumo de Aire', 14, 14);
    doc.setFontSize(10);
    doc.text(`Fecha: ${new Date().toLocaleDateString('es-ES')}`, 14, 20);
    doc.autoTable({
        head: [datos[0]],
        body: datos.slice(1),
        startY: 25,
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [11, 61, 145] },
    });
    const fecha = new Date().toISOString().slice(0, 10);
    doc.save(`consumo-aire-${fecha}.pdf`);
}

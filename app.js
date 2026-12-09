// Test Transportista — web estática. Datos en data/datos.js (window.DATOS), generado por preparar_web.py
// preguntas: [tema, enunciado, [A,B,C,D], correcta(0-3), norma, codigo]
// explicaciones: { codigo: { p, c, e, a? } }
// temario: [{ id: "1E03", tema, titulo, md, preguntas }]
// extra: [{ id, tema, titulo, md }] — temario Extra: lo de las preguntas falladas, explicado (extra/*.md)
// casos (data/casos.js, se carga al entrar en Práctico): [tema, enunciado, [8 opciones], correcta(0-7), norma, codigo]
// explicaciones de los casos: { codigo: { p: qué se pregunta, r: razonamiento, o: [8 notas], c: clave, a?: aviso } }
// Progreso: con sesión iniciada, cada respuesta se guarda en Supabase (tabla respuestas, ver supabase.sql).

const TEMAS = ["Derecho civil", "Derecho mercantil", "Derecho social", "Derecho fiscal",
  "Gestión comercial y financiera", "Acceso al mercado", "Normas y formalidades técnicas", "Seguridad vial"];
const LETRAS = "ABCD";
const TAMANOS = [10, 25, 50, 100];

let PREG = [], EXPL = {}, TEMARIO = [], EXTRA = [], test = null, tamano = 25, modoTest = "todas";  // modoTest: "todas" | "nuevas" | "fallos"
const app = document.getElementById("app");

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const barajar = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sinTildes = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const miles = n => n.toLocaleString("es-ES", { useGrouping: true });
// % de puntos como en el examen oficial: cada acierto +1, cada fallo −⅓; se aprueba con el 60 %
const notaPct = (a, f) => a + f ? Math.max(a - f / 3, 0) / (a + f) * 100 : 0;
const claseNota = p => p >= 60 ? "ok" : "ko";

// Iconos (trazo, heredan color)
const ico = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  ok: ico('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  ko: ico('<path d="M6 6l12 12M18 6L6 18"/>'),
  chev: ico('<path d="M9 6l6 6-6 6"/>').replace("<svg", '<svg class="chev"'),
  atras: ico('<path d="M15 6l-6 6 6 6"/>'),
  lupa: ico('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>'),
  libro: ico('<path d="M4 5.5A1.5 1.5 0 015.5 4H11v16H5.5A1.5 1.5 0 014 18.5zM20 5.5A1.5 1.5 0 0018.5 4H13v16h5.5a1.5 1.5 0 001.5-1.5z"/>'),
  play: ico('<path d="M8 5.5v13l10-6.5z"/>'),
  aviso: ico('<path d="M12 4l9 16H3zM12 10v4M12 17.5v.01"/>'),
  ayuda: ico('<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 014.8.9c0 1.7-2.4 2.2-2.4 3.8M12 17.2v.01"/>'),
  diana: ico('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".5"/>'),
};

/* ---------- Progreso (Supabase, un solo usuario con enlace privado) ---------- */
// Sin usuario ni contraseña: una clave privada que llega en el enlace personal (#clave=...) y se guarda en el
// navegador. En Supabase sólo hay funciones que exigen esa clave (ver supabase.sql).
// PROG: codigo -> { a: aciertos, f: fallos, p: pendiente (por repasar), r: aciertos seguidos desde el último fallo }
// Una pregunta fallada sale de "por repasar" al acertarla 2 veces seguidas (igual que la función registrar de supabase.sql).
const ACIERTOS_PARA_SALIR = 2;
// CPROG: lo mismo para los casos prácticos, con códigos "C1A02001" (van a las mismas tablas, pero no cuentan en las gráficas del test)
let sb = null, conectado = false, PROG = new Map(), CPROG = new Map(), progresoCargado = false, subiendo = false;
const esCaso = c => c[0] === "C";
const CLAVE = "tt-clave", COLA = "tt-cola";  // clave privada y respuestas aún no subidas (p. ej. sin conexión)
const leerLS = (k, def) => { try { return localStorage.getItem(k) ?? def; } catch { return def; } };
const escribirLS = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
const leerCola = () => { try { return JSON.parse(leerLS(COLA, "[]")); } catch { return []; } };
const guardarCola = c => escribirLS(COLA, JSON.stringify(c));
const clave = () => leerLS(CLAVE, "");
const pendientes = () => PREG.filter(q => PROG.get(q[5])?.p);

function iniciarCuenta() {
  // ¿Se ha abierto el enlace personal? (#clave=...) → se guarda y se quita de la barra de direcciones
  const m = location.hash.match(/^#clave=([\w-]+)/);
  if (m) { escribirLS(CLAVE, m[1]); history.replaceState(null, "", location.pathname + location.search + "#inicio"); }
  const cfg = window.CONFIG || {};
  if (!window.supabase || !cfg.SUPABASE_URL || cfg.SUPABASE_URL.startsWith("TU_")) return;
  sb = supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY, { auth: { persistSession: false } });
  window.addEventListener("online", subirCola);
  if (clave()) { conectado = true; marcarCuenta(); cargarProgreso(m ? "Dispositivo vinculado: tus fallos se guardarán." : ""); }
}

async function cargarProgreso(aviso) {
  PROG.clear(); CPROG.clear(); progresoCargado = false;
  try {
    for (let desde = 0; ; desde += 1000) {  // Supabase devuelve como mucho 1000 filas por consulta
      const { data, error } = await sb.rpc("mi_progreso", { p_clave: clave() }).range(desde, desde + 999);
      if (error) {
        if (/Clave incorrecta/.test(error.message)) { desvincular(); return toast("El enlace no es válido. Vuelve a abrir tu enlace personal."); }
        toast("No se pudo cargar tu progreso: " + error.message); break;
      }
      data.forEach(r => (esCaso(r.codigo) ? CPROG : PROG).set(r.codigo, { a: r.aciertos, f: r.fallos, p: r.pendiente, r: r.racha ?? 0 }));
      if (data.length < 1000) break;
    }
  } catch { toast("Sin conexión: tus respuestas se guardarán cuando vuelva internet."); }
  leerCola().forEach(r => aplicar(r.codigo, r.ok));  // respuestas hechas sin conexión que aún no se subieron
  progresoCargado = true; marcarCuenta(); refrescar();
  if (aviso) toast(aviso);
  subirCola();
}

function desvincular() { escribirLS(CLAVE, null); conectado = false; PROG.clear(); CPROG.clear(); progresoCargado = false; marcarCuenta(); refrescar(); }

function aplicar(codigo, ok) {
  const mapa = esCaso(codigo) ? CPROG : PROG, r = mapa.get(codigo) || { a: 0, f: 0, p: false, r: 0 };
  if (ok) { r.a++; r.r = (r.r || 0) + 1; r.p = r.p && r.r < ACIERTOS_PARA_SALIR; }
  else { r.f++; r.r = 0; r.p = true; }
  mapa.set(codigo, r);
}

function registrar(codigo, ok) {
  if (!conectado) return;
  aplicar(codigo, ok);
  guardarCola([...leerCola(), { codigo, ok }]);
  subirCola();
}

async function subirCola() {
  if (!conectado || subiendo) return;
  subiendo = true;
  try {
    let cola = leerCola();
    while (cola.length) {
      const { error } = await sb.rpc("registrar", { p_clave: clave(), p_codigo: cola[0].codigo, p_ok: cola[0].ok });
      if (error) { if (navigator.onLine) toast("No se pudo guardar una respuesta: " + error.message); break; }
      cola = leerCola().slice(1); guardarCola(cola);
    }
  } catch { /* sin conexión: se reintenta al volver la red */ }
  subiendo = false;
}

// Repinta la vista actual salvo en mitad de un test
function refrescar() { if (location.hash !== "#test" && location.hash !== "#practico/caso") router(); }
function marcarCuenta() { document.querySelector(".nav-cuenta")?.classList.toggle("conectado", conectado); }

let toastT;
function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg; t.classList.add("ver");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("ver"), 3500);
}

function vistaCuenta() {
  if (!sb) return pintar(`
    <section class="hero"><div class="eyebrow">Progreso</div><h1>Guardar tus fallos</h1>
      <p class="sub">${window.supabase ? "La conexión con Supabase aún no está configurada (web/config.js)."
        : "No hay conexión a internet: puedes hacer tests, pero no se guardarán tus fallos."}</p></section>`);
  if (conectado) return vistaProgreso();
  pintar(`
    <section class="hero"><div class="eyebrow">Progreso</div><h1>Vincula este dispositivo</h1>
      <p class="sub">Abre tu <b>enlace personal</b> en este dispositivo (una sola vez) y tus fallos se guardarán aquí y en los demás.
        También puedes pegar tu clave privada:</p></section>
    <div class="card">
      <form id="f-clave" class="form-cuenta">
        <label class="campo">Clave privada<input type="password" id="c-clave" autocomplete="off" required></label>
        <div class="acciones"><button class="btn primario" type="submit">Vincular</button></div>
      </form>
    </div>`);
  document.getElementById("f-clave").onsubmit = e => {
    e.preventDefault();
    escribirLS(CLAVE, document.getElementById("c-clave").value.trim().replace(/^.*#clave=/, ""));
    conectado = true; marcarCuenta(); location.hash = "inicio";
    cargarProgreso("Dispositivo vinculado: tus fallos se guardarán.");
  };
}

function vistaFallos() {
  if (!conectado) { location.hash = "progreso"; return; }
  const pend = pendientes().sort((x, y) => PROG.get(y[5]).f - PROG.get(x[5]).f);
  pintar(`
    <section class="hero"><div class="eyebrow">Mis fallos</div><h1>Preguntas por repasar</h1>
      <p class="sub">Las que has fallado. Para que una salga de esta lista tienes que acertarla ${ACIERTOS_PARA_SALIR} veces seguidas.</p></section>
    ${!progresoCargado ? `<p class="vacio">Cargando tu progreso…</p>` : !pend.length
      ? `<div class="card"><p class="vacio">No tienes fallos pendientes. ¡Bien hecho!</p></div>` : `
    <div class="card">
      <div class="form">
        <label class="campo">Tema
          <select id="fa-tema"><option value="-1">Todos los temas (${pend.length})</option>
            ${TEMAS.map((t, i) => { const n = pend.filter(q => q[0] === i).length;
              return n ? `<option value="${i}">${i + 1}. ${t} (${n})</option>` : ""; }).join("")}</select></label>
        <button class="btn primario" id="fa-test">${I.play}Test de fallos</button>
      </div>
    </div>
    <div class="card" id="fa-lista"></div>`}`);
  if (!pend.length) return;
  const sel = document.getElementById("fa-tema");
  const lista = () => {
    const tm = +sel.value, qs = pend.filter(q => tm < 0 || q[0] === tm);
    document.getElementById("fa-lista").innerHTML = `<h2>${qs.length} pregunta${qs.length === 1 ? "" : "s"}</h2>` +
      qs.slice(0, 200).map(q => fichaPregunta(q, undefined, PROG.get(q[5]))).join("") +
      (qs.length > 200 ? `<p class="vacio">Mostrando las 200 más falladas.</p>` : "");
  };
  sel.onchange = lista; lista();
  document.getElementById("fa-test").onclick = () => empezar(+sel.value, tamano, "fallos");
}

function cargar() {
  // data/datos.js (generado por preparar_web.py) define window.DATOS; así la web abre con doble clic, sin servidor
  if (!window.DATOS) {
    app.innerHTML = `<div class="card"><h2>No se encontraron los datos</h2>
      <p>Falta <code>data/datos.js</code>. Ejecuta <code>python preparar_web.py</code> en la carpeta del proyecto.</p></div>`;
    return;
  }
  PREG = DATOS.preguntas; EXPL = DATOS.explicaciones; TEMARIO = DATOS.temario || []; EXTRA = DATOS.extra || [];
  iniciarCuenta();
  window.addEventListener("hashchange", router);
  router();
}

// Pinta una vista con una entrada suave (sólo al navegar, no en acciones repetitivas)
function pintar(html) {
  app.classList.remove("entrar", "teclado");
  tooltipProg?.classList.remove("ver");
  app.innerHTML = html;
  void app.offsetWidth;  // reinicia la animación
  app.classList.add("entrar");
  window.scrollTo(0, 0);
}

function router() {
  const [vista, arg] = (location.hash.slice(1) || "inicio").split("/");
  document.querySelectorAll("[data-nav]").forEach(a => a.classList.toggle("activo", a.dataset.nav === vista));
  if (vista === "test" && test) return pintarPregunta(true);
  if (vista === "buscar") return vistaBuscar();
  if (vista === "progreso" || vista === "cuenta") return vistaCuenta();
  if (vista === "fallos") return vistaFallos();
  if (vista === "temario") return arg === undefined ? vistaTemario() : vistaTemaTemario(+arg);
  if (vista === "extra") return arg === undefined ? vistaTemario(true) : vistaTemaTemario(+arg, true);
  if (vista === "practico") return vistaPractico(arg);
  vistaInicio();
}

/* ---------- Progreso: gráficas por día y por tema ---------- */
// HIST: filas de mi_historial { dia: "AAAA-MM-DD", tema: "1A".."1H", aciertos, fallos } (agregadas en Supabase)
let HIST = null, rangoProg = 30, tooltipProg = null;
const RANGOS = [[7, "7 días"], [30, "30 días"], [0, "Todo"]];
const fechaISO = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fechaCorta = iso => new Date(iso + "T12:00").toLocaleDateString("es-ES", { day: "numeric", month: "short" });

async function cargarHistorial() {
  await subirCola();  // que entren las últimas respuestas antes de leer
  const filas = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await sb.rpc("mi_historial", { p_clave: clave() }).range(desde, desde + 999);
    if (error) throw error;
    filas.push(...data.filter(r => !esCaso(r.tema)));
    if (data.length < 1000) break;
  }
  return filas;
}

function vistaProgreso() {
  const vals = [...PROG.values()], a = vals.reduce((s, r) => s + r.a, 0), f = vals.reduce((s, r) => s + r.f, 0);
  const pend = pendientes().length;
  pintar(`
    <section class="hero"><div class="eyebrow">Progreso</div><h1>Tu evolución</h1>
      <p class="sub">Cómo te va día a día y en qué temas fallas más.</p></section>
    <div class="card">
      <div class="kpis kpis-4">
        <div class="kpi"><b>${miles(PROG.size)}</b><span>preguntas vistas</span></div>
        <div class="kpi"><b style="color:var(--ok)">${miles(a)}</b><span>aciertos</span></div>
        <div class="kpi"><b style="color:var(--ko)">${miles(f)}</b><span>fallos</span></div>
        <div class="kpi"><b>${miles(pend)}</b><span>por repasar</span></div>
      </div>
      ${a + f ? `<div class="kpis" style="grid-template-columns:repeat(2,1fr);margin-top:10px">
        <div class="kpi"><b>${Math.round(a / (a + f) * 100)}%</b><span>de acierto</span></div>
        <div class="kpi"><b style="color:var(--${claseNota(notaPct(a, f))})">${Math.round(notaPct(a, f))}%</b><span>de puntos · ${notaPct(a, f) >= 60 ? "aprobarías" : "suspenderías"} (60 %)</span></div>
      </div>` : ""}
    </div>
    <div class="card">
      <div class="prog-cab"><h2 style="margin:0">Por día</h2>
        <div class="segmento" role="radiogroup">${RANGOS.map(([n, t]) =>
          `<button role="radio" aria-checked="${n === rangoProg}" class="${n === rangoProg ? "on" : ""}" data-rango="${n}">${t}</button>`).join("")}</div></div>
      <div class="graf-titulo">% de acierto y de puntos <span class="ley"><i style="background:var(--accent)"></i>Acierto <i style="background:var(--warn)"></i>Puntos <i class="ley-raya"></i>Aprobado (60 %)</span></div>
      <div class="grafico" id="g-acierto"><p class="vacio">Cargando…</p></div>
      <div class="graf-titulo">Respuestas <span class="ley"><i style="background:var(--ok)"></i>Aciertos <i style="background:var(--ko)"></i>Fallos</span></div>
      <div class="grafico" id="g-volumen"></div>
    </div>
    <div class="card"><h2>Por tema <span class="norma" style="font-weight:400" id="prog-rango"></span></h2><div id="prog-temas"></div></div>
    <div class="card"><h2>Practicar por tema</h2>
      <p class="norma" style="margin:0 0 12px">Elige el tema y qué preguntas quieres: las que aún no has contestado, mezcladas o solo las falladas.</p>
      ${TEMAS.map((t, i) => `<div class="fila-practica"><div class="fp-tema"><span class="num-tema">${i + 1}</span><b>${t}</b></div>
        ${botonesModo(i)}</div>`).join("")}</div>
    <div class="acciones" style="justify-content:center">
      ${pend ? `<a class="btn" href="#fallos">${I.diana}Mis fallos</a>` : ""}
      <button class="btn fantasma" id="desvincular">Desvincular este dispositivo</button>
    </div>`);
  app.querySelectorAll("[data-tema]").forEach(b => b.onclick = () => empezar(+b.dataset.tema, tamano, b.dataset.modo));
  document.getElementById("desvincular").onclick = () => {
    if (confirm("¿Desvincular este dispositivo? Tus fallos siguen guardados; para volver a vincularlo abre otra vez tu enlace personal.")) desvincular();
  };
  app.querySelectorAll("[data-rango]").forEach(b => b.onclick = () => {
    rangoProg = +b.dataset.rango;
    app.querySelectorAll("[data-rango]").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); });
    pintarGraficas();
  });
  if (HIST) pintarGraficas();
  cargarHistorial().then(h => { HIST = h; if (document.getElementById("g-acierto")) pintarGraficas(); })
    .catch(e => { const g = document.getElementById("g-acierto"); if (g && !HIST) g.innerHTML = `<p class="vacio">No se pudo cargar el historial (${esc(e.message || e)}).</p>`; });
}

// Días del periodo elegido, con aciertos/fallos totales y por tema
function datosPeriodo() {
  const hoy = new Date(), porDia = new Map();
  HIST.forEach(r => {
    const d = porDia.get(r.dia) || { a: 0, f: 0 };
    d.a += +r.aciertos; d.f += +r.fallos; porDia.set(r.dia, d);
  });
  let inicio = new Date(hoy); inicio.setDate(hoy.getDate() - ((rangoProg || 1) - 1));
  if (!rangoProg) { const primero = HIST.map(r => r.dia).sort()[0]; inicio = primero ? new Date(primero + "T12:00") : hoy; }
  const dias = [];
  for (const d = new Date(inicio); fechaISO(d) <= fechaISO(hoy); d.setDate(d.getDate() + 1)) {
    const iso = fechaISO(d); dias.push({ iso, ...(porDia.get(iso) || { a: 0, f: 0 }) });
  }
  const desde = dias[0]?.iso || fechaISO(hoy);
  const temas = TEMAS.map((nombre, i) => ({ i, nombre, a: 0, f: 0 }));
  HIST.filter(r => r.dia >= desde).forEach(r => {
    const t = temas["ABCDEFGH".indexOf(r.tema[1])]; if (t) { t.a += +r.aciertos; t.f += +r.fallos; }
  });
  return { dias, temas };
}

function pintarGraficas() {
  const gA = document.getElementById("g-acierto"), gV = document.getElementById("g-volumen");
  if (!gA || !HIST) return;
  const { dias, temas } = datosPeriodo();
  document.getElementById("prog-rango").textContent = rangoProg ? `· últimos ${rangoProg} días` : "· desde el principio";
  if (!dias.some(d => d.a + d.f)) {
    gA.innerHTML = `<p class="vacio">Aún no hay respuestas en este periodo.</p>`; gV.innerHTML = "";
  } else {
    gA.innerHTML = graficoLinea(dias, gA.clientWidth);
    gV.innerHTML = graficoBarras(dias, gV.clientWidth);
    [gA, gV].forEach(g => activarTooltip(g, dias));
  }
  pintarTemasProgreso(temas);
}

// Geometría común: margen izquierdo para el eje, una columna por día
function ejeX(n, W) { const l = 34, r = 8, paso = (W - l - r) / n; return { l, r, paso, x: i => l + (i + .5) * paso }; }
function etiquetasX(dias, ex, H) {
  const idx = dias.length <= 7 ? dias.map((_, i) => i) : [0, Math.floor((dias.length - 1) / 2), dias.length - 1];
  return [...new Set(idx)].map(i => `<text x="${ex.x(i)}" y="${H - 6}" class="g-eje" text-anchor="middle">${fechaCorta(dias[i].iso)}</text>`).join("");
}

function graficoLinea(dias, W) {
  const H = 170, t = 10, b = 24, ex = ejeX(dias.length, W), y = v => t + (1 - v / 100) * (H - t - b);
  const grid = [0, 50, 100].map(v => `<line x1="${ex.l}" x2="${W - ex.r}" y1="${y(v)}" y2="${y(v)}" class="g-grid"/>
    <text x="${ex.l - 6}" y="${y(v) + 4}" class="g-eje" text-anchor="end">${v}%</text>`).join("");
  const serie = (fn, cl) => {
    const pts = dias.map((d, i) => d.a + d.f ? [ex.x(i), y(fn(d))] : null).filter(Boolean);
    return (pts.length > 1 ? `<polyline points="${pts.map(p => p.join(",")).join(" ")}" class="g-linea ${cl}"/>` : "") +
      pts.map(([px, py]) => `<circle cx="${px}" cy="${py}" r="4" class="g-punto ${cl}"/>`).join("");
  };
  const aprobado = `<line x1="${ex.l}" x2="${W - ex.r}" y1="${y(60)}" y2="${y(60)}" class="g-aprobado"/>`;
  return `<svg width="${W}" height="${H}" role="img" aria-label="Porcentaje de acierto y de puntos por día">${grid}${aprobado}
    ${serie(d => notaPct(d.a, d.f), "nota")}${serie(d => d.a / (d.a + d.f) * 100, "")}
    ${etiquetasX(dias, ex, H)}<line class="g-cruz" y1="${t}" y2="${H - b}" x1="0" x2="0"/></svg>`;
}

function graficoBarras(dias, W) {
  const H = 150, t = 10, b = 24, ex = ejeX(dias.length, W);
  const max = Math.max(...dias.map(d => d.a + d.f)), tope = Math.max(4, Math.ceil(max / 4) * 4);
  const y = v => t + (1 - v / tope) * (H - t - b), ancho = Math.max(2, Math.min(26, ex.paso * .62));
  const grid = [0, tope / 2, tope].map(v => `<line x1="${ex.l}" x2="${W - ex.r}" y1="${y(v)}" y2="${y(v)}" class="g-grid"/>
    <text x="${ex.l - 6}" y="${y(v) + 4}" class="g-eje" text-anchor="end">${v}</text>`).join("");
  const barras = dias.map((d, i) => {
    if (!(d.a + d.f)) return "";
    const x0 = ex.x(i) - ancho / 2, hA = y(0) - y(d.a), hF = y(0) - y(d.f), sep = d.a && d.f ? 2 : 0;
    return `${d.a ? `<rect x="${x0}" y="${y(d.a)}" width="${ancho}" height="${hA}" rx="2" fill="var(--ok)"/>` : ""}
      ${d.f ? `<rect x="${x0}" y="${y(d.a) - hF - sep}" width="${ancho}" height="${Math.max(hF, 1)}" rx="2" fill="var(--ko)"/>` : ""}`;
  }).join("");
  return `<svg width="${W}" height="${H}" role="img" aria-label="Aciertos y fallos por día">${grid}${barras}
    ${etiquetasX(dias, ex, H)}<line class="g-cruz" y1="${t}" y2="${H - b}" x1="0" x2="0"/></svg>`;
}

// Tooltip compartido: al pasar por un día muestra fecha, % de acierto, aciertos y fallos
function activarTooltip(g, dias) {
  const svg = g.querySelector("svg"), cruz = svg.querySelector(".g-cruz"), ex = ejeX(dias.length, svg.width.baseVal.value);
  if (!tooltipProg) { tooltipProg = document.createElement("div"); tooltipProg.className = "g-tooltip"; document.body.appendChild(tooltipProg); }
  const ocultar = () => { tooltipProg.classList.remove("ver"); cruz.style.opacity = 0; };
  const mover = e => {
    const r = svg.getBoundingClientRect(), i = Math.floor((e.clientX - r.left - ex.l) / ex.paso);
    if (i < 0 || i >= dias.length) return ocultar();
    const d = dias[i], tot = d.a + d.f;
    cruz.setAttribute("x1", ex.x(i)); cruz.setAttribute("x2", ex.x(i)); cruz.style.opacity = 1;
    tooltipProg.innerHTML = `<b>${fechaCorta(d.iso)}</b>${tot ? `${Math.round(d.a / tot * 100)}% de acierto · ${Math.round(notaPct(d.a, d.f))}% de puntos<br>
      <span class="t-ok">✓ ${d.a}</span> · <span class="t-ko">✗ ${d.f}</span>` : "Sin respuestas"}`;
    tooltipProg.style.left = Math.min(Math.max(r.left + ex.x(i), 80), innerWidth - 80) + "px";
    tooltipProg.style.top = (r.top + scrollY - 8) + "px";
    tooltipProg.classList.add("ver");
  };
  svg.addEventListener("pointermove", mover);
  svg.addEventListener("pointerdown", mover);
  svg.addEventListener("pointerleave", ocultar);
}

function pintarTemasProgreso(temas) {
  const con = temas.filter(t => t.a + t.f).sort((x, y) => notaPct(x.a, x.f) - notaPct(y.a, y.f));
  const sin = temas.filter(t => !(t.a + t.f));
  document.getElementById("prog-temas").innerHTML = (con.map(t => {
    const tot = t.a + t.f, pct = Math.round(t.a / tot * 100), nota = Math.round(notaPct(t.a, t.f));
    return `<div class="pt-fila">
        <div class="pt-cab"><span class="num-tema">${t.i + 1}</span><span class="pt-nombre">${t.nombre}</span>
          <span class="pt-pct" style="color:var(--${claseNota(nota)})">${nota}% puntos</span></div>
        <div class="barra-avance"><i style="width:${pct}%;background:var(--ok)"></i><i style="width:${100 - pct}%;background:var(--ko)"></i></div>
        <div class="tema-meta"><b>${pct}%</b> acierto · ${miles(t.f)} fallo${t.f === 1 ? "" : "s"} de ${miles(tot)} respuestas · ${nota >= 60 ? "aprobarías" : "suspenderías"}</div>
      </div>`;
  }).join("") || `<p class="vacio">Aún no hay respuestas en este periodo.</p>`) +
    (sin.length && con.length ? `<p class="norma">Sin respuestas en este periodo: ${sin.map(t => t.nombre).join(", ")}.</p>` : "");
}

let redimT;
window.addEventListener("resize", () => {
  clearTimeout(redimT);
  redimT = setTimeout(() => { if (/^#(progreso|cuenta)/.test(location.hash)) pintarGraficas(); }, 150);
});

/* ---------- Inicio ---------- */
// Botones para empezar un test de un tema: no contestadas, mezcladas o solo falladas (con su número de preguntas).
// Sin progreso vinculado solo se puede hacer el test mezclado.
function botonesModo(tema, primario) {
  const qs = PREG.filter(q => q[0] === tema);
  if (!conectado) return `<button class="btn mini${primario ? " primario" : ""}" data-tema="${tema}" data-modo="todas">${I.play}Practicar</button>`;
  const nuevas = qs.filter(q => !PROG.has(q[5])).length, fallos = qs.filter(q => PROG.get(q[5])?.p).length;
  return `<div class="modos" role="group" aria-label="Qué preguntas">${[["nuevas", "No contestadas", nuevas], ["todas", "Mezcladas", qs.length], ["fallos", "Falladas", fallos]]
    .map(([m, txt, n]) => `<button class="modo${primario && m === "todas" ? " primario" : ""}" data-tema="${tema}" data-modo="${m}"
      ${n ? "" : "disabled"} title="${txt}: ${miles(n)} preguntas"><b>${txt}</b><span>${miles(n)}</span></button>`).join("")}</div>`;
}

function tarjetaTema(i, modo) {
  const n = PREG.filter(q => q[0] === i).length, eps = (modo === "extra" ? EXTRA : TEMARIO).filter(e => e.tema === i).length;
  const nFall = modo === "extra" ? EXTRA.filter(e => e.tema === i).reduce((s, e) => s + falladasExtra(e).length, 0) : 0;
  const estudiar = eps ? `<a class="btn mini" href="#temario/${i}">${I.libro}Temario</a>` : "";
  const acciones = modo === "temario" || modo === "extra"
    ? (eps ? `<a class="btn mini primario" href="#${modo}/${i}">${I.libro}Estudiar</a>` : "")
    : `${botonesModo(i)}${estudiar}`;
  return `<div class="tema">
      <div class="tema-cab"><span class="num-tema">${i + 1}</span>
        <div><div class="tema-nombre">${TEMAS[i]}</div>
          <div class="tema-meta">${modo === "extra" ? `${miles(nFall)} preguntas falladas` : `${miles(n)} preguntas`}${eps ? ` · ${eps} epígrafes` : ""}</div></div></div>
      ${avanceTema(i, n)}
      ${(modo === "temario" || modo === "extra") && !eps ? `<div><span class="insignia gris">Pendiente</span></div>` : ""}
      <div class="acciones">${acciones}</div></div>`;
}

function vistaInicio() {
  const cuenta = TEMAS.map((_, i) => PREG.filter(q => q[0] === i).length), pend = pendientes();
  pintar(`
    <section class="hero">
      <div class="eyebrow">Examen de competencia profesional</div>
      <h1>Prepara el examen de transportista</h1>
      <p class="sub">Preguntas oficiales con la respuesta explicada y un ejemplo práctico. Practica por temas y repasa el temario.</p>
      <div class="stats">
        <span class="chip"><b>${miles(PREG.length)}</b> preguntas</span>
        <span class="chip"><b>${TEMAS.length}</b> temas</span>
        <span class="chip"><b>${TEMARIO.length}</b> epígrafes de temario</span>
      </div>
    </section>
    <div class="card">
      <h2>Nuevo test</h2>
      <div class="form">
        <label class="campo">Tema
          <select id="f-tema"><option value="-1">Todos los temas</option>
            ${TEMAS.map((t, i) => `<option value="${i}">${i + 1}. ${t} (${miles(cuenta[i])})</option>`).join("")}</select></label>
        <div class="campo">Preguntas
          <div class="segmento" role="radiogroup">${TAMANOS.map(n =>
            `<button role="radio" aria-checked="${n === tamano}" class="${n === tamano ? "on" : ""}" data-n="${n}">${n}</button>`).join("")}</div></div>
      </div>
      <div class="campo" style="margin-top:14px">Qué preguntas
        <div class="segmento" id="f-modo" role="radiogroup">${[["nuevas", "No contestadas"], ["todas", "Mezcladas"], ["fallos", "Falladas"]]
          .map(([m, txt]) => `<button role="radio" aria-checked="${m === modoTest}" class="${m === modoTest ? "on" : ""}" data-modo="${m}"
            ${!conectado && m !== "todas" ? "disabled" : ""}>${txt} <span class="seg-n" data-n-modo="${m}"></span></button>`).join("")}</div>
        ${conectado ? "" : `<span class="norma" style="margin:6px 0 0">Para elegir «No contestadas» o «Falladas», vincula este dispositivo con tu enlace personal (en Progreso).</span>`}</div>
      <div class="acciones"><button class="btn primario" id="empezar">${I.play}Empezar test</button></div>
    </div>
    ${conectado ? graficoAvance(pend.length) : sb ? `<div class="card fila-fallos">
        <span class="fallos-ico">${I.diana}</span>
        <div><h2 style="margin:0">Guarda tus fallos</h2>
          <div class="norma" style="margin:2px 0 0">Abre tu enlace personal en este dispositivo para guardar las preguntas que falles.</div></div>
        <a class="btn" href="#progreso">Vincular</a>
      </div>` : ""}
    <h2 style="margin-top:28px">Temas</h2>
    <div class="temas-grid">${TEMAS.map((_, i) => tarjetaTema(i)).join("")}</div>`);
  // segmentos: número de preguntas y (con progreso) qué preguntas
  const segmento = (sel, alElegir) => app.querySelectorAll(sel).forEach(b => b.onclick = () => {
    alElegir(b);
    b.parentNode.querySelectorAll("button").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); });
  });
  segmento("[data-n]", b => tamano = +b.dataset.n);
  segmento("#f-modo [data-modo]", b => modoTest = b.dataset.modo);
  const modo = () => conectado ? modoTest : "todas";
  // números de cada opción según el tema elegido en el desplegable
  const fTema = document.getElementById("f-tema");
  const contar = () => {
    const t = +fTema.value, qs = PREG.filter(q => t < 0 || q[0] === t);
    const n = { todas: qs.length, nuevas: qs.filter(q => !PROG.has(q[5])).length, fallos: qs.filter(q => PROG.get(q[5])?.p).length };
    app.querySelectorAll("[data-n-modo]").forEach(e => e.textContent = conectado || e.dataset.nModo === "todas" ? miles(n[e.dataset.nModo]) : "");
  };
  fTema.onchange = contar; contar();
  document.getElementById("empezar").onclick = () => empezar(+document.getElementById("f-tema").value, tamano, modo());
  app.querySelectorAll("[data-tema]").forEach(b => b.onclick = () => empezar(+b.dataset.tema, tamano, b.dataset.modo));
}

// Barra de avance de un tema: acertadas / por repasar / sin responder + % respondido y % de acierto
function avanceTema(i, n) {
  if (!conectado || !progresoCargado) return "";
  const qs = PREG.filter(q => q[0] === i), vistas = qs.filter(q => PROG.has(q[5])).length;
  const mal = qs.filter(q => PROG.get(q[5])?.p).length, bien = vistas - mal;
  const pc = x => x / n * 100, acierto = vistas ? Math.round(bien / vistas * 100) : 0;
  return `<div class="tema-avance" title="Acertadas ${bien} · Por repasar ${mal} · Sin responder ${n - vistas}">
      <div class="barra-avance"><i style="width:${pc(bien)}%;background:var(--ok)"></i><i style="width:${pc(mal)}%;background:var(--ko)"></i></div>
      <div class="tema-meta">${vistas ? `<b>${Math.round(pc(vistas))}%</b> respondido · <b>${acierto}%</b> acierto · <b style="color:var(--${claseNota(notaPct(bien, mal))})">${Math.round(notaPct(bien, mal))}%</b> puntos` : "Sin empezar"}</div>
    </div>`;
}

// Tarjeta "Tu avance": anillo con acertadas / por repasar / sin responder + leyenda con cifras
function graficoAvance(nPend) {
  if (!progresoCargado) return `<div class="card"><h2 style="margin:0">Tu avance</h2><p class="norma">Cargando tu progreso…</p></div>`;
  const total = PREG.length, vistas = PREG.filter(q => PROG.has(q[5])).length, sin = total - vistas, bien = vistas - nPend;
  const segs = [
    { n: bien, color: "var(--ok)", txt: "Acertadas" },
    { n: nPend, color: "var(--ko)", txt: "Por repasar" },
    { n: sin, color: "var(--line-strong)", txt: "Sin responder" },
  ];
  // anillo SVG: cada porción es un arco (stroke-dasharray) con 2px de separación entre porciones
  const R = 42, C = 2 * Math.PI * R, hueco = segs.filter(s => s.n).length > 1 ? 2 : 0;
  let acum = 0;
  const arcos = segs.map(s => {
    const largo = s.n / total * C, d = Math.max(largo - hueco, 0);
    const arco = s.n ? `<circle r="${R}" cx="50" cy="50" fill="none" stroke="${s.color}" stroke-width="12"
      stroke-dasharray="${d} ${C - d}" stroke-dashoffset="${-acum}"><title>${s.txt}: ${miles(s.n)} (${Math.round(s.n / total * 100)}%)</title></circle>` : "";
    acum += largo; return arco;
  }).join("");
  const pct = Math.round(vistas / total * 100);
  return `<div class="card avance">
      <svg class="donut" viewBox="0 0 100 100" role="img" aria-label="Respondidas ${miles(vistas)} de ${miles(total)}">
        <g transform="rotate(-90 50 50)">${arcos}</g>
        <text x="50" y="49" class="donut-num">${pct}%</text><text x="50" y="62" class="donut-txt">respondidas</text>
      </svg>
      <div class="avance-info">
        <h2 style="margin:0 0 10px">Tu avance</h2>
        <ul class="leyenda">${segs.map(s => `<li><i style="background:${s.color}"></i>${s.txt}<b>${miles(s.n)}</b></li>`).join("")}</ul>
        <div class="acciones" style="margin-top:14px">
          ${nPend ? `<a class="btn" href="#fallos">${I.diana}Repasar fallos (${miles(nPend)})</a>` : ""}
        </div>
      </div>
    </div>`;
}

// tema: -1 = todos, 0-7 = un tema, o un código de epígrafe ("1E03") para preguntas de ese epígrafe
// modo: "todas", "nuevas" (nunca respondidas) o "fallos" (por repasar)
function empezar(tema, num, modo = "todas") {
  const pool = barajar(PREG.filter(q => (typeof tema === "string" ? q[5].startsWith(tema) : tema < 0 || q[0] === tema)
    && (modo === "fallos" ? PROG.get(q[5])?.p : modo === "nuevas" ? !PROG.has(q[5]) : true)));
  if (!pool.length) return toast(modo === "fallos" ? "No tienes fallos pendientes en ese tema."
    : modo === "nuevas" ? "¡Ya has respondido todas las preguntas de ese tema!" : "No hay preguntas.");
  test = { tema, num, modo, preguntas: pool.slice(0, num), i: 0, respuestas: [] };
  if (location.hash === "#test") pintarPregunta(true);
  else location.hash = "test";  // el router la pinta
}

/* ---------- Test ---------- */
function nombreTest() {
  const t = typeof test.tema === "string" ? `Epígrafe ${test.tema.slice(2)}` : test.tema < 0 ? "Todos los temas" : TEMAS[test.tema];
  return test.modo === "fallos" ? `Falladas · ${t}` : test.modo === "nuevas" ? `No contestadas · ${t}` : t;
}

// conAnimacion: true al entrar en el test; "clic" al pasar con el ratón (sólo avanza la barra); false con teclado (nada animado)
function pintarPregunta(conAnimacion) {
  if (test.i >= test.preguntas.length) return pintarResumen();
  const q = test.preguntas[test.i], n = test.preguntas.length;
  const aciertos = test.respuestas.filter(r => r.ok).length, fallos = test.respuestas.length - aciertos;
  const html = `
    <div class="test-cab">
      <span class="contador"><b>${test.i + 1}</b> / ${n} · ${esc(nombreTest())}</span>
      <div class="marcador"><span class="m-ok">${I.ok}${aciertos}</span><span class="m-ko">${I.ko}${fallos}</span></div>
    </div>
    <div class="progreso"><i style="transform:scaleX(${(conAnimacion === "clic" ? test.i - 1 : test.i) / n})"></i></div>
    <div class="card">
      <div class="pregunta-meta"><span class="etiqueta">${TEMAS[q[0]]}</span><span class="codigo">${esc(q[5])}</span>
        <button class="btn primario mini sig-arriba" id="sig-arriba" hidden></button></div>
      <div class="enunciado">${esc(q[1])}</div>
      <div class="opciones">${q[2].map((o, k) => `<button class="opcion" data-k="${k}">
        <span class="letra">${LETRAS[k]}</span><span>${esc(o)}</span></button>`).join("")}</div>
      <div id="tras"></div>
    </div>
    <div class="acciones" style="justify-content:center"><button class="btn fantasma mini" id="salir">Terminar test</button></div>`;
  if (conAnimacion === true) pintar(html);
  else { app.classList.remove("entrar"); app.innerHTML = html; window.scrollTo(0, 0); }
  // la barra avanza desde la posición anterior
  requestAnimationFrame(() => { const b = app.querySelector(".progreso i"); if (b) b.style.transform = `scaleX(${test.i / n})`; });
  app.querySelectorAll(".opcion").forEach(b => b.onclick = () => responder(+b.dataset.k, false));
  document.getElementById("salir").onclick = () => { test.preguntas = test.preguntas.slice(0, test.respuestas.length); pintarResumen(); };
  if (test.respuestas[test.i]) mostrarCorreccion();  // si se repinta una pregunta ya respondida
}

function responder(k, porTeclado) {
  if (test.respuestas.length > test.i) return;  // ya respondida
  const q = test.preguntas[test.i];
  test.respuestas.push({ q, elegida: k, ok: k === q[3] });
  registrar(q[5], k === q[3]);  // se guarda en Supabase (si el dispositivo está vinculado)
  app.classList.toggle("teclado", porTeclado);  // con teclado: sin animaciones
  mostrarCorreccion();
}

function mostrarCorreccion() {
  const { q, elegida: k, ok } = test.respuestas[test.i];
  app.querySelectorAll(".opcion").forEach((b, j) => {
    b.disabled = true;
    if (j === q[3]) b.classList.add("correcta");
    else if (j === k) b.classList.add("elegida-mal");
  });
  const aciertos = test.respuestas.filter(r => r.ok).length;
  app.querySelector(".m-ok").innerHTML = I.ok + aciertos;
  app.querySelector(".m-ko").innerHTML = I.ko + (test.respuestas.length - aciertos);
  const ultima = test.i + 1 >= test.preguntas.length;
  document.getElementById("tras").innerHTML = `<div class="tras">
    <div class="resultado ${ok ? "ok" : "ko"}">${ok ? `${I.ok}¡Correcto!` : `${I.ko}Incorrecto · la correcta es la ${LETRAS[q[3]]}`}
      ${ok && PROG.get(q[5])?.p ? `<span class="racha">${PROG.get(q[5]).r} de ${ACIERTOS_PARA_SALIR} para quitarla de tus fallos</span>` : ""}</div>
    ${ok  // si aciertas, la explicación queda plegada por si quieres verla
      ? `<details class="ver-expl"><summary>${I.chev}Ver explicación</summary><div class="cuerpo">${explicacion(q)}</div></details>`
      : explicacion(q)}
    <div class="siguiente-fila"><span class="atajo">Pulsa <kbd>Enter</kbd> para continuar</span>
      <button class="btn primario" id="sig">${ultima ? "Ver resultado" : "Siguiente"}</button></div></div>`;
  document.getElementById("sig").onclick = () => siguiente(false);
  // segundo botón, arriba a la derecha, para no tener que bajar hasta el final de la explicación
  const arriba = document.getElementById("sig-arriba");
  arriba.textContent = ultima ? "Ver resultado" : "Siguiente";
  arriba.hidden = false;
  arriba.onclick = () => siguiente(false);
  document.getElementById("sig").focus({ preventScroll: true });
}

function siguiente(porTeclado) { test.i++; pintarPregunta(porTeclado ? false : "clic"); }

function explicacion(q) {
  const x = EXPL[q[5]];
  if (!x) return `<p class="norma">Sin explicación disponible. Norma: ${esc(q[4])}</p>`;
  return `<div class="expl">
      <p><b>QUÉ SE PREGUNTA</b>${esc(x.p || "")}</p>
      <p><b>POR QUÉ ES LA CORRECTA</b>${esc(x.c || "")}</p>
      <p><b>EJEMPLO</b>${esc(x.e || "")}</p></div>
    ${x.a ? `<div class="aviso">${I.aviso.replace("<svg", '<svg width="18" height="18" style="flex:none;margin-top:2px"')}<span>${esc(x.a)}</span></div>` : ""}
    <div class="norma">Norma: ${esc(q[4])}</div>`;
}

// Corrección como en el examen oficial: cada acierto suma 1, cada fallo resta 1/3 y se aprueba con el 60 % de los puntos
const PENALIZACION = 1 / 3, NOTA_APROBADO = 0.6;
const decimal = (x, d = 2) => x.toLocaleString("es-ES", { maximumFractionDigits: d });

function pintarResumen() {
  const r = test.respuestas, ok = r.filter(x => x.ok).length, mal = r.filter(x => !x.ok);
  const total = r.length, puntos = Math.max(ok - mal.length * PENALIZACION, 0), necesarios = total * NOTA_APROBADO;
  const nota = total ? puntos / total * 100 : 0, pct = Math.round(nota), aprobado = total > 0 && puntos >= necesarios - 1e-9;
  const color = aprobado ? "var(--ok)" : "var(--ko)";
  const frase = !total ? "No has respondido ninguna pregunta." : aprobado
    ? (nota >= 80 ? "¡Muy bien! Vas preparado." : "Aprobado, pero repasa las falladas.")
    : `Te faltan ${decimal(necesarios - puntos)} puntos para aprobar. Toca repasar.`;
  pintar(`
    <a class="volver" href="#inicio">${I.atras.replace("<svg", '<svg width="16" height="16"')}Inicio</a>
    <h1>Resultado</h1>
    <p class="sub">${esc(nombreTest())} · ${frase}${conectado && mal.length ? " Tus fallos quedan guardados en «Mis fallos»." : ""}</p>
    <div class="card resumen">
      <div class="anillo" style="--p:${pct};--color:${color}"><div><div><b>${pct}%</b><span>de los puntos</span></div></div></div>
      <div>
        ${total ? `<div class="veredicto ${aprobado ? "ok" : "ko"}">${aprobado ? `${I.ok}APROBADO` : `${I.ko}SUSPENDIDO`}
          <span>${decimal(puntos)} de ${total} puntos · necesitas ${decimal(necesarios)} (60 %)</span></div>` : ""}
        <div class="kpis">
          <div class="kpi"><b style="color:var(--ok)">${ok}</b><span>correctas (+1)</span></div>
          <div class="kpi"><b style="color:var(--ko)">${mal.length}</b><span>falladas (−⅓)</span></div>
          <div class="kpi"><b>${total}</b><span>respondidas</span></div>
        </div>
        <p class="norma" style="margin:10px 0 0">Como en el examen oficial: cada fallo resta ⅓ de punto y se aprueba con el 60 % de los puntos.</p>
        <div class="acciones">
          <button class="btn primario" id="otra">${I.play}Otro test igual</button>
          ${mal.length ? `<button class="btn" id="repetir">Repetir las falladas (${mal.length})</button>` : ""}
        </div>
      </div>
    </div>
    ${mal.length ? `<div class="card"><h2>Preguntas falladas</h2>${mal.map(x => fichaPregunta(x.q, x.elegida)).join("")}</div>` : ""}`);
  document.getElementById("otra").onclick = () => empezar(test.tema, test.num, test.modo);
  if (mal.length) document.getElementById("repetir").onclick = () => {
    test = { tema: test.tema, num: test.num, modo: test.modo, preguntas: barajar(mal.map(x => x.q)), i: 0, respuestas: [] };
    pintarPregunta(true);
  };
}

// Pregunta desplegable con la correcta (y la elegida, si se pasa) + explicación; veces = registro de PROG (fallos y racha)
function fichaPregunta(q, elegida, veces) {
  const marca = elegida !== undefined ? `<span class="veces">Marcaste ${LETRAS[elegida]}</span>`
    : veces ? `<span class="veces">Fallada ${veces.f}×${veces.r ? ` · ${veces.r}/${ACIERTOS_PARA_SALIR} ✓` : ""}</span>` : `<span class="codigo">${esc(q[5])}</span>`;
  return `<details class="fallo"><summary>
      ${marca}
      <span class="texto">${esc(q[1])}</span>${I.chev}</summary>
    <div class="cuerpo"><div class="opciones" style="margin-bottom:12px">
      ${q[2].map((o, k) => `<div class="opcion ${k === q[3] ? "correcta" : k === elegida ? "elegida-mal" : ""}">
        <span class="letra">${LETRAS[k]}</span><span>${esc(o)}</span></div>`).join("")}</div>
      ${explicacion(q)}</div></details>`;
}

/* ---------- Temario ---------- */
// Preguntas falladas de un epígrafe de Extra: las de la copia guardada al crear el temario + las que falles después
function falladasExtra(e) {
  const cods = new Set(e.fallos || []);
  PROG.forEach((r, c) => { if (r.f > 0 && c.startsWith(e.id)) cods.add(c); });
  return PREG.filter(q => cods.has(q[5]));
}

// Lista de las preguntas falladas con su respuesta correcta, al final de cada epígrafe de Extra
// Respuestas como «Todas son correctas» no se entienden solas: entonces se muestran las cuatro opciones
const REMITE = /respuestas|anteriores|todas|todos|ninguna|ninguno|apartados|son correctas|son válidas/i;
function listaFalladas(qs) {
  if (!qs.length) return "";
  return `<details class="falladas"><summary>${I.chev}Las ${qs.length} preguntas que fallaste de este epígrafe</summary>
    <ol>${qs.map(q => `<li><span class="fq">${esc(q[1])}</span>${REMITE.test(q[2][q[3]])
      ? `<span class="fo">${q[2].map((o, k) => `<span${k === q[3] ? ' class="fr"' : ""}>${k === q[3] ? I.ok : ""}${LETRAS[k]}) ${esc(o)}</span>`).join("")}</span>`
      : `<span class="fr">${I.ok}${esc(q[2][q[3]])}</span>`}</li>`).join("")}</ol></details>`;
}

function vistaTemario(extra) {
  pintar(extra ? `
    <section class="hero">
      <div class="eyebrow">Temario Extra</div>
      <h1>Tu temario de fallos</h1>
      <p class="sub">Un temario distinto al oficial, escrito a partir de las ${miles(EXTRA.reduce((s, e) => s + falladasExtra(e).length, 0))} preguntas que has fallado: solo lo que se te resiste, explicado con palabras sencillas. Debajo de cada epígrafe tienes las preguntas falladas con su respuesta correcta.</p>
    </section>
    <div class="temas-grid">${TEMAS.map((_, i) => tarjetaTema(i, "extra")).join("")}</div>` : `
    <section class="hero">
      <div class="eyebrow">Temario</div>
      <h1>Lo que tienes que saber</h1>
      <p class="sub">Resumen en formato chuleta de todo lo que se pregunta, organizado por temas y epígrafes. Lee un epígrafe y haz su test.</p>
    </section>
    <div class="temas-grid">${TEMAS.map((_, i) => tarjetaTema(i, "temario")).join("")}</div>`);
}

// Cuántas preguntas del epígrafe has respondido (si hay progreso); así se ve qué epígrafes ya has trabajado
function metaEpigrafe(e) {
  if (!conectado || !progresoCargado) return `<span class="ep-meta">${e.preguntas} preg.</span>`;
  const qs = PREG.filter(q => q[5].startsWith(e.id)), vistas = qs.filter(q => PROG.has(q[5])).length;
  const pct = qs.length ? vistas / qs.length * 100 : 0;
  return `<span class="ep-meta ep-prog${vistas ? " empezado" : ""}${vistas === qs.length ? " completo" : ""}"
      title="${vistas} de ${qs.length} preguntas respondidas">
      <span class="ep-barra"><i style="width:${pct}%"></i></span>${vistas === qs.length ? `${I.ok}` : ""}${vistas}/${qs.length}</span>`;
}

// Esquema visual del tema (PDF de repaso), aparte de los epígrafes
function tarjetaEsquema(tema) {
  const x = (DATOS.esquemas || []).find(e => e.tema === tema);
  if (!x) return "";
  return `<div class="esquema-tema">
      <div class="esq-ico">${I.libro}</div>
      <div class="esq-txt"><b>Esquema visual del tema</b>
        <span>Todo lo que cae en los test en gráficos, tablas y diagramas, con todos los números en una hoja y las trampas típicas.</span></div>
      <div class="esq-acc">
        ${x.html ? `<a class="btn mini primario" href="${x.html}" target="_blank" rel="noopener">Ver esquema</a>` : ""}
        <a class="btn mini" href="${x.pdf}" download>Descargar PDF (${String(x.mb).replace(".", ",")} MB)</a>
      </div>
      ${x.video ? `<div class="esq-video"><div class="ep-extra">${I.play}Vídeo resumen de todo el tema (con ejemplos)</div>
        <video class="ep-vid" controls preload="none" playsinline poster="${x.poster}" src="${x.video}"></video></div>` : ""}
      ${x.fallos ? `<div class="esq-video"><div class="ep-extra">${I.diana}${x.fallos_titulo || "Tus preguntas falladas, una a una (lo que no sale en el resumen)"}</div>
        <video class="ep-vid" controls preload="none" playsinline poster="${x.fallos_poster}" src="${x.fallos}"></video></div>` : ""}
    </div>`;
}

function vistaTemaTemario(tema, extra) {
  const eps = (extra ? EXTRA : TEMARIO).filter(e => e.tema === tema);
  pintar(`
    <a class="volver" href="#${extra ? "extra" : "temario"}">${I.atras.replace("<svg", '<svg width="16" height="16"')}${extra ? "Temario Extra" : "Temario"}</a>
    <div class="eyebrow">${extra ? "Extra · " : ""}Tema ${tema + 1}</div>
    <h1>${TEMAS[tema] || "Tema"}</h1>
    <p class="sub">${extra ? `${eps.length} epígrafes · ${miles(eps.reduce((s, e) => s + falladasExtra(e).length, 0))} preguntas falladas` : `${eps.length} epígrafes · ${miles(eps.reduce((s, e) => s + e.preguntas, 0))} preguntas cubiertas`}</p>
    <div class="acciones" style="margin:0 0 20px">
      ${botonesModo(tema, true)}
      <button class="btn mini" id="abrir-todo">Desplegar todo</button>
    </div>
    ${extra ? "" : tarjetaEsquema(tema)}
    ${eps.map(e => `
      <details class="epigrafe"><summary><span class="ep-num">${e.id.slice(2)}</span>
          <span class="ep-tit">${esc(e.titulo)}</span>${!extra && (e.video || e.extras) ? `<span class="ep-video" title="Tiene vídeo">${I.play}${(e.video ? 1 : 0) + (e.extras || []).length > 1 ? "Vídeos" : "Vídeo"}</span>` : ""}${extra ? `<span class="ep-meta">${falladasExtra(e).length} fallos</span>` : metaEpigrafe(e)}${I.chev}</summary>
        <div class="apuntes-caja">${!extra && e.video ? `<video class="ep-vid" controls preload="none" playsinline poster="${e.poster}" src="${e.video}"></video>` : ""}${(extra ? [] : e.extras || []).map(x => `
          <div class="ep-extra">${I.play}${esc(x.titulo)}</div><video class="ep-vid" controls preload="none" playsinline poster="${x.poster}" src="${x.video}"></video>`).join("")}<div class="apuntes">${markdown(e.md)}</div>${extra ? listaFalladas(falladasExtra(e)) : ""}
          <div class="acciones"><button class="btn mini" data-test="${e.id}">${I.play}Test de este epígrafe (10)</button></div></div>
      </details>`).join("") || `<p class="vacio">Este tema aún no tiene temario.</p>`}`);
  app.querySelectorAll("[data-test]").forEach(b => b.onclick = () => empezar(b.dataset.test, 10));
  app.querySelectorAll("[data-tema]").forEach(b => b.onclick = () => empezar(+b.dataset.tema, tamano, b.dataset.modo));
  // Al plegar un epígrafe, pausa su vídeo
  app.querySelectorAll("details.epigrafe").forEach(d => d.addEventListener("toggle", () => {
    if (!d.open) d.querySelectorAll("video").forEach(v => v.pause());
  }));
  const abrir = document.getElementById("abrir-todo");
  abrir.onclick = () => {
    const todos = [...app.querySelectorAll("details.epigrafe")], abiertos = todos.every(d => d.open);
    todos.forEach(d => d.open = !abiertos);
    abrir.textContent = abiertos ? "Desplegar todo" : "Plegar todo";
  };
}

// Markdown mínimo: ## / ### títulos, "- " viñetas (con sangría = subviñeta), **negrita**
function markdown(md) {
  const fmt = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  let html = "", lista = false;
  for (const linea of md.split("\n")) {
    const m = linea.match(/^(\s*)[-*] (.*)$/);
    if (m) {
      if (!lista) { html += "<ul>"; lista = true; }
      html += `<li${m[1].length >= 2 ? ' class="sub"' : ""}>${fmt(m[2])}</li>`;
      continue;
    }
    if (lista) { html += "</ul>"; lista = false; }
    if (linea.startsWith("### ")) html += `<h4>${fmt(linea.slice(4))}</h4>`;
    else if (linea.startsWith("## ")) html += `<h3>${fmt(linea.slice(3))}</h3>`;
    else if (linea.trim()) html += `<p>${fmt(linea)}</p>`;
  }
  return html + (lista ? "</ul>" : "");
}

/* ---------- Buscar ---------- */
function vistaBuscar() {
  pintar(`
    <section class="hero">
      <div class="eyebrow">Buscar</div>
      <h1>Encuentra cualquier pregunta</h1>
      <p class="sub">Por palabras del enunciado o de las respuestas, o por código (p. ej. 1A01001). No importan las tildes.</p>
    </section>
    <div class="card">
      <div class="form buscar">
        <label class="campo">Texto<span class="buscador">${I.lupa}<input type="search" id="b-txt" placeholder="p. ej. tacógrafo" autofocus></span></label>
        <label class="campo">Tema<select id="b-tema"><option value="-1">Todos</option>
          ${TEMAS.map((t, i) => `<option value="${i}">${i + 1}. ${t}</option>`).join("")}</select></label>
      </div>
    </div>
    <div class="card" id="b-res"></div>`);
  const txt = document.getElementById("b-txt"), tema = document.getElementById("b-tema");
  const filtrar = () => {
    const t = sinTildes(txt.value.trim()), tm = +tema.value;
    const res = PREG.filter(q => (tm < 0 || q[0] === tm) &&
      (!t || q[5].toLowerCase() === t || sinTildes(q[1] + " " + q[2].join(" ")).includes(t)));
    document.getElementById("b-res").innerHTML = !t && tm < 0
      ? `<p class="vacio">Escribe algo o elige un tema.</p>`
      : `<h2>${miles(res.length)} resultado${res.length === 1 ? "" : "s"}</h2>` +
        (res.slice(0, 100).map(q => fichaPregunta(q)).join("") || `<p class="vacio">Nada encontrado.</p>`) +
        (res.length > 100 ? `<p class="vacio">Mostrando las 100 primeras. Afina la búsqueda.</p>` : "");
  };
  let t0; txt.oninput = () => { clearTimeout(t0); t0 = setTimeout(filtrar, 200); };
  tema.onchange = filtrar; filtrar();
}

/* ---------- Práctico: casos oficiales del Ministerio, como la 2.ª prueba del examen en Cataluña ---------- */
// Resolució VPD/990/2022: 4 supuestos al azar con 8 respuestas, 2 horas, +50 por acierto y −⅓ de 50 por error.
// Para aprobar: 50 % en cada prueba y 240 de 400 en total. La norma solo penaliza los errores: en blanco no resta.
const LETRAS_CASO = "ABCDEFGH", SIM_CASOS = 4, SIM_SEGUNDOS = 2 * 3600, CASOS_SESION = 10;
const PUNTOS_CASO = 50, PENALIZA_CASO = PUNTOS_CASO / 3, MIN_PRUEBA = 100, MIN_TOTAL = 240;
const DOGC_EXAMEN = "https://dogc.gencat.cat/ca/document-del-dogc/?documentId=925284";
const DOGC_SEDES = "https://dogc.gencat.cat/ca/document-del-dogc/?documentId=1035545";
const BANCO_CASOS = "https://www.transportes.gob.es/transporte-terrestre/examenes-y-formacion/competencia-profesional/casos-practicos-mercancias";
// pract: { modo: "practica" | "simulacro", tema, filtro, casos, i, resp: [opción elegida], fin, finReloj }
let CASOS = null, pract = null, relojT = null;
const enCurso = () => pract && !pract.fin;
const progCaso = c => CPROG.get("C" + c[5]);
const explCaso = c => window.CASOS_EXPL?.[c[5]];
const nombreSesion = () => pract.modo === "simulacro" ? "Simulacro" : pract.tema < 0 ? "Todos los temas" : TEMAS[pract.tema];

function vistaPractico(arg) {
  cargarAyuda();
  if (CASOS) return arg === "caso" && pract ? (pract.fin ? pintarResumenCasos() : pintarCaso(true)) : pintarPractico();
  if (window.CASOS) { CASOS = window.CASOS; return vistaPractico(arg); }
  pintar(`<p class="cargando">Cargando casos prácticos…</p>`);
  const s = document.createElement("script");
  s.src = "data/casos.js?" + (document.querySelector('script[src*="app.js?"]')?.src.split("?")[1] || "");
  s.onload = () => { if (location.hash.startsWith("#practico")) vistaPractico(arg); };
  s.onerror = () => pintar(`<div class="card"><h2>No se pudieron cargar los casos</h2><p>Comprueba la conexión y vuelve a intentarlo.</p></div>`);
  document.head.appendChild(s);
}

// ayuda.js (botón AYUDA): se carga en segundo plano al entrar en Práctico
function cargarAyuda() {
  if (window.AYUDA_FICHAS || document.getElementById("js-ayuda")) return;
  const s = document.createElement("script");
  s.id = "js-ayuda";
  s.src = "ayuda.js?" + (document.querySelector('script[src*="app.js?"]')?.src.split("?")[1] || "");
  s.onload = () => { const p = document.getElementById("ayuda-panel"); if (p && !p.hidden) p.innerHTML = ayudaCaso(pract.casos[pract.i]); };
  s.onerror = () => s.remove();  // se reintenta la próxima vez
  document.head.appendChild(s);
}

function pintarPractico() {
  const hechos = CASOS.filter(progCaso).length, pend = CASOS.filter(c => progCaso(c)?.p).length;
  const continuar = enCurso() ? `<a class="btn primario" href="#practico/caso">${I.play}Continuar ${pract.modo === "simulacro" ? "el simulacro" : "la práctica"}</a>` : "";
  pintar(`
    <section class="hero">
      <div class="eyebrow">Práctico · Examen en Barcelona</div>
      <h1>Supuestos prácticos</h1>
      <p class="sub">Estudia la segunda prueba con los casos del banco oficial del Ministerio: al responder ves al momento la solución y por qué cada respuesta es correcta o no.</p>
      <div class="stats">
        <span class="chip"><b>${miles(CASOS.length)}</b> casos de mercancías</span>
        <span class="chip">Banco actualizado el <b>08-04-2026</b></span>
        ${conectado ? `<span class="chip"><b>${miles(hechos)}</b> hechos · <b>${miles(pend)}</b> por repasar</span>` : ""}
      </div>
    </section>
    <div class="card">
      <h2>Vídeo: cómo se hacen los cálculos</h2>
      <p class="norma" style="margin:0 0 14px">10 casos reales resueltos número a número: indemnización por pérdida, tacógrafo, IVA, módulos, balance, umbral de rentabilidad y costes fijos (9:50).</p>
      <video class="ep-vid" controls preload="none" playsinline poster="videos/practico-calculos.jpg" src="videos/practico-calculos.mp4"></video>
    </div>
    <div class="card">
      <h2>Modo estudio</h2>
      <p class="norma" style="margin:0 0 14px">Sesiones de hasta ${CASOS_SESION} casos de todos los temas, sin límite de tiempo y con la corrección después de cada uno.</p>
      <div class="acciones" style="margin:0">${continuar}<button class="btn${continuar ? "" : " primario"}" id="estudiar">${I.libro}Empezar a estudiar</button></div>
    </div>
    <h2 style="margin-top:28px">Estudiar por temas</h2>
    <div class="temas-grid">${TEMAS.map((_, i) => tarjetaCasos(i)).join("")}</div>
    <details class="card cp-plegable"><summary>Cómo es la prueba en Cataluña${I.chev}</summary>
      <div class="kpis" style="margin-top:14px">
        <div class="kpi"><b>${SIM_CASOS}</b><span>casos, con 8 respuestas cada uno</span></div>
        <div class="kpi"><b>2 h</b><span>como máximo</span></div>
        <div class="kpi"><b>200</b><span>puntos en total</span></div>
      </div>
      <div class="kpis" style="margin-top:10px">
        <div class="kpi"><b style="color:var(--ok)">+50</b><span>por acierto</span></div>
        <div class="kpi"><b style="color:var(--ko)">−16,67</b><span>por fallo</span></div>
        <div class="kpi"><b>0</b><span>en blanco</span></div>
      </div>
      <ul class="cp-datos">
        <li><b>Para aprobar:</b> al menos ${MIN_PRUEBA} de 200 aquí, ${MIN_PRUEBA} de 200 en el test y ${MIN_TOTAL} de 400 entre las dos pruebas.</li>
        <li><b>Si dudas:</b> responder al azar entre las 8 opciones resta de media. Compensa si descartas hasta quedarte con 3; con 4 queda en empate.</li>
        <li><b>Cómo es:</b> por ordenador, y la aplicación elige los casos al azar de su banco. Debes llegar 30 minutos antes.</li>
        <li><b>Dónde, en 2026:</b> av. Josep Tarradellas, 2-6, Barcelona.</li>
        <li><b>Calculadora:</b> la resolución no la menciona. Pregunta si la facilitan o si puedes llevar la tuya.</li>
      </ul>
      <p class="norma">Fuentes: <a href="${DOGC_EXAMEN}" target="_blank" rel="noopener">Resolució VPD/990/2022</a>, <a href="${DOGC_SEDES}" target="_blank" rel="noopener">Resolució TER/96/2026</a> y <a href="${BANCO_CASOS}" target="_blank" rel="noopener">banco del Ministerio</a>. El Ministerio avisa de que sus casos son informativos y pueden cambiar.</p>
      <h3 class="cp-sim">¿Quieres probarte en condiciones de examen?</h3>
      <p class="norma" style="margin:0 0 12px">${SIM_CASOS} casos al azar y 2 horas, y la nota solo al terminar.</p>
      ${enCurso() && pract.modo === "simulacro" ? "" : `<button class="btn mini" id="simulacro">${I.diana}Hacer un simulacro</button>`}
    </details>`);
  const b = document.getElementById("simulacro");
  if (b) b.onclick = empezarSimulacro;
  document.getElementById("estudiar").onclick = () => empezarCasos(-1, conectado && CASOS.some(c => !progCaso(c)) ? "nuevas" : "todas");
  app.querySelectorAll("[data-casos]").forEach(x => x.onclick = () => empezarCasos(+x.dataset.casos, x.dataset.modo));
}

function tarjetaCasos(i) {
  const qs = CASOS.filter(c => c[0] === i), nuevos = qs.filter(c => !progCaso(c)).length, fallos = qs.filter(c => progCaso(c)?.p).length;
  return `<div class="tema">
      <div class="tema-cab"><span class="num-tema">${i + 1}</span>
        <div><div class="tema-nombre">${TEMAS[i]}</div><div class="tema-meta">${miles(qs.length)} caso${qs.length === 1 ? "" : "s"}</div></div></div>
      <div class="acciones">${conectado
        ? `<div class="modos" role="group" aria-label="Qué casos">${[["nuevas", "Sin hacer", nuevos], ["todas", "Mezclados", qs.length], ["fallos", "Fallados", fallos]]
          .map(([m, txt, n]) => `<button class="modo" data-casos="${i}" data-modo="${m}" ${n ? "" : "disabled"} title="${txt}: ${miles(n)} casos"><b>${txt}</b><span>${miles(n)}</span></button>`).join("")}</div>`
        : `<button class="btn mini" data-casos="${i}" data-modo="todas">${I.play}Practicar</button>`}</div>${(PRACT_VIDEOS[i] || []).map(v => `
      <details class="cp-video"><summary>${I.play}${v.titulo}</summary>
        <video class="ep-vid" controls preload="none" playsinline poster="${v.video.replace(".mp4", ".jpg")}" src="${v.video}"></video></details>`).join("")}</div>`;
}
// Vídeos por tema del Práctico (índice del tema → lista de vídeos)
const PRACT_VIDEOS = { 3: [
  { titulo: "Vídeo 1/2: IVA, circulación, gasóleo y módulos (ejemplos 1–13, con el enunciado leído)", video: "videos/practico-tema4-parte1.mp4" },
  { titulo: "Vídeo 2/2: estimación directa, amortizaciones y Sociedades (ejemplos 14–27)", video: "videos/practico-tema4-parte2.mp4" }],
  4: [
  { titulo: "Vídeo 1/3: letras de cambio, balance y pérdidas y ganancias (ejemplos 1–12, con el enunciado leído)", video: "videos/practico-tema5-parte1.mp4" },
  { titulo: "Vídeo 2/3: pérdidas y ganancias y ratios (ejemplos 13–26)", video: "videos/practico-tema5-parte2.mp4" },
  { titulo: "Vídeo 3/3: rentabilidad, costes y facturación (ejemplos 27–40)", video: "videos/practico-tema5-parte3.mp4" }] };

function abandonarSimulacro() {
  if (!(enCurso() && pract.modo === "simulacro")) return true;
  if (!confirm("Tienes un simulacro en marcha y se perderá. ¿Quieres seguir?")) return false;
  clearInterval(relojT);
  return true;
}

function irACaso() { if (location.hash === "#practico/caso") pintarCaso(true); else location.hash = "practico/caso"; }

function empezarCasos(tema, filtro = "todas") {
  const pool = barajar(CASOS.filter(c => (tema < 0 || c[0] === tema)
    && (filtro === "fallos" ? progCaso(c)?.p : filtro === "nuevas" ? !progCaso(c) : true)));
  if (!pool.length) return toast(filtro === "fallos" ? "No tienes casos fallados en ese tema." : "Ya has hecho todos los casos de ese tema.");
  if (!abandonarSimulacro()) return;
  pract = { modo: "practica", tema, filtro, casos: pool.slice(0, CASOS_SESION), i: 0, resp: [], fin: false };
  irACaso();
}

function empezarSimulacro() {
  if (!abandonarSimulacro()) return;
  pract = { modo: "simulacro", casos: barajar([...CASOS]).slice(0, SIM_CASOS), i: 0, resp: [], fin: false, finReloj: Date.now() + SIM_SEGUNDOS * 1000 };
  clearInterval(relojT);
  relojT = setInterval(tickReloj, 1000);
  irACaso();
}

const segundosRestantes = () => Math.max(0, Math.ceil((pract.finReloj - Date.now()) / 1000));
function textoReloj() {
  const s = segundosRestantes(), dos = n => String(n).padStart(2, "0");
  return `${Math.floor(s / 3600)}:${dos(Math.floor(s / 60) % 60)}:${dos(s % 60)}`;
}
function tickReloj() {
  if (!enCurso() || pract.modo !== "simulacro") return clearInterval(relojT);
  const r = document.getElementById("cp-reloj");
  if (r) { r.textContent = textoReloj(); r.classList.toggle("poco", segundosRestantes() <= 600); }
  if (segundosRestantes() <= 0) { toast("Se ha acabado el tiempo: el simulacro se ha corregido solo."); terminarSimulacro(); }
}

function terminarSimulacro() {
  clearInterval(relojT);
  pract.fin = true;
  pract.casos.forEach((c, i) => { if (pract.resp[i] !== undefined) registrar("C" + c[5], pract.resp[i] === c[3]); });
  if (location.hash === "#practico/caso") pintarResumenCasos();
}

// Enunciado por líneas: tablas (concepto\timporte), listas ("- ") y párrafos; las cuestiones finales, resaltadas
function textoCaso(txt) {
  let html = "", grupo = "", cuestiones = false;
  const abrir = g => {
    if (g === grupo) return;
    html += ({ tabla: "</div>", lista: "</ul>" }[grupo] || "") + ({ tabla: '<div class="cp-tabla">', lista: "<ul>" }[g] || "");
    grupo = g;
  };
  for (const l of txt.split("\n")) {
    if (l.includes("\t")) { const [a, ...b] = l.split("\t"); abrir("tabla"); html += `<div><span>${esc(a)}</span><b>${esc(b.join(" "))}</b></div>`; }
    else if (l.startsWith("- ")) { abrir("lista"); html += `<li>${esc(l.slice(2))}</li>`; }
    else { abrir(""); if (/^responda a las siguientes/i.test(l)) cuestiones = true; html += `<p${cuestiones ? ' class="cp-q"' : ""}>${esc(l)}</p>`; }
  }
  abrir("");
  return html;
}

// Las partes de cada opción (A), B)...) en minúscula, para no confundirlas con la letra de la opción
const textoOpcion = o => o.split("\n").map(l => `<span class="cp-parte">${esc(l.replace(/^([A-H])\)\s*/, (_, x) => x.toLowerCase() + ") "))}</span>`).join("");

function pintarCaso(conAnimacion) {
  const { casos, i, resp, modo } = pract, c = casos[i], sim = modo === "simulacro", n = casos.length;
  const hechas = resp.slice(0, n).filter((r, k) => r !== undefined), ok = casos.filter((x, k) => !sim && resp[k] === x[3]).length;
  const html = `
    <div class="test-cab">
      <span class="contador"><b>${i + 1}</b> / ${n} · ${esc(nombreSesion())}</span>
      ${sim ? `<span class="cp-reloj" id="cp-reloj" role="timer" aria-label="Tiempo restante">${textoReloj()}</span>`
        : `<div class="marcador"><span class="m-ok">${I.ok}${ok}</span><span class="m-ko">${I.ko}${hechas.length - ok}</span></div>`}
    </div>
    <div class="progreso"><i style="transform:scaleX(${(sim ? hechas.length : i) / n})"></i></div>
    ${sim ? `<div class="cp-pasos" role="group" aria-label="Casos">${casos.map((_, k) =>
      `<button class="${k === i ? "on " : ""}${resp[k] !== undefined ? "hecho" : ""}" data-ir="${k}" aria-label="Caso ${k + 1}${resp[k] !== undefined ? ", respondido" : ""}">${k + 1}</button>`).join("")}</div>` : ""}
    <div class="card">
      <div class="pregunta-meta"><span class="etiqueta">${TEMAS[c[0]]}</span><span class="codigo">${esc(c[5])}</span>
        ${sim ? "" : `<button class="btn mini ay-btn" id="ayuda" aria-expanded="false" aria-controls="ayuda-panel">${I.ayuda}Ayuda</button>`}</div>
      <div class="cp-texto">${textoCaso(c[1])}</div>
      ${sim ? "" : `<div class="ayuda" id="ayuda-panel" hidden></div>`}
      <div class="opciones">${c[2].map((o, k) => `<button class="opcion${sim && resp[i] === k ? " elegida" : ""}" data-k="${k}" aria-pressed="${resp[i] === k}">
        <span class="letra">${LETRAS_CASO[k]}</span><span class="cp-partes">${textoOpcion(o)}</span></button>`).join("")}</div>
      <div id="tras"></div>
      ${sim ? `<div class="siguiente-fila">
        <button class="btn" id="anterior" ${i ? "" : "disabled"}>Anterior</button>
        <button class="btn primario" id="sig-sim">${i + 1 < n ? "Siguiente" : "Terminar y corregir"}</button></div>` : ""}
    </div>
    <div class="acciones" style="justify-content:center"><button class="btn fantasma mini" id="salir">${sim ? "Terminar simulacro" : "Terminar práctica"}</button></div>`;
  if (conAnimacion) pintar(html);
  else { app.classList.remove("entrar"); app.innerHTML = html; window.scrollTo(0, 0); }
  app.querySelectorAll(".opcion").forEach(b => b.onclick = () => elegirCaso(+b.dataset.k));
  document.getElementById("salir").onclick = salirCasos;
  const bAy = document.getElementById("ayuda");
  if (bAy) bAy.onclick = () => {
    const p = document.getElementById("ayuda-panel"), abrir = p.hidden;
    if (abrir) { cargarAyuda(); p.innerHTML = ayudaCaso(c); }
    p.hidden = !abrir;
    bAy.setAttribute("aria-expanded", abrir);
    bAy.classList.toggle("on", abrir);
    if (abrir) p.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
  };
  if (sim) {
    app.querySelectorAll("[data-ir]").forEach(b => b.onclick = () => { pract.i = +b.dataset.ir; pintarCaso(); });
    document.getElementById("anterior").onclick = () => { pract.i--; pintarCaso(); };
    document.getElementById("sig-sim").onclick = () => { if (pract.i + 1 < n) { pract.i++; pintarCaso(); } else salirCasos(); };
  } else if (resp[i] !== undefined) corregirCaso();
}

function elegirCaso(k) {
  const { i, casos, modo, resp } = pract;
  if (modo === "simulacro") {  // se puede cambiar, o dejar en blanco pulsando otra vez la misma
    resp[i] = resp[i] === k ? undefined : k;
    app.querySelectorAll(".opcion").forEach((b, j) => { b.classList.toggle("elegida", resp[i] === j); b.setAttribute("aria-pressed", resp[i] === j); });
    const paso = app.querySelector(`[data-ir="${i}"]`);
    paso.classList.toggle("hecho", resp[i] !== undefined);
    app.querySelector(".progreso i").style.transform = `scaleX(${resp.slice(0, casos.length).filter(r => r !== undefined).length / casos.length})`;
    return;
  }
  if (resp[i] !== undefined) return;
  resp[i] = k;
  registrar("C" + casos[i][5], k === casos[i][3]);
  pintarCaso();
}

function corregirCaso() {
  const { i, casos, resp } = pract, c = casos[i], k = resp[i], bien = k === c[3], ultima = i + 1 >= casos.length;
  app.querySelectorAll(".opcion").forEach((b, j) => {
    b.disabled = true;
    if (j === c[3]) b.classList.add("correcta");
    else if (j === k) b.classList.add("elegida-mal");
    if (explCaso(c)) b.querySelector(".cp-partes").insertAdjacentHTML("beforeend", notaOpcion(c, j));
  });
  document.getElementById("tras").innerHTML = `<div class="tras">
    <div class="resultado ${bien ? "ok" : "ko"}">${bien ? `${I.ok}¡Correcto! +${PUNTOS_CASO}` : `${I.ko}Incorrecto · la solución oficial es la ${LETRAS_CASO[c[3]]}`}</div>
    ${explicacionCaso(c)}
    <div class="siguiente-fila"><a class="btn mini" href="#temario/${c[0]}">${I.libro}Repasar el temario</a>
      <button class="btn primario" id="sig">${ultima ? "Ver resultado" : "Siguiente"}</button></div></div>`;
  document.getElementById("sig").onclick = siguienteCaso;
  document.getElementById("sig").focus({ preventScroll: true });
}

// Panel AYUDA: qué te preguntan en fácil, chuleta de fórmulas y palabras raras. Nunca dice la solución.
function preguntasCaso(txt) {
  const L = txt.split("\n").map(l => l.trim()).filter(Boolean), k = L.findIndex(l => /^(responda|conteste)/i.test(l));
  // la línea «Conteste a las siguientes cuestiones: ¿…? ¿…?» puede traer ya las preguntas, y varias en una misma línea
  const crudas = (k >= 0 ? [L[k].replace(/^[^¿]*/, ""), ...L.slice(k + 1)] : L.filter(l => /[¿?]|^(indique|calcule|determine)\b/i.test(l)))
    .flatMap(l => l.split(/(?<=\?)\s+(?=¿)/)).filter(Boolean);
  const qs = [];
  let intro = "";  // frases como «Según el R (CE) 561/2006,» que introducen la pregunta siguiente
  for (const l of crudas) {
    if (!/[¿?]/.test(l) && !/^(indique|calcule|determine)\b/i.test(l)) { intro += l + " "; continue; }
    qs.push(intro + l); intro = "";
  }
  return qs;
}

function ayudaCaso(c) {
  if (!window.AYUDA_FICHAS) return `<p class="cargando">Cargando la ayuda…</p>`;
  // Solo dos cosas: qué te preguntan (en fácil) y la fórmula con los números para llegar al resultado
  const item = (q, como) => `<li><span class="ay-q"><b>Te preguntan:</b> ${esc(q)}</span>${como ? `<div class="ay-como">${esc(como)}</div>` : ""}</li>`;
  const propia = window.AYUDA_CASOS?.[c[5]];  // ayuda escrita para este caso concreto (de momento, Tema 4)
  if (propia) return `<ol class="ay-qs">${propia.map(([q, como]) => item(q, como)).join("")}</ol>`;
  // Resto de temas: debajo de cada pregunta, solo la fórmula que le toca (con los números de este caso si es un balance);
  // más abajo, qué cuentas entran en cada grupo y la chuleta completa, plegada.
  const txt = c[1], qs = preguntasCaso(txt), textoQs = qs.join(" ");
  const fichas = window.AYUDA_FICHAS.filter(f => f.temas.includes(c[0]) && f.re.test(txt));
  const ficha = fichas.map((f, n) => ({ f, n, peso: f.general ? 2 : f.re.test(textoQs) ? 0 : 1 })).sort((a, b) => a.peso - b.peso || a.n - b.n)[0]?.f;
  const grupos = window.AYUDA_GRUPOS?.(txt);
  const formulas = qs.map(q => formulasPregunta(q, fichas, grupos));
  const sumas = grupos ? grupos.filter(g => g.items.length).map(g =>
    `<li><b>${esc(g.n)}</b> = ${esc(g.items.map((it, k) => (k ? (it.v < 0 ? " − " : " + ") : it.v < 0 ? "− " : "") + `${it.n} ${it.t}`).join(""))}</li>`).join("") : "";
  const chuleta = ficha ? `<details class="ay-ficha"${formulas.some(Boolean) || sumas ? "" : " open"}><summary>Chuleta completa: ${esc(ficha.t)}${I.chev}</summary>
      <ul class="ay-f">${ficha.f.map(l => `<li>${esc(l)}</li>`).join("")}</ul></details>` : "";
  return `<ol class="ay-qs">${qs.map((q, k) => item(q.replace(/^[a-h]\)\s*/i, ""), formulas[k])).join("")}</ol>
    ${sumas ? `<div class="ay-sec"><h3>Lo que se puede sumar en este caso</h3><ul class="ay-f">${sumas}</ul></div>` : ""}
    ${chuleta}`;
}

// Fórmulas de la chuleta cuyo nombre aparece en la pregunta («liquidez inmediata», «fondo de maniobra»…), y si el caso
// trae un balance, la misma fórmula con sus números (sin hacer la cuenta).
function formulasPregunta(q, fichas, grupos) {
  const qn = sinTildes(q), out = [];
  for (const f of fichas) for (const l of f.f) {
    const m = l.match(/^([^=:]{3,60}?)\s*(=|:)\s*(.+)$/);
    if (!m || /^ejemplo/i.test(m[1])) continue;
    const nombre = sinTildes(m[1]).replace(/\([^)]*\)|[«»]/g, " ").replace(/\s+/g, " ").trim();
    if (nombre.length < 4 || !qn.includes(nombre) || out.some(o => o.nombre === nombre)) continue;
    const datos = grupos ? conDatos(m[2] === "=" ? m[3] : nombre, grupos) : "";
    const rotulo = grupos?.despues ? "Saldos del balance de partida (luego aplica los hechos que te dan)" : "Con los datos del caso";
    out.push({ nombre, txt: datos ? `${l}\n${rotulo}: ${m[1]} = ${datos}` : l });
  }
  // si casan «activo corriente» y «ratio de activo corriente», se queda solo la más concreta
  return out.filter(o => !out.some(p => p !== o && p.nombre.includes(o.nombre))).map(o => o.txt).join("\n\n");
}
function conDatos(rhs, grupos) {
  const G = n => grupos.find(g => g.n === n).items, AC = G("Activo corriente"), PN = G("Patrimonio neto");
  const cuenta = re => PN.filter(i => re.test(i.n)).map(i => ({ ...i, v: Math.abs(i.v) }));
  const expr = items => !items.length ? null : (s => items.length > 1 ? `(${s})` : s)(
    items.map((it, k) => (k ? (it.v < 0 ? " − " : " + ") : it.v < 0 ? "− " : "") + it.t).join(""));
  const T = [["capital − capital no exigido + reservas ± resultado del ejercicio", PN], ["activo no corriente", G("Activo no corriente")], ["pasivo no corriente", G("Pasivo no corriente")],
    ["activo corriente", AC], ["pasivo corriente", G("Pasivo corriente")], ["patrimonio neto", G("Patrimonio neto")],
    ["activo total", [...G("Activo no corriente"), ...AC]],
    ["tesoreria", AC.filter(i => /tesorer|caja|banco|efectivo/i.test(i.n))],
    ["clientes", AC.filter(i => /cliente/i.test(i.n))], ["deudores", AC.filter(i => /deudor/i.test(i.n))],
    ["fondos propios", PN], ["capital escriturado", cuenta(/capital (escriturado|social)/i)], ["capital no exigido", cuenta(/no exigido/i)], ["ingresos", grupos.ingresos]];
  let r = sinTildes(rhs).replace(/\s*\((y|o|en|es|sin|redonde)[^)]*\)/g, ""), cambios = 0;
  for (const [t, items] of T) {
    if (!r.includes(t)) continue;
    const e = expr(items); if (!e) return "";
    r = r.split(t).join(e); cambios++;
  }
  return cambios && !/[a-z]{3,}/.test(r.replace(/€/g, "")) ? r : "";
}

const notaOpcion = (c, j) => `<span class="cp-nota">${esc(explCaso(c).o[j])}</span>`;

function explicacionCaso(c) {
  const x = explCaso(c);
  if (!x) return `<div class="norma">Norma: ${esc(c[4])}</div>`;
  return `<div class="expl">
      <p><b>QUÉ SE PREGUNTA</b>${esc(x.p)}</p>
      <div><b>CÓMO SE RESUELVE</b>${x.r.split("\n").filter(l => l.trim()).map(l => `<p class="cp-paso">${esc(l)}</p>`).join("")}</div>
      <p><b>LO QUE HAY QUE RECORDAR</b>${esc(x.c)}</p></div>
    ${x.a ? `<div class="aviso">${I.aviso.replace("<svg", '<svg width="18" height="18" style="flex:none;margin-top:2px"')}<span>${esc(x.a)}</span></div>` : ""}
    <div class="norma">Norma: ${esc(c[4])}</div>`;
}

function siguienteCaso() {
  if (pract.i + 1 < pract.casos.length) { pract.i++; pintarCaso(); }
  else { pract.fin = true; pintarResumenCasos(); }
}

function salirCasos() {
  if (pract.modo === "simulacro") {
    const blancos = pract.casos.filter((_, k) => pract.resp[k] === undefined).length;
    if (blancos && !confirm(`Te ${blancos === 1 ? "queda 1 caso" : `quedan ${blancos} casos`} sin responder. ¿Terminar el simulacro?`)) return;
    return terminarSimulacro();
  }
  const hechos = pract.resp.filter(r => r !== undefined).length;
  if (!hechos) { pract = null; location.hash = "practico"; return; }
  pract.casos = pract.casos.slice(0, hechos); pract.fin = true;
  pintarResumenCasos();
}

function pintarResumenCasos() {
  const { casos, resp, modo } = pract, sim = modo === "simulacro";
  const ok = casos.filter((c, k) => resp[k] === c[3]).length, blancos = casos.filter((_, k) => resp[k] === undefined).length, mal = casos.length - ok - blancos;
  const puntos = Math.max(ok * PUNTOS_CASO - mal * PENALIZA_CASO, 0), maximo = casos.length * PUNTOS_CASO;
  const pct = Math.round(puntos / maximo * 100), supera = sim ? puntos >= MIN_PRUEBA - 1e-9 : puntos >= maximo / 2 - 1e-9;
  const color = supera ? "var(--ok)" : "var(--ko)", enTest = Math.ceil(Math.max(MIN_PRUEBA, MIN_TOTAL - puntos) - 1e-9);
  const frase = sim
    ? (supera ? `Para aprobar el examen, en el test necesitarías al menos ${enTest} de 200 puntos.` : `Te faltan ${decimal(MIN_PRUEBA - puntos)} puntos para llegar al mínimo de ${MIN_PRUEBA}.`)
    : `Con la misma puntuación que el examen: +${PUNTOS_CASO} por acierto y −16,67 por fallo.`;
  pintar(`
    <a class="volver" href="#practico">${I.atras.replace("<svg", '<svg width="16" height="16"')}Práctico</a>
    <h1>Resultado</h1>
    <p class="sub">${esc(nombreSesion())} · ${frase}</p>
    <div class="card resumen">
      <div class="anillo" style="--p:${pct};--color:${color}"><div><div><b>${pct}%</b><span>de los puntos</span></div></div></div>
      <div>
        <div class="veredicto ${supera ? "ok" : "ko"}">${supera ? `${I.ok}${sim ? "SUPERAS EL MÍNIMO" : "VAS BIEN"}` : `${I.ko}${sim ? "NO LLEGAS AL MÍNIMO" : "A REPASAR"}`}
          <span>${decimal(puntos)} de ${maximo} puntos${sim ? ` · mínimo ${MIN_PRUEBA}` : ""}</span></div>
        <div class="kpis">
          <div class="kpi"><b style="color:var(--ok)">${ok}</b><span>aciertos (+50)</span></div>
          <div class="kpi"><b style="color:var(--ko)">${mal}</b><span>fallos (−16,67)</span></div>
          <div class="kpi"><b>${blancos}</b><span>en blanco</span></div>
        </div>
        <div class="acciones"><button class="btn primario" id="otra">${I.play}${sim ? "Otro simulacro" : "Otra sesión"}</button></div>
      </div>
    </div>
    <div class="card"><h2>Revisa los casos</h2>${casos.map((c, k) => fichaCaso(c, resp[k])).join("")}</div>`);
  document.getElementById("otra").onclick = () => sim ? empezarSimulacro() : empezarCasos(pract.tema, pract.filtro);
}

function fichaCaso(c, k) {
  const marca = k === undefined ? `<span class="veces cp-blanco">En blanco</span>` : k === c[3] ? `<span class="veces cp-bien">Correcto</span>` : `<span class="veces">Marcaste ${LETRAS_CASO[k]}</span>`;
  return `<details class="fallo"><summary>${marca}<span class="texto">${esc(c[1].split("\n")[0])}</span>${I.chev}</summary>
    <div class="cuerpo"><div class="cp-texto">${textoCaso(c[1])}</div>
      <div class="opciones">${c[2].map((o, j) => `<div class="opcion ${j === c[3] ? "correcta" : j === k ? "elegida-mal" : ""}">
        <span class="letra">${LETRAS_CASO[j]}</span><span class="cp-partes">${textoOpcion(o)}${explCaso(c) ? notaOpcion(c, j) : ""}</span></div>`).join("")}</div>
      <div style="margin-top:14px">${explicacionCaso(c)}</div></div></details>`;
}

// Teclado en Práctico: A-H para responder, Enter para seguir
document.addEventListener("keydown", e => {
  if (location.hash !== "#practico/caso" || !enCurso() || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = LETRAS_CASO.toLowerCase().indexOf(e.key.toLowerCase());
  if (k >= 0 && e.key.length === 1) elegirCaso(k);
  else if (e.key === "Enter" && document.activeElement?.id === "sig") { e.preventDefault(); siguienteCaso(); }
});

/* ---------- Teclado: A-D / 1-4 para responder, Enter para seguir (sin animaciones) ---------- */
document.addEventListener("keydown", e => {
  if (location.hash !== "#test" || !test || e.target.tagName === "INPUT" || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = "abcd1234".indexOf(e.key.toLowerCase());
  if (k >= 0 && test.respuestas.length === test.i) responder(k % 4, true);
  else if (e.key === "Enter" && document.getElementById("sig")) { e.preventDefault(); siguiente(true); }
});

cargar();

/* ---------- Actualización automática ----------
   Si se publica una versión nueva, la página se recarga sola (al abrirla o al volver a ella),
   salvo en mitad de un test o de los casos prácticos para no perder las respuestas. */
const VERSION = (document.querySelector('script[src*="app.js?v="]')?.src.match(/v=(\d+)/) || [])[1];
async function comprobarVersion() {
  if (!VERSION || enCurso() || (test && test.i < test.preguntas.length && location.hash === "#test")) return;
  try {
    const v = (await (await fetch("version.txt?t=" + Date.now(), { cache: "no-store" })).text()).trim();
    if (/^\d+$/.test(v) && v !== VERSION) location.reload();
  } catch { /* sin conexión: seguimos con la versión actual */ }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") comprobarVersion(); });
comprobarVersion();

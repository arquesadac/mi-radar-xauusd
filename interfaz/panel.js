/*
 * MI RADAR XAUUSD — interfaz/panel.js
 *
 * Panel propio, abajo a la izquierda del gráfico. Recibe las lecturas del
 * lector, las pasa por el motor (motor/*.js) y muestra:
 *   estado general, cajas por temporalidad, zonas ★ / ✔ / falta una,
 *   entrada-SL-TP de la ★ y avisos de lo que no se pudo verificar.
 *
 * Manda las zonas a la capa de dibujo (dibujo/dibujante-tv.js).
 * Caja verde 1H (Etapa 4): en una pestaña con el gráfico en 1h guarda la caja
 * verde en el navegador; en la pestaña de 5m la usa como filtro de V2.
 * Entradas (Etapa 5): vigila la ★ de V1 y V2 con motor/retesteo.js, guarda las
 * entradas en el navegador, avisa con Chrome (fondo.js) y exporta CSV.
 * No se conecta a ningún servidor. Los ajustes se guardan en el navegador.
 */
(function () {
  'use strict';
  if (window.__miRadarPanel) return;
  window.__miRadarPanel = true;

  var R = window.MiRadar;
  var SIN_DATOS_MS = 5000;
  var AJUSTES_POR_DEFECTO = { mostrarV1: true, mostrarV2: true, mostrarZonas: true, avisos: true, ratio: 0.9, desempate: 'ancho', minimizado: false, visible: true };
  // Valores que la guía pide no cambiar (ajustes in_0 … in_12 del indicador).
  var CONFIG_ESPERADA = { activar: true, extender: true, cajasGrafico: true, cercanos: 3, cajasAdicionales: true, cercanosPorTf: 3, panel: true };
  var NOMBRES_CONFIG = {
    activar: 'Activar indicador', extender: 'Extender algoritmos pendientes y pagados', cajasGrafico: 'Mostrar cajas de la temporalidad del gráfico',
    cercanos: 'Número de algoritmos cercanos', cajasAdicionales: 'Mostrar cajas de temporalidades adicionales', cercanosPorTf: 'Número de algoritmos cercanos por temporalidad',
    panel: 'Mostrar panel de temporalidades'
  };

  var ajustes = Object.assign({}, AJUSTES_POR_DEFECTO);
  var ultimaLectura = null;
  var ultimoAnalisis = null;

  // ---------- Guardado de ajustes ----------
  var hayChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  function cargarAjustes(listo) {
    if (hayChrome) {
      chrome.storage.local.get('ajustes', function (r) { Object.assign(ajustes, (r && r.ajustes) || {}); listo(); });
    } else {
      try { Object.assign(ajustes, JSON.parse(localStorage.getItem('miRadarAjustes') || '{}')); } catch (e) { /* sin ajustes */ }
      listo();
    }
  }
  function guardarAjustes() {
    if (hayChrome) chrome.storage.local.set({ ajustes: ajustes });
    else localStorage.setItem('miRadarAjustes', JSON.stringify(ajustes));
  }

  // ---------- Caja verde 1H, compartida entre pestañas ----------
  var caja1h = null;          // la última guardada (venga de esta u otra pestaña)
  var guardada1hEn = 0;
  var GUARDAR_1H_CADA_MS = 15000;
  function cargarCaja1h() {
    if (hayChrome) chrome.storage.local.get('caja1h', function (r) { caja1h = (r && r.caja1h) || null; });
    else { try { caja1h = JSON.parse(localStorage.getItem('miRadarCaja1h') || 'null'); } catch (e) { caja1h = null; } }
  }
  function guardarCaja1h(c) {
    var cambio = !caja1h || JSON.stringify(caja1h.cajas) !== JSON.stringify(c.cajas) || caja1h.ok !== c.ok;
    caja1h = c;
    if (!cambio && Date.now() - guardada1hEn < GUARDAR_1H_CADA_MS) return;
    guardada1hEn = Date.now();
    if (hayChrome) chrome.storage.local.set({ caja1h: c });
    else localStorage.setItem('miRadarCaja1h', JSON.stringify(c));
  }
  if (hayChrome && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener(function (cambios, zona) {
      if (zona !== 'local') return;
      if (cambios.caja1h) caja1h = cambios.caja1h.newValue || null;
      if (cambios.entradas) entradas = cambios.entradas.newValue || [];
    });
  } else {
    window.addEventListener('storage', function (e) {
      if (e.key === 'miRadarCaja1h') cargarCaja1h();
      if (e.key === 'miRadarEntradas') cargarEntradas();
    });
  }

  // ---------- Entradas (Etapa 5) ----------
  // Solo cuentan las velas que abren DESPUÉS de abrir el radar: nada retroactivo.
  var INICIO = Date.now();
  var MAX_GUARDADAS = 300;
  var monitores = {
    V1: R.crearMonitor({ variacion: 'V1', inicio: INICIO }),
    V2: R.crearMonitor({ variacion: 'V2', inicio: INICIO })
  };
  var memorias = { V1: {}, V2: {} };
  var entradas = [];   // guardadas en el navegador (las ven todas las pestañas)
  var sucesos = [];    // últimos movimientos de esta pestaña (no se guardan)

  function cargarEntradas() {
    if (hayChrome) chrome.storage.local.get('entradas', function (r) { entradas = (r && r.entradas) || []; });
    else { try { entradas = JSON.parse(localStorage.getItem('miRadarEntradas') || '[]'); } catch (e) { entradas = []; } }
  }
  function guardarEntradas() {
    if (entradas.length > MAX_GUARDADAS) entradas = entradas.slice(-MAX_GUARDADAS);
    if (hayChrome) chrome.storage.local.set({ entradas: entradas });
    else localStorage.setItem('miRadarEntradas', JSON.stringify(entradas));
  }
  function hora(ms) { var d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function fecha(ms) { var d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function anotarSuceso(texto) {
    sucesos.unshift(hora(Date.now()) + ' ' + texto);
    if (sucesos.length > 5) sucesos.length = 5;
  }
  function avisar(titulo, texto) {
    if (!ajustes.avisos || !hayChrome || !chrome.runtime || !chrome.runtime.sendMessage) return;
    try { chrome.runtime.sendMessage({ tipo: 'aviso', titulo: titulo, texto: texto }).catch(function () { /* sin fondo */ }); } catch (e) { /* extensión recargada */ }
  }

  function registrarEntrada(v, e, r, a, lectura) {
    var n = r.niveles && r.niveles.ok && r.fuerte && R.claveZona(r.fuerte) === R.claveZona(e.zona) ? r.niveles : null;
    var reg = {
      id: v + '-' + e.tiempo + '-' + R.claveZona(e.zona),
      variacion: v, vela: e.tiempo, indice: e.indice, simbolo: lectura.simbolo || '',
      zonaPiso: e.zona.bottom, zonaTecho: e.zona.top, numCajas: e.zona.numCajas,
      numeroEnZona: e.numeroEnZona, numeroDelDia: e.numeroDelDia,
      entrada: n ? n.entrada : e.zona.top, sl: n ? n.sl : null, tp: n ? n.tp : null, piso: n ? n.piso : null,
      ratio: ajustes.ratio, filtro1h: v === 'V2' ? !!(a.filtro1h && a.filtro1h.cumple) : null,
      registradaEn: Date.now()
    };
    if (entradas.some(function (x) { return x.id === reg.id; })) return; // otra pestaña ya la anotó
    entradas.push(reg);
    guardarEntradas();
    var texto = v + ' · ' + reg.numeroEnZona + '.ª en la zona ' + rango(e.zona) + ' · entrada ' + p2(reg.entrada) +
      (n ? ' · SL ' + p2(reg.sl) + ' · TP ' + p2(reg.tp) : ' · sin SL/TP (no hay bloque)');
    anotarSuceso('ENTRADA ' + texto);
    avisar('MI RADAR XAUUSD · Entrada ' + v, texto);
  }

  // Pasa las velas de cada lectura a los monitores de V1 y V2 (zona ★ de cada una).
  function procesarEntradas(lectura, a) {
    if (!a || a.modo1h || !a.oro || !a.cinco || !lectura.velas || !lectura.velas.length) return;
    ['V1', 'V2'].forEach(function (v) {
      var r = a.variaciones[v];
      if (!r || r.errores.length) return; // con datos dudosos no se marcan entradas
      var contexto = { zona: r.fuerte, filtro1h: a.filtro1h ? a.filtro1h.cumple : null };
      R.procesarVelas(monitores[v], memorias[v], lectura.velas, contexto).forEach(function (e) {
        if (e.tipo === 'entrada') registrarEntrada(v, e, r, a, lectura);
        else if (e.tipo === 'armada') anotarSuceso(v + ': ' + (e.segunda ? 'lista para la 2.ª entrada en ' : 'cerró arriba de la ★ ') + rango(e.zona) + ', espera el retesteo');
        else if (e.tipo === 'retesteo_sin_filtro_1h') anotarSuceso('V2 tocó la ★ ' + rango(e.zona) + ' pero NO marca entrada: ' + e.motivo);
      });
    });
  }

  // CSV para Excel en español: separador «;» y decimales con coma.
  function exportarCSV() {
    var num = function (x) { return x == null || !isFinite(x) ? '' : Number(x).toFixed(3).replace('.', ','); };
    var filas = [['fecha', 'hora', 'simbolo', 'variacion', 'n_en_zona', 'n_del_dia', 'zona_piso', 'zona_techo', 'cajas', 'entrada', 'sl', 'tp', 'ratio', 'piso_sl', 'filtro_1h']];
    entradas.forEach(function (x) {
      filas.push([fecha(x.vela), hora(x.vela), x.simbolo, x.variacion, x.numeroEnZona, x.numeroDelDia, num(x.zonaPiso), num(x.zonaTecho), x.numCajas,
        num(x.entrada), num(x.sl), num(x.tp), String(x.ratio).replace('.', ','), num(x.piso), x.filtro1h == null ? '' : (x.filtro1h ? 'si' : 'no')]);
    });
    var texto = '﻿' + filas.map(function (f) { return f.join(';'); }).join('\r\n');
    var url = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
    var enlace = document.createElement('a');
    enlace.href = url; enlace.download = 'mi-radar-entradas-' + fecha(Date.now()) + '.csv';
    document.body.appendChild(enlace); enlace.click(); enlace.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }

  // ---------- Análisis (usa el motor; no lee TradingView) ----------
  function analizar(lectura) {
    var a = { errores: (lectura.errores || []).slice(), avisos: [], chequeos: [], variaciones: {} };
    var oro = /XAUUSD/i.test(lectura.simbolo || '');
    var cinco = String(lectura.temporalidad) === '5';
    var unaHora = String(lectura.temporalidad) === R.TEMPORALIDAD_1H;
    a.simbolo = lectura.simbolo || '—';
    a.temporalidad = lectura.temporalidad || '—';
    a.precio = lectura.precio;
    if (lectura.simbolo && !oro) a.errores.push('Solo funciona en oro: cambie el símbolo a un XAUUSD (por ejemplo OANDA:XAUUSD)');

    // Pestaña en 1h: solo guarda la caja verde para la pestaña de 5m.
    if (unaHora) {
      a.modo1h = true;
      a.oro = oro;
      a.cinco = false;
      a.caja1h = oro ? R.cajasVerdes1h(lectura) : null;
      if (a.caja1h) guardarCaja1h(a.caja1h);
      a.chequeos = [{ nombre: 'Oro', ok: oro }, { nombre: '1H', ok: a.caja1h ? a.caja1h.ok : false }];
      return a;
    }
    if (lectura.temporalidad && !cinco) a.avisos.push('El gráfico está en ' + lectura.temporalidad + ': las zonas de 5m solo se calculan con el gráfico en 5 minutos (y la caja verde 1H con el gráfico en 1 hora)');
    a.filtro1h = R.evaluarFiltro1h(caja1h, lectura.precio, Date.now());

    var ids = R.identificarVariaciones(lectura.instancias || {});
    if (Object.keys(lectura.instancias || {}).length) ids.errores.forEach(function (e) { a.errores.push(e); });

    ['V1', 'V2'].forEach(function (v) {
      var res = { ok: false, errores: [], avisos: [], conteo: {}, colores: {}, fuerte: null, otras: [], casi: [], niveles: null, empate: null };
      a.variaciones[v] = res;
      var inst = ids[v] && lectura.instancias[ids[v]];
      if (!inst) { res.errores.push('No encuentro la copia de ' + v); return; }
      res.id = inst.id;
      (inst.errores || []).forEach(function (e) { res.errores.push(e); });
      if (inst.visible === false) res.errores.push('La copia de ' + v + ' está oculta: abra su ojo en la leyenda');
      Object.keys(CONFIG_ESPERADA).forEach(function (k) {
        if (inst.ajustes && inst.ajustes[k] !== undefined && inst.ajustes[k] !== CONFIG_ESPERADA[k]) {
          res.errores.push('Ajuste distinto a la guía: «' + NOMBRES_CONFIG[k] + '» = ' + inst.ajustes[k] + ' (debe ser ' + CONFIG_ESPERADA[k] + ')');
        }
      });
      var tabla = R.validarTabla(inst, v);
      tabla.errores.forEach(function (e) { res.errores.push(e); });
      (inst.table || []).forEach(function (f) { res.colores[f.tf] = f.color; });

      var cl = R.clasificarCajas(inst);
      if (cl.desconocidas.length) res.avisos.push(cl.desconocidas.length + ' caja(s) con un color que no está en la tabla: no se cuentan');
      if (!cl.cajas.length) res.errores.push('No veo cajas de ' + v);
      if (!cl.bloques.some(function (b) { return b.tipo === 'verde'; })) res.avisos.push('No veo la caja verde grande (bloque): no se puede calcular el SL');
      res.conteo = R.contarPorTemporalidad(cl.cajas);
      var req = R.VARIACIONES[v].requeridas;
      req.forEach(function (tf) { if (!res.conteo[tf]) res.avisos.push('No hay cajas vivas de ' + tf + 'm'); });

      var criterios = ajustes.desempate === 'cercania' ? ['cajas', 'cercania', 'ancho'] : ['cajas', 'ancho', 'cercania'];
      var clas = R.clasificarZonas(R.calcularZonas(cl.cajas, req), { requeridas: req, precio: lectura.precio, desempate: criterios });
      res.fuerte = clas.fuerte;
      res.otras = clas.otrasCompletas;
      res.casi = clas.incompletas;
      res.empate = clas.empate;
      if (clas.fuerte) res.niveles = R.nivelesDeZona(clas.fuerte, cl.bloques, ajustes.ratio);
      res.ok = res.errores.length === 0 && oro && cinco;
    });
    a.oro = oro;
    a.cinco = cinco;

    a.chequeos = [
      { nombre: 'Oro', ok: oro },
      { nombre: '5m', ok: cinco },
      { nombre: 'V1', ok: a.variaciones.V1.ok },
      { nombre: 'V2', ok: a.variaciones.V2.ok },
      { nombre: '1H', ok: a.filtro1h.cumple, nota: a.filtro1h.estado === 'vieja' ? 'sin actualizar' : 'sin pestaña 1h' }
    ];
    return a;
  }

  var TEXTO_FILTRO = {
    dentro: '✔ El precio está dentro de la caja verde 1H',
    fuera: '✘ El precio está fuera de la caja verde 1H: V2 no da entradas',
    sin_caja: '✘ En 1H no hay caja verde viva: V2 no da entradas',
    vieja: '⚠ La caja verde 1H no se actualiza hace más de 5 min: ¿sigue abierta la pestaña en 1h?',
    sin_datos: '⚠ Sin caja verde 1H: abra otra pestaña del mismo gráfico en 1 hora y déjela abierta'
  };
  var TEXTO_ESTADO = {
    detectada: 'espera que una vela cierre arriba del techo',
    esperando_retesteo: 'cerró arriba, espera que el precio vuelva al techo',
    esperando_segunda: 'espera una vela completa arriba para la 2.ª',
    completa: 'ya tuvo 2 entradas (máximo)'
  };

  function htmlEntradas() {
    var hoy = fecha(Date.now());
    var deHoy = entradas.filter(function (x) { return fecha(x.vela) === hoy; }).slice().reverse();
    var h = '<div class="var"><div class="tit">Entradas de hoy (' + deHoy.length + ')</div>';
    if (!deHoy.length) h += '<div class="nd">Ninguna todavía. Solo cuentan velas desde ' + hora(INICIO) + '.</div>';
    deHoy.slice(0, 6).forEach(function (x) {
      h += '<div class="estrella">▲ ' + hora(x.vela) + ' ' + esc(x.variacion) + ' · ' + x.numeroEnZona + '.ª en ' + p3(x.zonaPiso) + ' – ' + p3(x.zonaTecho) + '</div>';
      h += '<div class="niv">Entrada ' + p2(x.entrada) + (x.sl != null ? ' · SL ' + p2(x.sl) + ' · TP ' + p2(x.tp) + ' · ratio ' + x.ratio : ' · sin SL/TP') + '</div>';
    });
    sucesos.forEach(function (s) { h += '<div class="nd" style="font-size:11px">' + esc(s) + '</div>'; });
    return h + '</div>';
  }

  function htmlFiltro1h(f) {
    var cls = f.cumple === true ? 'check' : f.cumple === false ? 'err' : 'av';
    var h = '<div class="' + cls + '">' + esc(TEXTO_FILTRO[f.estado]) + '</div>';
    if (f.caja) h += '<div class="niv">Caja verde 1H ' + rango(f.caja) + ' · leída hace ' + Math.round(f.edadMs / 1000) + ' s</div>';
    return h;
  }

  function htmlModo1h(a) {
    var h = '<div class="var"><div class="tit">Pestaña de 1 hora</div>';
    if (!a.caja1h) return h + '<div class="err">✘ Esta pestaña no está en oro</div></div>';
    if (a.caja1h.ok) {
      a.caja1h.cajas.forEach(function (c) { h += '<div class="check">✔ Caja verde 1H ' + rango(c) + '</div>'; });
      h += '<div class="nd">Guardada para la pestaña de 5m. Deje esta pestaña abierta (puede estar detrás).</div>';
    } else {
      h += '<div class="err">✘ ' + esc(a.caja1h.motivo) + '</div>';
    }
    return h + '</div>';
  }

  // ---------- Interfaz ----------
  var raiz = document.createElement('div');
  raiz.id = 'mi-radar-xauusd';
  var sombra = raiz.attachShadow({ mode: 'open' });
  sombra.innerHTML =
    '<style>' +
    ':host{all:initial}' +
    '.caja{position:fixed;left:60px;bottom:48px;width:310px;max-height:70vh;overflow:auto;z-index:60;background:rgba(17,17,17,.96);color:#e8e8e8;' +
    'font:12px/1.45 system-ui,Segoe UI,sans-serif;border:1px solid #333;border-radius:8px;box-shadow:0 4px 18px rgba(0,0,0,.5)}' +
    '.cab{display:flex;align-items:center;gap:6px;padding:6px 8px;background:#1d1d1d;border-bottom:1px solid #333;cursor:move;border-radius:8px 8px 0 0;position:sticky;top:0}' +
    '.cab b{flex:1;font-size:12px;letter-spacing:.03em}' +
    'button{background:#2a2a2a;color:#ddd;border:1px solid #444;border-radius:4px;font:inherit;padding:1px 7px;cursor:pointer}' +
    'button:hover{background:#383838}' +
    '.cuerpo{padding:8px 10px}' +
    '.chips{display:flex;gap:4px;flex-wrap:wrap;margin-bottom:6px}' +
    '.chip{padding:1px 6px;border-radius:10px;border:1px solid #444;font-size:11px}' +
    '.si{color:#81c784;border-color:#2e7d32}.no{color:#ffb74d;border-color:#ef6c00}.nd{color:#999}' +
    '.err{color:#ef9a9a;margin:2px 0}.av{color:#ffcc80;margin:2px 0}' +
    '.var{margin-top:8px;padding-top:6px;border-top:1px solid #2c2c2c}' +
    '.tit{font-weight:600;margin-bottom:3px}' +
    '.puntos{display:flex;gap:8px;flex-wrap:wrap;margin:2px 0 4px;color:#bbb}' +
    '.p{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:3px;vertical-align:middle}' +
    '.estrella{color:#a5d6a7}.check{color:#c5e1a5;opacity:.85}.casi{color:#ffb74d}' +
    '.niv{margin:1px 0 3px 14px;color:#ddd;font-family:Consolas,monospace;font-size:11px}' +
    '.ctl{margin-top:8px;padding-top:6px;border-top:1px solid #2c2c2c;display:grid;grid-template-columns:auto 1fr;gap:4px 8px;align-items:center}' +
    'select{background:#222;color:#ddd;border:1px solid #444;border-radius:4px;font:inherit}' +
    '.pie{margin-top:8px;color:#888;font-size:11px}' +
    '.min .cuerpo{display:none}' +
    '</style>' +
    '<div class="caja" part="caja">' +
    '<div class="cab"><b>MI RADAR XAUUSD</b><button data-acc="min" title="Minimizar">–</button><button data-acc="cerrar" title="Ocultar (vuelva a mostrarlo con el ícono de la extensión)">×</button></div>' +
    '<div class="cuerpo"><div id="contenido">Esperando datos del gráfico…</div>' +
    '<div class="ctl">' +
    '<span>Mostrar</span><span><label><input type="checkbox" data-aj="mostrarV1"> V1</label> &nbsp; <label><input type="checkbox" data-aj="mostrarV2"> V2</label></span>' +
    '<span>Gráfico</span><span><label><input type="checkbox" data-aj="mostrarZonas"> Zonas en el gráfico</label></span>' +
    '<span>Ratio SL</span><span><select data-aj="ratio"><option value="0.8">0.8</option><option value="0.9">0.9</option><option value="1">1</option></select></span>' +
    '<span>Empate ★</span><span><select data-aj="desempate"><option value="ancho">la más ancha</option><option value="cercania">la más cercana al precio</option></select></span>' +
    '<span>Avisos</span><span><label><input type="checkbox" data-aj="avisos"> Aviso de Chrome en cada entrada</label></span>' +
    '<span></span><span><button data-acc="csv" title="Descarga todas las entradas guardadas, para Excel">Exportar CSV</button> <button data-acc="copiar" title="Copia la lectura completa para comparar o guardar como prueba">Copiar lectura</button></span>' +
    '</div>' +
    '<div class="pie" id="pie"></div></div></div>';

  var caja = sombra.querySelector('.caja');
  var contenido = sombra.getElementById('contenido');
  var pie = sombra.getElementById('pie');

  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function p2(n) { return n == null || !isFinite(n) ? '—' : Number(n).toFixed(2); }
  // Los precios del oro en el gráfico tienen 3 decimales: los rangos se muestran igual.
  function p3(n) { return n == null || !isFinite(n) ? '—' : String(Number(Number(n).toFixed(3))); }
  function rango(z) { return p3(z.bottom) + ' – ' + p3(z.top); }
  function tfs(z) { return Object.keys(z.porTf).sort(function (a, b) { return a - b; }).map(function (t) { return t + (z.porTf[t] > 1 ? '×' + z.porTf[t] : ''); }).join(','); }

  function htmlVariacion(v, r) {
    var req = R.VARIACIONES[v].requeridas;
    var h = '<div class="var"><div class="tit">' + v + ' · ' + req.join(',') + (v === 'V2' ? ' + caja verde 1H' : '') + '</div>';
    r.errores.forEach(function (e) { h += '<div class="err">✘ ' + esc(e) + '</div>'; });
    r.avisos.forEach(function (e) { h += '<div class="av">⚠ ' + esc(e) + '</div>'; });
    if (v === 'V2' && ultimoAnalisis && ultimoAnalisis.filtro1h) h += htmlFiltro1h(ultimoAnalisis.filtro1h);
    h += '<div class="puntos">' + req.map(function (tf) {
      return '<span><span class="p" style="background:' + esc(r.colores[tf] || '#555') + '"></span>' + tf + 'm (' + (r.conteo[tf] || 0) + ')</span>';
    }).join('') + '</div>';
    if (r.fuerte) {
      h += '<div class="estrella">★ ' + rango(r.fuerte) + ' · ' + r.fuerte.numCajas + ' cajas · ' + tfs(r.fuerte) + (r.fuerte.partes ? ' · unida de ' + r.fuerte.partes.length : '') + '</div>';
      if (r.empate) h += '<div class="av" style="margin-left:14px">Empate entre ' + r.empate.conCuantas + ' zonas; gana ' + (ajustes.desempate === 'cercania' ? 'la más cercana' : 'la más ancha') + '</div>';
      if (r.niveles && r.niveles.ok) {
        h += '<div class="niv">Entrada ' + p2(r.niveles.entrada) + ' · SL ' + p2(r.niveles.sl) + ' · TP ' + p2(r.niveles.tp) + '</div>';
        h += '<div class="niv">Piso ' + p2(r.niveles.piso) + ' (' + esc(r.niveles.reglaPiso) + ') · riesgo ' + p2(r.niveles.riesgo) + ' · beneficio ' + p2(r.niveles.beneficio) + ' · ' + r.niveles.relacionReal.toFixed(2) + ':1</div>';
      } else if (r.niveles) {
        h += '<div class="av" style="margin-left:14px">Sin SL/TP: ' + esc(r.niveles.motivo) + '</div>';
      }
      var est = monitores[v].estado(r.fuerte);
      h += '<div class="niv">Retesteo: ' + esc(TEXTO_ESTADO[est.estado] || est.estado) + ' · entradas ' + est.entradas + '/' + R.MAX_ENTRADAS + '</div>';
    } else {
      h += '<div class="nd">Sin zona completa</div>';
    }
    r.otras.slice(0, 4).forEach(function (z) { h += '<div class="check">✔ ' + rango(z) + ' · ' + z.numCajas + ' cajas' + (z.partes ? ' · unida de ' + z.partes.length : '') + '</div>'; });
    r.casi.slice(0, 4).forEach(function (z) { h += '<div class="casi">◌ ' + rango(z) + ' · ' + z.numCajas + ' cajas · falta ' + z.faltan[0] + 'm</div>'; });
    return h + '</div>';
  }

  function pintar() {
    raiz.style.display = ajustes.visible ? '' : 'none';
    caja.classList.toggle('min', !!ajustes.minimizado);
    sombra.querySelectorAll('[data-aj]').forEach(function (el) {
      var k = el.getAttribute('data-aj');
      if (el.type === 'checkbox') el.checked = !!ajustes[k]; else el.value = String(ajustes[k]);
    });
    var vieja = !ultimaLectura || Date.now() - ultimaLectura.tiempo > SIN_DATOS_MS;
    if (!ultimoAnalisis) { contenido.textContent = 'Esperando datos del gráfico…'; return; }
    var a = ultimoAnalisis;
    var h = '<div class="chips">' + a.chequeos.map(function (c) {
      var cls = c.ok === null ? 'nd' : c.ok ? 'si' : 'no';
      return '<span class="chip ' + cls + '">' + esc(c.nombre) + ' ' + (c.ok === null ? '— ' + esc(c.nota || '') : c.ok ? '✔' : '✘') + '</span>';
    }).join('') + '</div>';
    h += '<div>' + esc(a.simbolo) + ' · ' + esc(a.temporalidad) + 'm · precio ' + p2(a.precio) + '</div>';
    if (vieja) h += '<div class="err">✘ Sin datos nuevos del gráfico desde hace más de 5 s</div>';
    a.errores.forEach(function (e) { h += '<div class="err">✘ ' + esc(e) + '</div>'; });
    a.avisos.forEach(function (e) { h += '<div class="av">⚠ ' + esc(e) + '</div>'; });
    if (a.modo1h) {
      h += htmlModo1h(a);
    } else {
      if (ajustes.mostrarV1) h += htmlVariacion('V1', a.variaciones.V1);
      if (ajustes.mostrarV2) h += htmlVariacion('V2', a.variaciones.V2);
      h += htmlEntradas();
    }
    contenido.innerHTML = h;
    pie.textContent = 'Leído ' + new Date(ultimaLectura.tiempo).toLocaleTimeString() + ' · solo lectura · no envía datos · v0.5.2';
  }

  // ---------- Zonas para la capa de dibujo (dibujo/dibujante-tv.js) ----------
  // Solo se dibuja con el gráfico en oro y en 5m, y solo las variaciones que se muestran.
  function zonasParaDibujar(a) {
    var lista = [];
    if (!a || !a.oro || !a.cinco) return lista;
    ['V1', 'V2'].forEach(function (v) {
      if (!ajustes['mostrar' + v]) return;
      var r = a.variaciones[v];
      if (!r) return;
      // Vela donde empiezan a encimarse todas las cajas de una zona (la más tardía en nacer).
      var inicio = function (z) {
        var lefts = z.cajas.map(function (c) { return c.left; }).filter(function (x) { return x != null && isFinite(x); });
        return lefts.length ? Math.max.apply(null, lefts) : null;
      };
      var agregar = function (z, tipo) {
        // Zona unida: se dibuja desde la parte que se formó primero.
        var desde = z.partes
          ? z.partes.map(inicio).reduce(function (a, b) { return a == null || b == null ? null : Math.min(a, b); })
          : inicio(z);
        lista.push({
          variacion: v, tipo: tipo, bottom: z.bottom, top: z.top, numCajas: z.numCajas,
          temporalidades: tfs(z), faltan: z.faltan[0] || null, textoRango: rango(z),
          desdeIndice: desde,
          filtro1h: v === 'V2' ? a.filtro1h.cumple : undefined
        });
      };
      if (r.fuerte) agregar(r.fuerte, 'fuerte');
      r.otras.forEach(function (z) { agregar(z, 'completa'); });
      r.casi.forEach(function (z) { agregar(z, 'casi'); });
    });
    // Entradas marcadas en esta sesión de la página (su número de vela solo vale
    // mientras la página no se recargue). SL/TP solo de la última de cada variación.
    var ultimaDe = {};
    entradas.forEach(function (x) { if (x.registradaEn >= INICIO && x.indice != null) ultimaDe[x.variacion] = x.id; });
    entradas.forEach(function (x) {
      if (x.registradaEn < INICIO || x.indice == null || !ajustes['mostrar' + x.variacion]) return;
      var ultima = ultimaDe[x.variacion] === x.id;
      lista.push({
        variacion: x.variacion, tipo: 'entrada', indice: x.indice, entrada: x.entrada,
        sl: ultima ? x.sl : null, tp: ultima ? x.tp : null,
        texto: x.variacion + ' ' + x.numeroEnZona + '.ª · ' + p2(x.entrada)
      });
    });
    // La caja verde 1H, como referencia (solo si V2 se muestra).
    if (ajustes.mostrarV2 && a.filtro1h && a.filtro1h.caja && (a.filtro1h.estado === 'dentro' || a.filtro1h.estado === 'fuera')) {
      var c = a.filtro1h.caja;
      lista.push({ variacion: '1H', tipo: 'caja1h', bottom: c.bottom, top: c.top, textoRango: rango(c), desdeIndice: null });
    }
    return lista;
  }
  function enviarZonas() {
    window.postMessage({ __miRadarXauusd: true, tipo: 'zonas', visible: !!ajustes.mostrarZonas, zonas: zonasParaDibujar(ultimoAnalisis) }, window.location.origin);
  }

  // ---------- Eventos ----------
  sombra.addEventListener('change', function (ev) {
    var k = ev.target.getAttribute && ev.target.getAttribute('data-aj');
    if (!k) return;
    ajustes[k] = ev.target.type === 'checkbox' ? ev.target.checked : (k === 'ratio' ? Number(ev.target.value) : ev.target.value);
    guardarAjustes();
    if (ultimaLectura) ultimoAnalisis = analizar(ultimaLectura);
    pintar();
    enviarZonas();
  });
  sombra.addEventListener('click', function (ev) {
    var acc = ev.target.getAttribute && ev.target.getAttribute('data-acc');
    if (acc === 'min') { ajustes.minimizado = !ajustes.minimizado; guardarAjustes(); pintar(); }
    if (acc === 'cerrar') { ajustes.visible = false; guardarAjustes(); pintar(); }
    if (acc === 'csv') exportarCSV();
    if (acc === 'copiar' && ultimaLectura) {
      navigator.clipboard.writeText(JSON.stringify(ultimaLectura, null, 1)).then(function () {
        ev.target.textContent = 'Copiada ✔';
        setTimeout(function () { ev.target.textContent = 'Copiar lectura'; }, 1500);
      });
    }
  });

  // Arrastrar el panel por su cabecera.
  (function () {
    var cab = sombra.querySelector('.cab'), dx = 0, dy = 0, mov = false;
    cab.addEventListener('mousedown', function (e) {
      if (e.target.tagName === 'BUTTON') return;
      mov = true; var r = caja.getBoundingClientRect(); dx = e.clientX - r.left; dy = e.clientY - r.top; e.preventDefault();
    });
    window.addEventListener('mousemove', function (e) {
      if (!mov) return;
      caja.style.left = Math.max(0, e.clientX - dx) + 'px'; caja.style.top = Math.max(0, e.clientY - dy) + 'px'; caja.style.bottom = 'auto';
    });
    window.addEventListener('mouseup', function () { mov = false; });
  })();

  window.addEventListener('message', function (ev) {
    if (ev.source !== window || !ev.data || ev.data.__miRadarXauusd !== true || ev.data.tipo !== 'lectura') return;
    ultimaLectura = ev.data.lectura;
    try { ultimoAnalisis = analizar(ultimaLectura); } catch (e) { ultimoAnalisis = null; contenido.textContent = 'Error del panel: ' + e.message; return; }
    try { procesarEntradas(ultimaLectura, ultimoAnalisis); } catch (e) { anotarSuceso('Error al revisar entradas: ' + e.message); }
    pintar();
    enviarZonas();
  });

  if (hayChrome && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener(function (m) {
      if (m && m.tipo === 'alternar-panel') { ajustes.visible = !ajustes.visible; guardarAjustes(); pintar(); }
    });
  }

  setInterval(pintar, 2000); // para mostrar "sin datos" si el lector se detiene

  cargarCaja1h();
  cargarEntradas();
  cargarAjustes(function () {
    document.body.appendChild(raiz);
    pintar();
  });
})();

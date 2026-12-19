/*
 * MI RADAR XAUUSD — lector/lector-tv.js
 *
 * ÚNICA parte que depende de TradingView. Corre dentro de la página del gráfico
 * y, una vez por segundo, LEE (nunca modifica) lo que el gráfico ya tiene:
 *   - símbolo y temporalidad
 *   - las últimas velas
 *   - de cada copia de «Algoritmo»: si está visible, sus ajustes, su tabla de
 *     temporalidades y sus cajas (techo, piso, color, vela inicial y final)
 * y se lo pasa al panel con window.postMessage.
 *
 * Usa partes internas de TradingView (comprobadas en la Etapa 0, 14-dic-2026).
 * No son oficiales: si TradingView las cambia, este archivo es el que hay que
 * ajustar. Cada lectura va protegida: si algo falla, se informa el error en
 * lugar de inventar datos.
 *
 * A propósito NO lee el ajuste interno "text" del indicador (es su código
 * cifrado): solo lee los ajustes in_0 … in_12, que son los que usted ve.
 */
(function () {
  'use strict';
  if (window.__miRadarLector) return;
  window.__miRadarLector = true;

  var INTERVALO_MS = 1000;
  var VELAS_A_ENVIAR = 4;
  // Ajustes visibles que el radar necesita revisar (ver la guía de configuración).
  var AJUSTES = {
    in_0: 'activar', in_4: 'extender', in_5: 'cajasGrafico', in_6: 'cercanos',
    in_7: 'cajasAdicionales', in_8: 'temporalidades', in_9: 'cercanosPorTf', in_12: 'panel'
  };

  function entradas(x) {
    if (!x) return [];
    return x instanceof Map ? Array.from(x.entries()) : Object.entries(x);
  }
  // TradingView guarda los colores como un número; el byte bajo es el rojo.
  function color(n) {
    if (n == null || !isFinite(n)) return null;
    n = n >>> 0;
    var h = function (b) { return b.toString(16).padStart(2, '0'); };
    return '#' + h(n & 255) + h((n >>> 8) & 255) + h((n >>> 16) & 255);
  }
  // Las cajas y las celdas vienen en colecciones anidadas (Map dentro de Map).
  // Se baja por los niveles hasta encontrar cada colección y se juntan todas.
  function primitivas(raiz) {
    var encontradas = null;
    (function bajar(x, nivel) {
      if (!x || nivel > 3) return;
      if (x._primitiveById) { encontradas = (encontradas || []).concat(entradas(x._primitiveById)); return; }
      if (x instanceof Map) x.forEach(function (v) { bajar(v, nivel + 1); });
    })(raiz, 0);
    return encontradas;
  }

  function leerCopia(grafico, fuentes, estudio) {
    var copia = { id: estudio.id, visible: null, ajustes: {}, additionalTimeframes: null, table: [], boxes: [], errores: [] };
    try {
      var api = grafico.getStudyById(estudio.id);
      copia.visible = api.isVisible();
      api.getInputValues().forEach(function (i) {
        if (AJUSTES[i.id]) copia.ajustes[AJUSTES[i.id]] = i.value;
      });
      copia.additionalTimeframes = copia.ajustes.temporalidades == null ? null : String(copia.ajustes.temporalidades);
    } catch (e) {
      copia.errores.push('No pude leer los ajustes de la copia ' + estudio.id);
    }

    var fuente = null;
    for (var i = 0; i < fuentes.length; i++) {
      try { if (fuentes[i].id() === estudio.id) { fuente = fuentes[i]; break; } } catch (e) { /* otra fuente */ }
    }
    if (!fuente || typeof fuente.graphics !== 'function') {
      copia.errores.push('No encuentro los dibujos de la copia ' + estudio.id);
      return copia;
    }
    var g = fuente.graphics();

    try {
      var cajas = primitivas(g.dwgboxes());
      if (!cajas) throw new Error('sin cajas');
      copia.boxes = cajas.map(function (par) {
        var v = par[1];
        return {
          id: Number(par[0]), top: v.top, bottom: v.bottom, left: v.left, right: v.right,
          color: color(v.backgroundColorIndex != null ? v.backgroundColorIndex : v.borderColorIndex)
        };
      });
    } catch (e) {
      copia.errores.push('No pude leer las cajas de la copia ' + estudio.id);
    }

    try {
      var celdas = (primitivas(g.dwgtablecells()) || []).map(function (par) { return par[1]; });
      celdas.forEach(function (c) {
        if (c.column !== 0 || c.row < 3 || !/^\s*\d+\s*$/.test(String(c.text))) return;
        var punto = celdas.filter(function (x) { return x.row === c.row && x.column === 1; })[0];
        var n = punto ? (punto.textColor != null ? punto.textColor : punto.textColorIndex) : null;
        copia.table.push({ tf: String(c.text).trim(), color: color(n) });
      });
      if (!copia.table.length) copia.errores.push('No encuentro la tabla de temporalidades de la copia ' + estudio.id);
    } catch (e) {
      copia.errores.push('No pude leer la tabla de temporalidades de la copia ' + estudio.id);
    }
    return copia;
  }

  function leer() {
    var r = { tiempo: Date.now(), errores: [], instancias: {}, velas: [] };
    var api = window.TradingViewApi;
    if (!api || typeof api.activeChart !== 'function') {
      r.errores.push('No encuentro el gráfico de TradingView en esta página');
      return r;
    }
    var grafico;
    try { grafico = api.activeChart(); } catch (e) { r.errores.push('El gráfico todavía no está listo'); return r; }

    try { r.simbolo = grafico.symbol(); r.temporalidad = grafico.resolution(); } catch (e) { r.errores.push('No pude leer el símbolo o la temporalidad'); }

    var modelo;
    try {
      modelo = grafico.chartModel();
      var barras = modelo.mainSeries().bars();
      var ultimo = barras.lastIndex();
      for (var i = Math.max(barras.firstIndex(), ultimo - VELAS_A_ENVIAR + 1); i <= ultimo; i++) {
        var v = barras.valueAt(i);
        if (v) r.velas.push({ indice: i, tiempo: v[0] * 1000, open: v[1], high: v[2], low: v[3], close: v[4] });
      }
      r.ultimoIndice = ultimo;
      r.precio = r.velas.length ? r.velas[r.velas.length - 1].close : null;
    } catch (e) {
      r.errores.push('No pude leer las velas del gráfico');
    }

    var estudios = [];
    try {
      estudios = grafico.getAllStudies().filter(function (s) { return s.name === 'Algoritmo'; });
    } catch (e) { r.errores.push('No pude leer la lista de indicadores'); }
    if (!estudios.length) {
      r.errores.push('No encuentro el indicador «Algoritmo» de AlejandroFx en el gráfico');
      return r;
    }
    var fuentes = [];
    try { fuentes = modelo.dataSources(); } catch (e) { r.errores.push('No pude leer los dibujos del gráfico'); }
    estudios.forEach(function (s) { r.instancias[s.id] = leerCopia(grafico, fuentes, s); });
    return r;
  }

  function enviar() {
    var lectura;
    try { lectura = leer(); } catch (e) { lectura = { tiempo: Date.now(), errores: ['Error inesperado del lector: ' + e.message], instancias: {}, velas: [] }; }
    window.postMessage({ __miRadarXauusd: true, tipo: 'lectura', lectura: lectura }, window.location.origin);
  }

  setInterval(enviar, INTERVALO_MS);
  enviar();
})();

/*
 * MI RADAR XAUUSD — motor/filtro1h.js
 *
 * Filtro de V2: el precio debe estar dentro de una caja verde válida de 1H.
 *
 * Lo verificado en vivo (14-dic-2026): el indicador dibuja su caja verde
 * (bloque, color #4caf50) según la temporalidad DEL GRÁFICO. En 5m se ve la
 * caja verde de 5m; la de 1H solo existe cuando el gráfico está en 1 hora.
 * Por eso el radar necesita una pestaña de TradingView en 1h: de allí toma la
 * caja verde y la guarda en el navegador para que la pestaña de 5m la use.
 *
 * Reglas provisionales (pendientes de confirmar):
 *  - "Válida" = la caja verde llega hasta la última vela de 1H (sigue viva).
 *  - El filtro se cumple si el precio actual está entre su piso y su techo.
 *  - Si la caja guardada tiene más de 5 minutos, no se usa (estado "vieja").
 *
 * Sin dependencias de TradingView: recibe datos ya leídos.
 */
(function (root, fabrica) {
  var api = fabrica(root.MiRadar || (typeof require === 'function' ? require('./cajas.js') : {}));
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.MiRadar = Object.assign(root.MiRadar || {}, api);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (R) {
  'use strict';

  var EDAD_MAXIMA_MS = 5 * 60 * 1000;
  var TEMPORALIDAD_1H = '60';

  /**
   * De una lectura hecha con el gráfico en 1h, saca las cajas verdes vivas.
   * Devuelve { ok, cajas:[{bottom, top, left, right}], leidaEn, motivo }.
   */
  function cajasVerdes1h(lectura) {
    if (!lectura || String(lectura.temporalidad) !== TEMPORALIDAD_1H) {
      return { ok: false, cajas: [], motivo: 'La lectura no es de un gráfico en 1h' };
    }
    var ultimo = lectura.ultimoIndice;
    var vistas = {};
    var cajas = [];
    Object.keys(lectura.instancias || {}).forEach(function (id) {
      R.clasificarCajas(lectura.instancias[id]).bloques.forEach(function (b) {
        if (b.tipo !== 'verde') return;
        if (ultimo != null && b.right != null && b.right < ultimo) return; // ya no está viva
        var clave = b.bottom + '|' + b.top;
        if (vistas[clave]) return; // las dos copias dibujan la misma caja
        vistas[clave] = true;
        cajas.push({ bottom: b.bottom, top: b.top, left: b.left, right: b.right });
      });
    });
    if (!cajas.length) return { ok: false, cajas: [], leidaEn: lectura.tiempo, motivo: 'No hay caja verde viva en 1h' };
    return { ok: true, cajas: cajas, leidaEn: lectura.tiempo };
  }

  /**
   * Evalúa el filtro con la caja guardada y el precio actual.
   * estado: 'dentro' | 'fuera' | 'sin_caja' | 'vieja' | 'sin_datos'
   * cumple: true / false / null (null = no se sabe; NO se da por cumplido).
   */
  function evaluarFiltro1h(guardada, precio, ahora, edadMaxima) {
    edadMaxima = edadMaxima || EDAD_MAXIMA_MS;
    if (!guardada || guardada.leidaEn == null) return { estado: 'sin_datos', cumple: null };
    var edad = (ahora == null ? Date.now() : ahora) - guardada.leidaEn;
    if (edad > edadMaxima) return { estado: 'vieja', cumple: null, edadMs: edad };
    if (!guardada.ok || !guardada.cajas || !guardada.cajas.length) return { estado: 'sin_caja', cumple: false, edadMs: edad };
    if (precio == null || !isFinite(precio)) return { estado: 'sin_datos', cumple: null, edadMs: edad };
    var dentro = guardada.cajas.filter(function (c) { return precio >= c.bottom && precio <= c.top; })[0];
    if (dentro) return { estado: 'dentro', cumple: true, caja: dentro, edadMs: edad };
    return { estado: 'fuera', cumple: false, caja: guardada.cajas[0], edadMs: edad };
  }

  return {
    EDAD_MAXIMA_1H_MS: EDAD_MAXIMA_MS,
    TEMPORALIDAD_1H: TEMPORALIDAD_1H,
    cajasVerdes1h: cajasVerdes1h,
    evaluarFiltro1h: evaluarFiltro1h
  };
});

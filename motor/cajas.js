/*
 * MI RADAR XAUUSD — motor/cajas.js
 *
 * Convierte la lectura cruda de una copia del indicador (su tabla de
 * temporalidades y sus cajas) en cajas con temporalidad conocida.
 *
 * Regla clave comprobada en la Etapa 0: el color de cada temporalidad depende
 * de su POSICIÓN en la tabla de cada copia, no de la temporalidad. Por eso el
 * mapa color → temporalidad se arma SIEMPRE con la tabla de esa misma copia.
 *
 * Este archivo no lee TradingView: solo recibe datos y los ordena.
 */
(function (root, fabrica) {
  'use strict';
  var api = fabrica();
  root.MiRadar = Object.assign(root.MiRadar || {}, api);
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Cajas que NO están en la tabla de temporalidades y que el indicador
  // dibuja más transparentes. La verde grande es el "bloque" de la fórmula
  // del SL. Pendiente de confirmar en 1h qué significa exactamente cada una.
  var COLORES_BLOQUE = { '#4caf50': 'verde', '#ffd700': 'amarillo' };

  // Temporalidades adicionales que identifican a cada variación.
  var VARIACIONES = {
    V1: { adicionales: ['1', '2', '3', '4', '5', '6'], requeridas: ['1', '2', '3', '4', '5', '6'] },
    V2: { adicionales: ['4', '5', '6'], requeridas: ['4', '5', '6'] }
  };

  function normalizarColor(color) {
    return String(color == null ? '' : color).trim().toLowerCase();
  }

  function normalizarLista(texto) {
    return String(texto == null ? '' : texto)
      .split(',')
      .map(function (s) { return s.trim(); })
      .filter(function (s) { return s !== ''; })
      .sort(function (a, b) { return Number(a) - Number(b); });
  }

  /** Arma el mapa color → temporalidad a partir de la tabla de una copia. */
  function mapaDeColores(tabla) {
    var mapa = new Map();
    var errores = [];
    (tabla || []).forEach(function (fila) {
      var tf = String(fila.tf == null ? '' : fila.tf).trim();
      var color = normalizarColor(fila.color);
      if (!/^\d+$/.test(tf)) {
        errores.push('Temporalidad no reconocida en la tabla: "' + fila.tf + '"');
        return;
      }
      if (!/^#[0-9a-f]{6}$/.test(color)) {
        errores.push('Color no reconocido para la temporalidad ' + tf + ': "' + fila.color + '"');
        return;
      }
      if (mapa.has(color) && mapa.get(color) !== tf) {
        errores.push('El color ' + color + ' aparece para dos temporalidades (' + mapa.get(color) + ' y ' + tf + ')');
        return;
      }
      mapa.set(color, tf);
    });
    return { mapa: mapa, errores: errores };
  }

  /**
   * Clasifica las cajas de una copia.
   * Devuelve: cajas (con tf), bloques (verde/amarillo), desconocidas (con motivo) y errores.
   * Nunca inventa una temporalidad: si el color no está en la tabla, la caja va a "desconocidas".
   */
  function clasificarCajas(instancia) {
    var resultado = mapaDeColores(instancia && instancia.table);
    var mapa = resultado.mapa;
    var cajas = [];
    var bloques = [];
    var desconocidas = [];

    ((instancia && instancia.boxes) || []).forEach(function (b) {
      var a = Number(b.top);
      var z = Number(b.bottom);
      var color = normalizarColor(b.color);
      if (!isFinite(a) || !isFinite(z)) {
        desconocidas.push({ id: b.id, color: color, motivo: 'precios no válidos' });
        return;
      }
      var base = {
        id: b.id,
        top: Math.max(a, z),
        bottom: Math.min(a, z),
        left: b.left == null ? null : b.left,
        right: b.right == null ? null : b.right,
        color: color
      };
      if (mapa.has(color)) {
        base.tf = mapa.get(color);
        cajas.push(base);
      } else if (COLORES_BLOQUE[color]) {
        base.tipo = COLORES_BLOQUE[color];
        bloques.push(base);
      } else {
        base.motivo = 'color que no está en la tabla';
        desconocidas.push(base);
      }
    });

    return { cajas: cajas, bloques: bloques, desconocidas: desconocidas, errores: resultado.errores, mapa: mapa };
  }

  /** Cuenta cuántas cajas hay de cada temporalidad. */
  function contarPorTemporalidad(cajas) {
    var conteo = {};
    (cajas || []).forEach(function (c) { conteo[c.tf] = (conteo[c.tf] || 0) + 1; });
    return conteo;
  }

  /**
   * Decide qué copia es V1 y cuál V2 según sus temporalidades adicionales.
   * instancias: { idCopia: { additionalTimeframes: "1,2,3,4,5,6", table, boxes }, ... }
   */
  function identificarVariaciones(instancias) {
    var asignadas = { V1: null, V2: null };
    var errores = [];
    var otras = [];
    Object.keys(instancias || {}).forEach(function (id) {
      var lista = normalizarLista(instancias[id].additionalTimeframes).join(',');
      var cual = null;
      Object.keys(VARIACIONES).forEach(function (v) {
        if (VARIACIONES[v].adicionales.join(',') === lista) cual = v;
      });
      if (!cual) { otras.push({ id: id, temporalidades: lista }); return; }
      if (asignadas[cual]) {
        errores.push('Hay dos copias configuradas como ' + cual + ' (' + asignadas[cual] + ' y ' + id + ')');
        return;
      }
      asignadas[cual] = id;
    });
    otras.forEach(function (o) {
      errores.push('La copia ' + o.id + ' tiene temporalidades "' + o.temporalidades + '", que no son las de V1 ni las de V2');
    });
    if (!asignadas.V1) errores.push('No encuentro la copia de V1 (temporalidades 1,2,3,4,5,6)');
    if (!asignadas.V2) errores.push('No encuentro la copia de V2 (temporalidades 4,5,6)');
    return { V1: asignadas.V1, V2: asignadas.V2, errores: errores };
  }

  /** Revisa que la tabla de una copia tenga todas las temporalidades que su variación necesita. */
  function validarTabla(instancia, variacion) {
    var requeridas = VARIACIONES[variacion].requeridas;
    var r = mapaDeColores(instancia && instancia.table);
    var presentes = new Set(Array.from(r.mapa.values()));
    var faltan = requeridas.filter(function (tf) { return !presentes.has(tf); });
    var errores = r.errores.slice();
    if (faltan.length) errores.push('La tabla de ' + variacion + ' no muestra la(s) temporalidad(es): ' + faltan.join(', '));
    return { ok: errores.length === 0, faltan: faltan, errores: errores };
  }

  return {
    COLORES_BLOQUE: COLORES_BLOQUE,
    VARIACIONES: VARIACIONES,
    normalizarColor: normalizarColor,
    normalizarLista: normalizarLista,
    mapaDeColores: mapaDeColores,
    clasificarCajas: clasificarCajas,
    contarPorTemporalidad: contarPorTemporalidad,
    identificarVariaciones: identificarVariaciones,
    validarTabla: validarTabla
  };
});

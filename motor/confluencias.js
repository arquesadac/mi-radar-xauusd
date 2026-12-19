/*
 * MI RADAR XAUUSD — motor/confluencias.js
 *
 * Calcula dónde se enciman las cajas y clasifica las zonas.
 *
 * Cómo funciona (en sencillo):
 *  1. Se toman todos los techos y pisos de las cajas y se ordenan.
 *  2. Entre cada par de precios seguidos queda un "tramo". Para cada tramo se
 *     anotan las cajas que lo cubren por completo.
 *  3. Los tramos seguidos que tienen exactamente las mismas cajas se unen.
 *     Cada resultado es una zona: un rango de precios donde TODAS sus cajas
 *     se enciman a la vez.
 *  4. Una zona está completa si tiene al menos una caja de cada temporalidad
 *     requerida (V1: 1-6, V2: 4,5,6). Se cuentan TODAS sus cajas, aunque se
 *     repita una temporalidad.
 *
 * Decisiones documentadas (se pueden cambiar con "opciones"):
 *  - Dos cajas que solo se tocan en un borde (una termina en 3678.22 y la
 *    otra empieza en 3678.22) NO se consideran encimadas.
 *  - Zonas completas pegadas (con cajas algo distintas) se UNEN en una sola;
 *    su número de cajas es el máximo de las partes. Con la opción
 *    unirContiguas = false se muestran separadas.
 *  - Las zonas "falta una" que tocan o se enciman con una zona completa no se
 *    muestran, porque son parte del mismo grupo de cajas.
 *  - Desempate de la ★: más cajas, luego zona más ancha, luego más cercana
 *    al precio actual, y por último la más alta.
 *
 * Este archivo no lee TradingView ni calcula SL/TP.
 */
(function (root, fabrica) {
  'use strict';
  var api = fabrica();
  root.MiRadar = Object.assign(root.MiRadar || {}, api);
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var EPS = 1e-9;

  var DESEMPATE_POR_DEFECTO = ['cajas', 'ancho', 'cercania'];

  function mismasCajas(a, b) {
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i].id !== b[i].id) return false;
    return true;
  }

  function describirZona(bottom, top, cajas, requeridas) {
    var porTf = {};
    cajas.forEach(function (c) { porTf[c.tf] = (porTf[c.tf] || 0) + 1; });
    var faltan = requeridas.filter(function (tf) { return !porTf[tf]; });
    return {
      bottom: bottom,
      top: top,
      ancho: top - bottom,
      cajas: cajas.slice(),
      ids: cajas.map(function (c) { return c.id; }),
      numCajas: cajas.length,
      porTf: porTf,
      temporalidades: requeridas.filter(function (tf) { return porTf[tf]; }),
      faltan: faltan,
      completa: faltan.length === 0
    };
  }

  /**
   * Calcula todas las zonas donde se enciman cajas de las temporalidades requeridas.
   * cajas: [{id, tf, top, bottom}], requeridas: ['4','5','6'].
   */
  function calcularZonas(cajas, requeridas, opciones) {
    opciones = opciones || {};
    var req = (requeridas || []).map(String);
    var validas = (cajas || []).filter(function (c) {
      return req.indexOf(String(c.tf)) !== -1 && isFinite(c.top) && isFinite(c.bottom) && c.top - c.bottom > EPS;
    }).sort(function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; });

    var bordes = [];
    validas.forEach(function (c) { bordes.push(c.top, c.bottom); });
    bordes.sort(function (a, b) { return a - b; });
    bordes = bordes.filter(function (p, i) { return i === 0 || p - bordes[i - 1] > EPS; });

    var zonas = [];
    var actual = null;
    for (var i = 0; i < bordes.length - 1; i++) {
      var lo = bordes[i];
      var hi = bordes[i + 1];
      var dentro = validas.filter(function (c) { return c.bottom <= lo + EPS && c.top >= hi - EPS; });
      if (!dentro.length) { actual = null; continue; }
      if (actual && Math.abs(actual.top - lo) < EPS && mismasCajas(actual.cajas, dentro)) {
        actual.top = hi;
      } else {
        actual = { bottom: lo, top: hi, cajas: dentro };
        zonas.push(actual);
      }
    }

    var resultado = zonas.map(function (z) { return describirZona(z.bottom, z.top, z.cajas, req); });

    // Decisión de la usuaria (14-dic-2026): las zonas completas pegadas se unen en una.
    if (opciones.unirContiguas !== false) resultado = unirCompletasPegadas(resultado);
    return resultado;
  }

  /**
   * Une zonas completas seguidas (el techo de una es el piso de la otra).
   * La zona unida va del piso de la primera al techo de la última.
   * Su número de cajas es el MÁXIMO de las partes (las cajas que se enciman a
   * la vez), no la suma: así una caja no se cuenta dos veces.
   * Guarda las partes en "partes" para poder revisarlas.
   */
  /** Junta varias partes pegadas en una zona. Cuenta = la parte con más cajas. */
  function unirPartes(grupo) {
    if (grupo.length === 1) return grupo[0];
    var mejor = grupo.reduce(function (a, b) { return b.numCajas > a.numCajas ? b : a; });
    var vistas = {};
    var todas = [];
    grupo.forEach(function (p) {
      p.cajas.forEach(function (c) { if (!vistas[c.id]) { vistas[c.id] = true; todas.push(c); } });
    });
    var partes = [];
    grupo.forEach(function (p) { partes = partes.concat(p.partes || [p]); });
    var bottom = grupo[0].bottom, top = grupo[grupo.length - 1].top;
    return {
      bottom: bottom, top: top, ancho: top - bottom,
      cajas: todas, ids: todas.map(function (c) { return c.id; }),
      numCajas: mejor.numCajas, porTf: mejor.porTf,
      temporalidades: mejor.temporalidades, faltan: mejor.faltan.slice(), completa: mejor.completa,
      partes: partes
    };
  }

  function unirCompletasPegadas(zonas) {
    var salida = [];
    var grupo = [];
    function cerrarGrupo() {
      if (!grupo.length) return;
      salida.push(unirPartes(grupo));
      grupo = [];
    }
    zonas.forEach(function (z) {
      var ultima = grupo[grupo.length - 1];
      if (z.completa && ultima && Math.abs(ultima.top - z.bottom) < EPS) { grupo.push(z); return; }
      cerrarGrupo();
      if (z.completa) grupo.push(z); else salida.push(z);
    });
    cerrarGrupo();
    return salida;
  }

  function tocanOEncima(a, b) {
    return a.bottom <= b.top + EPS && b.bottom <= a.top + EPS;
  }

  function distanciaAlPrecio(z, precio) {
    if (precio == null || !isFinite(precio)) return Infinity;
    if (precio > z.top) return precio - z.top;
    if (precio < z.bottom) return z.bottom - precio;
    return 0;
  }

  function comparador(criterios, precio) {
    return function (a, b) {
      for (var i = 0; i < criterios.length; i++) {
        var d = 0;
        if (criterios[i] === 'cajas') d = b.numCajas - a.numCajas;
        else if (criterios[i] === 'ancho') d = b.ancho - a.ancho;
        else if (criterios[i] === 'cercania') d = distanciaAlPrecio(a, precio) - distanciaAlPrecio(b, precio);
        if (Math.abs(d) > EPS) return d;
      }
      return b.top - a.top;
    };
  }

  /**
   * Clasifica las zonas: ★ la completa más fuerte, ✔ las otras completas,
   * y naranja las que tienen una temporalidad menos.
   */
  function clasificarZonas(zonas, opciones) {
    opciones = opciones || {};
    var criterios = opciones.desempate || DESEMPATE_POR_DEFECTO;
    var req = opciones.requeridas || null;
    var ordenar = comparador(criterios, opciones.precio);

    var completas = zonas.filter(function (z) { return z.completa; }).sort(ordenar);

    var casi = zonas.filter(function (z) {
      return z.faltan.length === 1 && !completas.some(function (c) { return tocanOEncima(c, z); });
    });
    // Une las "falta una" pegadas a las que les falta la misma temporalidad.
    if (req) {
      casi = unirContiguasMismaFalta(casi, req);
    }
    casi.sort(ordenar);

    var fuerte = completas[0] || null;
    var empate = null;
    if (fuerte && completas[1] && completas[1].numCajas === fuerte.numCajas) {
      empate = {
        conCuantas: completas.filter(function (z) { return z.numCajas === fuerte.numCajas; }).length,
        criterioUsado: criterios.slice(1).concat(['más alta'])
      };
    }

    return {
      fuerte: fuerte,
      otrasCompletas: completas.slice(1),
      incompletas: casi,
      empate: empate,
      criterios: criterios.slice()
    };
  }

  /** Une zonas "falta una" pegadas solo si les falta la MISMA temporalidad. */
  function unirContiguasMismaFalta(zonas, req) {
    var ordenadas = zonas.slice().sort(function (a, b) { return a.bottom - b.bottom; });
    var salida = [];
    ordenadas.forEach(function (z) {
      var ultima = salida[salida.length - 1];
      if (ultima && ultima.faltan[0] === z.faltan[0] && Math.abs(ultima.top - z.bottom) < EPS) {
        salida[salida.length - 1] = unirPartes([ultima, z]);
      } else {
        salida.push(z);
      }
    });
    return salida;
  }

  return {
    DESEMPATE_POR_DEFECTO: DESEMPATE_POR_DEFECTO,
    calcularZonas: calcularZonas,
    clasificarZonas: clasificarZonas,
    distanciaAlPrecio: distanciaAlPrecio
  };
});

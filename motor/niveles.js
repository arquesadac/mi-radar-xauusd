/*
 * MI RADAR XAUUSD — motor/niveles.js
 *
 * Calcula entrada, SL y TP, separado del detector de zonas.
 *
 * Fórmula de la guía (página 6-7), aplicada tal cual:
 *   entrada   = techo de la zona
 *   distancia = entrada − piso del bloque
 *   TP        = entrada + distancia
 *   SL        = entrada − distancia ÷ ratio      (ratio: 0.8, 0.9 o 1)
 *
 * Ojo: la guía la llama "1:1", pero la relación real beneficio/riesgo es
 * igual al ratio (con 0.9: gana 6, arriesga 6.67). Aquí se informa la real.
 *
 * Piso (regla provisional, pendiente de confirmar con usted):
 *   - "Bloque principal" = la caja verde de bloque más alta en tamaño (las
 *     amarillas no cuentan), que no está en la tabla de temporalidades.
 *   - Si la zona está dentro del bloque principal → piso = piso del bloque.
 *   - Si la zona está total o parcialmente por encima → piso = techo del bloque.
 *   - Si está por debajo, o no hay bloque → no se calcula (no se inventa).
 */
(function (root, fabrica) {
  'use strict';
  var api = fabrica();
  root.MiRadar = Object.assign(root.MiRadar || {}, api);
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var EPS = 1e-9;
  var RATIOS_PERMITIDOS = [0.8, 0.9, 1];
  var RATIO_POR_DEFECTO = 0.9;

  /**
   * Elige el bloque principal: la caja VERDE de mayor altura.
   * Las amarillas no cuentan: en vivo (15-dic) la verde desapareció y quedaron
   * solo amarillas chicas, que daban un SL sin sentido (a 2 puntos). La guía
   * habla de la caja verde grande; sin ella no se calcula SL/TP.
   */
  function bloquePrincipal(bloques) {
    var mejor = null;
    (bloques || []).forEach(function (b) {
      if (b.tipo && b.tipo !== 'verde') return;
      if (!isFinite(b.top) || !isFinite(b.bottom)) return;
      if (!mejor || (b.top - b.bottom) > (mejor.top - mejor.bottom) + EPS) mejor = b;
    });
    return mejor;
  }

  /** Busca el piso para una zona según la regla documentada arriba. */
  function buscarPiso(zona, bloques) {
    if (!zona) return { ok: false, motivo: 'No hay zona' };
    var principal = bloquePrincipal(bloques);
    if (!principal) return { ok: false, motivo: 'No encuentro el bloque de cajas (caja verde grande)' };

    if (zona.bottom >= principal.bottom - EPS && zona.top <= principal.top + EPS) {
      return { ok: true, piso: principal.bottom, regla: 'dentro', bloque: principal };
    }
    if (zona.top > principal.top + EPS && zona.bottom >= principal.bottom - EPS) {
      var parcial = zona.bottom < principal.top - EPS;
      return { ok: true, piso: principal.top, regla: parcial ? 'parcialmente arriba' : 'arriba', bloque: principal };
    }
    return { ok: false, motivo: 'La zona está por debajo del bloque principal: la guía no dice qué piso usar', bloque: principal };
  }

  /** Calcula los niveles. Devuelve {ok:false, motivo} si algo no es válido. */
  function calcularNiveles(datos) {
    var techo = Number(datos && datos.techo);
    var piso = Number(datos && datos.piso);
    var ratio = Number(datos && datos.ratio);

    if (!RATIOS_PERMITIDOS.some(function (r) { return Math.abs(r - ratio) < EPS; })) {
      return { ok: false, motivo: 'Ratio no permitido: ' + datos.ratio + ' (use 0.8, 0.9 o 1)' };
    }
    if (!isFinite(techo) || !isFinite(piso)) return { ok: false, motivo: 'Faltan el techo o el piso' };
    var distancia = techo - piso;
    if (!(distancia > EPS)) return { ok: false, motivo: 'El piso no está por debajo de la entrada' };

    var riesgo = distancia / ratio;
    return {
      ok: true,
      entrada: techo,
      piso: piso,
      tp: techo + distancia,
      sl: techo - riesgo,
      ratio: ratio,
      distancia: distancia,
      beneficio: distancia,
      riesgo: riesgo,
      relacionReal: distancia / riesgo
    };
  }

  /** Atajo: piso + niveles para una zona. */
  function nivelesDeZona(zona, bloques, ratio) {
    var p = buscarPiso(zona, bloques);
    if (!p.ok) return { ok: false, motivo: p.motivo };
    var n = calcularNiveles({ techo: zona.top, piso: p.piso, ratio: ratio == null ? RATIO_POR_DEFECTO : ratio });
    if (n.ok) { n.reglaPiso = p.regla; n.bloque = p.bloque; }
    return n;
  }

  return {
    RATIOS_PERMITIDOS: RATIOS_PERMITIDOS,
    RATIO_POR_DEFECTO: RATIO_POR_DEFECTO,
    bloquePrincipal: bloquePrincipal,
    buscarPiso: buscarPiso,
    calcularNiveles: calcularNiveles,
    nivelesDeZona: nivelesDeZona
  };
});

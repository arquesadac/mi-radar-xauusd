/*
 * MI RADAR XAUUSD — motor/retesteo.js
 *
 * Decide cuándo hay una ENTRADA en la zona ★ de una variación.
 * Una zona que aparece NO es una señal: hay que pasar por estos estados.
 *
 *   detectada            hay zona ★, pero el precio todavía no estuvo arriba
 *   esperando_retesteo   una vela cerrada terminó por encima del techo
 *   entrada              el precio volvió y tocó el techo  → se emite la señal
 *   esperando_segunda    tras la 1.ª entrada: espera una vela completa arriba
 *   completa             ya hubo 2 entradas en esta zona (máximo)
 *
 * Reglas provisionales (pendientes de confirmar con usted):
 *  - "Estaba arriba": una vela CERRADA cuyo cierre quedó por encima del techo.
 *  - "Tocar el techo": el mínimo de una vela posterior llega al techo o más abajo.
 *  - 2.ª entrada: después de la 1.ª tiene que cerrar una vela COMPLETA arriba
 *    del techo (su mínimo por encima del techo).
 *  - Un hueco de precio que salta por debajo del techo también cuenta como
 *    toque (no hay forma de distinguirlo con velas de 5m).
 *  - V2: al tocar el techo, la caja verde de 1H tiene que estar confirmada
 *    (filtro1h === true). Si no lo está, no hay señal y se desarma.
 *  - Sin señales pasadas: solo cuentan las velas que ABREN después de que el
 *    radar empezó a funcionar ("inicio").
 *  - Si la ★ cambia (aparece una caja nueva) y la nueva se superpone con la
 *    anterior, es la misma zona: conserva su paso y sus entradas (máx. 2) y se
 *    mide con el techo nuevo. Si no se toca con la anterior, empieza de cero.
 *
 * Este archivo no calcula SL/TP ni lee TradingView.
 */
(function (root, fabrica) {
  'use strict';
  var api = fabrica();
  root.MiRadar = Object.assign(root.MiRadar || {}, api);
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAX_ENTRADAS = 2;

  function claveZona(zona) {
    return zona.bottom.toFixed(3) + '-' + zona.top.toFixed(3);
  }

  // Se superponen si comparten algún tramo de precio (tocarse en un borde no basta).
  function seSuperponen(a, b) {
    return a.bottom < b.top - 1e-9 && b.bottom < a.top - 1e-9;
  }

  function fechaLocal(ms) {
    var d = new Date(ms);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /**
   * Crea un monitor para una variación.
   * opciones: { variacion: 'V1'|'V2', inicio: ms, maxEntradas: 2 }
   */
  function crearMonitor(opciones) {
    var variacion = opciones.variacion;
    var inicio = opciones.inicio;
    var maxEntradas = opciones.maxEntradas || MAX_ENTRADAS;
    if (variacion !== 'V1' && variacion !== 'V2') throw new Error('Variación no válida: ' + variacion);
    if (!isFinite(inicio)) throw new Error('Falta la hora de inicio del radar');

    var porZona = {};          // clave → estado de esa zona
    var entradasPorDia = {};   // 'AAAA-MM-DD' → cantidad (para «2.ª del día»)
    var zonaActual = null;
    var ultimaZona = null;     // la última ★ vista (aunque luego desaparezca un momento)

    function estadoDe(zona) {
      var k = claveZona(zona);
      if (!porZona[k]) porZona[k] = { estado: 'detectada', entradas: 0, armadaEn: null, ultimaEntradaEn: null };
      return porZona[k];
    }

    /**
     * Procesa una vela (en curso o cerrada).
     * vela: { tiempo (ms de apertura), open, high, low, close, cerrada: bool }
     * contexto: { zona: zona ★ o null, filtro1h: true|false|null }
     * Devuelve una lista de eventos.
     */
    function procesar(vela, contexto) {
      var eventos = [];
      var zona = contexto && contexto.zona;
      if (!zona) { zonaActual = null; return eventos; }
      var k = claveZona(zona);
      if (zonaActual !== k) {
        zonaActual = k;
        // Decisión de la usuaria (15-dic-2026): si la ★ nueva se superpone con la
        // anterior (creció o se achicó por una caja nueva), es la MISMA zona:
        // conserva su estado y sus entradas; el techo nuevo es el que vale.
        var kAnterior = ultimaZona && claveZona(ultimaZona);
        if (!porZona[k] && kAnterior && porZona[kAnterior] && seSuperponen(ultimaZona, zona)) {
          porZona[k] = porZona[kAnterior];
          eventos.push({ tipo: 'zona_actualizada', zona: zona, anterior: ultimaZona });
        } else {
          eventos.push({ tipo: 'zona_detectada', zona: zona });
        }
      }
      ultimaZona = zona;
      var s = estadoDe(zona);
      if (vela.tiempo < inicio) return eventos;                // nada retroactivo
      if (s.estado === 'completa') return eventos;

      // 1) ¿Toca el techo una vela posterior a la que armó?
      if (s.estado === 'esperando_retesteo' && vela.tiempo > s.armadaEn && vela.low <= zona.top) {
        if (variacion === 'V2' && contexto.filtro1h !== true) {
          s.estado = s.entradas ? 'esperando_segunda' : 'detectada';
          s.armadaEn = null;
          eventos.push({ tipo: 'retesteo_sin_filtro_1h', zona: zona, tiempo: vela.tiempo,
            motivo: contexto.filtro1h === false ? 'el precio no está dentro de una caja verde de 1H' : 'no hay dato vigente de la caja de 1H' });
        } else {
          s.entradas += 1;
          s.ultimaEntradaEn = vela.tiempo;
          s.armadaEn = null;
          s.estado = s.entradas >= maxEntradas ? 'completa' : 'esperando_segunda';
          var dia = fechaLocal(vela.tiempo);
          entradasPorDia[dia] = (entradasPorDia[dia] || 0) + 1;
          eventos.push({ tipo: 'entrada', variacion: variacion, zona: zona, tiempo: vela.tiempo,
            numeroEnZona: s.entradas, numeroDelDia: entradasPorDia[dia] });
        }
        return eventos;
      }

      if (!vela.cerrada) return eventos;

      // 2) Vela cerrada: ¿arma?
      if (s.estado === 'detectada' && vela.close > zona.top) {
        s.estado = 'esperando_retesteo';
        s.armadaEn = vela.tiempo;
        eventos.push({ tipo: 'armada', zona: zona, tiempo: vela.tiempo });
      } else if (s.estado === 'esperando_segunda' && vela.tiempo > s.ultimaEntradaEn && vela.low > zona.top) {
        s.estado = 'esperando_retesteo';
        s.armadaEn = vela.tiempo;
        eventos.push({ tipo: 'armada', zona: zona, tiempo: vela.tiempo, segunda: true });
      }
      return eventos;
    }

    function estado(zona) {
      if (!zona) return { estado: 'sin_zona', entradas: 0 };
      var s = porZona[claveZona(zona)];
      return s ? { estado: s.estado, entradas: s.entradas } : { estado: 'detectada', entradas: 0 };
    }

    return { procesar: procesar, estado: estado, variacion: variacion, inicio: inicio };
  }

  /**
   * Pasa al monitor las velas de una lectura (las últimas, en orden).
   * La última vela está en curso; las anteriores están cerradas.
   * Cada vela cerrada se procesa UNA sola vez (memoria.ultimaCerrada guarda la
   * hora de la última ya vista); la vela en curso se revisa en cada lectura
   * para ver si toca el techo.
   * Cada evento lleva el índice de su vela (para dibujarlo en el gráfico).
   */
  function procesarVelas(monitor, memoria, velas, contexto) {
    var eventos = [];
    if (!velas || !velas.length) return eventos;
    velas.forEach(function (v, i) {
      var cerrada = i < velas.length - 1;
      if (cerrada) {
        if (memoria.ultimaCerrada != null && v.tiempo <= memoria.ultimaCerrada) return;
        memoria.ultimaCerrada = v.tiempo;
      }
      monitor.procesar({ tiempo: v.tiempo, open: v.open, high: v.high, low: v.low, close: v.close, cerrada: cerrada }, contexto)
        .forEach(function (e) { e.indice = v.indice; eventos.push(e); });
    });
    return eventos;
  }

  return { MAX_ENTRADAS: MAX_ENTRADAS, crearMonitor: crearMonitor, claveZona: claveZona, procesarVelas: procesarVelas };
});

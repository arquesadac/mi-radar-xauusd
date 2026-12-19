/*
 * MI RADAR XAUUSD — dibujo/dibujante-tv.js
 *
 * Dibuja las zonas del radar ENCIMA del gráfico, en una capa transparente propia.
 *  - No crea dibujos de TradingView, no los modifica y no se guardan en su diseño.
 *  - La capa no recibe clics: el gráfico se usa igual que siempre.
 *  - Ocultar la capa o cerrar la pestaña borra todo: no queda nada que limpiar.
 *
 * Estilos (guía del radar):
 *   ★ zona completa más fuerte   → verde sólido con relleno
 *   ✔ otras zonas completas      → verde punteado
 *   ◌ zonas a las que falta una  → naranja punteado
 *   caja verde 1H (filtro de V2) → solo sus líneas de techo y piso, punteadas
 *   En la ★ de V2 se agrega «1H ✔», «1H ✘» o «1H ?» según el filtro.
 *
 * Recibe las zonas del panel (window.postMessage, tipo 'zonas') y en cada cuadro
 * convierte precio → altura y vela → posición con partes internas de TradingView
 * (comprobadas el 14-dic-2026). Si la conversión falla, no dibuja nada.
 */
(function () {
  'use strict';
  if (window.__miRadarDibujante) return;
  window.__miRadarDibujante = true;

  var SIN_DATOS_MS = 5000;
  var ESTILOS = {
    // fondo / letra = colores de la etiqueta (caja rellena, como en la referencia)
    fuerte: { borde: '#4caf50', relleno: 'rgba(76,175,80,0.20)', grosor: 2, guiones: [], marca: '★', fondo: '#2e9b46', letra: '#ffffff' },
    completa: { borde: '#81c784', relleno: 'rgba(129,199,132,0.06)', grosor: 1.5, guiones: [6, 4], marca: '✔', fondo: '#3a8f4a', letra: '#ffffff' },
    casi: { borde: '#ff9800', relleno: null, grosor: 1.2, guiones: [3, 3], marca: '◌', fondo: '#f0a030', letra: '#1a1a1a' },
    caja1h: { borde: '#66bb6a', relleno: null, grosor: 1, guiones: [2, 5], marca: '' },
    entrada: { borde: '#29b6f6', relleno: null, grosor: 1, guiones: [], marca: '▲', fondo: '#0288d1', letra: '#ffffff' }
  };
  var COLOR_SL = '#ef5350', COLOR_TP = '#26a69a';

  var zonas = [];
  var visible = true;
  var recibidoEn = 0;

  var capa = document.createElement('canvas');
  capa.id = 'mi-radar-xauusd-capa';
  capa.style.cssText = 'position:fixed;pointer-events:none;z-index:3;left:0;top:0;width:0;height:0';
  document.body.appendChild(capa);
  var ctx = capa.getContext('2d');

  function herramientas() {
    var c = window.TradingViewApi && window.TradingViewApi.activeChart();
    var m = c.chartModel();
    var serie = m.mainSeries();
    var escala = serie.priceScale();
    var tiempo = m.timeScale();
    var alto = escala.height();
    // Lienzo del panel principal: el del gráfico cuya altura coincide con la escala de precios.
    var lienzos = Array.prototype.slice.call(document.querySelectorAll('.chart-gui-wrapper canvas'));
    var lienzo = lienzos.filter(function (cv) { return Math.abs(cv.getBoundingClientRect().height - alto) < 2; })[0];
    if (!lienzo) return null;
    var primerValor = serie.firstValue();
    return {
      rect: lienzo.getBoundingClientRect(),
      y: function (precio) { return escala.priceToCoordinate(precio, primerValor); },
      x: function (indice) { return tiempo.indexToCoordinate(indice); }
    };
  }

  // Etiquetas cortas: el detalle completo está en el panel.
  function etiqueta(z) {
    var e = ESTILOS[z.tipo];
    var filtro = z.filtro1h === true ? ' · 1H ✔' : z.filtro1h === false ? ' · 1H ✘' : z.variacion === 'V2' ? ' · 1H ?' : '';
    if (z.tipo === 'fuerte') return e.marca + ' ' + z.variacion + ' · ' + z.numCajas + ' cajas (' + z.temporalidades + ') · ' + z.textoRango + filtro;
    if (z.tipo === 'casi') return e.marca + ' ' + z.variacion + ' · ' + z.numCajas + ' · falta ' + z.faltan + 'm';
    return e.marca + ' ' + z.variacion + ' · ' + z.numCajas;
  }

  function dibujar() {
    requestAnimationFrame(dibujar);
    var h;
    try { h = (visible && zonas.length && Date.now() - recibidoEn < SIN_DATOS_MS) ? herramientas() : null; } catch (e) { h = null; }
    if (!h) { if (capa.width) { capa.width = 0; capa.height = 0; capa.style.width = '0'; capa.style.height = '0'; } return; }

    var dpr = window.devicePixelRatio || 1;
    var r = h.rect;
    var anchoPx = Math.round(r.width * dpr), altoPx = Math.round(r.height * dpr);
    if (capa.width !== anchoPx || capa.height !== altoPx) { capa.width = anchoPx; capa.height = altoPx; }
    capa.style.left = r.left + 'px'; capa.style.top = r.top + 'px';
    capa.style.width = r.width + 'px'; capa.style.height = r.height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, r.width, r.height);
    ctx.font = '11px system-ui, Segoe UI, sans-serif';
    ctx.textBaseline = 'middle';

    // Posición en pantalla de cada zona (las que quedan fuera de la vista se saltan).
    var orden = { caja1h: -1, casi: 0, completa: 1, fuerte: 2 };
    var visibles = [];
    var entradasVisibles = [];
    zonas.forEach(function (z) {
      if (!z || !ESTILOS[z.tipo]) return; // tipo desconocido: no se dibuja (y no rompe la capa)
      if (z.tipo === 'entrada') { entradasVisibles.push(z); return; }
      var yArriba = h.y(z.top), yAbajo = h.y(z.bottom);
      if (!isFinite(yArriba) || !isFinite(yAbajo)) return;
      if (z.tipo === 'caja1h') { dibujarCaja1h(z, yArriba, yAbajo, r.width, r.height); return; }
      if (yAbajo < 0 || yArriba > r.height) return;
      var x1 = z.desdeIndice == null ? 0 : Math.max(0, h.x(z.desdeIndice));
      if (!isFinite(x1) || x1 >= r.width) return;
      visibles.push({ z: z, e: ESTILOS[z.tipo], yArriba: yArriba, yAbajo: yAbajo, x1: x1, x2: r.width, alto: Math.max(1, yAbajo - yArriba) });
    });

    // 1) Rectángulos: primero los débiles y al final la ★, para que quede encima.
    visibles.slice().sort(function (a, b) { return orden[a.z.tipo] - orden[b.z.tipo]; }).forEach(function (v) {
      var e = v.e;
      if (e.relleno) { ctx.fillStyle = e.relleno; ctx.fillRect(v.x1, v.yArriba, v.x2 - v.x1, v.alto); }
      ctx.strokeStyle = e.borde; ctx.lineWidth = e.grosor; ctx.setLineDash(e.guiones);
      ctx.strokeRect(v.x1 + 0.5, v.yArriba + 0.5, v.x2 - v.x1 - 1, v.alto);
      ctx.setLineDash([]);
    });

    // 2) Etiquetas, como en la referencia: caja rellena del color de la zona,
    //    pegada al borde derecho (junto a la escala de precios) y apoyada sobre
    //    la línea de arriba de su zona. Se ponen en orden de importancia (la ★
    //    primero); si una choca con otra ya puesta, se corre a la izquierda en la
    //    misma altura (así sigue junto a su zona); después de 3 intentos se
    //    omite (el rectángulo sí se dibuja).
    var ALTO_ETIQUETA = 15;
    var ocupadas = [];
    ctx.font = 'bold 11px system-ui, Segoe UI, sans-serif';
    visibles.slice().sort(function (a, b) { return orden[b.z.tipo] - orden[a.z.tipo]; }).forEach(function (v) {
      var z = v.z, e = v.e;
      var texto = etiqueta(z);
      var ancho = Math.ceil(ctx.measureText(texto).width) + 12;
      var tx = Math.max(0, r.width - ancho - 4);
      var ty = v.yArriba - ALTO_ETIQUETA; // borde de arriba de la etiqueta
      var choca = function (y) {
        return ocupadas.some(function (o) { return y < o.y + ALTO_ETIQUETA && y + ALTO_ETIQUETA > o.y && tx < o.x2 && tx + ancho > o.x1; });
      };
      var intentos = 0;
      while (choca(ty) && intentos < 3) {
        tx = Math.min.apply(null, ocupadas.filter(function (o) { return ty < o.y + ALTO_ETIQUETA && ty + ALTO_ETIQUETA > o.y && tx < o.x2 && tx + ancho > o.x1; }).map(function (o) { return o.x1; })) - ancho - 3;
        intentos++;
      }
      if (tx < 0 || choca(ty) || ty + ALTO_ETIQUETA < 0 || ty > r.height) return;
      ocupadas.push({ y: ty, x1: tx, x2: tx + ancho });
      cajaRedondeada(tx, ty, ancho, ALTO_ETIQUETA, 3);
      ctx.fillStyle = e.fondo; ctx.fill();
      ctx.fillStyle = e.letra; ctx.fillText(texto, tx + 6, ty + ALTO_ETIQUETA / 2 + 0.5);
    });
    ctx.font = '11px system-ui, Segoe UI, sans-serif';

    // 3) Entradas: triángulo bajo el precio de entrada, en su vela; la última de
    //    cada variación lleva además sus líneas de SL (rojo) y TP (verde azulado).
    entradasVisibles.forEach(function (z) { dibujarEntrada(z, h, r); });
  }

  function dibujarEntrada(z, h, r) {
    var x = h.x(z.indice), y = h.y(z.entrada);
    if (!isFinite(x) || !isFinite(y) || x < -10 || x > r.width + 10) return;
    [[z.tp, COLOR_TP, 'TP'], [z.sl, COLOR_SL, 'SL']].forEach(function (l) {
      if (l[0] == null || !isFinite(l[0])) return;
      var yl = h.y(l[0]);
      if (!isFinite(yl) || yl < 0 || yl > r.height) return;
      ctx.strokeStyle = l[1]; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(Math.max(0, x), Math.round(yl) + 0.5); ctx.lineTo(r.width, Math.round(yl) + 0.5); ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = 'bold 11px system-ui, Segoe UI, sans-serif';
      var texto = l[2] + ' ' + Number(l[0]).toFixed(2);
      var w = Math.ceil(ctx.measureText(texto).width) + 12;
      cajaRedondeada(r.width - w - 4, yl - 15, w, 15, 3);
      ctx.fillStyle = l[1]; ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.fillText(texto, r.width - w + 2, yl - 7);
    });
    // triángulo apuntando hacia arriba, justo debajo del precio de entrada
    var e = ESTILOS.entrada;
    ctx.fillStyle = e.borde;
    ctx.beginPath(); ctx.moveTo(x, y + 3); ctx.lineTo(x - 6, y + 13); ctx.lineTo(x + 6, y + 13); ctx.closePath(); ctx.fill();
    ctx.font = 'bold 11px system-ui, Segoe UI, sans-serif';
    var w2 = Math.ceil(ctx.measureText(z.texto).width) + 12;
    var tx = Math.min(Math.max(0, x - w2 / 2), r.width - w2);
    cajaRedondeada(tx, y + 15, w2, 15, 3);
    ctx.fillStyle = e.fondo; ctx.fill();
    ctx.fillStyle = e.letra; ctx.fillText(z.texto, tx + 6, y + 23);
    ctx.font = '11px system-ui, Segoe UI, sans-serif';
  }

  function cajaRedondeada(x, y, w, h, radio) {
    ctx.beginPath();
    ctx.moveTo(x + radio, y);
    ctx.arcTo(x + w, y, x + w, y + h, radio);
    ctx.arcTo(x + w, y + h, x, y + h, radio);
    ctx.arcTo(x, y + h, x, y, radio);
    ctx.arcTo(x, y, x + w, y, radio);
    ctx.closePath();
  }

  // La caja verde 1H suele ser mucho más alta que la vista: se dibujan solo sus
  // bordes (techo y piso) con una etiqueta pequeña hacia el centro (a la
  // izquierda está la leyenda de TradingView y a la derecha la tabla de AlejandroFx).
  function dibujarCaja1h(z, yArriba, yAbajo, ancho, alto) {
    var e = ESTILOS.caja1h;
    [[yArriba, 'techo'], [yAbajo, 'piso']].forEach(function (par) {
      var y = par[0];
      if (y < 0 || y > alto) return;
      ctx.strokeStyle = e.borde; ctx.lineWidth = e.grosor; ctx.setLineDash(e.guiones);
      ctx.beginPath(); ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(ancho, Math.round(y) + 0.5); ctx.stroke();
      ctx.setLineDash([]);
      var texto = 'Caja verde 1H · ' + par[1] + ' ' + (par[1] === 'techo' ? z.textoRango.split(' – ')[1] : z.textoRango.split(' – ')[0]);
      var w = ctx.measureText(texto).width + 8;
      var ty = par[1] === 'techo' ? y + 9 : y - 9;
      var tx = Math.max(4, Math.round(ancho * 0.4));
      ctx.fillStyle = 'rgba(17,17,17,0.85)'; ctx.fillRect(tx, ty - 7, w, 14);
      ctx.fillStyle = e.borde; ctx.fillText(texto, tx + 4, ty);
    });
  }

  window.addEventListener('message', function (ev) {
    if (ev.source !== window || !ev.data || ev.data.__miRadarXauusd !== true || ev.data.tipo !== 'zonas') return;
    zonas = Array.isArray(ev.data.zonas) ? ev.data.zonas : [];
    visible = ev.data.visible !== false;
    recibidoEn = Date.now();
  });

  requestAnimationFrame(dibujar);
})();

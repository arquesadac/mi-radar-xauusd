/*
 * MI RADAR XAUUSD — pruebas/pruebas-motor.js
 * Las 10 pruebas pedidas para el motor, más pruebas con la lectura real.
 * Requiere: motor/*.js, pruebas/mini-prueba.js y pruebas/datos/captura-2026-12-14-2233.js
 */
(function (root) {
  'use strict';
  var R = root.MiRadar;
  var prueba = root.MiniPrueba.prueba;
  var CAP = root.CAPTURA_2233;
  var V1_ID = 'zBXHNV';
  var V2_ID = '8Ajkge';
  var CINCO_MIN = 5 * 60 * 1000;

  function caja(id, tf, bottom, top) { return { id: id, tf: String(tf), bottom: bottom, top: top }; }
  function rango(z) { return [Number(z.bottom.toFixed(3)), Number(z.top.toFixed(3))]; }
  function vela(t, o, h, l, c, cerrada) { return { tiempo: t, open: o, high: h, low: l, close: c, cerrada: cerrada !== false }; }

  // ---------- 1. Detección de cada color ----------
  prueba('1. Colores', 'La tabla de V1 da un color distinto a cada una de sus 6 temporalidades', function (a) {
    var r = R.mapaDeColores(CAP.instances[V1_ID].table);
    a.igual(r.errores, []);
    a.igual(r.mapa.size, 6);
    a.igual(r.mapa.get('#e6194b'), '5', 'rojo');
    a.igual(r.mapa.get('#0082c8'), '6', 'azul');
    a.igual(r.mapa.get('#f58230'), '1', 'naranja');
    a.igual(r.mapa.get('#911eb4'), '2', 'morado');
    a.igual(r.mapa.get('#46d2d2'), '3', 'celeste');
    a.igual(r.mapa.get('#f032e6'), '4', 'magenta');
  });
  prueba('1. Colores', 'Las cajas verde y amarilla se reconocen como bloque, no como temporalidad', function (a) {
    var r = R.clasificarCajas(CAP.instances[V1_ID]);
    a.igual(r.desconocidas.length, 0, 'cajas sin reconocer');
    a.igual(r.bloques.map(function (b) { return b.tipo; }).sort(), ['amarillo', 'verde', 'verde']);
  });
  prueba('1. Colores', 'Un color que no está en la tabla queda como desconocido (no se inventa)', function (a) {
    var r = R.clasificarCajas({ table: [{ tf: '5', color: '#e6194b' }], boxes: [{ id: 1, top: 2, bottom: 1, color: '#123456' }] });
    a.igual(r.cajas.length, 0);
    a.igual(r.desconocidas.length, 1);
    a.igual(r.desconocidas[0].motivo, 'color que no está en la tabla');
  });

  // ---------- 2. Identificación de cada temporalidad ----------
  prueba('2. Temporalidades', 'El mismo naranja es 1 minuto en V1 y 4 minutos en V2', function (a) {
    a.igual(R.mapaDeColores(CAP.instances[V1_ID].table).mapa.get('#f58230'), '1');
    a.igual(R.mapaDeColores(CAP.instances[V2_ID].table).mapa.get('#f58230'), '4');
  });
  prueba('2. Temporalidades', 'Cada copia se reconoce como V1 o V2 por sus temporalidades adicionales', function (a) {
    var r = R.identificarVariaciones(CAP.instances);
    a.igual(r.errores, []);
    a.igual(r.V1, V1_ID);
    a.igual(r.V2, V2_ID);
  });
  prueba('2. Temporalidades', 'Conteo de cajas por temporalidad en la lectura real', function (a) {
    a.igual(R.contarPorTemporalidad(R.clasificarCajas(CAP.instances[V1_ID]).cajas), { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3, 6: 3 });
    a.igual(R.contarPorTemporalidad(R.clasificarCajas(CAP.instances[V2_ID]).cajas), { 4: 3, 5: 3, 6: 3 });
  });
  prueba('2. Temporalidades', 'Avisa si falta una copia o si tiene otras temporalidades', function (a) {
    var r = R.identificarVariaciones({ x: { additionalTimeframes: '1,2,3,4,5,6' }, y: { additionalTimeframes: '4,5' } });
    a.igual(r.V2, null);
    a.verdadero(r.errores.some(function (e) { return e.indexOf('V2') !== -1; }), 'debe avisar que falta V2');
    a.verdadero(r.errores.some(function (e) { return e.indexOf('"4,5"') !== -1; }), 'debe avisar de la copia con 4,5');
  });
  prueba('2. Temporalidades', 'Avisa si la tabla no muestra una temporalidad requerida', function (a) {
    var r = R.validarTabla({ table: [{ tf: '5', color: '#e6194b' }, { tf: '6', color: '#0082c8' }] }, 'V2');
    a.igual(r.ok, false);
    a.igual(r.faltan, ['4']);
  });

  // ---------- 3. Superposición de dos cajas ----------
  prueba('3. Superposición', 'Dos cajas encimadas dan la zona de su intersección', function (a) {
    var z = R.calcularZonas([caja('a', 4, 100, 106), caja('b', 5, 103, 110)], ['4', '5']);
    var comp = z.filter(function (x) { return x.completa; });
    a.igual(comp.length, 1);
    a.igual(rango(comp[0]), [103, 106]);
    a.igual(comp[0].numCajas, 2);
  });
  prueba('3. Superposición', 'Dos cajas que solo se tocan en un borde no se enciman', function (a) {
    var z = R.calcularZonas([caja('a', 4, 100, 103), caja('b', 5, 103, 110)], ['4', '5']);
    a.igual(z.filter(function (x) { return x.completa; }).length, 0);
  });

  // ---------- 4. Confluencia completa V1 ----------
  prueba('4. Completa V1', 'Seis temporalidades encimadas forman una zona completa', function (a) {
    var cs = [caja(1, 1, 100, 110), caja(2, 2, 101, 109), caja(3, 3, 102, 108), caja(4, 4, 103, 107), caja(5, 5, 104, 112), caja(6, 6, 99, 106)];
    var cl = R.clasificarZonas(R.calcularZonas(cs, R.VARIACIONES.V1.requeridas), { requeridas: R.VARIACIONES.V1.requeridas });
    a.verdadero(cl.fuerte, 'debe haber ★');
    a.igual(rango(cl.fuerte), [104, 106]);
    a.igual(cl.fuerte.numCajas, 6);
  });
  prueba('4. Completa V1', 'Lectura real: V1 no tiene ninguna zona completa en este momento', function (a) {
    var cajas = R.clasificarCajas(CAP.instances[V1_ID]).cajas;
    var cl = R.clasificarZonas(R.calcularZonas(cajas, R.VARIACIONES.V1.requeridas), { requeridas: R.VARIACIONES.V1.requeridas });
    a.igual(cl.fuerte, null);
    a.igual(cl.otrasCompletas.length, 0);
  });

  // ---------- 5. Confluencia completa V2 ----------
  prueba('5. Completa V2', 'Lectura real: V2 tiene 2 zonas completas de 3 cajas (una unida de 2 partes)', function (a) {
    var cajas = R.clasificarCajas(CAP.instances[V2_ID]).cajas;
    var cl = R.clasificarZonas(R.calcularZonas(cajas, R.VARIACIONES.V2.requeridas), { requeridas: R.VARIACIONES.V2.requeridas });
    a.igual(rango(cl.fuerte), [3674.69, 3681.17], '★ (unida, gana por ser la más ancha)');
    a.igual(cl.fuerte.numCajas, 3, 'máximo de las partes, no la suma');
    a.igual(cl.fuerte.partes.map(rango), [[3674.69, 3678.22], [3678.22, 3681.17]]);
    a.igual(cl.otrasCompletas.map(rango), [[3694.66, 3696.52]]);
    a.igual(cl.empate && cl.empate.conCuantas, 2);
  });
  prueba('5. Completa V2', 'Sin unir (opción unirContiguas: false) se ven las 3 zonas separadas', function (a) {
    var cajas = R.clasificarCajas(CAP.instances[V2_ID]).cajas;
    var cl = R.clasificarZonas(R.calcularZonas(cajas, ['4', '5', '6'], { unirContiguas: false }), { requeridas: ['4', '5', '6'] });
    a.igual(rango(cl.fuerte), [3674.69, 3678.22]);
    a.igual(cl.otrasCompletas.map(rango), [[3678.22, 3681.17], [3694.66, 3696.52]]);
  });
  prueba('5. Completa V2', 'Unir pegadas: cuenta el máximo y no une si hay un hueco o una zona incompleta en medio', function (a) {
    var cs = [caja(1, 4, 100, 104), caja(2, 5, 100, 104), caja(3, 6, 100, 102), caja(4, 6, 102, 104), caja(5, 5, 101, 103),
      caja(6, 4, 110, 112), caja(7, 5, 110, 112), caja(8, 6, 110, 111), caja(9, 6, 111.5, 112)];
    var z = R.calcularZonas(cs, ['4', '5', '6']).filter(function (x) { return x.completa; });
    a.igual(z.map(rango), [[100, 104], [110, 111], [111.5, 112]]);
    a.igual(z[0].numCajas, 4, 'en 101–102 se enciman 4 cajas (1,2,3,5)');
  });
  prueba('5. Completa V2', 'Con el desempate "más cercana primero" la ★ cambia a la de arriba', function (a) {
    var cajas = R.clasificarCajas(CAP.instances[V2_ID]).cajas;
    var cl = R.clasificarZonas(R.calcularZonas(cajas, R.VARIACIONES.V2.requeridas), { requeridas: R.VARIACIONES.V2.requeridas, precio: 3698.8, desempate: ['cajas', 'cercania', 'ancho'] });
    a.igual(rango(cl.fuerte), [3694.66, 3696.52]);
  });

  // ---------- 6. Varias cajas de una misma temporalidad ----------
  prueba('6. Misma temporalidad', 'Se cuentan todas las cajas, aunque se repita la temporalidad', function (a) {
    var cs = [caja(1, 4, 100, 110), caja(2, 4, 101, 108), caja(3, 5, 102, 109), caja(4, 6, 103, 107), caja(5, 6, 100, 112)];
    var cl = R.clasificarZonas(R.calcularZonas(cs, ['4', '5', '6']), { requeridas: ['4', '5', '6'] });
    a.igual(rango(cl.fuerte), [102, 109], 'partes completas pegadas 102–103, 103–107, 107–108 y 108–109, unidas');
    a.igual(cl.fuerte.numCajas, 5, 'en 103–107 se enciman las 5');
    a.igual(cl.fuerte.porTf, { 4: 2, 5: 1, 6: 2 });
  });
  prueba('6. Misma temporalidad', 'La zona con más cajas gana la ★ aunque sea más angosta', function (a) {
    var cs = [caja(1, 4, 100, 110), caja(2, 5, 100, 110), caja(3, 6, 100, 110),
      caja(4, 4, 200, 202), caja(5, 4, 200, 202), caja(6, 5, 200, 202), caja(7, 6, 200, 202)];
    var cl = R.clasificarZonas(R.calcularZonas(cs, ['4', '5', '6']), { requeridas: ['4', '5', '6'] });
    a.igual(rango(cl.fuerte), [200, 202]);
    a.igual(cl.otrasCompletas.map(rango), [[100, 110]]);
    a.igual(cl.empate, null);
  });

  // ---------- 7. Zona incompleta ----------
  prueba('7. Incompleta', 'Una zona a la que le falta una temporalidad dice cuál falta', function (a) {
    var cs = [caja(1, 4, 100, 110), caja(2, 6, 102, 108)];
    var cl = R.clasificarZonas(R.calcularZonas(cs, ['4', '5', '6']), { requeridas: ['4', '5', '6'] });
    a.igual(cl.fuerte, null);
    a.igual(cl.incompletas.length, 1);
    a.igual(rango(cl.incompletas[0]), [102, 108]);
    a.igual(cl.incompletas[0].faltan, ['5']);
  });
  prueba('7. Incompleta', 'Al unir zonas "falta una" pegadas se cuenta la parte más cargada, no la suma', function (a) {
    var cs = [caja(1, 4, 100, 104), caja(2, 5, 100, 102), caja(3, 5, 102, 104)];
    var cl = R.clasificarZonas(R.calcularZonas(cs, ['4', '5', '6']), { requeridas: ['4', '5', '6'] });
    a.igual(cl.incompletas.map(rango), [[100, 104]]);
    a.igual(cl.incompletas[0].numCajas, 2, 'la suma daría 3');
    a.igual(cl.incompletas[0].faltan, ['6']);
  });
  prueba('7. Incompleta', 'Lectura real V1: tres zonas "falta una"', function (a) {
    var cajas = R.clasificarCajas(CAP.instances[V1_ID]).cajas;
    var cl = R.clasificarZonas(R.calcularZonas(cajas, R.VARIACIONES.V1.requeridas), { requeridas: R.VARIACIONES.V1.requeridas });
    a.igual(cl.incompletas.map(rango), [[3693.41, 3694.66], [3694.66, 3696.52], [3691.495, 3692.05]]);
    a.igual(cl.incompletas.map(function (z) { return z.faltan[0]; }), ['4', '1', '5']);
    a.igual(cl.incompletas.map(function (z) { return z.numCajas; }), [6, 5, 5], 'la unida 3693.41–3694.66 cuenta su parte más cargada (6), no la suma');
  });
  prueba('7. Incompleta', 'Lectura real V2: las "falta una" pegadas a una zona completa no se muestran', function (a) {
    var cajas = R.clasificarCajas(CAP.instances[V2_ID]).cajas;
    var cl = R.clasificarZonas(R.calcularZonas(cajas, R.VARIACIONES.V2.requeridas), { requeridas: R.VARIACIONES.V2.requeridas });
    a.igual(cl.incompletas.map(rango), [[3693.41, 3694.11], [3689.82, 3692.05]]);
    a.igual(cl.incompletas.map(function (z) { return z.faltan[0]; }), ['4', '5']);
  });

  // ---------- 8. Actualización cuando cambian las cajas ----------
  prueba('8. Actualización', 'Si desaparece una caja, la zona deja de estar completa', function (a) {
    var cajas = R.clasificarCajas(CAP.instances[V2_ID]).cajas.filter(function (c) { return c.id !== 6420; });
    var cl = R.clasificarZonas(R.calcularZonas(cajas, ['4', '5', '6']), { requeridas: ['4', '5', '6'] });
    a.igual(rango(cl.fuerte), [3678.22, 3681.17], 'la ★ pasa a la siguiente');
  });
  prueba('8. Actualización', 'Si aparece una caja nueva encima, la zona suma una caja y gana la ★', function (a) {
    var cajas = R.clasificarCajas(CAP.instances[V2_ID]).cajas.concat([caja(99999, '5', 3694.0, 3697.5)]);
    var cl = R.clasificarZonas(R.calcularZonas(cajas, ['4', '5', '6']), { requeridas: ['4', '5', '6'] });
    a.igual(rango(cl.fuerte), [3694.66, 3697], 'se une con la parte de arriba, también completa');
    a.igual(cl.fuerte.numCajas, 4);
  });

  // ---------- 9. Retesteo ----------
  var ZONA = { bottom: 100, top: 105 };
  var T0 = new Date(2026, 11, 15, 10, 0).getTime();
  function tipos(evs) { return evs.map(function (e) { return e.tipo; }).filter(function (t) { return t !== 'zona_detectada'; }); }

  prueba('9. Retesteo', 'Arriba de la zona y luego toca el techo → una entrada', function (a) {
    var m = R.crearMonitor({ variacion: 'V1', inicio: T0 });
    a.igual(tipos(m.procesar(vela(T0, 106, 108, 105.5, 107), { zona: ZONA })), ['armada']);
    a.igual(m.estado(ZONA).estado, 'esperando_retesteo');
    var ev = m.procesar(vela(T0 + CINCO_MIN, 107, 107, 104.9, 105.5, false), { zona: ZONA });
    a.igual(tipos(ev), ['entrada']);
    a.igual(ev[ev.length - 1].numeroEnZona, 1);
  });
  prueba('9. Retesteo', 'Si entra a la zona sin haber estado arriba, no hay entrada', function (a) {
    var m = R.crearMonitor({ variacion: 'V1', inicio: T0 });
    a.igual(tipos(m.procesar(vela(T0, 98, 104, 97, 103), { zona: ZONA })), []);
    a.igual(tipos(m.procesar(vela(T0 + CINCO_MIN, 103, 104.5, 101, 102), { zona: ZONA })), []);
  });
  prueba('9. Retesteo', 'La vela que arma no puede ser la misma que da la entrada', function (a) {
    var m = R.crearMonitor({ variacion: 'V1', inicio: T0 });
    a.igual(tipos(m.procesar(vela(T0, 104, 108, 104, 107), { zona: ZONA })), ['armada']);
  });
  prueba('9. Retesteo', 'No hay señales retroactivas: las velas antes de abrir el radar no cuentan', function (a) {
    var m = R.crearMonitor({ variacion: 'V1', inicio: T0 });
    a.igual(tipos(m.procesar(vela(T0 - CINCO_MIN, 106, 108, 105.5, 107), { zona: ZONA })), []);
    a.igual(tipos(m.procesar(vela(T0, 107, 107, 104, 104.5), { zona: ZONA })), []);
  });
  prueba('9. Retesteo', 'Segunda entrada solo tras una vela completa arriba; máximo 2 por zona', function (a) {
    var m = R.crearMonitor({ variacion: 'V1', inicio: T0 });
    m.procesar(vela(T0, 106, 108, 105.5, 107), { zona: ZONA });
    a.igual(tipos(m.procesar(vela(T0 + CINCO_MIN, 107, 107, 104.9, 106), { zona: ZONA })), ['entrada']);
    a.igual(tipos(m.procesar(vela(T0 + 2 * CINCO_MIN, 106, 107, 104.5, 106.5), { zona: ZONA })), [], 'vela no completa arriba');
    a.igual(tipos(m.procesar(vela(T0 + 3 * CINCO_MIN, 106.5, 108, 105.5, 107), { zona: ZONA })), ['armada']);
    var ev = m.procesar(vela(T0 + 4 * CINCO_MIN, 107, 107, 105, 106), { zona: ZONA });
    a.igual(tipos(ev), ['entrada']);
    a.igual(ev[ev.length - 1].numeroEnZona, 2);
    a.igual(ev[ev.length - 1].numeroDelDia, 2, 'aviso de «2.ª del día»');
    a.igual(m.estado(ZONA).estado, 'completa');
    m.procesar(vela(T0 + 5 * CINCO_MIN, 106, 109, 106, 108), { zona: ZONA });
    a.igual(tipos(m.procesar(vela(T0 + 6 * CINCO_MIN, 108, 108, 104, 105), { zona: ZONA })), [], 'no hay tercera');
  });
  prueba('9. Retesteo', 'V2 sin caja verde de 1H no da señal; con la caja verde sí', function (a) {
    var m = R.crearMonitor({ variacion: 'V2', inicio: T0 });
    m.procesar(vela(T0, 106, 108, 105.5, 107), { zona: ZONA, filtro1h: false });
    a.igual(tipos(m.procesar(vela(T0 + CINCO_MIN, 107, 107, 104.9, 106), { zona: ZONA, filtro1h: false })), ['retesteo_sin_filtro_1h']);
    a.igual(m.estado(ZONA).entradas, 0);
    m.procesar(vela(T0 + 2 * CINCO_MIN, 106, 108, 105.5, 107), { zona: ZONA, filtro1h: true });
    a.igual(tipos(m.procesar(vela(T0 + 3 * CINCO_MIN, 107, 107, 104.9, 106), { zona: ZONA, filtro1h: true })), ['entrada']);
  });
  prueba('9. Retesteo', 'V2 sin dato de 1H (null) tampoco da señal', function (a) {
    var m = R.crearMonitor({ variacion: 'V2', inicio: T0 });
    m.procesar(vela(T0, 106, 108, 105.5, 107), { zona: ZONA, filtro1h: null });
    a.igual(tipos(m.procesar(vela(T0 + CINCO_MIN, 107, 107, 104.9, 106), { zona: ZONA, filtro1h: null })), ['retesteo_sin_filtro_1h']);
  });
  prueba('9. Retesteo', 'Un hueco de precio que salta por debajo del techo cuenta como toque (regla provisional)', function (a) {
    var m = R.crearMonitor({ variacion: 'V1', inicio: T0 });
    m.procesar(vela(T0, 106, 108, 105.5, 107), { zona: ZONA });
    a.igual(tipos(m.procesar(vela(T0 + CINCO_MIN, 99, 99.5, 98, 98.5), { zona: ZONA })), ['entrada']);
  });
  prueba('9. Retesteo', 'Una zona nueva empieza siempre desde "detectada"', function (a) {
    var m = R.crearMonitor({ variacion: 'V1', inicio: T0 });
    m.procesar(vela(T0, 106, 108, 105.5, 107), { zona: ZONA });
    var otra = { bottom: 90, top: 95 };
    a.igual(m.estado(otra).estado, 'detectada');
    a.igual(tipos(m.procesar(vela(T0 + CINCO_MIN, 96, 97, 94, 94.5), { zona: otra })), [], 'no hereda el armado');
  });
  prueba('9. Retesteo', 'Si la ★ crece (caso real: techo 3699.13 → 3701.05) conserva el armado y usa el techo nuevo', function (a) {
    var m = R.crearMonitor({ variacion: 'V1', inicio: T0 });
    var vieja = { bottom: 3695.71, top: 3699.13 }, nueva = { bottom: 3695.71, top: 3701.05 };
    m.procesar(vela(T0, 3699, 3703, 3698, 3702), { zona: vieja });                 // cierra arriba → arma
    a.igual(m.estado(vieja).estado, 'esperando_retesteo');
    var ev = m.procesar(vela(T0 + CINCO_MIN, 3702, 3706, 3701.5, 3705, false), { zona: nueva });
    a.igual(ev.map(function (e) { return e.tipo; }), ['zona_actualizada'], 'misma zona, sin tocar el techo nuevo todavía');
    a.igual(m.estado(nueva).estado, 'esperando_retesteo');
    ev = m.procesar(vela(T0 + CINCO_MIN, 3702, 3706, 3701.0, 3705, false), { zona: nueva });
    a.igual(tipos(ev), ['entrada'], 'toca 3701.05, el techo nuevo');
  });
  prueba('9. Retesteo', 'Una ★ con 2 entradas sigue completa aunque crezca; si se mueve lejos, empieza de cero', function (a) {
    var m = R.crearMonitor({ variacion: 'V1', inicio: T0, maxEntradas: 1 });
    m.procesar(vela(T0, 106, 108, 105.5, 107), { zona: ZONA });
    m.procesar(vela(T0 + CINCO_MIN, 107, 107, 104.9, 105.5, false), { zona: ZONA }); // entrada (máximo = 1 en esta prueba)
    var crecida = { bottom: 100, top: 106 };
    m.procesar(vela(T0 + 2 * CINCO_MIN, 107, 108, 106.5, 107), { zona: crecida });
    a.igual(m.estado(crecida), { estado: 'completa', entradas: 1 }, 'no da más entradas por crecer');
    var lejos = { bottom: 120, top: 125 };
    m.procesar(vela(T0 + 3 * CINCO_MIN, 110, 111, 109, 110), { zona: lejos });
    a.igual(m.estado(lejos), { estado: 'detectada', entradas: 0 });
  });

  // ---------- 10. Cálculo de SL y TP ----------
  prueba('10. SL y TP', 'Ejemplo de la guía: entrada 4105, piso 4099, ratio 0.9', function (a) {
    var n = R.calcularNiveles({ techo: 4105, piso: 4099, ratio: 0.9 });
    a.igual(n.ok, true);
    a.cerca(n.distancia, 6, 1e-9, 'distancia');
    a.cerca(n.tp, 4111, 1e-9, 'TP');
    a.cerca(n.sl, 4098.33, 0.005, 'SL');
    a.cerca(n.riesgo, 6.67, 0.005, 'riesgo');
    a.cerca(n.relacionReal, 0.9, 1e-9, 'la relación real es 0.9:1, no 1:1');
  });
  prueba('10. SL y TP', 'Ratio 1 deja el SL justo en el piso; ratio 0.8 más abajo', function (a) {
    a.cerca(R.calcularNiveles({ techo: 4105, piso: 4099, ratio: 1 }).sl, 4099, 1e-9);
    a.cerca(R.calcularNiveles({ techo: 4105, piso: 4099, ratio: 0.8 }).sl, 4097.5, 1e-9);
  });
  prueba('10. SL y TP', 'Rechaza ratios no permitidos y pisos por encima de la entrada', function (a) {
    a.igual(R.calcularNiveles({ techo: 4105, piso: 4099, ratio: 0.5 }).ok, false);
    a.igual(R.calcularNiveles({ techo: 4105, piso: 4106, ratio: 0.9 }).ok, false);
  });
  prueba('10. SL y TP', 'Los 3 ejemplos de su captura dan el mismo piso y su SL (± 2 centavos)', function (a) {
    var ej = [[3681.49, 3634.09, 3724.14], [3673.95, 3634.93, 3709.06], [3671.99, 3635.14, 3705.14]];
    ej.forEach(function (e) {
      var piso = 2 * e[0] - e[2];
      a.cerca(piso, 3638.84, 0.005, 'piso implícito de ' + e[0]);
      var n = R.calcularNiveles({ techo: e[0], piso: piso, ratio: 0.9 });
      a.cerca(n.sl, e[1], 0.02, 'SL de ' + e[0]);
    });
  });
  prueba('10. SL y TP', 'Lectura real V2: la ★ usa el piso de la caja verde grande', function (a) {
    var cl2 = R.clasificarCajas(CAP.instances[V2_ID]);
    var cl = R.clasificarZonas(R.calcularZonas(cl2.cajas, ['4', '5', '6']), { requeridas: ['4', '5', '6'] });
    var n = R.nivelesDeZona(cl.fuerte, cl2.bloques, 0.9);
    a.igual(n.ok, true);
    a.igual(n.reglaPiso, 'dentro');
    a.cerca(n.piso, 3638.13, 1e-9, 'piso');
    a.cerca(n.entrada, 3681.17, 1e-9, 'entrada (techo de la zona unida)');
    a.cerca(n.tp, 3724.21, 1e-6, 'TP');
    a.cerca(n.sl, 3633.3478, 0.0001, 'SL');
  });
  prueba('10. SL y TP', 'Zona por encima del bloque principal: piso = techo del bloque', function (a) {
    var cl2 = R.clasificarCajas(CAP.instances[V2_ID]);
    var n = R.nivelesDeZona({ bottom: 3694.66, top: 3696.52 }, cl2.bloques, 0.9);
    a.igual(n.reglaPiso, 'arriba');
    a.cerca(n.piso, 3690.325, 1e-9);
    a.cerca(n.distancia, 6.195, 1e-6);
  });
  prueba('10. SL y TP', 'Las cajas amarillas no sirven de piso: solo la verde (caso real del 15-dic)', function (a) {
    var amarillas = [{ bottom: 3693.755, top: 3694.27, tipo: 'amarillo' }, { bottom: 3695.71, top: 3699.13, tipo: 'amarillo' }, { bottom: 3699.13, top: 3701.765, tipo: 'amarillo' }];
    var n = R.nivelesDeZona({ bottom: 3695.71, top: 3701.05 }, amarillas, 0.9);
    a.igual(n.ok, false, 'sin caja verde no hay SL/TP');
    var conVerde = amarillas.concat([{ bottom: 3638.13, top: 3690.325, tipo: 'verde' }]);
    a.cerca(R.nivelesDeZona({ bottom: 3695.71, top: 3701.05 }, conVerde, 0.9).piso, 3690.325, 1e-9, 'usa el techo de la verde');
  });
  prueba('10. SL y TP', 'Sin bloque, o con la zona debajo del bloque, no se calcula', function (a) {
    a.igual(R.nivelesDeZona({ bottom: 100, top: 105 }, [], 0.9).ok, false);
    a.igual(R.nivelesDeZona({ bottom: 100, top: 105 }, [{ bottom: 200, top: 300, tipo: 'verde' }], 0.9).ok, false);
  });

  // ---------- Alimentar el monitor con las lecturas del gráfico (Etapa 5) ----------
  // Cada lectura trae las últimas velas; la última está en curso.
  function vl(i, o, h, l, c) { return { indice: i, tiempo: 1000000 + i * CINCO_MIN, open: o, high: h, low: l, close: c }; }
  var ZONA_E = { bottom: 95, top: 100, numCajas: 3 };
  prueba('12. Entradas en vivo', 'Lecturas repetidas: cada vela cerrada cuenta una vez y la entrada sale una sola vez', function (a) {
    var m = R.crearMonitor({ variacion: 'V1', inicio: 1000000 });
    var mem = {};
    var ctx = { zona: ZONA_E };
    var todos = [];
    var leer = function (velas) { R.procesarVelas(m, mem, velas, ctx).forEach(function (e) { todos.push(e.tipo + '@' + e.indice); }); };
    leer([vl(0, 99, 101, 98, 99), vl(1, 99, 103, 99, 102)]);         // vela 1 en curso
    leer([vl(0, 99, 101, 98, 99), vl(1, 99, 103, 99, 102)]);         // misma lectura otra vez
    leer([vl(0, 99, 101, 98, 99), vl(1, 99, 103, 99, 102), vl(2, 102, 104, 101, 103)]); // cierra la 1 arriba → arma
    leer([vl(1, 99, 103, 99, 102), vl(2, 102, 104, 101, 103)]);      // repetida
    leer([vl(1, 99, 103, 99, 102), vl(2, 102, 104, 99.8, 101)]);     // la vela 2, en curso, toca el techo → entrada
    leer([vl(1, 99, 103, 99, 102), vl(2, 102, 104, 99.5, 101)]);     // sigue tocando: no repite
    leer([vl(2, 102, 104, 99.5, 101), vl(3, 101, 102, 100.5, 101)]); // la 2 cierra: no vuelve a contar
    a.igual(todos, ['zona_detectada@0', 'armada@1', 'entrada@2']);
    a.igual(m.estado(ZONA_E).estado, 'esperando_segunda');
  });
  prueba('12. Entradas en vivo', 'La vela que estaba abierta al iniciar el radar no arma ni da entrada', function (a) {
    var inicio = 1000000 + 1 * CINCO_MIN + 1000; // el radar se abrió a mitad de la vela 1
    var m = R.crearMonitor({ variacion: 'V1', inicio: inicio });
    var mem = {};
    var ev = R.procesarVelas(m, mem, [vl(1, 99, 103, 99, 102), vl(2, 102, 103, 101, 102)], { zona: ZONA_E }).map(function (e) { return e.tipo; });
    a.igual(ev, ['zona_detectada'], 'la vela 1 cerró arriba, pero empezó antes del radar');
    a.igual(m.estado(ZONA_E).estado, 'detectada');
  });
  prueba('12. Entradas en vivo', 'Si el toque se ve recién con la vela ya cerrada (pestaña lenta), igual cuenta', function (a) {
    var m = R.crearMonitor({ variacion: 'V1', inicio: 1000000 });
    var mem = {};
    R.procesarVelas(m, mem, [vl(1, 99, 103, 99, 102), vl(2, 102, 104, 101, 103)], { zona: ZONA_E });
    var ev = R.procesarVelas(m, mem, [vl(2, 102, 104, 99, 101), vl(3, 101, 102, 100.5, 101)], { zona: ZONA_E });
    a.igual(ev.filter(function (e) { return e.tipo === 'entrada'; }).map(function (e) { return e.indice; }), [2]);
  });

  // ---------- Filtro 1H de V2 (Etapa 4) ----------
  // Lectura real del gráfico en 1h (14-dic-2026 23:15), recortada: las dos copias
  // dibujan la misma caja verde viva (vela 146 → 299, la última).
  var TABLA_V2 = [{ tf: '4', color: '#e6194b' }, { tf: '5', color: '#0082c8' }, { tf: '6', color: '#f58230' }];
  function lectura1h(extraCajas) {
    var base = [
      { id: 40068, bottom: 3631.12, top: 3706.355, left: 146, right: 299, color: '#4caf50' },
      { id: 40466, bottom: 3622.39, top: 3626.385, left: 97, right: 299, color: '#ffd700' },
      { id: 40560, bottom: 3694.66, top: 3697.02, left: 299, right: 299, color: '#e6194b' }
    ];
    return {
      tiempo: 1000000, temporalidad: '60', simbolo: 'OANDA:XAUUSD', ultimoIndice: 299, precio: 3705.235,
      instancias: {
        A: { id: 'A', table: TABLA_V2, boxes: base.concat(extraCajas || []) },
        B: { id: 'B', table: TABLA_V2, boxes: base.slice() }
      }
    };
  }
  prueba('11. Caja verde 1H', 'De la lectura en 1h sale una sola caja verde viva (las dos copias la repiten)', function (a) {
    var c = R.cajasVerdes1h(lectura1h());
    a.igual(c.ok, true);
    a.igual(c.cajas.map(rango), [[3631.12, 3706.355]], 'la amarilla y las de colores no cuentan');
  });
  prueba('11. Caja verde 1H', 'Una caja verde que ya terminó (no llega a la última vela) no es válida', function (a) {
    var l = lectura1h();
    l.instancias.A.boxes = l.instancias.B.boxes = [{ id: 1, bottom: 3600, top: 3650, left: 100, right: 250, color: '#4caf50' }];
    var c = R.cajasVerdes1h(l);
    a.igual(c.ok, false);
    a.igual(R.evaluarFiltro1h(c, 3620, 1000000).estado, 'sin_caja');
    a.igual(R.evaluarFiltro1h(c, 3620, 1000000).cumple, false);
  });
  prueba('11. Caja verde 1H', 'Una lectura que no es de 1h no se usa', function (a) {
    var l = lectura1h(); l.temporalidad = '5';
    a.igual(R.cajasVerdes1h(l).ok, false);
  });
  prueba('11. Caja verde 1H', 'Precio dentro → cumple; fuera → no cumple (bordes incluidos)', function (a) {
    var c = R.cajasVerdes1h(lectura1h());
    a.igual(R.evaluarFiltro1h(c, 3705.235, 1000000 + 20000).cumple, true, 'precio real de la lectura');
    a.igual(R.evaluarFiltro1h(c, 3706.355, 1000000).cumple, true, 'justo en el techo');
    a.igual(R.evaluarFiltro1h(c, 3706.36, 1000000).estado, 'fuera');
    a.igual(R.evaluarFiltro1h(c, 3631.0, 1000000).cumple, false);
  });
  prueba('11. Caja verde 1H', 'Sin datos o con datos de más de 5 min, no se sabe: no se da por cumplido', function (a) {
    var c = R.cajasVerdes1h(lectura1h());
    var f = R.evaluarFiltro1h(c, 3700, 1000000 + 5 * 60 * 1000 + 1);
    a.igual(f.estado, 'vieja');
    a.igual(f.cumple, null);
    a.igual(R.evaluarFiltro1h(null, 3700, 1000000).cumple, null);
    a.igual(R.evaluarFiltro1h(c, null, 1000000).cumple, null);
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);

/*
 * MI RADAR XAUUSD — pruebas/mini-prueba.js
 * Un corredor de pruebas mínimo, sin instalar nada. Funciona en el navegador.
 */
(function (root) {
  'use strict';
  var pruebas = [];

  function prueba(grupo, nombre, fn) { pruebas.push({ grupo: grupo, nombre: nombre, fn: fn }); }

  function fallar(msg) { throw new Error(msg); }

  var afirmar = {
    igual: function (real, esperado, msg) {
      var a = JSON.stringify(real), b = JSON.stringify(esperado);
      if (a !== b) fallar((msg ? msg + ': ' : '') + 'se obtuvo ' + a + ', se esperaba ' + b);
    },
    cerca: function (real, esperado, tolerancia, msg) {
      if (!(Math.abs(real - esperado) <= tolerancia)) fallar((msg ? msg + ': ' : '') + 'se obtuvo ' + real + ', se esperaba ' + esperado + ' ± ' + tolerancia);
    },
    verdadero: function (valor, msg) { if (!valor) fallar(msg || 'se esperaba verdadero'); }
  };

  function correr() {
    var resultados = pruebas.map(function (p) {
      try { p.fn(afirmar); return { grupo: p.grupo, nombre: p.nombre, ok: true }; }
      catch (e) { return { grupo: p.grupo, nombre: p.nombre, ok: false, error: e.message }; }
    });
    var resumen = {
      total: resultados.length,
      pasaron: resultados.filter(function (r) { return r.ok; }).length,
      fallaron: resultados.filter(function (r) { return !r.ok; }).length,
      resultados: resultados
    };
    root.RESULTADOS_PRUEBAS = resumen;
    return resumen;
  }

  root.MiniPrueba = { prueba: prueba, correr: correr };
})(typeof globalThis !== 'undefined' ? globalThis : this);

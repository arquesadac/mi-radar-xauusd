/*
 * MI RADAR XAUUSD — fondo.js
 *  - Al tocar el ícono de la extensión, muestra u oculta el panel en la pestaña.
 *  - Muestra el aviso de Chrome cuando el panel marca una entrada.
 * No se conecta a ningún servidor: el aviso lo muestra Chrome en su computadora.
 */
chrome.action.onClicked.addListener(function (tab) {
  if (!tab || tab.id == null) return;
  chrome.tabs.sendMessage(tab.id, { tipo: 'alternar-panel' }).catch(function () {
    // La pestaña no es un gráfico de TradingView: no hay nada que alternar.
  });
});

chrome.runtime.onMessage.addListener(function (m, remitente) {
  if (!m || m.tipo !== 'aviso') return;
  chrome.notifications.create({
    type: 'basic',
    iconUrl: chrome.runtime.getURL('iconos/icono-128.png'),
    title: String(m.titulo || 'MI RADAR XAUUSD').slice(0, 120),
    message: String(m.texto || '').slice(0, 300),
    priority: 2,
    requireInteraction: true
  });
  // Al tocar el aviso, vuelve a la pestaña del gráfico.
  if (remitente && remitente.tab) ultimaPestana = { id: remitente.tab.id, ventana: remitente.tab.windowId };
});

var ultimaPestana = null;
chrome.notifications.onClicked.addListener(function (id) {
  chrome.notifications.clear(id);
  if (!ultimaPestana) return;
  chrome.tabs.update(ultimaPestana.id, { active: true }).catch(function () {});
  chrome.windows.update(ultimaPestana.ventana, { focused: true }).catch(function () {});
});

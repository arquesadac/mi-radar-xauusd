# Cómo instalar MI RADAR XAUUSD en Google Chrome

Se hace una sola vez y toma unos 3 minutos. No necesita claves, cuentas ni internet
extra: la extensión está en su computadora y solo lee su gráfico.

## Antes de empezar

- La carpeta `mi-radar-xauusd` tiene que estar en un lugar fijo de su computadora,
  por ejemplo en Documentos. **No la borre ni la mueva después de instalar**:
  Chrome la usa desde ahí.
- Use TradingView en Chrome (no la app de escritorio), con el oro en 5 minutos y
  las dos copias del indicador «Algoritmo - AlejandroFx» visibles (ojo abierto).

## Pasos

1. Abra Chrome y escriba en la barra de direcciones: `chrome://extensions` y pulse Enter.
2. Arriba a la derecha, active **Modo de desarrollador**.
3. Toque **Cargar descomprimida** (arriba a la izquierda).
4. Busque y elija la carpeta **`mi-radar-xauusd`** (la que contiene el archivo
   `manifest.json`) y toque **Seleccionar carpeta**.
5. Aparece la tarjeta **MI RADAR XAUUSD 0.5.2**. Si aparece un botón rojo
   **Errores**, tómele una foto y mándemela.
6. Toque el ícono de pieza de rompecabezas (arriba a la derecha de Chrome) y
   fije **MI RADAR XAUUSD** con el alfiler, para tenerlo a mano.
7. Abra (o recargue con F5) su gráfico de TradingView. El panel aparece abajo a
   la izquierda del gráfico a los pocos segundos.

## Uso

- **Mostrar u ocultar el panel:** toque el ícono de MI RADAR XAUUSD en Chrome,
  o la **×** del panel. **–** lo minimiza.
- **Moverlo:** arrástrelo de su barra de título.
- **Fila de revisión:** ✔ verde = listo; ✘ naranja = falta algo (el panel
  explica qué debajo, en rojo o naranja).
- **Puntos de colores:** cuántas cajas vivas hay de cada temporalidad, con el
  mismo color de la tabla del indicador.
- **★** zona completa más fuerte, con entrada, SL y TP · **✔** otras completas ·
  **◌** zonas a las que les falta una temporalidad (dice cuál).
- **Zonas en el gráfico:** el radar dibuja sus zonas encima del gráfico, en una
  capa propia que no toca los dibujos de TradingView ni se guarda en su diseño:
  verde sólido con relleno = ★ · verde punteado = ✔ · naranja punteado = ◌.
  Cada zona tiene una etiqueta corta (variación, número de cajas y lo que falta),
  en una cajita del color de la zona, a la derecha y apoyada sobre su línea de arriba.
  Para ocultarlas, desmarque **Zonas en el gráfico** en el panel.
- **Caja verde 1H (para V2):** el indicador solo dibuja la caja verde de 1H
  cuando el gráfico está en 1 hora. Por eso:
  1. Deje su gráfico de siempre en **5m** en una pestaña.
  2. Abra **otra pestaña** con el mismo gráfico y póngala en **1h**. Su panel
     dirá «Pestaña de 1 hora · ✔ Caja verde 1H …».
  3. Vuelva a la pestaña de 5m. La pestaña de 1h puede quedar detrás, pero
     abierta. En 5m verá «1H ✔» (precio dentro) o «1H ✘» (fuera), la línea
     punteada del techo o piso de la caja 1H y, en la ★ de V2, «1H ✔/✘».
  Si la pestaña de 1h se cierra, a los 5 minutos el panel avisa que la caja
  1H no se actualiza y V2 queda «1H —» (no se da por cumplido).
  Use las dos pestañas **en el mismo Chrome**: TradingView solo permite una
  sesión activa por cuenta, y abrirla en otro navegador desconecta la primera.
- **Entradas:** el radar vigila la ★ de V1 y la de V2. Marca una entrada cuando:
  1. una vela de 5m **cierra arriba** del techo de la ★, y
  2. después el precio **vuelve a tocar** ese techo (en V2, además, con «1H ✔»).
  Máximo 2 entradas por zona: para la 2.ª, antes tiene que cerrar una vela
  completa por encima del techo. Solo cuentan velas que empiezan **después** de
  abrir o recargar la página: nunca marca entradas del pasado.
  Si la ★ crece o cambia un poco por una caja nueva y se superpone con la
  anterior, sigue siendo la misma zona: conserva su paso y sus entradas.
  En el gráfico aparece un triángulo azul en la vela de la entrada y, en la
  última de cada variación, las líneas de **SL** (roja) y **TP** (verde azulada).
  En el panel: «Retesteo: …» dice en qué paso va cada ★, y «Entradas de hoy»
  lista las entradas con su entrada, SL y TP.
- **Avisos:** con la casilla **Avisos** marcada, Chrome muestra un aviso en cada
  entrada (la primera vez Windows puede pedir permitir avisos de Chrome). Tocar
  el aviso lleva a la pestaña del gráfico.
- **Exportar CSV:** descarga todas las entradas guardadas en un archivo para
  Excel (separado por «;» y con coma decimal).
- **Ratio SL** y **Empate ★** se guardan solos.
- **Copiar lectura:** copia todo lo que el radar leyó. Sirve para mandármelo si
  algo no coincide con lo que usted ve en el gráfico.

## Qué NO hace

- Nunca abre operaciones, no pide contraseñas y no envía datos a ningún lado.
  Las entradas son una ayuda visual: usted decide si opera.

## Actualizar

Cuando le entregue archivos nuevos: reemplácelos en la carpeta, vaya a
`chrome://extensions` y toque la flecha circular ↻ de MI RADAR XAUUSD. Luego
recargue TradingView con F5.

## Desinstalar

En `chrome://extensions`, toque **Quitar** en MI RADAR XAUUSD.

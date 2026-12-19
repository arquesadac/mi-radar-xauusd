# MI RADAR XAUUSD

Herramienta propia que lee las cajas del indicador «Algoritmo - AlejandroFx» en
TradingView (en el navegador) y calcula las confluencias de V1 y V2.

## Estado

| Etapa | Estado |
|---|---|
| 0. Prueba de lectura | ✔ Hecha: se leen las cajas con precios exactos y las tablas de cada copia |
| 1. Motor | ✔ Hecho: 51 de 51 pruebas pasan |
| 2. Extensión básica y panel | ✔ Lector y panel probados en vivo sobre el gráfico real (inyectados en la página; falta instalarla como extensión en su Chrome) — ver INSTALAR.md |
| 3. Marcas en el gráfico | ✔ Capa propia (dibujo/dibujante-tv.js) probada en vivo; sigue el desplazamiento y el zoom |
| 4. V2 y caja de 1H | ✔ Caja verde 1H leída de una pestaña en 1h, compartida con la de 5m y dibujada; 45 de 45 pruebas |
| 5. Entradas y avisos | ✔ Retesteo conectado al panel, entradas guardadas, avisos de Chrome, CSV y marcas en el gráfico; probado de punta a punta con gráfico simulado (falta verlo con una entrada real) |

## Carpetas

```
mi-radar-xauusd/
├─ manifest.json         ficha de la extensión para Chrome
├─ fondo.js              ícono de la extensión: muestra/oculta el panel
├─ INSTALAR.md           pasos de instalación
├─ lector/
│   └─ lector-tv.js      lee TradingView (única parte que depende de TradingView)
├─ dibujo/
│   └─ dibujante-tv.js   dibuja las zonas encima del gráfico (capa propia, sin clics)
├─ interfaz/
│   └─ panel.js          panel propio, usa el motor
├─ motor/
│   ├─ cajas.js          color → temporalidad (con la tabla de cada copia), V1/V2
│   ├─ confluencias.js   zonas, ★ / ✔ / falta una, desempate
│   ├─ niveles.js        entrada, SL, TP (fórmula de la guía) y piso del bloque
│   ├─ retesteo.js       estados de la zona y entradas (máx. 2 por zona)
│   └─ filtro1h.js       caja verde 1H y filtro de V2
├─ pruebas/
│   ├─ pruebas.html      ÁBRALO CON DOBLE CLIC para ver las pruebas
│   ├─ pruebas-motor.js  las pruebas
│   ├─ mini-prueba.js    corredor de pruebas mínimo
│   └─ datos/            lectura real de TradingView (14-dic-2026 22:33)
└─ herramientas/
    └─ servidor-local.ps1  solo para que Claude vea las pruebas; usted no lo necesita
```

## Cómo ver las pruebas

Doble clic en `pruebas/pruebas.html`. Arriba dice cuántas pasaron, en verde si
todas pasaron y en rojo si alguna falló. Abajo muestra las zonas que el motor
calculó con la lectura real.

## Reglas provisionales (pendientes de confirmar)

- Dos cajas que solo se tocan en un borde no se enciman.
- Zonas pegadas (completas, o «falta una» con la misma falta) se unen en una; cuenta = la parte con más cajas (decidido por la usuaria el 14-dic-2026).
- Las zonas «falta una» que tocan una zona completa no se muestran.
- Desempate de la ★: más cajas → más ancha → más cercana al precio → más alta.
- Piso: la caja VERDE de bloque de mayor tamaño (las amarillas no cuentan; sin verde no hay SL/TP). Zona dentro → su piso;
  zona encima → su techo; zona debajo → no se calcula.
- SL = entrada − distancia ÷ ratio. La relación real beneficio/riesgo es el ratio.
- «Estaba arriba» = una vela cerrada por encima del techo. «Tocar» = el mínimo
  llega al techo. 2.ª entrada = antes cierra una vela completa arriba del techo.
- Solo cuentan velas que abren después de abrir el radar.
- Si la ★ cambia y la nueva se superpone con la anterior, es la misma zona: conserva su estado y entradas y usa el techo nuevo (decidido por la usuaria el 15-dic-2026).
- Caja verde 1H: la caja verde (#4caf50) que el indicador dibuja con el gráfico en 1h y que llega hasta la última vela. Filtro V2 = precio actual entre su piso y su techo. Si la lectura de 1h tiene más de 5 min, no se usa (no se da por cumplido).

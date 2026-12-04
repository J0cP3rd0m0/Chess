# Ajedrez FIDE Internacional

Tablero de ajedrez web 100% frontend (HTML5, CSS3 y JavaScript modular ES6) con diseño original en tonos oscuros y **azul violeta**, tipografía **Montserrat**, versión responsiva para **escritorio, tablet y móvil**, y **partidas online compartiendo un enlace**, publicado en **GitHub Pages**.

🌐 **Demo en vivo:** https://j0cp3rd0m0.github.io/Chess/

## Características principales

- **Tablero Blanco y Negro + Piezas de Madera**: Tablero de alto contraste en blanco y negro con piezas estilo Staunton talladas en SVG (madera clara de arce/boj para Blancas y nogal/caoba con reborde cálido para Negras).
- **Partidas online compartiendo enlace (P2P sin servidor propio)**:
  - Crea una sala privada desde **Jugar con amigo (🔗)** eligiendo tu color (*Blancas*, *Negras* o *Aleatorio*) y usando el reloj FIDE programado.
  - Comparte el enlace directo (`?sala=codigo`) por portapapeles o menú nativo del móvil (*WhatsApp*, *Telegram*, etc.).
  - Sincronización en tiempo real vía WebRTC (PeerJS): jugadas, relojes, ofertas/reclamos de tablas FIDE, abandono, pausa y revancha automática intercambiando colores.
- **Diseño responsivo Escritorio y Móvil**:
  - **Escritorio**: barra lateral izquierda, tablero central con relojes integrados en las barras de jugadores y panel derecho con reloj programable y planilla.
  - **Móvil (`<= 900px`)**: barra superior compacta con botón rápido de enlace online, cinta horizontal deslizable de jugadas en vivo sobre el tablero, tablero optimizado para pantalla táctil y barra inferior fija (*Tablero*, *Reloj*, *Planilla*, *Nueva*).
- **Reglamento FIDE Internacional completo**:
  - Movimientos legales estrictos, clavadas absolutas y jaques dobles.
  - Enroque corto (`O-O`) y largo (`O-O-O`) respetando todas las condiciones FIDE (Art. 3.8.2).
  - Captura al paso (*en passant*) con validación de clavada horizontal.
  - Coronación de peón (Dama, Torre, Alfil o Caballo — Art. 3.7.5).
  - Jaque mate (Art. 5.1.1), rey ahogado (Art. 5.2.1) y posición muerta / material insuficiente (Art. 5.2.2).
  - Triple repetición reclamable (Art. 9.2) y quíntuple repetición automática (Art. 9.6.1).
  - Regla de los 50 movimientos reclamable (Art. 9.3) y 75 movimientos automática (Art. 9.6.2, con prioridad del jaque mate).
  - Caída de bandera con verificación de material de mate (Art. 6.9), oferta de tablas (Art. 9.1) y abandono (Art. 5.1.2).
- **Panel de Reloj FIDE Programable antes de cada juego**:
  - Controles rápidos y oficiales FIDE (`1+0`, `2+1`, `3+0`, `3+2`, `5+0`, `5+3`, `10+0`, `15+10`, `30+0`, `90+30`, `Sin reloj`).
  - Modalidad **Incremento Fischer (FIDE)**, **Retardo simple (Delay)** y **Tiempo asimétrico (hándicap)**.
  - Visualización de décimas de segundo por debajo de los 20 segundos.
- **Nomenclatura movimiento a movimiento y lector de archivos `.pgn`**:
  - Planilla algebraica estándar en **Español (`R, D, T, A, C`)** e **Internacional FIDE (`K, Q, R, B, N`)**.
  - **Cargar y revisar partidas `.pgn`**: sube o arrastra cualquier archivo `.pgn` descargado (o pega el texto), con soporte para comentarios, variantes, notación española/internacional, posiciones `[FEN]` y archivos con múltiples partidas.
  - Navegación paso a paso (`⏮ ◀ ▶| ⏭` o teclas `←` `→`), **reproducción automática (`▶ / ⏸` o barra espaciadora)** con sonido de madera, y exportación **PGN** y **FEN**.

## Estructura modular del proyecto

```text
├── index.html
├── css/
│   └── styles.css           # Estilos normalizados (azul violeta, Montserrat, responsivo)
├── js/
│   ├── app.js               # Orquestador principal, pestañas móviles y flujo online
│   ├── chess-engine.js      # Motor puro de reglas FIDE + SAN/PGN/FEN
│   ├── clock.js             # Reloj digital FIDE (Fischer, Delay, asimétrico)
│   ├── online-room.js       # Salas P2P por enlace compartible (WebRTC / PeerJS)
│   ├── pieces-svg.js        # Piezas Staunton de madera en SVG
│   ├── sound.js             # Sonidos de madera sintetizados (Web Audio API)
│   └── ui/
│       ├── board-view.js    # Tablero, barras de jugadores, drag/touch y modales
│       ├── clock-panel.js   # Programador del reloj y sincronización de displays
│       └── notation-panel.js# Planilla algebraica, cinta móvil y alertas FIDE
├── tests/
│   └── fide-rules.test.mjs  # Pruebas automatizadas FIDE, DOM y estilo
├── .editorconfig
├── .gitattributes
└── .nojekyll
```

## Ejecutar pruebas del motor FIDE

Requiere Node.js 20+:

```bash
node --test tests/fide-rules.test.mjs
```

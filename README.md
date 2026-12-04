# Ajedrez FIDE Internacional

Tablero de ajedrez web 100% frontend (HTML5, CSS3 y JavaScript modular ES6 sin dependencias externas) con diseño inspirado en **Chess.com**, versión adaptada para **escritorio, tablet y móvil**, listo para publicarse directamente en **GitHub Pages**.

🌐 **Demo en vivo:** https://j0cp3rd0m0.github.io/Chess/

## Características principales

- **Tablero Blanco y Negro + Piezas de Madera**: Tablero de alto contraste en blanco y negro con piezas estilo Staunton talladas en SVG (madera clara de arce/boj para Blancas y nogal/caoba con reborde cálido para Negras).
- **Diseño responsivo Escritorio y Móvil (estilo Chess.com)**:
  - **Escritorio**: diseño de 3 columnas (barra lateral izquierda, tablero con relojes integrados en las barras de jugadores y panel derecho con reloj programable + planilla).
  - **Móvil (`<= 900px`)**: barra superior compacta, cinta horizontal deslizable de jugadas en vivo sobre el tablero, tablero de ancho completo optimizado para pantalla táctil (arrastre con desplazamiento vertical para que el dedo no tape la pieza) y menú inferior fijo (*Tablero*, *Reloj*, *Planilla*, *Nueva*).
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
- **Nomenclatura movimiento a movimiento**:
  - Planilla algebraica estándar con desambiguación completa en **Español (`R, D, T, A, C`)** e **Internacional FIDE (`K, Q, R, B, N`)**.
  - Navegación interactiva por cualquier jugada anterior (clics, cinta táctil móvil o teclas `←` `→` `Inicio` `Fin`).
  - Exportación en un clic: **Copiar PGN**, **Descargar `.pgn`** y **Copiar FEN**.

## Estructura modular del proyecto

```text
├── index.html
├── css/
│   └── styles.css           # Estilos normalizados (escritorio, tablet y móvil)
├── js/
│   ├── app.js               # Orquestador principal y pestañas móviles
│   ├── chess-engine.js      # Motor puro de reglas FIDE + SAN/PGN/FEN
│   ├── clock.js             # Reloj digital FIDE (Fischer, Delay, asimétrico)
│   ├── pieces-svg.js        # Piezas Staunton de madera en SVG
│   ├── sound.js             # Sonidos de madera sintetizados (Web Audio API)
│   └── ui/
│       ├── board-view.js    # Tablero, barras de jugadores, drag/touch y modales
│       ├── clock-panel.js   # Programador del reloj y sincronización de displays
│       └── notation-panel.js# Planilla algebraica, cinta móvil y alertas FIDE
├── tests/
│   └── fide-rules.test.mjs  # Pruebas automatizadas FIDE y validación de DOM
├── .editorconfig
├── .gitattributes
└── .nojekyll
```

## Ejecutar pruebas del motor FIDE

Requiere Node.js 20+:

```bash
node --test tests/fide-rules.test.mjs
```

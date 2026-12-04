# Ajedrez FIDE Internacional

Tablero de ajedrez web 100% frontend (HTML5, CSS3 y JavaScript modular ES6 sin dependencias externas) diseñado para publicarse directamente en **GitHub Pages**.

## Características principales

- **Tablero Blanco y Negro + Piezas de Madera**: Tablero de alto contraste en blanco y negro con piezas estilo Staunton talladas en SVG (madera clara de arce/boj para Blancas y nogal/caoba con reborde cálido para Negras).
- **Reglamento FIDE Internacional completo**:
  - Movimientos legales estrictos, clavadas absolutas y jaques dobles.
  - Enroque corto (`O-O`) y largo (`O-O-O`) respetando todas las condiciones FIDE (Art. 3.8.2).
  - Captura al paso (*en passant*) con validación de clavada horizontal.
  - Coronación de peón (Dama, Torre, Alfil o Caballo — Art. 3.7.5).
  - Jaque mate (Art. 5.1.1) y rey ahogado (Art. 5.2.1).
  - Posición muerta / material insuficiente (Art. 5.2.2).
  - Triple repetición reclamable (Art. 9.2) y quíntuple repetición automática (Art. 9.6.1).
  - Regla de los 50 movimientos reclamable (Art. 9.3) y 75 movimientos automática (Art. 9.6.2, con prioridad del jaque mate).
  - Caída de bandera con verificación de material de mate (Art. 6.9).
  - Oferta de tablas por mutuo acuerdo (Art. 9.1) y abandono (Art. 5.1.2).
- **Panel de Reloj FIDE Programable antes de cada juego**:
  - Controles rápidos y oficiales FIDE (`1+0`, `2+1`, `3+0`, `3+2`, `5+0`, `5+3`, `10+0`, `15+10`, `30+0`, `90+30`, `Sin reloj`).
  - Programación personalizada de minutos e incremento/retardo.
  - Modalidad **Incremento Fischer (FIDE)**, **Retardo simple (Delay)** y **Tiempo asimétrico (hándicap)**.
  - Visualización de décimas de segundo por debajo de los 20 segundos.
- **Nomenclatura movimiento a movimiento**:
  - Planilla algebraica estándar con desambiguación completa.
  - Cambio instantáneo entre **Notación Española (`R, D, T, A, C`)** y **Notación Internacional FIDE (`K, Q, R, B, N`)**.
  - Navegación interactiva por cualquier jugada anterior (clics o teclas `←` `→` `Inicio` `Fin`).
  - Exportación en un clic: **Copiar PGN**, **Descargar `.pgn`** y **Copiar FEN**.

## Publicar en GitHub Pages

No requiere compilación ni instalación de paquetes (`npm` no es necesario para producción):

1. Crea un repositorio en GitHub y sube todos los archivos de esta carpeta a la rama `main`:
   ```bash
   git init
   git add .
   git commit -m "Tablero de ajedrez FIDE con reloj y planilla"
   git branch -M main
   git remote add origin https://github.com/<tu-usuario>/<tu-repositorio>.git
   git push -u origin main
   ```
2. En GitHub, ve a **Settings → Pages**.
3. En **Build and deployment**, selecciona **Source: Deploy from a branch**, elige la rama `main` y la carpeta `/ (root)`, y pulsa **Save**.
4. En ~1 minuto tu tablero estará publicado en `https://<tu-usuario>.github.io/<tu-repositorio>/`.

## Ejecutar pruebas del motor FIDE (opcional)

Requiere Node.js 20+:

```bash
node --test tests/fide-rules.test.mjs
```

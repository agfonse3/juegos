# 🎮 Juegos con el celular

Colección de juegos para el navegador. La pantalla grande (PC, TV o proyector) muestra el juego y un **código QR**. Cada persona lo escanea y su celular se vuelve el control: se usa el giroscopio y el acelerómetro del teléfono, sin instalar nada.

## Juegos

| Juego | Carpeta | El celular es… |
| --- | --- | --- |
| ⚔️ Corte Neón | `corte/` | una espada: corta cristales al ritmo de música techno y esquiva las minas |
| 🦆 Tiro al Pato | `patos/` | una pistola: apunta y dispara a los patos que cruzan el cielo |
| 🧟 Noche de Zombis | `zombis/` | una pistola: dispara a los zombis antes de que lleguen a la casa |
| 🎯 Resortera Loca | `resortera/` | una resortera: hacia atrás tensa, hacia adelante lanza |
| 🎪 Gran Circo | `circo/` | el salto: levantar el celular de golpe hace saltar los aros |
| 🚀 Ruta Estelar | `nave/` | el timón de una nave que atraviesa aros |

### Corte Neón

1. Abre `corte/` en la pantalla grande, elige canción y dificultad y toca **▶ Empezar**.
2. Escanea el QR. La canción empieza en cuanto entra la primera espada.
3. Sostén el celular como el mango de una espada, con la parte de arriba hacia la pantalla. Apunta al centro y toca **🎯 CENTRAR**.
4. Muévelo **rápido** a través de los cristales para cortarlos. Si solo los tocas despacio, no se cortan.

- Cristales normales: 100 puntos · estrella dorada: 300 · cortar justo a tiempo: **¡PERFECTO!** +50.
- La racha multiplica los puntos (x2 a las 8, x3 a las 16… hasta x5). Fallar un cristal o tocar una mina 💥 la reinicia.
- **Dos espadas:** entra con dos celulares y ponles el mismo nombre. En el ranking aparecen como una sola persona ⚔️⚔️ y los puntos se suman.
- Si el celular no tiene sensor, se puede jugar con **✋ Usar dedo** deslizando el dedo por la zona grande.
- La música es techno generada en el momento con el navegador (Web Audio): no usa archivos de audio, así que no hay problemas de derechos.

### Tiro al Pato

Apunta con la parte de arriba del celular hacia la pantalla como si fuera una pistola y toca **💥 ¡DISPARA!**. Cada jugador tiene su mira de color. Patos normales 100, azules (rápidos) 200, dorados 500. Tres aciertos seguidos dan puntos extra. Si no lo alcanzas, el pato se escapa.

### Noche de Zombis

Los zombis caminan hacia la casa. Dispara al cuerpo o a la cabeza (vale más). Tienes 8 balas: para recargar **apunta el celular al piso** o toca **🔄 Recargar**. Hay corredores y grandotes que aguantan más tiros. Todos defienden la misma casa: si su barra llega a cero, se acaba la partida.

### Resortera Loca

Apunta con la parte de arriba del celular a la pantalla. Inclínalo arriba o abajo para cambiar la altura del tiro (en la pantalla se ve la trayectoria con tu color). **Jala el celular hacia ti** para tensar (vibra más mientras más tenso) y **empújalo rápido hacia la pantalla** para lanzar. Con **✋ Usar dedo** se juega arrastrando hacia atrás y soltando. Los bloques de vidrio, madera y piedra se rompen; los robotitos valen 500. Al derribarlos todos sale una torre nueva.

### Gran Circo

Cada acróbata tiene su propia pista. Para saltar, **levanta el celular de golpe** o toca **⬆ ¡SALTA!**. Las vallas de fuego se saltan; por los aros de fuego hay que pasar justo en medio del salto. Las estrellas dan puntos extra. Si chocas, pierdes la racha y quedas mareado un momento.

### Ruta Estelar

Apunta el celular hacia donde quieres que vaya tu nave y atraviesa los aros que llegan al ritmo de la música techno (usa las mismas canciones de Corte Neón). Los aros dorados valen triple. Los asteroides quitan puntos y la racha.

## Estructura

```
index.html            → portada con la lista de juegos
comun/                → piezas que comparten todos los juegos
  sala.js             → sala en la pantalla grande: código, QR, jugadores, reconexión
  red-control.js      → conexión del celular a la sala, vibración, pantalla encendida
  sensor.js           → Apuntador (hacia dónde apunta el celular) y Movimiento (aceleración)
  partida.js          → flujo de la pantalla grande: menú de opciones, espera con QR, cuenta, ranking y resultados
  control-app.js      → base del control del celular: entrar a la sala, nombre, avisos, puntos, permisos del sensor
  control-pistola.js  → control de mira y gatillo (Tiro al Pato y Noche de Zombis)
  sonido.js           → efectos de sonido y música en bucle hechos con Web Audio
  cargar.js           → carga de PeerJS y del generador de QR, guardado local
  pantalla.css        → estilo base de la pantalla grande (menú, panel, QR, ranking)
  control.css         → estilo base del control del celular
corte/                → Corte Neón
  index.html          → pantalla grande
  control.html        → control del celular (?sala=CÓDIGO entra directo)
  js/canciones.js     → canciones (tempo, acordes, patrones) y dificultades
  js/musica.js        → sintetizador techno y efectos de sonido
  js/mapa.js          → genera dónde y cuándo aparece cada cristal según la canción
  js/juego.js         → dibujo del túnel, cristales, espadas y detección de cortes
  js/pantalla.js      → menú, sala, rondas y ranking
  js/control.js       → control del celular
patos/ zombis/ resortera/ circo/ nave/
  index.html          → pantalla grande
  control.html        → control del celular
  js/juego.js         → reglas y dibujo del juego
  js/pantalla.js      → opciones del menú y música (usa comun/partida.js)
  js/control.js       → control del celular (usa comun/control-app.js)
```

Para agregar otro juego, copia una carpeta parecida (por ejemplo `patos/`), cambia `js/juego.js`, ponle un prefijo de sala propio en `js/pantalla.js` y `js/control.js`, y agrégalo a la lista `JUEGOS` del `index.html` principal. El juego solo tiene que cumplir lo que `comun/partida.js` le pide: `ajustar`, `preparar`, `jugador`, `quitar`, `mensaje`, `actualizar`, `render` y `puntajes` (y opcionalmente `terminado`).

## Cómo funciona la conexión

Es un sitio 100 % estático. Los celulares se conectan directo a la pantalla por **WebRTC** con [PeerJS](https://peerjs.com/); el servidor público de PeerJS solo se usa para que se encuentren. Por eso funciona en GitHub Pages o Vercel sin configurar nada. Se necesita internet.

## Publicar

> El sensor del celular **necesita https**. GitHub Pages y Vercel ya lo dan.

- **GitHub Pages:** sube el repositorio y en **Settings → Pages** elige la rama `main` y la carpeta `/ (root)`. Queda en `https://TU-USUARIO.github.io/juegos/`.
- **Vercel:** importa el repositorio, Framework Preset **Other**, sin comando de build.

### Al publicar cambios

Los archivos se cargan con un número de versión (`?v=1`) para que el navegador no mezcle archivos nuevos con copias viejas guardadas en caché. Cuando publiques cambios, sube ese número en todos los lugares donde aparece (busca `?v=` en el proyecto). Si algo se ve raro, recarga con **Ctrl + F5**.

## Probar en tu PC

```powershell
npx http-server -p 5174 -c-1
```

Abre `http://localhost:5174`. Para simular un celular, haz clic sobre el QR: abre el control en otra pestaña (usa **✋ Usar dedo** o los botones). Un celular real no puede abrir `localhost`; para probar con el celular conviene publicarlo.

## Notas

- En iPhone, Safari pide un toque para usar el sensor: en el control aparece **“Toca aquí para activar el movimiento”**.
- Si una red muy cerrada bloquea WebRTC, puede que el celular no conecte; con datos móviles o la misma Wi-Fi suele funcionar.

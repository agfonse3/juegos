# 🎮 Juegos con el celular

Colección de juegos para el navegador. La pantalla grande (PC, TV o proyector) muestra el juego y un **código QR**. Cada persona lo escanea y su celular se vuelve el control: se usa el giroscopio y el acelerómetro del teléfono, sin instalar nada.

## Juegos

| Juego | Carpeta | El celular es… |
| --- | --- | --- |
| ⚔️ Corte Neón | `corte/` | una espada: corta cristales al ritmo de música techno y esquiva las minas |
| 🦆 Tiro al Pato | `patos/` | una pistola: apunta y dispara a los patos que cruzan el cielo |
| 🧟 Noche de Zombis | `zombis/` | una pistola: dispara a los zombis antes de que lleguen a la casa |
| 🎯 Resortera Loca | `resortera/` | un empujón hacia adelante lanza; el ángulo y la fuerza van solos |
| 🎪 Gran Circo | `circo/` | el salto: levantar el celular de golpe hace saltar los aros |
| 🚀 Ruta Estelar | `nave/` | el timón de una nave que atraviesa aros |
| 🐞 Catarinas Glotonas | `catarinas/` | una cruceta: desliza el dedo para mover tu catarina por el laberinto |
| 🧱 Lluvia de Bloques | `bloques/` | una cruceta: mueve, gira y deja caer tu pieza en el pozo compartido |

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

Se ve de lado: la resortera a la izquierda y las torres a la derecha. Cada jugador tiene una trayectoria de su color que **sube, baja, se alarga y se acorta sola** (la barrita junto a la resortera es la fuerza). No hay que apuntar: cuando tu trayectoria llegue a la torre, **dale un empujón al celular hacia adelante** o toca **🪃 ¡LANZA!**. Los bloques de vidrio, madera y piedra se rompen; los robotitos valen 500. Al derribarlos todos sale una torre nueva.

### Gran Circo

Todos los acróbatas van juntos en la misma pista del circo (no se divide la pantalla, aunque sean muchos). Para saltar, **levanta el celular de golpe** o toca **⬆ ¡SALTA!**. Las vallas de fuego se saltan; por los aros de fuego hay que pasar justo en medio del salto. Las estrellas dan puntos extra. Si chocas, pierdes la racha y quedas mareado un momento.

### Ruta Estelar

Apunta el celular hacia donde quieres que vaya tu nave y atraviesa los aros que llegan al ritmo de la música techno (usa las mismas canciones de Corte Neón). Los aros dorados valen triple. Los asteroides quitan puntos y la racha.

### Catarinas Glotonas

Laberinto de setos en un jardín. Cada jugador es una catarina de su color y todos comparten el mismo laberinto. **Desliza el dedo** (o usa las flechas) hacia donde quieras ir y come las moras (10 puntos). Los erizos persiguen a las catarinas: si te atrapan pierdes 100 puntos y vuelves a tu esquina. Las **flores doradas** asustan a los erizos unos segundos: mientras están azules te los puedes comer (200, 400, 800…). Al limpiar el jardín todos ganan 200 y vuelven a salir las moras, con erizos un poco más rápidos.

### Lluvia de Bloques

Un solo pozo para todos: cada jugador maneja **su propia pieza de su color al mismo tiempo**, y el pozo se hace más ancho mientras más gente juega. **◀ ▶** o arrastrar el dedo mueven la pieza, **⟳** o un toque la giran, **▼** la baja y **⬇ ¡CAER!** la deja caer de golpe. La sombra de color muestra dónde va a caer. Al completar una fila, todos los que pusieron cuadritos en ella ganan 10 por cuadrito y quien la completó gana un premio extra (más por dobles, triples y cuádruples). Si el pozo se llena, se derrumba y quien no pudo poner su pieza pierde 150.

## Juegos en 3D

Todos los juegos están hechos en 3D con [Three.js](https://threejs.org/) (la misma biblioteca sobre la que está construido A-Frame). Se usa Three.js directo porque A-Frame impone su propio ciclo de dibujo y una sola escena por página, y la maratón necesita cambiar de juego y generar miniaturas en la misma página.

- **Bolos:** física real con [cannon-es](https://github.com/pmndrs/cannon-es): la bola rueda, los pinos chocan entre sí y caen al foso. Todos juegan por turnos en el mismo carril: cada quien tira su cuadro completo y pasa al siguiente.
- **Noche de Zombis:** cementerio con niebla, luna y faroles. Los zombis salen de la tierra, caminan animados y se detecta el disparo con un rayo desde la mira.
- **Corte Neón:** túnel de neón que late con la música, cristales que se parten en dos mitades al cortarlos, espadas de luz con estela y láseres en los drops. Cada cristal sale del color de un jugador y solo esa persona puede cortarlo; los dorados son de todos. Con más jugadores salen más cristales.
- **Autopista:** carretera al atardecer con tráfico, camiones, conos que salen volando, monedas y una estrella que te hace invencible.
- **Tiro al Pato:** laguna con juncos, árboles y nubes; los patos salen del agua aleteando y caen con salpicadura. Cuando un pato se escapa, un perro dálmata con pañuelo rojo se asoma entre los matorrales y se burla.
- **Tenis Robot:** estadio con público animado, red y un robot rival. Un aro de tu color se encoge en el piso para marcar el momento del raquetazo.
- **Ruta Estelar:** naves en el espacio con nebulosa y estrellas que pasan volando; los anillos de neón llegan al ritmo de la música y hay asteroides que esquivar.
- **Carrera de Pollitos:** pista de atletismo con gradas, arco de meta y confeti; la cámara encuadra a todos los pollitos, del último al primero.
- **Gran Circo:** carpa a rayas con focos y público; todos los acróbatas comparten la misma pista y los aros de fuego cruzan todas las filas.
- **Resortera Loca:** vista de lado con la resortera en un montículo y las torres al otro lado; la trayectoria de cada jugador oscila sola y se lanza con un empujón. Física real (cannon-es): los bloques de madera, piedra y vidrio se caen y se rompen, y los robotitos explotan.
- **Carrera de Delfines:** vista desde atrás en el mar; cada delfín nada en su carril y salta al mover el celular hacia arriba. Los aros dan turbo, los troncos frenan y los peces dorados dan puntos; al llegar a la meta empieza otra carrera.
- **Laberinto:** bandeja de madera que se inclina con los celulares, bolitas metálicas, monedas que giran y una bandera ondeando.
- **Jonrón:** estadio de noche con torres de luz y público; se batea por turnos, un lanzamiento cada quien. En el strike la pelota sigue derecho; las bateadas dejan estela y los jonrones sueltan fuegos artificiales.
- **Pesca:** corte del lago al atardecer con muelle, algas que se mecen, burbujas y peces 3D.
- **Tambores:** tres tambores en un escenario con faroles; las notas llegan por carriles de neón. En el celular se elige el tambor girando la muñeca (izquierda, plano o derecha) y se golpea bajando el celular de golpe; también hay tres botones de tambor para tocar con el dedo.
- **Grafiti:** callejón de noche con muro de ladrillo; la pintura escurre y un rodillo 3D limpia el muro.
- **Trivia:** estudio de concurso con pantalla gigante, luces que barren y un atril por jugador que se enciende al responder.

Ningún juego divide la pantalla: todos los jugadores comparten la misma escena, así se ve bien aunque haya muchos.

Three.js y cannon-es se cargan desde jsDelivr con el `importmap` de `index.html`, así que se necesita internet (igual que para PeerJS).

## Estructura

```
index.html            → la maratón: portada, niveles, sala, ranking (incluye el importmap de Three.js)
control.html          → el control del celular
comun/
  host.js             → la maratón en la pantalla grande: niveles, cuenta, resultados, miniaturas
  sala.js             → sala: código, QR, jugadores, reconexión
  telefono.js         → app del celular: entrar, nombre, avisos, puntos
  controles.js        → tipos de control del celular (apuntar, pistola, golpe, salto, inclinar…)
  red-control.js      → conexión del celular a la sala
  sensor.js           → hacia dónde apunta el celular y su aceleración
  base.js             → JuegoBase: jugadores, puntos y mensajes (la base de Juego3D)
  tres.js             → Juego3D: motor 3D común (render compartido, bloom, partículas 3D, público animado)
  dibujo.js           → HUD y dibujo 2D (pastillas, rótulos, barras)
  sonido.js           → efectos y música con Web Audio
  cargar.js           → carga de PeerJS y del QR, guardado local
  estilo.css          → estilos de la pantalla grande y del celular
<juego>/js/juego.js   → cada juego (bolos/, zombis/, corte/, carros/ en 3D; el resto en 2D)
```

Cada juego exporta `{ id, nombre, color, resumen, como, control, crear, musica }`. `crear(canvas, audio)` devuelve un objeto con `ajustar`, `preparar`, `jugador`, `quitar`, `mensaje`, `actualizar`, `render` y `puntajes` (y opcionalmente `terminado`, `demo` y `destruir`). Para un juego 3D nuevo, extiende `Juego3D` de `comun/tres.js`: arma la escena en `this.escena`, mueve las cosas en `actualizar` y dibuja el HUD en `dibujar2D`. Luego agrégalo en `comun/inicio.js`.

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

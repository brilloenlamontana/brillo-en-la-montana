# Brillo en la montaña

Juego 3D educativo de la Universidad del Valle. El jugador recorre Villa de Boj y atraviesa tres desafíos (Pantano de la
Tristeza, Bosque de la Oscuridad, Túneles de la Cumbre) hasta el relato de cierre en la Cumbre de la Desesperación.

**Stack:** React 19 · React Three Fiber 9 + drei · three.js 0.185 con **WebGPU** · Rapier (física) · ecctrl (personaje) ·
zustand (estado) · Firebase (Auth con Google, Firestore) · Vite 8 · TypeScript estricto · Tailwind 4 · oxlint.

## Puesta en marcha

```bash
npm install
cp .env.example .env   # completar con los datos del proyecto de Firebase
npm run dev            # servidor de desarrollo
npm run build          # tsc estricto + build de producción en dist/
npm run lint           # oxlint
npm run tuneles:fisica # regenera la física de los túneles (muros, bloques, parches y puente) desde sus GLB
```

El juego dibuja con **WebGPU** (Chrome/Edge recientes, Safari 26+) y, donde no lo hay, con **WebGL 2** usando el mismo
renderer y los mismos shaders (TSL). Solo si el navegador no ofrece ninguno de los dos muestra un aviso en lugar del
mundo. `?render=webgl` fuerza WebGL para probar.

## Docker (desarrollo y producción)

El proyecto cuenta con un `Dockerfile` multietapa (`dev` con Vite HMR sobre Node 24 y `prod` compilando con `tsc -b && vite build` y sirviendo con Nginx) y dos archivos Compose que comparten nombre de proyecto (`brillo-en-la-montana`), lo que permite **alternar directamente entre desarrollo y producción** con `--remove-orphans` (apaga el otro entorno de forma automática).

Asegúrate de tener configurado tu archivo `.env` en la raíz antes de levantar cualquiera de los dos entornos (`cp .env.example .env`).

### Entorno de desarrollo (`docker-compose.dev.yml` → `http://localhost:5174`)

```bash
# Levantar desarrollo (o cambiar de prod a dev automáticamente)
docker compose -f docker-compose.dev.yml up -d --build --remove-orphans
# equivalente con npm: npm run docker:dev

# Ver logs en vivo del servidor Vite
docker compose -f docker-compose.dev.yml logs -f

# Detener desarrollo
docker compose -f docker-compose.dev.yml down
# equivalente con npm: npm run docker:dev:down
```

### Entorno de producción (`docker-compose.prod.yml` → `http://localhost:8081`)

```bash
# Construir y levantar producción con Nginx (o cambiar de dev a prod automáticamente)
docker compose -f docker-compose.prod.yml up -d --build --remove-orphans
# equivalente con npm: npm run docker:prod

# Ver logs de Nginx
docker compose -f docker-compose.prod.yml logs -f

# Detener producción
docker compose -f docker-compose.prod.yml down
# equivalente con npm: npm run docker:prod:down
```

> **Puertos personalizables:** por defecto usa `5174` en desarrollo y `8081` en producción para no colisionar con otros contenedores locales (`5173` / `8080` / `3000`). Puedes cambiarlos definiendo `DEV_PORT` o `PROD_PORT` en `.env` o en la terminal. Abre siempre el juego desde `http://localhost:<puerto>` para que el navegador habilite el contexto seguro requerido por **WebGPU** y el inicio de sesión con Google.

## Arquitectura

Monolito en capas. Las dependencias van en un solo sentido, de arriba hacia abajo:

```
pages ──► game (challenges ──► player / world ──► engine) ──► store / services ──► data
```

```
src/
├─ main.tsx                 Punto de entrada
├─ app/                     Raíz de composición: rutas (con carga diferida), sesión y flujo de ingreso
│  ├─ App.tsx
│  ├─ useAuthSession.ts     Único lugar que escucha a Firebase Auth y carga perfil + progreso
│  └─ onboarding.ts         login → registro → personaje → mundo (cada página redirige según el paso)
├─ pages/                   Una por ruta: Login, CharacterSelection, World (video introductorio la primera vez), Admin
├─ components/              UI fuera del juego (login, menú de usuario, modales de registro/perfil/Ley 1581)
├─ services/                Toda la E/S con Firebase. Ningún componente importa firebase directamente
│  ├─ firebase.ts           Inicialización
│  ├─ userService.ts        Perfil, registro, personaje, inicio/cierre de sesión
│  ├─ progressService.ts    Guardado del progreso (store al instante, Firestore en segundo plano)
│  └─ adminService.ts       Panel de administración
├─ store/                   Estado global sin E/S: sesión, progreso, diálogo abierto, avisos
├─ data/                    Catálogos locales: sedes/facultades/programas y personajes
├─ hooks/                   Hooks de la app (useIsMobile)
└─ game/                    Todo el mundo 3D
   ├─ GameCanvas.tsx        <Canvas> WebGPU: mapa compartido + cada desafío del registro + jugador
   ├─ engine/               Motor genérico, sin conocimiento de la historia
   │  ├─ rendering/         Renderer WebGPU, resolución adaptativa, estado de carga
   │  ├─ physics/           Cuboides (CuboidColliders, colliderBoxes, trunkColliders), puertas físicas, altura del terreno
   │  ├─ models/            StaticModel, InstancedField, fusión de mallas, terreno por bloques
   │  ├─ camera/            Obstáculos de la cámara en tercera persona
   │  ├─ interaction/       Npc genérico, objetos recogibles, tecla E, cercanía del jugador
   │  └─ geometry/          Polígonos y zonas circulares
   ├─ world/                El mapa como un todo
   │  ├─ mapa/              Colección "Mapa" de Map.blend: terreno, límites, pinos, rocas
   │  ├─ geography.ts       Formas de cada región (medidas en Map.blend)
   │  ├─ regions.ts         Región/casa donde está el jugador
   │  ├─ visibility.ts      Qué se dibuja desde cada región (visibleFrom, useVisibleFrom)
   │  ├─ ZoneTracker.tsx    Clasifica la posición del jugador cada cuadro
   │  └─ Warmup.tsx         Precalienta materiales región por región detrás de la pantalla de carga
   ├─ player/               Avatar, controlador (ecctrl), cámara, gestos al usar objetos, muerte y reaparición
   ├─ hud/                  Capa 2D sobre el canvas: vida, mochila, minimapa, controles táctiles, diálogos tipo pergamino,
   │                        video introductorio (IntroVideo)
   └─ challenges/
      ├─ types.ts           Contrato Challenge (World, Dialogs, Hud, backpack, regions, startPoint, isCompleted)
      ├─ registry.ts        Lista ordenada de desafíos: lo único que el juego conoce de ellos
      ├─ progression.ts     Desafío en curso y bajos (qué se pierde y dónde reaparece al morir)
      ├─ desafio1/          Pantano de la Tristeza (con lógica completa)
      ├─ desafio2/          Bosque de la Oscuridad (el elfo, su casa, su mochila, los duendes y las frutas con el lente)
      ├─ desafio3/          Túneles de la Cumbre: Hedrig, brújula, espectro y ogro
      └─ relatoCierre/      Cumbre, dríada, santuario y cáliz (victoria final)

scripts/
└─ tuneles-fisica.mjs       Genera la física de los túneles desde sus GLB (npm run tuneles:fisica)

public/
├─ models-3d/, audio/, textures/, sprites-2d/, draco/   Archivos del juego (el service worker sw.js los guarda)
└─ video/                   Video introductorio (video-introductorio.mp4)
```

### Anatomía de un desafío

Cada carpeta de `challenges/` es autocontenida (alta cohesión) y solo depende de `engine`, `world`, `player`, `hud` y los
stores (bajo acoplamiento). Ejemplo, `desafio1/`:

| Archivo | Responsabilidad |
| --- | --- |
| `index.ts` | Exporta el `Challenge`: título, mundo 3D, diálogos y mochila |
| `Desafio1World.tsx` | Compone las piezas 3D del desafío |
| `Desafio1Dialogs.tsx` | Diálogos DOM sobre el canvas |
| `Desafio2Hud.tsx` (opcional) | HUD propio del desafío sobre el canvas (p. ej. la barra de hambre y la vista del lente) |
| `assets.ts` | Rutas de todos los GLB e imágenes que carga |
| `visibility.ts` | Desde qué regiones se dibuja cada pieza y dónde choca la cámara |
| `mission.ts` | Reglas puras sobre el progreso (sin React ni three): las usa el juego **y** el panel de admin |
| `items.ts` | Objetos recogibles y alcances de uso |
| `backpack.ts` | Mochila del desafío: estados de cada objeto y efecto al usarlo |
| `dialogs.ts` | Ids de sus diálogos |
| `pantanoStore.ts` | Estado vivo del pantano (enemigos, lodo, pozo) |
| `villaDeBoj/`, `casaDeImeri/`, `pantanoTristeza/` | Lugares (espejo de las colecciones de Map.blend) |
| `npcs/`, `enemies/`, `cartaAlcalde/` | Personajes, enemigos y objetos interactivos |

### Flujo de la historia

0. **Video introductorio:** la primera vez que un jugador entra al mundo, antes de cargarlo, se reproduce a pantalla
   completa el video de la historia (`public/video/video-introductorio.mp4`, `hud/IntroVideo.tsx`). No se puede saltar;
   al terminar se guarda `introVista` en su progreso y el mundo carga. No vuelve a salir, ni siquiera tras un bajo.
1. **Inicio:** el avatar aparece frente al portón de la Villa de Boj; el anuncio del alcalde está en el tablón junto a
   él y se lee con `E`.
2. **Aldeana** (junto al pozo de la plaza de la Villa de Boj): cuenta lo que pasó y pregunta si necesitas ayuda. Con
   **No**, Imeri no aparece y su casa sigue cerrada; se le puede volver a preguntar al salir y regresar. Con la ayuda ya
   aceptada, cuenta las habladurías del pozo (pistas de los bonos).
3. **Imeri** espera frente a su casa, con la puerta cerrada. Con **Sí**, la puerta se abre y la mochila se activa: gema,
   soga y 5 pociones (que forman el insecticida).
4. **Pantano:** el golem y los zumbadores despiertan al pisar el lodo y quitan vida. La gema apaga al golem, el
   insecticida acaba con los zumbadores, la soga saca de un pozo. Cada objeto desaparece al cumplir su función.
5. **Desafío 1 completado** (golem + 10 zumbadores): los pozos se tapan para siempre y ya no se dibujan, y aparece el
   aviso de pantano superado.
6. **Elfo** (solo después del desafío 1): explica los peligros del bosque. Con **Sí**, su puerta se abre y la mochila
   cambia a sus herramientas (espada, lente, mapa).
7. **Duendes** (Bosque de la Oscuridad): 6 duendes esperan repartidos por el bosque. Al entrar te persiguen, cada uno
   con su velocidad y rodeándote desde un ángulo distinto, y te golpean de cerca. La espada (clic o tecla 1, como el
   insecticida) derriba a todos los que estén a su alcance; al caer el último, la espada sale de la mochila.
8. **Hambre y frutas** (Bosque de la Oscuridad): dentro del bosque se vacía la barra de hambre y, vacía, quita vida. Las
   90 frutas del bosque se ven rojas; cerca de un tercio son buenas (siempre las mismas, `isFrutoBueno` en
   `mission.ts`). El lente (tecla 2) se enciende y apaga: con él puesto, las buenas cercanas se ven amarillas. Comer
   una buena (E o tocar) llena la barra y da vida; una venenosa mata (un bajo). Tras comer 3 buenas se acaba el hambre
   y el lente sale de la mochila.
9. **Mapa** (tecla 3): hunde el muro de roca oculto y aparece en el suelo un sendero de flechas doradas desde donde
   está el jugador hasta la salida del bosque (`mapa/SenderoMapa.tsx`). La ruta (`mapa/senderoBosque.ts`) se calculó
   con A* sobre el terreno, lejos de los troncos y de las pendientes fuertes.
10. **Hedrig** (pueblo minero, solo después del desafío 2): con **Sí** abre su casa y la mochila cambia a guante de
    minero, brújula y muñeca Simona.
11. **Túneles de la Cumbre:** un laberinto de galerías. La brújula (tecla 2) marca en el suelo el camino a la salida.
    El **espectro** de la niña persigue y hiela: con la muñeca (tecla 3) cerca de ella, el avatar gira hasta quedar de
    frente a la niña, se la ofrece, y ella se transforma y se va en paz. Después viene el **puente** sobre la grieta.
12. **Ogro:** cuida la escalera a la cumbre y golpea a quien intente pasar. En su mesa (`E`) se juega a las vencidas
    haciendo clic: los brazos se inclinan según la barra (si vas ganando, el brazo del ogro baja hacia su derecha; si
    él gana, el tuyo baja hacia tu derecha). Con el guante de minero se le gana; sin él, gana él y cuesta una estrella.
13. **Relato de cierre:** en la Cumbre la Dríada abre el Santuario; al tomar el cáliz corre la cinemática final, el
    mundo recupera su verdor y aparece el resumen de victoria.

**Bonos (opcionales):** la estatua de la choza a la salida del pantano (limpiarla, encender su fuego y tomar el anillo
de oro) y el Claro del Hada a la salida del bosque (cortar las zarzas y tomar el amuleto). Cada uno da una estrella
extra, que se pierde antes que las tres reales.

**Bajos (vidas):** hay 3 estrellas para todo el juego, como el rendimiento académico. Morir es caer en un bajo:

| Bajo | Qué pasa |
| --- | --- |
| Primero | Reapareces al inicio del desafío donde caíste (`startPoint`: Villa Boj, casa del elfo, pueblo…) con todo tu progreso |
| Segundo | Vuelves a Villa Boj y se pierde toda la historia (desafío 1, 2…): se empieza desde cero |
| Tercero | Sales de la carrera: se borra el personaje, eliges otro avatar y empiezas con 3 estrellas |

**Checkpoints (volver otro día):** al abrir el mundo, el avatar aparece donde va su historia (`resumeAt` de cada
`Challenge`, leído una vez en `GameCanvas`): en la portada de Villa Boj; frente a la casa de Imeri si ya habló con
ella; frente a la casa del elfo al superar el desafío 1; frente a la casa de Hedrig (la enana) al superar el desafío 2
(con el mapa activado); en la cumbre después. Es independiente de los bajos.

**Carga:** el calentamiento (`Warmup`) solo prepara la región donde aparece el avatar y sus vecinas; las demás se
preparan la primera vez que se entra en ellas. El decodificador Draco se sirve desde `public/draco`. La consola
muestra los tiempos con el prefijo `[carga]`.

El desafío "donde caíste" se decide por la región (`regions` de cada `Challenge`). El panel de admin muestra estrellas,
derrotas por desafío y cuántos segundos y terceros bajos tuvo cada estudiante.

### Cómo añadir un desafío

1. Crear `src/game/challenges/<nombre>/` con `assets.ts`, `visibility.ts`, `<Nombre>World.tsx` e `index.ts` que exporte
   un `Challenge` (ver `types.ts`).
2. Si tiene diálogos, exportar `Dialogs`; si tiene mochila, implementar `Backpack` (como `desafio1/backpack.ts`). La
   mochila visible es la del último desafío cuya `isActive` sea verdadera.
3. Definir `regions` (dónde se juega), `startPoint` (dónde reaparece tras un primer bajo) e `isCompleted` (cuándo pasa
   al siguiente).
4. Si tiene reglas, escribirlas como funciones puras en `mission.ts` y agregar sus campos a `GameProgress`
   (`store/progressStore.ts`).
5. Si introduce una región nueva del mapa, añadir su forma en `world/geography.ts` y su caso en `world/regions.ts`.
6. Agregarlo a `CHALLENGES` en `registry.ts`. El canvas, los diálogos y la mochila lo toman de ahí: no hay que tocar nada más.

## Reglas del proyecto

- **Modelos:** todos salen de `Map.blend` (una carpeta por colección en `public/models-3d/map`), ya ubicados en
  coordenadas de mundo. glTF (x, y, z) = Blender (x, z, −y).
- **Colisiones:** solo cuboides y solo donde el avatar camina o choca (`CuboidColliders`). Los GLB de colisión son
  `LimiteMapa` y `TunelesColision` (el suelo de los túneles). El terreno es una sola malla trimesh.
- **Física de los túneles:** solo se modela el suelo (malla `TunelSueloColision`, lo que se puede caminar). Lo demás lo
  genera `npm run tuneles:fisica` (`scripts/tuneles-fisica.mjs`) desde los modelos y lo escribe en
  `tunelColliderData.ts`: muros sobre todo el borde del suelo, un bloque por cada cosa de pie en una galería, parches
  sobre las ranuras y, para el puente (nodo `TunelPuente`), una sola rampa lisa con una baranda a cada lado. El script
  falla sin escribir nada si algún borde quedaría abierto o si aparece una abertura fuera de la boca de la mina y del
  pozo de salida. Tras cambiar los túneles en `Map.blend`: exportar los GLB y volver a correr el comando; no editar las
  cajas a mano.
- **Gestos con destinatario:** un objeto de la mochila puede declarar `aim` (`challenges/types.ts`); mientras dura su
  gesto el avatar gira hacia ese punto (la muñeca hacia la niña fantasma).
- **Video introductorio:** `WorldPage` lo muestra en lugar del mundo mientras `progress.introVista` sea falso. Va en
  `public/video/` (H.264 + AAC); `vercel.json` y `nginx.conf` lo sirven con caché, y el service worker no lo guarda.
- **Puertas** (`PhysicsDoor`): cuerpos cinemáticos. Nada las mueve salvo el avatar al chocar con la hoja; giran hacia el
  lado contrario a él y se quedan donde las dejó. Bloqueadas (`locked`) quedan cerradas y no ceden. La caja de cada hoja
  se mide con sus vértices en su dirección real (`doorLeaf.ts`), aunque el nodo esté modelado en diagonal.
- **Calidad de imagen** (`engine/rendering/resolution.ts`): la resolución sigue al `PerformanceMonitor` (factor gradual,
  solo después de cargar), con MSAA y supermuestreo en escritorio y filtrado anisotrópico en todas las texturas.
- **Rendimiento:**
  - Nada se dibuja desde donde no se ve (`visibility.ts` de cada desafío).
  - Lo repetido va instanciado (`InstancedField`) y lo estático se fusiona por material (`merge`).
  - Las suscripciones a stores usan selectores: moverse nunca re-renderiza React.
  - La resolución se adapta al rendimiento (`AdaptiveResolution`), sin antialiasing.
  - Sin `backdrop-blur` sobre el canvas.
- **Estado:** posiciones y valores por cuadro se mutan en `useFrame` y se leen con `getState()`; los stores solo
  notifican cambios discretos (región, vida, diálogo, progreso).
- **Seguridad:** las comprobaciones de administrador en el cliente solo deciden qué se muestra. La protección real son
  las **reglas de Firestore**: leer todos los usuarios y escribir `role` solo para administradores; cada jugador solo
  escribe su propio documento.

### Panel de administración (`/admin/*`)

Un tablero con menú a la izquierda (`src/pages/admin/`): `AdminPage.tsx` (acceso, menú, barra superior con el
periodo académico en pantalla y rutas), `AdminData.tsx` (todo lo que leen los módulos, en vivo, una sola vez),
`ui.tsx` y `format.ts` (piezas y clases compartidas) y un archivo por módulo en `modules/`:

| Sección | Módulo | Ruta | Quién |
| --- | --- | --- | --- |
| General | Resumen | `/admin` | administrador y docente (sobre sus estudiantes) |
| Seguimiento | Estudiantes (docente: «Mis estudiantes») | `/admin/estudiantes` | ambos; el docente solo lee |
| Académico | Docentes | `/admin/docentes` | administrador |
| Académico | Materias y grupos (docente: «Mis materias») | `/admin/materias` | ambos; el docente solo lee |
| Académico | Periodos académicos | `/admin/periodos` | administrador |
| Sistema | Administradores | `/admin/administradores` | administrador |
| Mi cuenta | Jugar | `/admin/jugar` | administrador |

### Roles del panel: administrador y docente

- **Administrador:** ve a todos los estudiantes, exporta el CSV, **restablece los niveles** de un estudiante a la vez
  (menú ⋮ de su tarjeta o fila, o desde su ficha; no hay restablecimiento masivo), crea y quita **docentes** y
  **administradores**, y juega desde el panel («Jugar»: **continuar** su partida o **jugar desde cero**).
- **Editar y eliminar:** cada estudiante y cada docente tiene un menú ⋮. Estudiante: «Ver ficha», «Editar datos»
  (nombre, código, sede, facultad, programa y alias; el correo es su cuenta de Google y no cambia), «Restablecer
  niveles» y «Eliminar estudiante» (borra su perfil y su progreso tras escribir `ELIMINAR`; su cuenta de Google no se
  toca). Docente: «Editar», «Desactivar docente» (`activo: false`: no entra al panel, conserva sus grupos; se revierte
  con «Activar») y «Eliminar docente».
- **Nombre real:** el nombre que se escribe al crear un docente o un administrador es opcional; cuando esa persona
  ingresa con su cuenta de Univalle se reemplaza por el de su cuenta, con cada nombre y apellido en mayúscula inicial
  (`formatFullName`, `syncStaffName` en `adminService.ts`).
- **Un administrador también puede ser docente:** desde «Docentes» (⋮ → «Hacer administrador») o desde
  «Administradores» (⋮ → «Marcar como docente» / «Quitar como docente»). Sus grupos se ven en «Mis materias» y sus
  estudiantes en «Mis estudiantes» (menú «Mi cuenta»), de solo lectura, igual que los ve un docente.
- **Editar un periodo** (⋮ → «Editar periodo», con advertencia): corrige su nombre en todas partes: sus grupos pasan
  al nombre nuevo, los estudiantes registrados en él quedan en el nuevo (`users/{uid}.periodo`) y, si era el actual,
  el actual cambia (`renamePeriodo` en `periodoService.ts`).
- **Tablas:** todas las listas del panel siguen el mismo estándar (`format.ts`: `TABLE_WRAP`, `TABLE_TOOLBAR`,
  `TH`, `TD`…): búsqueda, filtros y número de registros arriba de la tabla; columnas de texto a la izquierda y cifras
  centradas; la acción principal de la fila y su menú ⋮ al final; en pantallas angostas las columnas secundarias se
  ocultan y su dato pasa bajo el nombre.
- **Grupos sin docente:** una materia y sus grupos se pueden crear sin docente y asignárselo (o cambiarlo) después
  desde la tarjeta de la materia.
- **Otros administradores:** se crean por correo desde «Administradores» (colección `administradores/{correo}`),
  aunque la persona aún no haya ingresado. También son administradores quienes tienen `role: 'admin'` en su perfil y
  los de `VITE_ADMIN_EMAILS` (estos últimos solo se quitan del `.env`). Nadie puede quitarse el rol a sí mismo.
- **Docente:** lo crea un administrador por correo (colección `docentes/{correo en minúsculas}`); al iniciar sesión
  entra al panel y solo ve a los estudiantes y sus fichas técnicas, sin poder cambiar nada ni exportar.
- **Periodos académicos** (`Periodos`, solo administrador): 2026-2, 2027-1, 2027-2… El panel muestra un periodo a la
  vez. El **actual** (`config/periodos.actual`) se graba una sola vez en `users/{uid}.periodo` al registrarse; quien se
  registró antes de los periodos pertenece al 2026-2.
- **Materias y grupos** (`Docentes` → `Materias` → `Estudiantes`): en cada periodo, cada docente dicta uno o varios
  grupos de materias. La materia tiene código (seis dígitos y una letra, p. ej. `750047C`) y nombre, guardados una sola
  vez en el catálogo `materias/{código}`; cada grupo (`01`, `02`…) es `periodos/{periodo}/grupos/{código}-{grupo}`
  con el correo de su docente y los correos de sus estudiantes. Los estudiantes se asignan por correo, uno a uno o
  pegando de una vez una columna de Excel o una lista (como al invitar en Google Meet); solo correos de Univalle
  (`@correounivalle.edu.co` o `@univalle.edu.co`). Solo se guarda el correo, sin copiar datos del estudiante: los que
  aún no se registran salen en «Asignados sin registrarse» y aparecen en la lista apenas se registren (se cruzan por
  `users/{uid}.email`).
- **Filtros del panel:** la lista muestra solo estudiantes (nunca administradores ni docentes). El administrador filtra
  por periodo, docente, materia-grupo y sede; el docente, por sus grupos y sede, y solo carga los perfiles de los
  estudiantes de sus grupos del periodo.
- **Restablecer niveles** reemplaza el mapa `progress` del estudiante por una partida nueva (estrellas a 3, sin bonos,
  objetos ni derrotas; no vuelve a ver el video ni el tutorial), opcionalmente le devuelve los personajes perdidos y
  marca `progressResetAt`: si el estudiante está jugando en ese momento, su partida se recarga sola desde el inicio.

**Reglas de Firestore que necesitan estas funciones** (añadir a las reglas publicadas en la consola de Firebase; las
funciones `isAdmin()` deben coincidir con las que ya usan las reglas actuales):

```
function isAdmin() {
  return request.auth != null && (
    exists(/databases/$(database)/documents/administradores/$(request.auth.token.email.lower()))
    || get(/databases/$(database)/documents/users/$(request.auth.uid)).data.get('role', '') == 'admin'
    || get(/databases/$(database)/documents/users/$(request.auth.uid)).data.get('isAdmin', false) == true);
}
// Al ingresar, un docente o un administrador creado por correo pone en su propio documento el nombre real de su cuenta.
function ownNameOnly(email) {
  return request.auth != null && request.auth.token.email.lower() == email
    && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['name', 'nameFromAccount']);
}
match /administradores/{email} {
  allow read, write: if isAdmin();
  allow read: if request.auth != null && request.auth.token.email.lower() == email;
  allow update: if ownNameOnly(email);
}
// Un docente desactivado (activo: false) no entra al panel.
function isDocente() {
  return request.auth != null
    && exists(/databases/$(database)/documents/docentes/$(request.auth.token.email.lower()))
    && get(/databases/$(database)/documents/docentes/$(request.auth.token.email.lower())).data.get('activo', true) == true;
}
match /docentes/{email} {
  allow read: if isAdmin() || isDocente() || (request.auth != null && request.auth.token.email.lower() == email);
  allow write: if isAdmin();
  allow update: if ownNameOnly(email);
}
match /config/periodos {
  allow read: if request.auth != null;   // el registro lee el periodo actual
  allow write: if isAdmin();
}
match /periodos/{periodo} {
  allow read: if isAdmin() || isDocente();
  allow write: if isAdmin();
  match /grupos/{grupo} {
    // El docente consulta sus grupos con where('docente', '==', su correo).
    allow read: if isAdmin() || (isDocente() && resource.data.docente == request.auth.token.email.lower());
    allow write: if isAdmin();
  }
}
match /materias/{codigo} {
  allow read: if isAdmin() || isDocente();
  allow write: if isAdmin();
}
match /users/{uid} {
  allow read: if request.auth != null && (request.auth.uid == uid || isAdmin() || isDocente());
  // Además de lo que ya permitan las reglas: un administrador reescribe el progreso de cualquier jugador, corrige su
  // registro (nombre, código, sede, facultad, programa, alias) y puede eliminar su perfil.
  allow update: if isAdmin()
    && request.resource.data.diff(resource.data).affectedKeys()
         .hasOnly(['progress', 'progressUpdatedAt', 'progressResetAt', 'lostCharacters', 'role', 'isAdmin',
                   'nombresApellidos', 'codigoEstudiantil', 'sedeCodigo', 'sedeNombre', 'facultadCodigo',
                   'facultadNombre', 'programaCodigo', 'programaNombre', 'nickname', 'nicknameKey', 'periodo']);
  allow delete: if isAdmin();
}
```

## Pruebas sin iniciar sesión (`?dev=<preset>`)

En desarrollo, cualquier ruta acepta `?dev=<preset>` (`src/app/devSession.ts`): entra con una sesión de prueba en
memoria, sin Google ni Firestore, directo al punto de la historia que se quiere probar. Algunos:

| URL (`http://localhost:5174`) | Qué abre |
| --- | --- |
| `/mundo?dev=intro` | Primera visita: video introductorio y luego el mundo |
| `/mundo?dev=villa` | Puerta de la Villa de Boj desde cero (sin video) |
| `/mundo?dev=pantano` | Pantano de la Tristeza con gema, soga e insecticida |
| `/mundo?dev=chozaEstatua` · `?dev=claro` | Bono 1 (estatua) y Bono 2 (hada) |
| `/mundo?dev=bosque` | Bosque de la Oscuridad con espada, lente y mapa |
| `/mundo?dev=tuneles` | Boca de la mina, con guante, brújula y muñeca |
| `/mundo?dev=espectro` | Cámara del espectro: usar la muñeca (`3`) |
| `/mundo?dev=puente` | Puente de madera sobre la grieta |
| `/mundo?dev=ogro` · `?dev=ogroSinGuante` | Vencidas con el Ogro, con y sin guante |
| `/mundo?dev=cumbre` · `?dev=altar` · `?dev=cinematica` | Relato de cierre |
| `/mundo?dev=bajo1` · `bajo2` · `bajo3` | Diálogos de cada bajo |
| `/login?dev=registro` · `/seleccion-personaje?dev=personaje` · `/admin?dev=admin` | Registro, personaje y panel |
| `/admin?dev=docente` | El panel visto por un docente (solo estudiantes y sus fichas) |

Se combinan con `&vidas=`, `&bonos=`, `&vida=`, `&mochila=1`, `&dialogo=<id>`, `&avatar=`, `&spawn=x,y,z` y
`&render=webgl`. La lista completa, con posiciones y casos, está en `CLAUDE.md` y `AGENTS.md`.

## Pendientes conocidos

- Solo existe el modelo 3D de **Elfa**; los demás personajes se dibujan con él hasta exportar los suyos
  (`data/characters.ts`).
- El avatar y los NPC tienen muchos polígonos para teléfonos: conviene una versión optimizada desde Blender.

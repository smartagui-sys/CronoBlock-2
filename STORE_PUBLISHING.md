# Publicar CronoBlock en Google Play Store y App Store

CronoBlock está preparado con **Capacitor** (`capacitor.config.ts`) y **@capacitor/local-notifications** para empaquetarse como aplicación nativa de Android e iOS y enviar notificaciones locales incluso cuando la app está cerrada.

## Requisitos previos

1. **Android (Google Play Store)**:
   - Tener instalado **Android Studio** y Java JDK 17+.
   - Una cuenta de **Google Play Developer** ($25 USD pago único).
2. **iOS (Apple App Store)**:
   - Una computadora **Mac** con **Xcode** instalado.
   - Una cuenta de **Apple Developer Program** ($99 USD/año).

---

## Paso 1: Generar las carpetas nativas

En la raíz del proyecto (en tu equipo local), ejecuta una sola vez:

```bash
npm install
npm run build
npx cap add android
npx cap add ios   # Solo en macOS
```

> Nota: Para iconos nativos y splash screen en Android/iOS, puedes usar `@capacitor/assets` con el icono en `public/pwa-512x512.png`.

---

## Paso 2: Compilar y sincronizar cambios web

Cada vez que modifiques la aplicación web y quieras actualizar los proyectos nativos:

```bash
npm run cap:sync
```

Para abrir directamente el proyecto nativo:

- **Android Studio**: `npm run cap:android`
- **Xcode (macOS)**: `npm run cap:ios`

---

## Paso 3: Publicar en Google Play Store (Android)

1. En **Android Studio**, verifica en `android/app/src/main/AndroidManifest.xml` que estén los permisos de notificaciones:
   - `android.permission.POST_NOTIFICATIONS` (Android 13+)
   - `android.permission.SCHEDULE_EXACT_ALARM` (opcional para recordatorios exactos)
2. Ve a **Build → Generate Signed Bundle / APK → Android App Bundle (.aab)**.
3. Crea o selecciona tu **keystore** de firma de lanzamiento (guárdalo en un lugar seguro; lo necesitarás para futuras actualizaciones).
4. En **Google Play Console**, crea la app **CronoBlock**, sube el archivo `.aab`, completa la ficha de Play Store (descripción, capturas de pantalla, icono 512×512, política de privacidad y cuestionario de seguridad de datos) y envía a revisión.

---

## Paso 4: Publicar en Apple App Store (iOS)

1. En **Xcode** (en macOS), selecciona tu **Team** de Apple Developer en **Signing & Capabilities**.
2. Asegúrate de que el **Bundle Identifier** coincida con `app.cronoblock.planner` (o cámbialo en `capacitor.config.ts` y Xcode).
3. En **Product → Archive**, genera el archivo de distribución y selecciona **Distribute App → App Store Connect**.
4. En **App Store Connect**, añade capturas de pantalla para iPhone/iPad, descripción, URL de política de privacidad y envía la versión a revisión de Apple.

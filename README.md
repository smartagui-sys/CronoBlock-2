<div align="center">
  <a href="#cronoblock">
    <img src="./.github/assets/hero-banner.svg" width="560" alt="CronoBlock" />
  </a>

  <h3><strong>Planificador semanal visual por bloques horarios</strong></h3>

  <p>
    <a href="../../releases/latest">
      <img src="https://img.shields.io/badge/latest-v1.3.18-4D8EFF?style=flat-square&labelColor=1E293B" alt="Última versión" />
    </a>
    <a href="./downloads/windows/CronoBlock.exe?raw=true">
      <img src="https://img.shields.io/badge/Windows-.exe-0078D4?style=flat-square&logo=windows&logoColor=white&labelColor=1E293B" alt="Descargar Windows EXE" />
    </a>
    <a href="../../releases/latest/download/CronoBlock-Mac.dmg">
      <img src="https://img.shields.io/badge/macOS-.dmg-111827?style=flat-square&logo=apple&logoColor=white&labelColor=1E293B" alt="Descargar macOS DMG" />
    </a>
    <a href="../../releases/latest/download/CronoBlock.apk">
      <img src="https://img.shields.io/badge/Android-.apk-3DDC84?style=flat-square&logo=android&logoColor=white&labelColor=1E293B" alt="Descargar Android APK" />
    </a>
    <a href="../../releases/latest/download/CronoBlock.ipa">
      <img src="https://img.shields.io/badge/iOS-.ipa-A855F7?style=flat-square&logo=apple&logoColor=white&labelColor=1E293B" alt="Descargar iOS IPA" />
    </a>
  </p>

  <p>
    <a href="#descargas-y-actualizaciones">Descargas</a> ·
    <a href="#vista-previa">Vista previa</a> ·
    <a href="#guía-rápida">Guía rápida</a> ·
    <a href="#compilación-local">Compilación</a>
  </p>
</div>

---

## CronoBlock

**CronoBlock** es un planificador semanal por bloques horarios pensado para organizar tu semana de forma visual en escritorio y dispositivos móviles. Permite arrastrar y redimensionar bloques con precisión de 15 minutos, ver toda la información de cada actividad con un solo clic, gestionar subtareas interactivas y recibir recordatorios.

> [!NOTE]
> CronoBlock funciona **100% sin conexión** y guarda tus bloques y paletas personalizadas localmente en Windows, Mac, Android, iOS y navegador.

---

## Vista previa

<table>
  <tr>
    <td width="63%" rowspan="2" align="center" valign="middle">
      <img src="./.github/assets/showcase-main.svg" alt="Grilla semanal y vista detallada del bloque" width="100%" />
    </td>
    <td width="37%" align="center" valign="middle">
      <img src="./.github/assets/showcase-colors.svg" alt="Rueda cromática personalizable para modo claro y oscuro" width="100%" />
    </td>
  </tr>
  <tr>
    <td width="37%" align="center" valign="middle">
      <img src="./.github/assets/showcase-mobile.svg" alt="Agenda móvil, resumen semanal y recordatorios" width="100%" />
    </td>
  </tr>
</table>

---

## Descargas y actualizaciones

Descarga el instalador para tu dispositivo desde la [**página de Releases**](../../releases/latest) o utiliza la descarga directa de Windows incluida en el repositorio:

| Plataforma | Archivo | Descripción | Descarga |
| :--- | :--- | :--- | :--- |
| **Windows (64 bits)** | `CronoBlock.exe` | Ejecutable directo sin instalación *(en el repo)* | [**Descargar directo**](./downloads/windows/CronoBlock.exe?raw=true) |
| **Windows (Instalador)** | `CronoBlock-Setup.exe` | Instalador completo de escritorio *(Electron)* | [**Releases**](../../releases/latest/download/CronoBlock-Setup.exe) |
| **Windows (Portátil)** | `CronoBlock-Portable.exe` | Versión portátil sin instalar *(Electron)* | [**Releases**](../../releases/latest/download/CronoBlock-Portable.exe) |
| **Mac (Instalador)** | `CronoBlock-Mac.dmg` | App universal para Mac *(Apple Silicon M1–M4 e Intel)* | [**Releases**](../../releases/latest/download/CronoBlock-Mac.dmg) |
| **Mac (ZIP)** | `CronoBlock-Mac.zip` | App universal comprimida para Mac | [**Releases**](../../releases/latest/download/CronoBlock-Mac.zip) |
| **Android** | `CronoBlock.apk` | Instalador nativo para Android | [**Releases**](../../releases/latest/download/CronoBlock.apk) |
| **iOS (iPhone / iPad)** | `CronoBlock.ipa` | Paquete IPA para Sideloadly / AltStore / Xcode | [**Releases**](../../releases/latest/download/CronoBlock.ipa) |

> [!TIP]
> Cada actualización subida al repositorio compila y publica automáticamente su propio **Release** en [**Actions**](../../actions). Si los enlaces de Releases aún no muestran archivos, verifica en **Settings → Actions → General** que esté activa la opción **Read and write permissions** y ejecuta el flujo en [**Actions**](../../actions).

---

## Guía rápida

- **Windows:**
  - **Directo:** descarga [`CronoBlock.exe`](./downloads/windows/CronoBlock.exe?raw=true) y ábrelo al instante.
  - **Completo:** descarga `CronoBlock-Setup.exe` o `CronoBlock-Portable.exe` desde [**Releases**](../../releases/latest).
- **Mac (macOS):** descarga `CronoBlock-Mac.dmg` desde [**Releases**](../../releases/latest), abre la imagen y arrastra **CronoBlock** a **Aplicaciones** (compatible con Apple Silicon e Intel). Si macOS muestra un aviso por ser una app sin firma de Apple, haz clic derecho sobre **CronoBlock → Abrir** la primera vez (o autorízala en **Ajustes del Sistema → Privacidad y seguridad**).
- **Android:** descarga `CronoBlock.apk` desde [**Releases**](../../releases/latest) y ábrelo en tu teléfono para instalar.
- **iOS (iPhone / iPad):** descarga `CronoBlock.ipa` desde [**Releases**](../../releases/latest) e instálalo con **Sideloadly**, **AltStore**, **SideStore** o **Xcode**.
- **Dentro de la app:** haz **1 clic** sobre cualquier bloque para abrir toda su información, notas, ubicación y subtareas interactivas; usa la **rueda cromática** en la barra lateral para personalizar el fondo y acento de modo claro y oscuro por separado.

---

## Compilación local

```bash
npm install --legacy-peer-deps
```

- **Web:** `npm run build`
- **Windows (Electron Setup + Portable):** `npm run build:win`
- **Windows (ejecutable ligero en `downloads/windows/CronoBlock.exe`):** `npm run build:win:direct`
- **Mac (Electron DMG + ZIP universal en macOS):** `npm run build:mac`
- **Android (Android Studio):** `npm run cap:android`
- **iOS (Xcode en macOS):** `npm run cap:ios`
- **Preparar nueva versión multiplataforma:** `npm run release:prepare`

# Forros Dynamic — Landing Page con Enfoque CTA & Catálogo Autoadministrable

Aplicación web full-stack en producción desarrollada para **Forros Dynamic**, taller especializado en tapicería automotriz ubicado en **Bucaramanga, Santander, Colombia** (Barrio San Francisco, Cl. 21 # 18-52 / 18-56, Comuna 4 Occidental), dedicado a la fabricación e instalación de forros personalizados para carro, tapizado en cuero y vinilcuero, forros para timón/volante, lavado de tapicería y accesorios automotrices.

* **Demo en producción:** [https://forrosdynamic.onrender.com](https://forrosdynamic.onrender.com)
* **Instagram oficial:** [@forros_dynamic](https://www.instagram.com/forros_dynamic/)
* **Facebook oficial:** Forrosdynamic | Bucaramanga
* **Ubicación comercial:** Cl. 21 # 18-52 / 18-56, Barrio San Francisco, Comuna 4 Occidental, Bucaramanga, Santander, Colombia

---

## 1. Contexto del Negocio, Propuesta de Valor y Enfoque CTA

**Forros Dynamic** necesitaba digitalizar su presencia comercial en Bucaramanga más allá de las publicaciones sueltas en redes sociales, centralizando sus trabajos terminados en una plataforma rápida, confiable y fácil de actualizar desde el celular o computador del taller.

El proyecto se diseñó como una **landing page orientada a conversión con llamados a la acción (CTA)** estratégicamente distribuidos para guiar al visitante desde la exploración visual del portafolio hasta la solicitud directa de cotización:

* **Experiencia visual con enfoque en conversión (CTA):** cada sección y vista de detalle está estructurada para reducir fricción entre ver un trabajo real (cojinería, costuras personalizadas, timones o acabados interiores) y contactar al taller para cotizar según el modelo del vehículo.
* **Preservación fiel de cada fotografía:** en tapicería automotriz el cliente evalúa texturas, costuras, relieves y colores reales. Por ello se implementó una interfaz *dark-mode* de alto contraste con contenedores *glassmorphism*, resplandor ambiental dinámico y encuadre `object-contain` que evita recortes automáticos en fotos verticales u horizontales.
* **Catálogo dinámico autoadministrable (CRUD):** el dueño o administrador del taller puede crear, editar, marcar como destacados y eliminar trabajos en tiempo real desde un panel protegido, sin requerir conocimientos técnicos ni nuevos despliegues de código.

---

## 2. Arquitectura y Decisiones Técnicas

El sistema fue diseñado bajo una arquitectura **stateless** (sin estado en disco local), separando cómputo, persistencia relacional y almacenamiento multimedia para operar con estabilidad en infraestructura cloud gratuita:

| Capa | Tecnologías | Decisión de Arquitectura |
| :--- | :--- | :--- |
| **Frontend** | React, TypeScript, Vite, Tailwind CSS, Radix UI | Interfaz *mobile-first* de alto contraste, carrusel interactivo de trabajos destacados, componentes accesibles y flujo de carga con preprocesamiento de imagen. |
| **Backend** | Node.js, Express, TypeScript, esbuild | Servidor empaquetado como bundle único de producción (`dist/index.js`), validación de sesiones administrativas mediante **JWT** y contraseñas protegidas con hash criptográfico **scrypt**. |
| **Base de Datos** | TiDB Cloud (MySQL serverless) + Drizzle ORM | Persistencia relacional en la nube sobre conexiones cifradas **SSL/TLS** (`catalog_items`, `users`) con esquemas y migraciones tipadas en Drizzle. |
| **Media & CDN** | Cloudinary API | Almacenamiento organizado en carpeta dedicada (`forros-dynamic/catalog`) y entrega optimizada vía CDN global, evitando pérdida de archivos por reinicios de disco efímero en el servidor. |
| **Optimización Multimedia** | HTML5 Canvas (`WebP`) + Cloudinary Transformations | Compresión previa en el navegador (`máx. 1600px`, calidad `0.82` en `WebP`) y transformación entrante en Cloudinary para conservar nitidez en costuras y texturas mientras se protege la memoria RAM (512 MB) de la instancia en Render. |
| **Despliegue & CI/CD** | Render (Web Service) + GitHub | Despliegue continuo desde la rama `main`, inyección segura de secretos por variables de entorno y compilación reproducible con `pnpm`. |

---

## 3. Estructura del Proyecto

```text
├── client/                 # Aplicación frontend (React + Vite + Tailwind CSS + Radix UI)
├── server/                 # Servidor Express, endpoints REST, autenticación JWT y conexión Cloudinary
├── drizzle/                # Esquema relacional de base de datos y migraciones (Drizzle ORM)
├── scripts/                # Utilidades de inicialización de BD y generación segura de ADMIN_SECRET_HASH
├── package.json            # Scripts de desarrollo, verificación de tipos, build y arranque en producción
└── tsconfig.json           # Configuración estricta de TypeScript
```

---

## 4. Instalación y Ejecución Local

### Requisitos previos
* **Node.js 20+** y **pnpm**
* Una instancia activa de **TiDB Cloud** (o MySQL 8+ con soporte SSL)
* Una cuenta de **Cloudinary**

### Pasos de configuración
```bash
git clone https://github.com/michdeidad/Landing_Page_Real_Bussines.git
cd Landing_Page_Real_Bussines
pnpm install
```

Crea un archivo `.env` en la raíz del repositorio con las siguientes variables:

```env
NODE_ENV=development
DATABASE_URL=mysql://usuario:password@host:4000/test?ssl={"rejectUnauthorized":true}

JWT_SECRET=tu_secreto_jwt_seguro
ADMIN_SECRET_HASH=tu_hash_generado_con_scrypt

CLOUDINARY_CLOUD_NAME=tu_cloud_name
CLOUDINARY_API_KEY=tu_api_key
CLOUDINARY_API_SECRET=tu_api_secret
CLOUDINARY_UPLOAD_FOLDER=forros-dynamic/catalog
```

### Comandos principales
```bash
pnpm run dev      # Inicia el servidor de desarrollo con recarga en vivo
pnpm run check    # Ejecuta verificación estática de tipos (tsc --noEmit)
pnpm run build    # Compila el frontend (Vite) y empaqueta el backend (esbuild) en dist/
pnpm run start    # Inicia la aplicación en modo producción (node dist/index.js)
```
---

## 6. Autora
Desarrollado por **Michelle Viviana Rojas Rico** ([@michdeidad](https://github.com/michdeidad)) — Estudiante de Tecnología en Análisis y Desarrollo de Software (SENA, Bucaramanga, Colombia).

-----------------------------------------------------------------------------------------------------------------------------------------

# Forros Dynamic — CTA-Driven Landing Page & Self-Managed Catalog

Production full-stack web application built for **Forros Dynamic**, an automotive upholstery workshop located in **Bucaramanga, Santander, Colombia** (San Francisco neighborhood, Cl. 21 # 18-52 / 18-56, Comuna 4 Occidental), specializing in custom car seat covers, leather and vinyl upholstery, steering wheel wraps, interior upholstery cleaning, and automotive accessories.

* **Live Production App:** <https://forrosdynamic.onrender.com>
* **Official Instagram:** [@forros_dynamic](https://www.instagram.com/forros_dynamic/)
* **Official Facebook:** Forrosdynamic | Bucaramanga
* **Workshop Location:** Cl. 21 # 18-52 / 18-56, Barrio San Francisco, Comuna 4 Occidental, Bucaramanga, Santander, Colombia

## 1. Business Context, Value Proposition & CTA Strategy

**Forros Dynamic** needed a dedicated digital storefront in Bucaramanga beyond scattered social media posts—a fast, reliable platform where prospective customers can browse finished upholstery projects and where staff can easily publish new work from a phone or workshop computer.

The application was engineered as a **conversion-focused landing page with clear Calls to Action (CTA)** strategically placed to guide visitors smoothly from inspecting real portfolio jobs to requesting a direct quote:

* **Conversion-driven user flow (CTA):** sections and project detail views are structured to minimize friction between browsing real car upholstery jobs (custom seat covers, stitching patterns, steering wheels, and interior finishes) and reaching out for vehicle-specific pricing.
* **True-to-detail visual framing:** because upholstery buyers inspect stitching precision, textures, and color contrast, the UI pairs a high-contrast *dark-mode* palette with *glassmorphism* containers, dynamic ambient glow, and `object-contain` framing so portrait and landscape photos display uncropped.
* **Self-managed dynamic catalog (CRUD):** workshop administrators can create, edit, feature, and delete catalog items in real time through a protected admin dashboard without touching code or triggering manual redeploys.

## 2. Architecture & Technical Decisions

The system follows a **stateless** architecture—decoupling compute, relational persistence, and media storage to run reliably on free-tier cloud infrastructure:

| Layer | Technologies | Architectural Decision |
| ----- | ----- | ----- |
| **Frontend** | React, TypeScript, Vite, Tailwind CSS, Radix UI | Mobile-first high-contrast UI, interactive featured-work carousel, accessible components, and client-side image preprocessing before upload. |
| **Backend** | Node.js, Express, TypeScript, esbuild | Bundled into a single production entrypoint (`dist/index.js`) with **JWT** admin session validation and **scrypt** password hashing. |
| **Database** | TiDB Cloud (Serverless MySQL) + Drizzle ORM | Cloud relational persistence over **SSL/TLS** (`catalog_items`, `users`) with type-safe schemas and migrations via Drizzle. |
| **Media & CDN** | Cloudinary API | Media assets stored in a dedicated folder (`forros-dynamic/catalog`) and delivered globally via CDN, preventing data loss across ephemeral server restarts. |
| **Media Optimization** | HTML5 Canvas (`WebP`) + Cloudinary Transformations | Client-side resizing and compression (`max 1600px`, `0.82` quality `WebP`) paired with Cloudinary incoming transformations to preserve stitching sharpness while protecting the 512 MB RAM budget on Render. |
| **Deployment & CI/CD** | Render (Web Service) + GitHub | Continuous deployment from `main`, isolated environment secrets, and reproducible builds via `pnpm`. |

## 3. Project Structure

```text
├── client/                 # Frontend application (React + Vite + Tailwind CSS + Radix UI)
├── server/                 # Express server, REST API endpoints, JWT auth, and Cloudinary integration
├── drizzle/                # Relational database schema and migrations (Drizzle ORM)
├── scripts/                # Database setup utilities and ADMIN_SECRET_HASH generator
├── package.json            # Development, type-checking, build, and production start scripts
└── tsconfig.json           # Strict TypeScript configuration
```

## 4. Local Setup & Execution

### Prerequisites

* **Node.js 20+** and **pnpm**
* An active **TiDB Cloud** instance (or SSL-enabled MySQL 8+ database)
* A **Cloudinary** account

### Setup Steps

```bash
git clone https://github.com/michdeidad/Landing_Page_Real_Bussines.git
cd Landing_Page_Real_Bussines
pnpm install
```

Create a `.env` file in the root directory with the following variables:

```env
NODE_ENV=development
DATABASE_URL=mysql://user:password@host:4000/test?ssl={"rejectUnauthorized":true}

JWT_SECRET=your_secure_jwt_secret
ADMIN_SECRET_HASH=your_scrypt_generated_hash

CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
CLOUDINARY_UPLOAD_FOLDER=forros-dynamic/catalog
```

### Available Scripts

```bash
pnpm run dev      # Starts the development server with live reload
pnpm run check    # Runs static TypeScript type checking (tsc --noEmit)
pnpm run build    # Compiles frontend (Vite) and bundles backend (esbuild) into dist/
pnpm run start    # Starts the production server (node dist/index.js)
```

## 6. Author

Built by **Michelle Viviana Rojas Rico** ([@michdeidad](https://github.com/michdeidad)) — Software Analysis and Development Technologist student (SENA, Bucaramanga, Colombia).

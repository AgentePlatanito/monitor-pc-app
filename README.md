# 🖥️ Liquid Glass System Monitor

Un dashboard de monitorización de sistema elegante y minimalista, construido con **React** y **Vite**. Este proyecto destaca por su estética "Liquid Glass" (Glassmorphism) inspirada en el diseño de Apple, optimizado específicamente para pantallas en formato horizontal (mobile-first apaisado).

## ✨ Características Principales

*   **Diseño Liquid Glass:** Tarjetas translúcidas con desenfoque de fondo avanzado (`backdrop-filter`), biseles 3D sutiles y sombras de alto contraste adaptadas para un entorno Dark Mode.
*   **CSS Grid Avanzado:** Distribución simétrica de módulos (CPU, GPU, RAM, Almacenamiento, Energía) que asegura proporciones perfectas en una cuadrícula de 6 columnas.
*   **Gráficos SVG Nativos:** Velocímetros (Gauges) y gráficos de anillo (Donut charts) construidos puramente con SVG para máxima resolución y rendimiento sin librerías pesadas.
*   **Iconografía Minimalista:** Integración con [Phosphor Icons](https://phosphoricons.com/) para una apariencia limpia y profesional.
*   **Animaciones Fluidas:** Barras de progreso dinámicas y animaciones de rotación infinita para los ventiladores del sistema.

## 🚀 Tecnologías Utilizadas

*   [React](https://reactjs.org/) - Librería principal para la interfaz de usuario.
*   [Vite](https://vitejs.dev/) - Entorno de desarrollo ultrarrápido y empaquetador (bundler).
*   CSS3 (Variables, Grid, Flexbox, Animations).

## 🛠️ Instalación y Uso

Sigue estos pasos para clonar y ejecutar el proyecto en tu entorno local:

1. **Clonar el repositorio:**
   ```bash
   git clone https://github.com/tu-usuario/liquid-glass-dashboard.git
   cd liquid-glass-dashboard
   ```

2. **Instalar las dependencias:**
   Puedes usar `npm`, `yarn` o `pnpm`.
   ```bash
   npm install
   ```

3. **Ejecutar el servidor de desarrollo:**
   ```bash
   npm run dev
   ```

4. **Abrir en el navegador:**
   El terminal te mostrará una URL local (generalmente `http://localhost:5173`). Abre esa URL en tu navegador.

## 📦 Scripts Disponibles

En el directorio del proyecto, puedes ejecutar:

*   `npm run dev`: Inicia el servidor de desarrollo de Vite.
*   `npm run build`: Construye la aplicación para producción en la carpeta `dist`.
*   `npm run preview`: Previsualiza la construcción de producción localmente.
*   `npm run lint`: Ejecuta ESLint para buscar problemas en el código.

## 🎨 Estructura del Diseño (Módulos)

El dashboard está dividido en 5 módulos principales:

1.  **CPU & GPU:** Ocupan la fila superior. Muestran el uso mediante un gráfico de velocímetro, acompañado de barras de progreso para temperatura y frecuencia/VRAM.
2.  **RAM:** Muestra el consumo de memoria mediante un gráfico de anillo centralizado.
3.  **Storage & Net:** Visualización tipográfica minimalista para la temperatura de almacenamiento y velocidad de red.
4.  **Power & Cool:** Indicadores de consumo energético en Watts y un ventilador animado con las RPM del sistema.
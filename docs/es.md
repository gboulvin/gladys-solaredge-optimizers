# SolarEdge Optimizers

Datos SolarEdge por optimizador: potencia, tensión, corriente y energía de cada panel solar.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **SolarEdge Optimizers** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** e indique:

- **ID de la planta**: el número en la URL de su planta en el [portal de monitorización de SolarEdge](https://monitoring.solaredge.com);
- **Usuario** y **contraseña** del portal: los que usa en ese portal;
- **Intervalo de actualización**: frecuencia de lectura de cada optimizador (5 minutos mínimo, 15 por defecto: el propio portal se actualiza cada 15 minutos aprox.).

**Probar la conexión** comprueba el acceso e indica cuántos optimizadores se encontraron. La integración lee el portal de monitorización (nube), como la integración de Home Assistant que reproduce: la API oficial de SolarEdge no ofrece datos por optimizador.

## Uso

Abra la pantalla de descubrimiento de la integración: se ofrece un dispositivo por optimizador (por panel solar), con **potencia** (W), **tensión del panel** y **tensión del optimizador** (V), **corriente** (A) y **energía acumulada** (kWh). Añádalos a sus paneles y úselos en escenas. Un optimizador sin medición desde hace más de una hora se considera sin conexión: sus valores en vivo pasan a 0, como en Home Assistant.

## Escenas y paneles

- **Disparador** _Optimizador sin conexión_: se emite una vez cuando un optimizador no informa durante más de una hora (filtro por optimizador; variables: nombre, número de serie, última medición).
- **Acción** _Actualizar los optimizadores_: lee ahora todos los optimizadores (salidas: encontrados, actualizados, fallidos).
- **Widget** _Producción solar_: potencia total, optimizadores en línea, mejor panel y botón de actualización.

## Ayuda

¿Una pregunta o un problema? Pregúntelo en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/gboulvin/gladys-solaredge-optimizers/issues).

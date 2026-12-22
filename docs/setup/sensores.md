# Sensores (LibreHardwareMonitor)

La vista **System** lee los sensores del PC desde el web server de [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) (LHM). Es opcional: sin LHM, el resto de la app funciona igual.

## 1. Instalar y activar el web server

1. Descarga LibreHardwareMonitor desde sus [releases](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/releases) y descomprímelo en una carpeta fija (por ejemplo `C:\Programas\LibreHardwareMonitor`).
2. Ábrelo **como administrador**: sin privilegios no ve algunos sensores (temperaturas, potencia, ventiladores).
3. Activa **Options → Remote Web Server → Run**. El puerto por defecto es **8085**.
4. Comprueba que responde: abre `http://localhost:8085/data.json` en el navegador. Deberías ver un JSON largo.

Para que `scripts\monitor.bat` lo arranque solo, ver [monitor-bat.md](monitor-bat.md) (`MONITOR_LHM_EXE`).

## 2. Variables en `.env`

```env
VITE_SENSOR_API_URL=http://localhost:8085/data.json
VITE_NETWORK_NIC_ID=/nic/%7BTU-GUID-DE-RED%7D
```

- `VITE_SENSOR_API_URL`: la URL de `data.json`. La pide **el navegador**, que siempre es el de la propia PC: déjala en `http://localhost:8085/data.json`.
- `VITE_NETWORK_NIC_ID`: el `HardwareId` de la tarjeta de red que muestra la card **Network**.

> ⚠️ **No abras el 8085 en el firewall.** El web server de LibreHardwareMonitor escucha en todas las interfaces (este proyecto no toca su configuración), así que lo único que lo mantiene fuera de la LAN es el firewall de Windows. Si en una instalación anterior creaste una regla para el 8085, bórrala desde PowerShell como administrador:
>
> ```powershell
> # Ver las reglas de entrada que abren el 8085
> Get-NetFirewallPortFilter | Where-Object LocalPort -eq 8085 | Get-NetFirewallRule
> # Borrarlas
> Get-NetFirewallPortFilter | Where-Object LocalPort -eq 8085 | Get-NetFirewallRule | Remove-NetFirewallRule
> ```

## 3. Encontrar el `HardwareId` de tu tarjeta de red

1. Abre `http://localhost:8085/data.json` y busca el nombre de tu adaptador (`Ethernet`, `Wi-Fi`…) en los campos `"Text"`.
2. En ese mismo nodo está su `"HardwareId"`, con esta forma:

   ```json
   "Text": "Ethernet",
   "HardwareId": "/nic/%7B00000000-0000-0000-0000-000000000006%7D",
   ```

3. Cópialo **tal cual**, con `%7B` y `%7D` codificados (no los cambies por `{` `}`):

   ```env
   VITE_NETWORK_NIC_ID=/nic/%7B00000000-0000-0000-0000-000000000006%7D
   ```

`resources/data.json` es una respuesta de ejemplo (anonimizada) con la misma forma.

## 4. Sensores fijos de la PC original

`src/services/sensorApi.ts` (`parseSensorTree`) busca algunos sensores por `SensorId` fijos del hardware con el que se hizo el proyecto:

| Dato | `SensorId` |
| --- | --- |
| CPU (uso, temperatura, reloj, potencia) | `/intelcpu/0/load/0`, `/intelcpu/0/temperature/8`, `/intelcpu/0/clock/1`, `/intelcpu/0/power/0` |
| GPU (uso, temperatura, VRAM, ventilador, potencia) | `/gpu-amd/0/load/0`, `/gpu-amd/0/temperature/0`, `/gpu-amd/0/smalldata/0` y `/2`, `/gpu-amd/0/fan/0`, `/gpu-amd/0/power/3` |
| RAM | `/ram/data/0`, `/ram/data/1` |
| Disco | `/nvme/1/…` (temperatura, datos, lectura y escritura) |
| Ventilador de la placa | `/lpc/nct6798d/0/fan/2` |

Si tu PC tiene otro hardware (CPU AMD, GPU NVIDIA, otro disco u otra placa), busca los `SensorId` equivalentes en tu `data.json` y cámbialos en ese archivo. Si falta uno solo, la vista System no termina de cargar (verás el error en la consola del navegador: `SensorId not found in tree: …`).

## 5. Qué muestra la app sin LHM

- **Si LHM nunca respondió:** System se queda con las cards de carga (skeleton). El resto de vistas no se ve afectado, porque los sensores solo se piden en System.
- **Si respondió y luego dejó de hacerlo:** las cards conservan los últimos valores y el reloj muestra el badge **"Disconnected"** hasta que vuelva.
- El selector **Refresh** del reloj (0.5 s, 1 s, 2 s, 3 s, 4 s o Manual) controla cada cuánto se pide `data.json`.

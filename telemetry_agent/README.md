# Agente de telemetría CADPO

Programa en Node.js que corre **en la misma máquina que los servidores de Assetto Corsa**. Recibe el plugin UDP del servidor, arma cada vuelta completa y la envía a la web para el comparador de **Tiempos en vivo → Telemetría**. Los pilotos no instalan nada.

## Qué datos se obtienen

Por cada auto, unas 10 veces por segundo (configurable):

- posición en el mapa (x, y, z) y avance en la vuelta;
- vector de velocidad, de donde salen la velocidad, la G longitudinal (aceleración/frenado) y la G lateral;
- marcha y RPM;
- tiempo oficial, cortes y grip de pista de cada vuelta;
- contactos contra otros autos o contra el entorno.

El servidor de AC **no recibe** acelerador, freno ni volante: esos datos solo existen en la PC del piloto.

## Requisitos

- Node.js 18 o posterior en la máquina de los servidores (`node --version`).
- Acceso al Server Manager para configurar el reenvío del plugin UDP.
- En la web: la variable `TELEMETRY_INGEST_TOKEN` configurada en `backend/.env` (Hostinger).

No tiene dependencias: no hace falta `npm install`.

## Instalación

1. Copiá la carpeta `telemetry_agent` a la máquina de los servidores.
2. Generá un token largo y aleatorio, por ejemplo con:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
   Ponelo en `TELEMETRY_INGEST_TOKEN` del backend en Hostinger y reiniciá la app de Node.
3. Copiá `config.example.json` como `config.json` y completalo:

   | Campo | Qué es |
   | --- | --- |
   | `apiUrl` | URL de la API pública, por ejemplo `https://tu-dominio/api` |
   | `token` | El mismo valor de `TELEMETRY_INGEST_TOKEN` |
   | `realtimeIntervalMs` | Cada cuántos ms el servidor envía la posición de los autos (100 = 10 Hz; 50 = 20 Hz). `0` = no cambiarla y usar la que fije otro plugin (recomendado si se encadena con Real Penalty). También se puede poner por servidor |
   | `servers[].managerPort` | El **puerto** del campeonato en Administración (el mismo que usan los Tiempos en vivo) |
   | `servers[].serverNumber` | El **número de servidor** del campeonato (`n_server`) |
   | `servers[].listenPort` | Puerto UDP donde escucha el agente (a donde el Server Manager reenvía) |
   | `servers[].commandHost` / `commandPort` | Dónde el Server Manager recibe comandos del plugin reenviado |

   Agregá una entrada en `servers` por cada servidor de AC que quieras registrar, cada una con puertos UDP propios. No uses los puertos que el Server Manager ya ocupa con el servidor de AC (`UDP_PLUGIN_ADDRESS` y `UDP_PLUGIN_LOCAL_PORT` de cada `server_cfg.ini`, normalmente 12000+N y 11000+N); por ejemplo, 13000+N para `listenPort` y 14000+N para `commandPort`.

4. En el Server Manager, en la configuración de cada servidor, activá el **reenvío del plugin UDP** (UDP plugin forwarding):
   - dirección de reenvío: `127.0.0.1:<listenPort>`;
   - puerto de escucha para comandos reenviados: `<commandPort>`.

   Así el Server Manager sigue funcionando igual y además le pasa los datos al agente.

5. Probalo a mano:
   ```bash
   node agent.js
   ```
   Al completar una vuelta tiene que aparecer `Vuelta enviada: ...`.

### Si el servidor usa Real Penalty

El Server Manager admite un solo plugin UDP por servidor. Si ese lugar lo ocupa Real Penalty, el agente se encadena detrás de él desde la sección `[Plugins_Relay]` de Real Penalty (en la página Real Penalty del Server Manager o en `assetto/realpenalty/settings.ini`):

- `OTHER_UDP_PLUGIN` = `127.0.0.1:<listenPort>`
- `UDP_PORT` = `<commandPort>`

No hace falta tocar *UDP Plugin Address* ni *UDP Plugin Local Port* en Server Options. En ese servidor conviene `"realtimeIntervalMs": 0` para no alterar la frecuencia que usa Real Penalty.

## Dejarlo corriendo siempre

**Windows:** con [NSSM](https://nssm.cc/) se instala como servicio:
```powershell
nssm install CadpoTelemetria "C:\Program Files\nodejs\node.exe" "C:\ruta\telemetry_agent\agent.js"
nssm start CadpoTelemetria
```

**Linux:** con systemd, creando `/etc/systemd/system/cadpo-telemetria.service`:
```ini
[Unit]
Description=Agente de telemetria CADPO
After=network.target

[Service]
WorkingDirectory=/opt/telemetry_agent
ExecStart=/usr/bin/node agent.js
Restart=always

[Install]
WantedBy=multi-user.target
```
y luego `systemctl enable --now cadpo-telemetria`.

## Pruebas sin el juego

```bash
npm test                 # pruebas del protocolo y del armado de vueltas
npm run simulate 13000   # envía dos pilotos simulados al puerto 13000
```

Con el agente corriendo y `npm run simulate` en otra terminal, las vueltas simuladas llegan a la web configurada en `apiUrl`. Usá un `managerPort` que no pertenezca a un campeonato real para no mezclar datos.

## Captura completa para análisis

Además de enviar las vueltas a la web, el agente guarda **todo** lo que manda el servidor (posiciones, sesiones, pilotos, vueltas, contactos, chat, etc.) en la carpeta `capturas/`, comprimido:

```
capturas/<servidor>/<AAAA-MM-DD>_<HHMMSS>.cadpocap.gz
```

Se crea un archivo por servidor, por día y cada vez que arranca el agente. Solo se escribe cuando llegan datos, así que un servidor vacío no ocupa lugar. Una noche con 20 autos ocupa del orden de decenas de MB. Los archivos de más de `keepDays` días se borran solos.

Se configura en `config.json` (por defecto viene activada):

```json
"capture": { "enabled": true, "dir": "capturas", "keepDays": 14 }
```

Para desactivarla en un servidor puntual: `"capture": false` dentro de ese servidor.

Para analizarla en otra PC, copiá los archivos `.cadpocap.gz` y usá:

```bash
node tools/capture.js resumen capturas/                    # qué hay: sesiones, pilotos, vueltas, mensajes
node tools/capture.js csv <archivo> > autos.csv            # posición, velocidad, marcha y RPM de cada auto (Excel)
node tools/capture.js ndjson <archivo> > mensajes.ndjson   # todos los mensajes decodificados
node tools/capture.js vueltas <archivo> > vueltas.json     # vueltas armadas igual que el agente
```

## Notas

- Si la web no responde, las vueltas quedan en cola (hasta 500) y se reintentan cada 15 segundos.
- Se descartan las vueltas con huecos de datos o cuya duración no coincide con el tiempo oficial (por ejemplo la vuelta de salida de boxes).
- El agente reafirma la frecuencia cada minuto, por si otro plugin la cambia.
- Si el log muestra `Sin datos UDP en el último minuto`, el reenvío del Server Manager no está llegando al `listenPort`.

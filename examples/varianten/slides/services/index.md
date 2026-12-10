---
title: Services op Linux
label: Voorbeeld
image: media/opstarten.png
---

---
layout: section
---

# Services
## Programma's die altijd draaien

---

# Wat is een service?

- Een **service** (of *daemon*) is een programma dat op de achtergrond draait, zonder terminal
- Het start mee bij het opstarten, en herstart als het crasht
- Voorbeeld: <Only iot>`mosquitto`, de MQTT-broker op je gateway</Only><Only snb>`nginx`, de webserver op je server</Only>
- De naam eindigt vaak op een *d*: `sshd`, `crond`, `systemd`

:::notes
Vraag eerst welke services ze al kennen: wat draait er op hun eigen laptop?
:::

---

# Van de stroomknop tot je service

<Manim name="opstarten" />

---

# Draait mijn service?

<Only iot>

```console
pi@gateway:~$ systemctl status mosquitto
● mosquitto.service - Mosquitto MQTT Broker
     Loaded: loaded (…/mosquitto.service; enabled)
     Active: active (running) since 08:12:31; 2h ago
   Main PID: 612 (mosquitto)
```

</Only>
<Only snb>

```console
student@server:~$ systemctl status nginx
● nginx.service - A high performance web server
     Loaded: loaded (…/nginx.service; enabled)
     Active: active (running) since 08:12:31; 2h ago
   Main PID: 734 (nginx)
```

</Only>

- **enabled**: start mee bij het opstarten
- **active (running)**: draait nu

---

# systemctl: een service beheren

| Commando | Wat het doet |
|---|---|
| `systemctl start <unit>` | nu starten |
| `systemctl stop <unit>` | nu stoppen |
| `systemctl restart <unit>` | stoppen en opnieuw starten, bv. na een nieuwe config |
| `systemctl enable <unit>` | mee laten starten bij het opstarten |
| `systemctl disable <unit>` | niet meer mee laten starten |
| `systemctl status <unit>` | draait hij, en de laatste regels van zijn log |

> [!WARNING]
> `enable` start de service niet meteen. Allebei tegelijk: `systemctl enable --now <unit>`.

---

# De toestand van een service

```mermaid
stateDiagram-v2
  direction LR
  inactive --> active: start
  active --> inactive: stop
  active --> failed: crash
  failed --> active: Restart=always
```

---

# Drie soorten units

<Cards>
<Card color="teal" icon="⚙️" value=".service">een programma dat draait</Card>
<Card color="orange" icon="⏰" value=".timer">start een service op een vast moment, zoals cron</Card>
<Card color="magenta" icon="🔌" value=".socket">start een service als er een verbinding binnenkomt</Card>
</Cards>

---

# Een eigen service

<Only iot>

In `/etc/systemd/system/meet.service`:

```ini
[Unit]
Description=Sensoren uitlezen
After=network-online.target

[Service]
ExecStart=/usr/bin/python3 /opt/meet/meet.py
Restart=always

[Install]
WantedBy=multi-user.target
```

</Only>
<Only snb>

In `/etc/systemd/system/status-api.service`:

```ini
[Unit]
Description=Status-API van de servers
After=network-online.target

[Service]
ExecStart=/usr/bin/node /opt/status-api/server.js
Restart=always

[Install]
WantedBy=multi-user.target
```

</Only>

- `ExecStart`: het programma · `Restart=always`: herstart na een crash
- `WantedBy`: start mee bij het opstarten (na `enable`)

---
only: iot
---

# Een service op een gateway

- `After=network-online.target`: pas starten als er netwerk is, anders mislukt de eerste verbinding met de broker
- De meeste Raspberry Pi's hebben geen klok met batterij: de tijd klopt pas als hij gesynchroniseerd is (`After=time-sync.target`)
- `RestartSec=5`: wacht 5 seconden voor een herstart, zodat een losgekoppelde sensor niet tientallen keren per seconde herstart

---
only: snb
---

# De logs van een service

```console
student@server:~$ journalctl -u nginx --since today
dec 07 08:12:31 server systemd[1]: Starting nginx...
dec 07 08:12:31 server systemd[1]: Started nginx.
student@server:~$ journalctl -u nginx -f
```

- `-u`: enkel deze unit · `--since today`: enkel van vandaag
- `-f`: blijf volgen, zoals `tail -f`; stoppen met ++Ctrl+C++

---
layout: section
---

# Zo schrijf je dat
## Eén deck voor twee richtingen

---

# Eén vak, twee varianten

In `course.yml` staan de richtingen:

```yaml
variants:
  iot:
    label: Graduaat IoT
  snb:
    label: Graduaat SNB
```

- Elke richting wordt een eigen site, met eigen PDF's
- Zonder `<Only>` of `only:` is alles voor beide richtingen

---

# Een ander voorbeeld per richting

````md
<Only iot>

Voorbeeld: `mosquitto`, de MQTT-broker op je gateway

</Only>
<Only snb>

Voorbeeld: `nginx`, de webserver op je server

</Only>
````

- Binnen een zin mag ook: `<Only iot>sensor</Only><Only snb>server</Only>`
- Een codeblok, tabel of animatie tussen `<Only>` en `</Only>` mag ook

---

# Een slide of een deck voor één richting

```md
---
only: snb
---

# De logs van een service
```

- In de front matter van een slide: enkel die slide
- Bovenaan de `index.md` van een deck: het hele deck, zoals *Webserver-logs* (enkel SNB)
- Allebei: `only: iot snb`

---
layout: section
---

# Vragen?

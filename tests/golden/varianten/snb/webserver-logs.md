---
theme: slidev-theme-ap
title: Webserver-logs
titleTemplate: "%s – Besturingssystemen (Graduaat SNB)"
course: Besturingssystemen (Graduaat SNB)
chapter: Webserver-logs
apDate: 2026–2027
favicon: /ap-theme/ap-logo-color.png
download: true
apPdf: /webserver-logs/slides.pdf
drawings:
  persist: false
selectable: true
defaults:
  layout: default
layout: cover
exportFilename: slides
---

<h1>Besturingssystemen (Graduaat SNB)</h1>
<h2>Webserver-logs</h2>

---
layout: section
---

# Webserver-logs
## Wie bezocht mijn site?

---

# Waar staan de logs?

| Bestand | Wat erin staat |
|---|---|
| `/var/log/nginx/access.log` | elke request: wie, wanneer, welke pagina |
| `/var/log/nginx/error.log` | wat misging: een ontbrekend bestand, een crash |

```console
student@server:~$ tail -n 2 /var/log/nginx/access.log
192.168.1.20 - - [07/Dec/2026:09:14:02 +0100] "GET / HTTP/1.1" 200 615
192.168.1.20 - - [07/Dec/2026:09:14:03 +0100] "GET /favicon.ico HTTP/1.1" 404 153
```

---

# De drukste bezoekers

```console
student@server:~$ cut -d' ' -f1 /var/log/nginx/access.log | sort | uniq -c | sort -rn | head -3
    412 192.168.1.20
     97 192.168.1.31
     12 10.0.0.5
```

- `cut`: enkel het IP-adres · `uniq -c`: tellen · `sort -rn`: grootste eerst

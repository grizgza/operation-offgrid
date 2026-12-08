<div align="center">
<img src="admin/public/project_nomad_logo.webp" width="200" height="200"/>

# Project N.O.M.A.D. — Native Termux Fork
### Node for Offline Media, Archives, and Data

**Lightweight · No Root · Native Performance**

[![Discord](https://img.shields.io/badge/Discord-Join%20Community-5865F2)](https://discord.com/invite/crosstalksolutions)
[![License](https://img.shields.io/badge/License-Apache%202.0-blue)](LICENSE)

</div>

---

> **Native Termux modernization.** The Command Center, SQLite and Redis have a standalone core. Optional service adapters and physical Android verification are tracked in [project status](PROJECT_STATUS.md).

Project N.O.M.A.D. (Native Termux Fork) is a self-contained, offline-first knowledge and education server that runs **directly on Android** via [Termux](https://termux.dev/). It brings critical tools, knowledge, and AI to your pocket — anytime, anywhere, without modifying your device.

---

## Table of Contents

1. [How It Works](#how-it-works)
2. [What's Included](#whats-included)
3. [Device Requirements](#device-requirements)
4. [Installation & Quickstart](#installation--quickstart)
5. [Usage and logs](#usage-and-logs)
6. [About Docker Migration](#about-docker-migration)
7. [About Internet Usage & Privacy](#about-internet-usage--privacy)
8. [About Security](#about-security)
9. [Contributing](#contributing)
10. [Community & Resources](#community--resources)
11. [License](#license)

---

## How It Works

N.O.M.A.D. is a management UI and API for offline knowledge and self-hosted tools. The native core runs the Command Center, database and queues on Termux. The catalog below describes the existing integrations whose native adapters are planned.

**Service catalog:**

- **AI Chat with Knowledge Base** — local AI chat powered by [Ollama](https://ollama.com/) (or any OpenAI-compatible API such as LM Studio / llama.cpp), with document upload and semantic search (RAG via [Qdrant](https://qdrant.tech/))
- **Information Library** — offline Wikipedia, medical references, ebooks, and more via [Kiwix](https://kiwix.org/)
- **Education Platform** — Khan Academy courses with progress tracking via [Kolibri](https://learningequality.org/kolibri/)
- **Offline Maps** — downloadable regional maps via [ProtoMaps](https://protomaps.com)
- **Data Tools** — encryption, encoding, and analysis via [CyberChef](https://gchq.github.io/CyberChef/)
- **Notes** — local note-taking via [FlatNotes](https://github.com/dullage/flatnotes)
- **Easy Setup Wizard** — guided first-time configuration with curated content collections

N.O.M.A.D. also includes built-in tools like a Wikipedia content selector, ZIM library manager, and content explorer.

---

## What's Included

| Catalog capability | Powered By | Intended use |
|---|---|---|
| Information Library | Kiwix | Offline Wikipedia, medical references, survival guides, ebooks |
| AI Assistant | Ollama + Qdrant | Built-in chat with document upload and semantic search |
| Education Platform | Kolibri | Khan Academy courses, progress tracking, multi-user support |
| Offline Maps | ProtoMaps | Downloadable regional maps with search and navigation |
| Data Tools | CyberChef | Encryption, encoding, hashing, and data analysis |
| Notes | FlatNotes | Local note-taking with markdown support |

---

## Device Requirements

This Termux fork is intentionally lightweight and designed to run on everyday Android hardware.

*Note: This fork is not sponsored by any hardware manufacturer. Hardware listed below is for reference only.*

#### Minimum Specs (Command Center only)

| Component | Requirement |
|---|---|
| Android version | 7.0 (Nougat) or later |
| Architecture | arm64-v8a (64-bit ARM) |
| RAM | 2 GB |
| Free Storage | 2 GB |
| Internet | Required during install only |

#### Recommended Specs (with AI tools)

| Component | Recommendation |
|---|---|
| Android version | 11 or later |
| RAM | 6 GB or more |
| Free Storage | 16 GB or more (for ZIM files, models, maps) |
| CPU | Snapdragon 778G / Dimensity 900 class or better |
| Internet | Required during install only |

> AI model performance is limited by device RAM on Android. Large models (7B+) may be slow or unavailable. llama.cpp-based backends running on CPU are the practical option here.

---

## Installation & Quickstart

On a clean ARM64 Android device, open official Termux and transfer this checkout to the Termux home directory. Run the core bootstrap from the checkout root.

```sh
bash install/termux_core.sh install
bash install/termux_core.sh start
```

Open `http://127.0.0.1:8080`. New installations open the Command Center directly. Use **Settings → Access** to set a password, enable authentication, or allow LAN access. Services awaiting native adapters are shown as unavailable.

See the [installation and configuration guide](CORE_INSTALLATION.md) and [physical Android test procedure](ANDROID_TESTING.md) for package, build and lifecycle checks.

### Usage and logs

From the checkout root:

```sh
bash install/termux_core.sh status
bash install/termux_core.sh diagnostics
bash install/termux_core.sh stop
```

The default log directory is `~/nomad/data/logs`. Core logs include `admin.log`, `web.log`, `worker.log` and `redis.log`. Reuse the same `NOMAD_HOME`, `NOMAD_STORAGE_PATH` and database configuration when restarting or upgrading.

## About Docker Migration

The Command Center, SQLite and Redis run independently of Docker. The legacy Docker adapter remains available for the original service integrations.

The table below summarises how Docker concepts map to native Termux equivalents in this fork:

| Docker Concept | Native Termux Equivalent |
|---|---|
| `FROM node:24-slim` | `pkg install nodejs-lts npm` |
| `FROM mysql:8.0` | SQLite file at `~/nomad/data/nomad.db` (no daemon) |
| `FROM redis:7-alpine` | `pkg install redis` |
| `docker-compose up -d` | `bash install/termux_core.sh start` |
| `docker logs nomad_admin` | `tail -f ~/nomad/data/logs/admin.log` |
| `http://db:5432` (container link) | Not applicable — SQLite is file-based |
| `/opt/project-nomad/storage` (bind-mount) | `~/nomad/data` (Termux home directory) |
| `.env` passed to container | `~/.nomad_env` sourced in shell / `start_termux.sh` |
| `ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]` | `install/start_termux.sh` |
| `/var/run/docker.sock` (DooD) | Not applicable — no Docker daemon required |

No root access, no kernel modifications, and no container runtime are needed.

---

## About Internet Usage & Privacy

Project N.O.M.A.D. is designed for offline usage. An internet connection is only required during the initial installation (to download Termux packages and clone this repository) and if you choose to download additional tools or content at a later time. Otherwise, N.O.M.A.D. does not require an internet connection and has **zero built-in telemetry**.

To test internet connectivity, N.O.M.A.D. attempts to make a request to Cloudflare's utility endpoint, `https://1.1.1.1/cdn-cgi/trace`, and checks for a successful response.

---

## About Security

The server binds to loopback by default. Authentication and LAN access are separate settings. Enabling access without a password from the LAN requires confirmation. See [security](SECURITY.md) for session behavior, passwords and HTTP limitations.

## Contributing

Contributions are welcome and appreciated! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines on how to contribute to this project.

---

## Community & Resources

- **Discord:** [Join the Community](https://discord.com/invite/crosstalksolutions) — Get help, share your builds, and connect with other N.O.M.A.D. users
- **FAQ:** [FAQ.md](FAQ.md) — Answers to frequently asked questions
- **Original Project:** [Crosstalk-Solutions/project-nomad](https://github.com/Crosstalk-Solutions/project-nomad) — The upstream Docker-based release

---

## License

Project N.O.M.A.D. is licensed under the [Apache License 2.0](LICENSE).

"""Disposable 5H.1B gateway. Never use as a production authentication gateway."""
import argparse
import http.client
import http.server
import ipaddress
import json
import mimetypes
import re
import socket
import threading
import urllib.parse
from pathlib import Path

PARENT, APP, ZIP = 18770, 18771, 18772
HOP = {"connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
       "te", "trailer", "transfer-encoding", "upgrade"}
COOKIE_NAMES = {"kolibri", "kolibri_csrftoken"}


def lan_permitted(path):
    try:
        s = json.loads(path.read_text())
        # This harness cannot authenticate against OFFGRID. Fail closed for password-protected LAN.
        return s.get("lanEnabled") is True and s.get("authEnabled") is False and s.get("unauthenticatedLanConfirmed") is True
    except (OSError, ValueError, AttributeError):
        return False


def origin(host, port):
    return f"http://{host}:{port}"


def valid_host(authority, local_ip, port):
    return authority in {f"127.0.0.1:{port}", f"localhost:{port}", f"{local_ip}:{port}"}


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.0"

    def log_message(self, *args):
        pass

    def do_GET(self): self.handle_request()
    def do_HEAD(self): self.handle_request()
    def do_POST(self): self.handle_request()
    def do_PUT(self): self.handle_request()
    def do_PATCH(self): self.handle_request()
    def do_DELETE(self): self.handle_request()

    def handle_request(self):
        port = self.server.server_port
        local = self.connection.getsockname()[0]
        peer = self.client_address[0]
        authority = self.headers.get("Host", "")
        if not valid_host(authority, local, port) or not (ipaddress.ip_address(peer).is_loopback or
                self.server.lan and lan_permitted(self.server.access_file) and ipaddress.ip_address(peer).is_private):
            self.send_error(403); return
        host = authority.rsplit(":", 1)[0]
        if self.command not in ("GET", "HEAD") and self.headers.get("Origin") != origin(host, port):
            self.send_error(403); return
        u = urllib.parse.urlsplit(self.path)
        if u.scheme or u.netloc or "\\" in u.path or ".." in urllib.parse.unquote(u.path).split("/"):
            self.send_error(400); return
        if port == PARENT:
            if self.command not in ("GET", "HEAD"):
                self.send_error(403); return
            if u.path == "/__probe/private":
                if "offgrid_test_session=fixture" not in self.headers.get("Cookie", ""):
                    self.send_error(403); return
                self.reply(b'{"fixture":true}', "application/json"); return
            root = self.server.preview
            f = root / "index.html" if u.path == "/" else (root / u.path.lstrip("/")).resolve()
            if not f.is_relative_to(root) or not f.is_file():
                self.send_error(404); return
            self.reply(f.read_bytes(), mimetypes.guess_type(str(f))[0] or "application/octet-stream",
                       parent=True); return
        if port == APP and u.path == "/kolibri/offgrid-bridge.js":
            self.reply((self.server.assets / "bridge.js").read_bytes(), "text/javascript"); return
        if port == APP and u.path == "/kolibri/offgrid-theme.css":
            self.reply((self.server.assets / "theme.css").read_bytes(), "text/css"); return
        prefix = "/kolibri/" if port == APP else "/zip-lab/"
        if not u.path.startswith(prefix) and not (port == APP and u.path == "/kolibri"):
            self.send_error(404); return
        if port == ZIP and self.command not in ("GET", "HEAD"):
            self.send_error(405); return
        length = int(self.headers.get("Content-Length", "0"))
        if length > 16 * 1024 * 1024:
            self.send_error(413); return
        headers = {k: v for k, v in self.headers.items() if k.lower() not in
                   HOP | {"cookie", "authorization", "accept-encoding"}}
        headers["Accept-Encoding"] = "identity"
        if port == APP:
            # Browsers send the most specific path first. Ignore stale root cookies
            # with the same name when a scoped cookie is also present.
            cookies = {}
            for item in self.headers.get("Cookie", "").split(";"):
                key = item.strip().split("=", 1)[0]
                if key in COOKIE_NAMES and key not in cookies:
                    cookies[key] = item.strip()
            if cookies:
                headers["Cookie"] = "; ".join(cookies.values())
        conn = http.client.HTTPConnection("127.0.0.2", 18765 if port == APP else ZIP, timeout=45)
        try:
            conn.request(self.command, self.path, self.rfile.read(length) if length else None, headers)
            response = conn.getresponse()
            html = "text/html" in (response.getheader("Content-Type") or "")
            inject = port == APP and html and response.status == 200
            body = response.read() if inject else None
            if inject:
                tags = (b'<link rel="stylesheet" href="/kolibri/offgrid-theme.css">'
                        b'<script src="/kolibri/offgrid-bridge.js"></script>')
                body = body.replace(b"</head>", tags + b"</head>", 1)
            self.send_response(response.status)
            for key, value in response.getheaders():
                lower = key.lower()
                if lower in HOP or (inject and lower == "content-length"):
                    continue
                # Only the two scoped session cookies may cross the application gateway.
                if lower == "set-cookie":
                    if port != APP or value.split("=", 1)[0].strip() not in COOKIE_NAMES:
                        continue
                    # Constrain application cookies even if an upstream release uses Path=/.
                    value = re.sub(r"(?i)(;\s*path=)[^;]*", r"\1/kolibri/", value)
                    if not re.search(r"(?i);\s*path=", value):
                        value += "; Path=/kolibri/"
                # This one gateway replaces the frame policy with a restrictive CSP below.
                if html and lower == "x-frame-options":
                    continue
                self.send_header(key, value)
            if html:
                ancestors = origin(host, PARENT)
                if port == ZIP:
                    ancestors += " " + origin(host, APP)
                self.send_header("Content-Security-Policy", "frame-ancestors " + ancestors)
            if inject:
                self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if self.command != "HEAD":
                if inject:
                    self.wfile.write(body)
                else:
                    while chunk := response.read(65536):
                        self.wfile.write(chunk)
            print(self.command, prefix, response.status, "range", bool(self.headers.get("Range")), flush=True)
        except (OSError, http.client.HTTPException) as exc:
            print("gateway error", type(exc).__name__, flush=True)
        finally:
            conn.close()

    def reply(self, body, content_type, parent=False):
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        if parent:
            host = self.headers["Host"].rsplit(":", 1)[0]
            self.send_header("Content-Security-Policy",
                f"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
                f"frame-src {origin(host, APP)}; frame-ancestors 'none'")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Set-Cookie", "offgrid_test_session=fixture; Path=/; HttpOnly; SameSite=Lax")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--preview", type=Path, required=True)
    parser.add_argument("--access-file", type=Path, required=True)
    args = parser.parse_args()
    lan = lan_permitted(args.access_file)
    servers = []
    addresses = ["127.0.0.1", "127.0.0.3"]
    if lan:
        # UDP connect selects a local interface without sending a packet.
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
            probe.connect(("192.0.2.1", 9))
            addresses.append(probe.getsockname()[0])
    for address in addresses:
        for port in (PARENT, APP, ZIP):
            server = http.server.ThreadingHTTPServer((address, port), Handler)
            server.lan = lan
            server.access_file = args.access_file
            server.preview = args.preview.resolve()
            server.assets = Path(__file__).resolve().parent
            servers.append(server)
    print("Assessment listeners ready; LAN", lan, flush=True)
    for server in servers[:-1]:
        threading.Thread(target=server.serve_forever, daemon=True).start()
    servers[-1].serve_forever()


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Loopback-only synthetic OFFGRID WebView fixture. No production data."""
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def respond(self, code, body, headers=()):
        self.send_response(code)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        for key, value in headers:
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(body.encode())

    def do_GET(self):
        if self.path == "/api/health":
            return self.respond(200, '{"status":"ok"}', [("Content-Type", "application/json")])
        if self.path == "/login":
            return self.respond(200, '<h1>Fixture sign in</h1><form method="post" action="/login"><button>Sign in</button></form>')
        if self.path == "/logout":
            return self.respond(302, "", [("Location", "/login"), ("Set-Cookie", "fixture=; Max-Age=0; Path=/")])
        if "fixture=accepted" not in self.headers.get("Cookie", ""):
            return self.respond(302, "", [("Location", "/login")])
        return self.respond(200, '<meta name="viewport" content="width=device-width"><h1>Command Center fixture</h1><a href="/details">Details</a><p><a href="/logout">Sign out</a></p>')

    def do_POST(self):
        if self.path != "/login":
            return self.respond(404, "")
        return self.respond(302, "", [("Location", "/"), ("Set-Cookie", "fixture=accepted; HttpOnly; SameSite=Strict; Path=/")])

if __name__ == "__main__":
    HTTPServer(("127.0.0.1", 18081), Handler).serve_forever()

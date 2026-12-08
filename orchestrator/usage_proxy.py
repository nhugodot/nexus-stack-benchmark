#!/usr/bin/env python3
"""Local metering proxy between the coding agent and the LLM API.

agent  ->  http://127.0.0.1:<port>/v1/...  ->  <upstream base url>/...

Why it exists
  * The agent only ever sees a dummy API key: the real key stays in this process (an agent running in
    --yolo mode could otherwise print or exfiltrate it).
  * Token usage is measured the same way for every harness and every model (OpenAI-compatible
    Chat Completions and Responses, streaming or not), instead of trusting each CLI's own accounting.
"""
from __future__ import annotations

import http.client
import json
import time
import threading
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOP = {"connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailers",
       "transfer-encoding", "upgrade", "content-length", "content-encoding"}


class Meter:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.requests = 0
        self.input = 0      # total prompt tokens (cached included)
        self.cached = 0     # prompt tokens served from cache
        self.output = 0
        self.unmetered = 0  # requests for which the upstream returned no usage block
        self.http_errors = 0

    def add(self, usage: tuple[int, int, int] | None, status: int) -> None:
        with self._lock:
            self.requests += 1
            if status >= 400:
                self.http_errors += 1
            if usage is None:
                self.unmetered += 1
            else:
                self.input += usage[0]
                self.cached += usage[1]
                self.output += usage[2]

    def snapshot(self) -> dict:
        with self._lock:
            return {"requests": self.requests, "input": self.input, "cached": self.cached, "output": self.output,
                    "unmetered": self.unmetered, "http_errors": self.http_errors}


def extract_usage(obj) -> tuple[int, int, int] | None:
    if not isinstance(obj, dict):
        return None
    usage = obj.get("usage")
    if not isinstance(usage, dict):
        resp = obj.get("response")
        usage = resp.get("usage") if isinstance(resp, dict) else None
    if not isinstance(usage, dict):
        return None
    tin = usage.get("prompt_tokens", usage.get("input_tokens", 0)) or 0
    tout = usage.get("completion_tokens", usage.get("output_tokens", 0)) or 0
    details = usage.get("prompt_tokens_details") or usage.get("input_tokens_details") or {}
    cached = (details.get("cached_tokens") or 0) if isinstance(details, dict) else 0
    return int(tin), int(cached), int(tout)


def usage_from_body(content_type: str, data: bytes) -> tuple[int, int, int] | None:
    text = data.decode("utf-8", errors="replace")
    if "text/event-stream" in content_type:
        last = None
        for line in text.splitlines():
            if line.startswith("data:"):
                payload = line[5:].strip()
                if payload and payload != "[DONE]":
                    try:
                        u = extract_usage(json.loads(payload))
                    except ValueError:
                        continue
                    if u:
                        last = u
        return last
    try:
        return extract_usage(json.loads(text))
    except ValueError:
        return None


def make_handler(upstream: str, api_key: str, meter: Meter):
    up = urllib.parse.urlparse(upstream)
    base_path = up.path.rstrip("/")
    https = up.scheme == "https"

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.0"  # close the connection after each response: simple streaming

        def log_message(self, *args):  # silence
            pass

        def _forward(self) -> None:
            length = int(self.headers.get("content-length") or 0)
            body = self.rfile.read(length) if length else b""
            path = self.path
            if path.startswith("/v1/"):
                path = path[3:]  # client base is <proxy>/v1 ; upstream base already carries its own version prefix
            if path.endswith("/chat/completions") and body:
                try:  # make sure streamed responses carry a usage block
                    j = json.loads(body)
                    if j.get("stream") and not j.get("stream_options"):
                        j["stream_options"] = {"include_usage": True}
                        body = json.dumps(j).encode()
                except ValueError:
                    pass
            conn_cls = http.client.HTTPSConnection if https else http.client.HTTPConnection
            conn = conn_cls(up.hostname, up.port or (443 if https else 80), timeout=600)
            headers = {"Authorization": f"Bearer {api_key}", "Accept-Encoding": "identity",
                       "Content-Type": self.headers.get("content-type", "application/json")}
            if self.headers.get("accept"):
                headers["Accept"] = self.headers["accept"]
            try:
                for attempt in range(14):  # transient upstream failures (404 "model not found" flaps, 429, 5xx): retry with backoff
                    conn.request(self.command, base_path + path, body=body or None, headers=headers)
                    resp = conn.getresponse()
                    if resp.status not in (404, 408, 429, 500, 502, 503, 504) or attempt == 13:
                        break
                    resp.read()
                    conn.close()
                    time.sleep(min(60, 5 * (2 ** attempt)))
                    conn = conn_cls(up.hostname, up.port or (443 if https else 80), timeout=600)
            except Exception as exc:  # upstream unreachable
                meter.add(None, 599)
                self.send_response(502)
                self.end_headers()
                self.wfile.write(f"proxy upstream error: {exc}".encode())
                return
            ctype = resp.getheader("content-type", "")
            self.send_response(resp.status)
            for k, v in resp.getheaders():
                if k.lower() not in HOP:
                    self.send_header(k, v)
            self.end_headers()
            buf = bytearray()
            try:
                while True:
                    chunk = resp.read(4096)
                    if not chunk:
                        break
                    if len(buf) < 64 * 1024 * 1024:
                        buf.extend(chunk)
                    self.wfile.write(chunk)
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError):
                pass
            finally:
                conn.close()
                meter.add(usage_from_body(ctype, bytes(buf)), resp.status)

        do_GET = do_POST = do_PUT = do_DELETE = _forward

    return Handler


def start_proxy(upstream: str, api_key: str, port: int = 0):
    meter = Meter()
    server = ThreadingHTTPServer(("127.0.0.1", port), make_handler(upstream, api_key, meter))
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, meter, server.server_address[1]

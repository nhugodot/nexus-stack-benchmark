#!/usr/bin/env python3
"""Check that every MCP server of an mcp.json answers `initialize` then `tools/list` (no model involved).
HTTP servers: POST JSON-RPC to the URL. Stdio servers: spawn the command and speak JSON-RPC over stdin/stdout.
Prints the tool names per server; exit code 1 if any server fails. Used by the equipped smoke workflow."""
from __future__ import annotations

import json
import subprocess
import sys
import urllib.request

INIT = {"jsonrpc": "2.0", "id": 1, "method": "initialize",
        "params": {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "bench-check", "version": "1"}}}
LIST = {"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}}
NOTE = {"jsonrpc": "2.0", "method": "notifications/initialized"}


def parse_body(raw: str) -> dict:
    raw = raw.strip()
    if raw.startswith("{"):
        return json.loads(raw)
    for ln in raw.splitlines():  # text/event-stream
        if ln.startswith("data:"):
            return json.loads(ln[5:].strip())
    raise ValueError(raw[:200])


def http_server(url: str) -> list[str]:
    headers = {"content-type": "application/json", "accept": "application/json, text/event-stream"}

    def post(msg: dict) -> tuple[dict | None, dict]:
        req = urllib.request.Request(url, data=json.dumps(msg).encode(), headers=headers, method="POST")
        with urllib.request.urlopen(req, timeout=60) as r:
            body = r.read().decode()
            return (parse_body(body) if body.strip() else None), dict(r.headers)

    _, h = post(INIT)
    sid = h.get("Mcp-Session-Id") or h.get("mcp-session-id")
    if sid:
        headers["mcp-session-id"] = sid
    try:
        post(NOTE)
    except Exception:
        pass
    res, _ = post(LIST)
    return [t["name"] for t in res["result"]["tools"]]


def stdio_server(cmd: list[str], env: dict | None) -> list[str]:
    import os
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True,
                         env={**os.environ, **(env or {})})
    try:
        for msg in (INIT, NOTE, LIST):
            p.stdin.write(json.dumps(msg) + "\n")
            p.stdin.flush()
        while True:
            ln = p.stdout.readline()
            if not ln:
                raise RuntimeError("server closed stdout")
            try:
                m = json.loads(ln)
            except ValueError:
                continue
            if m.get("id") == 2:
                return [t["name"] for t in m["result"]["tools"]]
    finally:
        p.kill()


def main() -> int:
    cfg = json.load(open(sys.argv[1]))["mcpServers"]
    bad = 0
    for name, s in cfg.items():
        try:
            tools = http_server(s["url"]) if s.get("type") in ("http", "sse") or "url" in s else stdio_server([s["command"], *s.get("args", [])], s.get("env"))
            print(f"MCP {name}: OK, {len(tools)} tools: {', '.join(sorted(tools))}")
        except Exception as e:  # noqa: BLE001
            bad += 1
            print(f"MCP {name}: FAILED: {e}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())

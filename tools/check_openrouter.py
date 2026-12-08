"""CI guard: verify the OpenRouter key works (prints status and remaining limit, never the key)."""
import json, os, sys, urllib.request, urllib.error

key = os.environ.get("OPENROUTER_API_KEY", "")
print("key length:", len(key), "| has whitespace:", key != key.strip(), "| prefix ok:", key.strip().startswith("sk-or-"))
req = urllib.request.Request("https://openrouter.ai/api/v1/key", headers={"Authorization": "Bearer " + key.strip()})
try:
    with urllib.request.urlopen(req, timeout=30) as r:
        d = json.load(r).get("data", {})
        print("OpenRouter key OK:", {k: d.get(k) for k in ("label", "limit", "limit_remaining", "usage")})
except urllib.error.HTTPError as e:
    sys.exit(f"OpenRouter key rejected: HTTP {e.code} {e.read()[:200]!r}")
except Exception as e:  # noqa: BLE001
    sys.exit(f"OpenRouter check failed: {type(e).__name__}")

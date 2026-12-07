"""CI helper: print the model ids the Meta API key can use (the key itself is never printed)."""
import json, os, urllib.request

req = urllib.request.Request("https://api.meta.ai/v1/models", headers={"Authorization": "Bearer " + os.environ.get("META_API_KEY", "")})
try:
    with urllib.request.urlopen(req, timeout=30) as r:
        d = json.load(r)
    print("models:", [m.get("id") for m in d.get("data", [])] or d)
except Exception as e:  # noqa: BLE001
    print("request failed:", type(e).__name__, getattr(e, "code", ""), getattr(e, "reason", ""))


if __name__ == "__main__":
    pass

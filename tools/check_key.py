"""CI guard: stop before spending CI minutes if the Meta key cannot see the requested model."""
import json, os, sys, urllib.request

model = sys.argv[1]
req = urllib.request.Request("https://api.meta.ai/v1/models", headers={"Authorization": "Bearer " + os.environ.get("META_API_KEY", "")})
try:
    with urllib.request.urlopen(req, timeout=30) as r:
        ids = [m.get("id") for m in json.load(r).get("data", [])]
except Exception as e:  # noqa: BLE001
    sys.exit(f"META_API_KEY check failed: {type(e).__name__} {getattr(e, 'code', '')}")
print("models visible to the key:", ids)
if model not in ids:
    sys.exit(f"The key cannot see model {model!r}: check the key's model access / payment method / contributor enrollment on dev.meta.ai")

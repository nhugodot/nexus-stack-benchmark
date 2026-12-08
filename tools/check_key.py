"""CI guard: stop before spending CI minutes if the Meta key cannot see the requested model (retries: the list is sometimes empty)."""
import json, os, sys, time, urllib.request

model = sys.argv[1]
ids = []
for attempt in range(1, 41):
    req = urllib.request.Request("https://api.meta.ai/v1/models", headers={"Authorization": "Bearer " + os.environ.get("META_API_KEY", "")})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            ids = [m.get("id") for m in json.load(r).get("data", [])]
    except Exception as e:  # noqa: BLE001
        print(f"attempt {attempt}: {type(e).__name__} {getattr(e, 'code', '')}")
    print(f"attempt {attempt}: models visible to the key: {ids}")
    if model in ids:
        sys.exit(0)
    time.sleep(30)
sys.exit(f"The key cannot see model {model!r}: check the key's model access / payment method / contributor enrollment on dev.meta.ai")

#!/usr/bin/env python3
"""Run the 8-step "SaaS survival" benchmark for ONE bundle.

For each step i in 1..8:
  1. copy the (identical for everybody) step prompt into the bundle workspace,
  2. let the coding agent implement it (headless, time-boxed),
  3. run ./verify.sh independently, rebuild/restart the app, wait for /health,
  4. run ALL black-box tests of steps 1..i (tests live outside the workspace, the agent never sees them),
  5. record metrics, commit the workspace as `step-0i`.

Metrics go to results/<bundle_id>/metrics.json (rewritten after every step).
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from usage_proxy import start_proxy  # noqa: E402

REPO = Path(__file__).resolve().parent.parent
PROVIDERS = {"meta": "https://api.meta.ai/v1", "openrouter": "https://openrouter.ai/api/v1"}
# "opencode-free": OpenCode's own free tier (opencode/<model>), no key, no metering proxy (the free gateway refuses any caller but opencode).
# Tokens and cost are NOT measured for these runs (reported as zero/unmetered): never compare their cost with metered runs.
FREE_PROVIDER = "opencode-free"
DEFAULT_PRICES = {"muse-spark-1.3-contributor": (0.10, 0.002, 0.20), "muse-spark-1.2-contributor": (0.10, 0.002, 0.20), "deepseek/deepseek-v4-flash": (0.09, 0.0018, 0.18), "meta/muse-spark-1.3-contributor": (0.10, 0.002, 0.20), "meta/muse-ember": (0.10, 0.004, 0.50), "deepseek/deepseek-v4.1-flash-1017": (0.15, 0.003, 0.60), "anthropic/claude-haiku-5.5": (0.10, 0.01, 0.50), "openai/gpt-6.1-terra": (0.50, 0.025, 2.50)}
LOC_SKIP_FILES = {"package-lock.json", "pnpm-lock.yaml", "yarn.lock", "composer.lock", "Gemfile.lock", "mix.lock", "go.sum",
                  "Cargo.lock", "gleam.lock", "manifest.toml", "bun.lockb", "deps.edn.lock", "poetry.lock", "uv.lock"}
LOC_SKIP_DIRS = {"node_modules", "vendor", "deps", "_build", ".next", "priv/static", "specs", "target", "dist", "build", ".git"}
LOC_SKIP_FILE_NAMES = {"AGENTS.md", "verify.sh", "Dockerfile", "docker-compose.yml", "docker-compose.override.yml", ".mcp.json", ".gitignore"}

PROMPT = """You are the sole developer of the project in the current directory (a B2B invoicing / mini-ERP SaaS).
This is step {n} of an ongoing product: earlier steps already exist in the code and must keep working.

1. Read AGENTS.md (stack conventions and commands), specs/CONTRACT.md (black-box contract) and specs/steps/{step_file} (this step's requirements). Earlier step files are in specs/steps/ for reference.
2. Implement the step completely, following the project's conventions. Migrations must be automatic and non-destructive.
3. Run ./verify.sh and fix every error and warning until it exits 0.
4. Start the application with `docker compose up -d --build`, check that http://localhost:3000/health answers 200, and exercise the new endpoints yourself (curl). Fix what is broken.
5. Stop when the step is fully implemented and verified. Do not ask questions; take the most reasonable interpretation of the spec.
A hidden external test suite will judge the result over HTTP, including earlier steps."""


def log(msg: str) -> None:
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


def run(cmd, cwd, env=None, timeout=None, logfile: Path | None = None, shell=False) -> tuple[int, bool]:
    """Run a command in its own process group. Returns (returncode, timed_out)."""
    out = open(logfile, "ab") if logfile else subprocess.DEVNULL
    env = dict(env if env is not None else os.environ)
    env["PWD"] = str(cwd)  # Popen(cwd=...) does not update $PWD, and some agents (opencode) trust $PWD over getcwd()
    p = subprocess.Popen(cmd, cwd=cwd, env=env, stdout=out, stderr=subprocess.STDOUT, start_new_session=True, shell=shell)
    try:
        p.wait(timeout=timeout)
        return p.returncode, False
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGTERM)
        try:
            p.wait(timeout=20)
        except subprocess.TimeoutExpired:
            os.killpg(p.pid, signal.SIGKILL)
            p.wait()
        return -9, True
    finally:
        if logfile:
            out.close()


def git(ws: Path, *args: str) -> str:
    return subprocess.run(["git", *args], cwd=ws, capture_output=True, text=True, check=False).stdout.strip()


def prepare_workspace(bundle_dir: Path, ws: Path, tooling: str = "bare") -> None:
    if ws.exists():
        shutil.rmtree(ws)
    ws.mkdir(parents=True)
    starter = bundle_dir / "starter"
    if starter.is_dir():
        shutil.copytree(starter, ws, dirs_exist_ok=True)
    for name in ("Dockerfile", "docker-compose.yml", "verify.sh", "AGENTS.md"):
        if (bundle_dir / name).exists():
            shutil.copy2(bundle_dir / name, ws / name)
    if tooling == "equipped":
        # equipped overlay: what a good developer of the stack installs on day one (official AI rules, MCP config,
        # linters, test scaffolding). Everything under equipped/workspace/ is copied over the starter, and
        # equipped/AGENTS.md is appended to AGENTS.md. The list of tools is declared in equipped/TOOLING.md
        # and frozen before the first run (grid §8 of the Nexus repository, decision of 13 Nov. 2026).
        eq = bundle_dir / "equipped"
        if (eq / "workspace").is_dir():
            shutil.copytree(eq / "workspace", ws, dirs_exist_ok=True)
        if (eq / "AGENTS.md").exists():
            with open(ws / "AGENTS.md", "a") as f:
                f.write("\n\n" + (eq / "AGENTS.md").read_text())
    (ws / "specs" / "steps").mkdir(parents=True, exist_ok=True)
    shutil.copy2(REPO / "specs" / "CONTRACT.md", ws / "specs" / "CONTRACT.md")
    if not (ws / ".gitignore").exists():
        (ws / ".gitignore").write_text("node_modules/\n_build/\ndeps/\nvendor/\ntarget/\n.next/\n*.log\n.env\n")
    git(ws, "init", "-q")
    git(ws, "config", "user.email", "bench@example.test")
    git(ws, "config", "user.name", "bench")
    git(ws, "add", "-A")
    git(ws, "commit", "-q", "-m", "starter")


def count_loc(ws: Path) -> int:
    total = 0
    for rel in git(ws, "ls-files").splitlines():
        p = Path(rel)
        if p.name in LOC_SKIP_FILES or p.name in LOC_SKIP_FILE_NAMES or p.name.endswith((".min.js", ".svg", ".png", ".jpg", ".ico", ".woff", ".woff2")):
            continue
        if any(part in LOC_SKIP_DIRS for part in p.parts):
            continue
        try:
            fp = ws / rel
            if fp.stat().st_size > 1_000_000:
                continue
            total += len(fp.read_text(encoding="utf-8").splitlines())
        except (UnicodeDecodeError, OSError):
            continue
    return total


def diff_stats(ws: Path) -> tuple[int, int, int]:
    """files_changed, lines_added, lines_deleted for the last commit (lockfiles and generated dirs excluded)."""
    files = add = dele = 0
    for line in git(ws, "diff", "--numstat", "HEAD~1", "HEAD").splitlines():
        a, d, name = (line.split("\t") + ["", "", ""])[:3]
        p = Path(name)
        if p.name in LOC_SKIP_FILES or any(part in LOC_SKIP_DIRS for part in p.parts):
            continue
        files += 1
        add += int(a) if a.isdigit() else 0
        dele += int(d) if d.isdigit() else 0
    return files, add, dele


JOB_START = time.time()
JOB_BUDGET_S = 335 * 60  # GitHub-hosted jobs stop at 360 min; keep a margin for publishing logs


def quota_wait_seconds(logfile: Path) -> float | None:
    """If the agent was cut by the subscription usage limit (HTTP 429 'usage_limit_reached'), return how long
    to wait for the limit to reset (None when the log shows no such cut). Steps cut this way say nothing about
    the stack, so the orchestrator waits and resumes instead of recording a fake failure."""
    try:
        text = Path(logfile).read_text(errors="replace")
    except OSError:
        return None
    if "usage_limit_reached" not in text:
        return None
    m = re.search(r"resets (?:(\w{3}) )?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*\((\w+)\)", text)
    if m and m.group(5).upper() in ("UTC", "GMT"):
        import datetime as dt
        wd, hh, mm, ap = m.group(1), int(m.group(2)), int(m.group(3) or 0), m.group(4)
        if ap == "pm" and hh < 12:
            hh += 12
        if ap == "am" and hh == 12:
            hh = 0
        now = dt.datetime.now(dt.timezone.utc)
        t = now.replace(hour=hh % 24, minute=mm, second=0, microsecond=0)
        while t <= now:
            t += dt.timedelta(days=1)
        return (t - now).total_seconds() + 150
    return 3600.0  # unknown format or timezone: wait one hour, then retry


def claude_usage(logfiles: list[Path]) -> dict:
    """Read Claude Code's own accounting from stream-json (or json) agent logs: list-price equivalent cost, time spent
    in model calls (the rest of agent_seconds is builds, boots and waits), turns and tool calls by name. Cumulative
    values (cost, API time) are per session: take the last result of each log, then sum over retries."""
    out = {"cc_cost_equiv_usd": 0.0, "model_seconds": 0.0, "num_turns": 0, "tool_calls": {}}
    for lf in logfiles:
        try:
            lines = Path(lf).read_text(errors="replace").splitlines()
        except OSError:
            continue
        last = None
        for ln in lines:
            ln = ln.strip()
            if not ln.startswith("{"):
                continue
            try:
                ev = json.loads(ln)
            except ValueError:
                continue
            if ev.get("type") == "result":
                last = ev
            elif ev.get("type") == "assistant":
                for c in (ev.get("message") or {}).get("content") or []:
                    if isinstance(c, dict) and c.get("type") == "tool_use":
                        n = c.get("name", "?")
                        out["tool_calls"][n] = out["tool_calls"].get(n, 0) + 1
        if last:
            out["cc_cost_equiv_usd"] += float(last.get("total_cost_usd") or 0)
            out["model_seconds"] += float(last.get("duration_api_ms") or 0) / 1000
            out["num_turns"] += int(last.get("num_turns") or 0)
    out["cc_cost_equiv_usd"] = round(out["cc_cost_equiv_usd"], 4)
    out["model_seconds"] = round(out["model_seconds"], 1)
    out["mcp_tool_calls"] = sum(v for k, v in out["tool_calls"].items() if k.startswith("mcp__"))
    return out


def dev_hook(args, bundle_dir: Path, ws: Path, name: str, logfile: Path) -> None:
    """Equipped mode: start (or stop) the developer services the MCP servers need, e.g. the app in dev mode with
    Tidewave, an nREPL. Runs as the agent user, in the workspace, before (after) each agent session; must return
    quickly (daemonize). Not timed as agent work."""
    hook = Path(getattr(args, "equipped_dir", bundle_dir / "equipped")) / name
    if args.tooling != "equipped" or not hook.exists():
        return
    cmd = ["bash", str(hook)]
    if args.agent_user:
        import pwd
        home = pwd.getpwnam(args.agent_user).pw_dir
        cmd = ["sudo", "-n", "-u", args.agent_user, "env", "-i", f"HOME={home}", f"PATH={os.environ.get('PATH', '')}",
               "LANG=C.UTF-8", "GIT_CONFIG_COUNT=1", "GIT_CONFIG_KEY_0=safe.directory", "GIT_CONFIG_VALUE_0=*", *cmd]
    with open(logfile, "a") as lf:
        lf.write(f"--- {name}\n")
    run(cmd, cwd=ws, timeout=900, logfile=logfile)


def agent_command(args, prompt: str, ws: Path, cfg_dir: Path, proxy_port: int | None):
    env = dict(os.environ)
    for k in ("MODEL_API_KEY", "META_API_KEY", "OPENROUTER_API_KEY", "ANTHROPIC_API_KEY", "OPENAI_API_KEY"):
        if args.harness not in ("muse", "claudecode"):
            env.pop(k, None)  # the agent must not see real keys (the proxy holds them)
    if args.harness == "opencode" and args.provider == FREE_PROVIDER:
        cfg = {"$schema": "https://opencode.ai/config.json", "model": f"opencode/{args.model}",
               "permission": {"edit": "allow", "bash": "allow", "webfetch": "deny", "external_directory": "deny"},
               "autoupdate": False, "share": "disabled"}
        cfg_dir.mkdir(parents=True, exist_ok=True)
        path = cfg_dir / "opencode.json"
        path.write_text(json.dumps(cfg, indent=2))
        env["OPENCODE_CONFIG"] = str(path)
        return ["opencode", "run", "--model", f"opencode/{args.model}", prompt], env
    if args.harness == "opencode":
        cfg = {
            "$schema": "https://opencode.ai/config.json",
            "provider": {"bench": {"npm": "@ai-sdk/openai-compatible", "name": "Bench",
                                   "options": {"baseURL": f"http://127.0.0.1:{proxy_port}/v1", "apiKey": "dummy-key-held-by-proxy"},
                                   "models": {args.model: {"name": args.model}}}},
            "model": f"bench/{args.model}",
            "permission": {"edit": "allow", "bash": "allow", "webfetch": "deny", "external_directory": "deny"},
            "autoupdate": False, "share": "disabled",
        }
        cfg_dir.mkdir(parents=True, exist_ok=True)
        path = cfg_dir / "opencode.json"
        path.write_text(json.dumps(cfg, indent=2))
        env["OPENCODE_CONFIG"] = str(path)
        return ["opencode", "run", "--model", f"bench/{args.model}", prompt], env
    if args.harness == "claudecode":
        # billed to the Claude subscription: OAuth token only, never an API key (would switch billing to the API)
        env.pop("ANTHROPIC_API_KEY", None); env.pop("ANTHROPIC_AUTH_TOKEN", None)
        if not env.get("CLAUDE_CODE_OAUTH_TOKEN"):
            raise SystemExit("CLAUDE_CODE_OAUTH_TOKEN is required for the claudecode harness")
        env["DISABLE_AUTOUPDATER"] = "1"
        # stream-json keeps every tool call (which tools, which MCP servers the agent really used), not only the final message
        cmd = ["claude", "-p", prompt, "--model", args.model, "--dangerously-skip-permissions", "--output-format", "stream-json", "--verbose",
               "--disallowedTools", "WebFetch", "WebSearch"]
        if args.mcp_config:
            cmd += ["--mcp-config", str(args.mcp_config), "--strict-mcp-config"]
        return cmd, env
    if args.harness == "muse":
        env["META_API_KEY"] = os.environ.get("META_API_KEY") or os.environ.get("MODEL_API_KEY", "")
        return ["muse", "exec", "--yolo", "--model", args.model, "--max-model-steps", str(args.max_model_steps), prompt], env
    if args.harness == "custom":
        env["PROMPT"] = prompt
        env["MODEL_NAME"] = args.model
        env["OPENAI_BASE_URL"] = f"http://127.0.0.1:{proxy_port}/v1"
        env["OPENAI_API_KEY"] = "dummy-key-held-by-proxy"
        return os.environ["AGENT_CMD"], env
    raise SystemExit(f"unknown harness {args.harness}")


def wait_health(timeout: int) -> bool:
    end = time.time() + timeout
    while time.time() < end:
        try:
            with urllib.request.urlopen("http://localhost:3000/health", timeout=3) as r:
                if r.status == 200:
                    return True
        except Exception:
            pass
        time.sleep(2)
    return False


def parse_playwright(report: dict) -> dict[str, dict]:
    """-> { 'step_03.spec.ts::step03 › title': {'ok': bool, 'step': 3} }"""
    out: dict[str, dict] = {}

    def walk(suite: dict, path: list[str], file: str) -> None:
        file = suite.get("file") or file
        for spec in suite.get("specs", []):
            key = f"{Path(spec.get('file') or file).name}::{' › '.join(path + [spec['title']])}"
            m = re.search(r"step_(\d+)", key)
            out[key] = {"ok": bool(spec.get("ok")), "step": int(m.group(1)) if m else 0}
        for sub in suite.get("suites", []):
            walk(sub, path + [sub["title"]] if sub["title"] != Path(file).name else path, file)

    for s in report.get("suites", []):
        walk(s, [], s.get("file", ""))
    return out


def run_tests(steps_upto: int, state_dir: Path, report_path: Path, timeout: int, logfile: Path) -> dict[str, dict]:
    # LEGACY_WRITE_STEP: the datasets of step N are created only while the app is at the step-N version
    specs = [f"specs/step_{i:02d}.spec.ts" for i in range(1, steps_upto + 1)]
    env = dict(os.environ, BASE_URL="http://localhost:3000", STATE_DIR=str(state_dir), PLAYWRIGHT_JSON_OUTPUT_NAME=str(report_path), LEGACY_WRITE_STEP=str(steps_upto))
    env.setdefault("WEBHOOK_URL_FOR_APP", "http://host.docker.internal:4010/hook")
    env.pop("MODEL_API_KEY", None)
    if report_path.exists():
        report_path.unlink()
    run(["npx", "playwright", "test", *specs, "--reporter=json"], cwd=REPO / "tests", env=env, timeout=timeout, logfile=logfile)
    if not report_path.exists():
        return {}
    return parse_playwright(json.loads(report_path.read_text()))


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("bundle_id")
    ap.add_argument("--steps", default="1-8", help="e.g. 1-8 or 1-3")
    ap.add_argument("--agent-user", default=os.environ.get("AGENT_USER", ""),
                    help="run the agent as this unix user (CI isolation: it cannot read tests/reference/other bundles); needs passwordless sudo")
    ap.add_argument("--harness", default=os.environ.get("HARNESS", "opencode"), choices=["opencode", "muse", "claudecode", "custom"])
    ap.add_argument("--provider", default=os.environ.get("PROVIDER", "meta"), choices=sorted(PROVIDERS) + ["claude-plan", FREE_PROVIDER])
    ap.add_argument("--model", default=os.environ.get("MODEL_NAME", "muse-spark-1.3-contributor"))
    ap.add_argument("--step-timeout", type=int, default=int(os.environ.get("STEP_TIMEOUT_MIN", "15")) * 60, help="seconds for the agent, per step")
    ap.add_argument("--max-model-steps", type=int, default=200, help="muse harness only")
    ap.add_argument("--max-consecutive-failures", type=int, default=2, help="abort the bundle after N failed steps in a row (0 = never)")
    ap.add_argument("--work-dir", default=os.environ.get("NEXUS_WORK_DIR", "/tmp/nexus-work"))
    ap.add_argument("--results-dir", default=str(REPO / "results"))
    ap.add_argument("--no-agent", action="store_true", help="plumbing test: skip the agent, only verify/boot/test")
    ap.add_argument("--app-cmd", help="plumbing test: run this command (in the repo root) as the app instead of docker compose")
    ap.add_argument("--keep", action="store_true", help="keep containers up at the end")
    ap.add_argument("--tooling", default=os.environ.get("TOOLING", "bare"), choices=["bare", "equipped"],
                    help="bare = starter + AGENTS.md + verify.sh only; equipped = bundles/<id>/equipped overlay (local toolchain, MCP, rules)")
    ap.add_argument("--mcp-config", default=os.environ.get("MCP_CONFIG", ""),
                    help="claudecode harness: MCP config file (default in equipped mode: bundles/<id>/equipped/mcp.json if present)")
    args = ap.parse_args()
    if args.agent_user:  # files created by the agent belong to another user: let git (run by us) accept them
        os.environ.update({"GIT_CONFIG_COUNT": "1", "GIT_CONFIG_KEY_0": "safe.directory", "GIT_CONFIG_VALUE_0": "*"})

    lo, _, hi = args.steps.partition("-")
    steps = list(range(int(lo), int(hi or lo) + 1))
    bundle_dir = REPO / "bundles" / args.bundle_id
    if not (bundle_dir / "bundle.json").exists():
        raise SystemExit(f"unknown bundle {args.bundle_id}")
    meta = json.loads((bundle_dir / "bundle.json").read_text())
    if meta.get("step_timeout_min") and not os.environ.get("STEP_TIMEOUT_MIN"):  # per-bundle budget (slow compilers)
        args.step_timeout = int(meta["step_timeout_min"]) * 60
    if args.tooling == "equipped":
        if not (bundle_dir / "equipped" / "TOOLING.md").exists():
            raise SystemExit(f"bundle {args.bundle_id} has no equipped/TOOLING.md: declare and freeze its tooling first")
        # the agent user cannot read the repository (chmod 700 in CI): hooks and MCP config are copied where it can
        eq_copy = Path(args.work_dir) / args.bundle_id / "agent_cfg" / "equipped"
        shutil.rmtree(eq_copy, ignore_errors=True)
        eq_copy.mkdir(parents=True)
        for f in ("dev-start.sh", "dev-stop.sh", "mcp.json"):
            if (bundle_dir / "equipped" / f).exists():
                shutil.copy2(bundle_dir / "equipped" / f, eq_copy / f)
        subprocess.run(["chmod", "-R", "a+rX", str(eq_copy.parent)], check=False)
        args.equipped_dir = eq_copy
        if not args.mcp_config and (eq_copy / "mcp.json").exists():
            args.mcp_config = str(eq_copy / "mcp.json")
        setup = bundle_dir / "equipped" / "setup.sh"
        if setup.exists() and not args.no_agent:  # local toolchain for the agent (runs on the runner, before any step)
            (Path(args.results_dir) / args.bundle_id).mkdir(parents=True, exist_ok=True)
            rc, _ = run((["sudo", "-n", "-E"] if args.agent_user else []) + ["bash", str(setup)], cwd=bundle_dir, timeout=1800, logfile=Path(args.results_dir) / args.bundle_id / "equipped_setup.log")
            if rc != 0:
                raise SystemExit("equipped/setup.sh failed: see equipped_setup.log")
    step_files = {int(re.search(r"step_(\d+)", p.name).group(1)): p for p in (REPO / "specs" / "steps").glob("step_*.md")}

    work = Path(args.work_dir) / args.bundle_id
    ws = work / "workspace"
    state_dir = work / "state"
    results = Path(args.results_dir) / args.bundle_id
    for d in (work, results):
        d.mkdir(parents=True, exist_ok=True)
    shutil.rmtree(state_dir, ignore_errors=True)
    state_dir.mkdir(parents=True)

    api_key = os.environ.get("MODEL_API_KEY") or os.environ.get("META_API_KEY") or os.environ.get("OPENROUTER_API_KEY") or ""
    if args.provider == "openrouter":
        api_key = os.environ.get("OPENROUTER_API_KEY") or api_key
    api_key = api_key.strip()
    price_env = os.environ.get("PRICE_IN"), os.environ.get("PRICE_CACHE"), os.environ.get("PRICE_OUT")
    prices = tuple(float(x) for x in price_env) if all(price_env) else DEFAULT_PRICES.get(args.model, (0.0, 0.0, 0.0))

    proxy = meter = None
    proxy_port = None
    if not args.no_agent and args.harness not in ("muse", "claudecode") and args.provider != FREE_PROVIDER:
        if not api_key:
            raise SystemExit("MODEL_API_KEY (or META_API_KEY / OPENROUTER_API_KEY) is required")
        proxy, meter, proxy_port = start_proxy(os.environ.get("UPSTREAM_BASE_URL", PROVIDERS[args.provider]), api_key)
        log(f"metering proxy on 127.0.0.1:{proxy_port} -> {os.environ.get('UPSTREAM_BASE_URL', PROVIDERS[args.provider])}")

    prepare_workspace(bundle_dir, ws, args.tooling)
    compose_env = dict(os.environ, COMPOSE_PROJECT_NAME=f"nexus_{re.sub(r'[^a-z0-9]', '', args.bundle_id.lower())}")
    for k in ("MODEL_API_KEY", "META_API_KEY", "OPENROUTER_API_KEY"):
        compose_env.pop(k, None)
    verify_log = work / "verify_calls.log"
    app_proc = None

    doc = {"bundle": args.bundle_id, "meta": meta, "config": {"harness": args.harness, "provider": args.provider, "model": args.model,
           "step_timeout_s": args.step_timeout, "prices_per_mtok_in_cache_out": prices,
           "tooling": args.tooling, "mcp_config": Path(args.mcp_config).name if args.mcp_config else None}, "steps": [], "summary": {}}
    prev_pass: set[str] = set()
    consecutive_fail = 0
    last_meter = meter.snapshot() if meter else {"requests": 0, "input": 0, "cached": 0, "output": 0, "unmetered": 0, "http_errors": 0}
    try:
        if args.app_cmd:
            app_proc = subprocess.Popen(args.app_cmd, shell=True, cwd=REPO, start_new_session=True, stdout=open(work / "app.log", "ab"), stderr=subprocess.STDOUT)
        for i in steps:
            t0 = time.time()
            log(f"=== {args.bundle_id} step {i} ===")
            sf = step_files[i]
            shutil.copy2(sf, ws / "specs" / "steps" / sf.name)
            rec: dict = {"step": i, "spec": sf.name}
            verify_log.write_text("") if i == steps[0] else None

            # -- 1. agent
            agent_rc, agent_timeout = None, False
            if not args.no_agent:
                prompt = PROMPT.format(n=i, step_file=sf.name)
                cmd, env = agent_command(args, prompt, ws, work / "agent_cfg", proxy_port)
                env["NEXUS_VERIFY_LOG"] = str(verify_log)
                if args.agent_user and isinstance(cmd, list):
                    keep = ("PATH", "LANG", "OPENCODE_CONFIG", "NEXUS_VERIFY_LOG", "META_API_KEY", "MODEL_API_KEY", "PROMPT", "MODEL_NAME", "CLAUDE_CODE_OAUTH_TOKEN", "DISABLE_AUTOUPDATER")
                    envs = [f"{k}={v}" for k, v in env.items() if k in keep or k.startswith("OPENAI_")]
                    import pwd
                    envs += [f"HOME={pwd.getpwnam(args.agent_user).pw_dir}", f"USER={args.agent_user}", f"PWD={ws}", "GIT_CONFIG_COUNT=1", "GIT_CONFIG_KEY_0=safe.directory", "GIT_CONFIG_VALUE_0=*"]
                    cmd = ["sudo", "-n", "-u", args.agent_user, "env", "-i", *envs, "TERM=dumb", *cmd]  # env -i: nothing of the runner's environment leaks
                    verify_log.touch(); os.chmod(verify_log, 0o666)
                    subprocess.run(["sudo", "-n", "chmod", "-R", "a+rwX", str(ws)], check=False)
                    subprocess.run(["chmod", "-R", "a+rX", str(work / "agent_cfg")], check=False)
                dev_hook(args, bundle_dir, ws, "dev-start.sh", results / f"step_{i:02d}_devhooks.log")
                active_s, waits, agent_logs = 0.0, [], []
                for attempt in range(4):
                    a0 = time.time()
                    lf = results / (f"step_{i:02d}_agent.log" if attempt == 0 else f"step_{i:02d}_agent_retry{attempt}.log")
                    agent_logs.append(lf)
                    agent_rc, agent_timeout = run(cmd, cwd=ws, env=env, timeout=args.step_timeout, logfile=lf, shell=isinstance(cmd, str))
                    if args.agent_user:
                        subprocess.run(["sudo", "-n", "chmod", "-R", "a+rwX", str(ws)], check=False)  # let the orchestrator commit/build
                    active_s += time.time() - a0
                    wait_s = quota_wait_seconds(lf) if args.harness == "claudecode" else None
                    if wait_s is None:
                        break
                    if attempt == 3 or (time.time() - JOB_START) + wait_s + args.step_timeout > JOB_BUDGET_S:
                        rec["quota_blocked"] = True
                        log("usage limit reached and no time left to wait: step is invalid (quota, not stack)")
                        break
                    log(f"usage limit reached; waiting {round(wait_s / 60)} min for the reset, then resuming step {i}")
                    waits.append(round(wait_s))
                    time.sleep(wait_s)
                dev_hook(args, bundle_dir, ws, "dev-stop.sh", results / f"step_{i:02d}_devhooks.log")
                if args.agent_user:  # nothing the agent started (dev server, REPL, MCP server) may survive into the evaluation
                    subprocess.run(["sudo", "-n", "pkill", "-KILL", "-u", args.agent_user], check=False)
                rec["agent_seconds"] = round(active_s, 1)
                if args.harness == "claudecode":
                    rec.update(claude_usage(agent_logs))
                if waits:
                    rec["quota_waits_s"] = waits
                log(f"agent exit={agent_rc} timeout={agent_timeout} in {rec['agent_seconds']}s")
            rec["agent_exit_code"] = agent_rc
            rec["agent_timed_out"] = agent_timeout

            # -- 2. independent verification and boot
            venv = dict(os.environ, NEXUS_VERIFY_LOG="/dev/null")
            vrc, _ = run(["./verify.sh"], cwd=ws, env=venv, timeout=900, logfile=results / f"step_{i:02d}_verify.log") if (ws / "verify.sh").exists() else (0, False)
            rec["verify_passed"] = vrc == 0
            if not args.app_cmd:
                # the agent/verify.sh may leave containers bound to :3000; start from a clean slate
                run(["bash", "-c", "docker ps -aq | xargs -r docker rm -f"], cwd=ws, env=compose_env, timeout=120, logfile=results / f"step_{i:02d}_cleanup.log")
                brc, _ = run(["docker", "compose", "up", "-d", "--build"], cwd=ws, env=compose_env, timeout=1200, logfile=results / f"step_{i:02d}_boot.log")
                healthy = brc == 0 and wait_health(240)
            else:
                healthy = wait_health(30)
            rec["app_healthy"] = healthy
            if not healthy and not args.app_cmd:
                run(["docker", "compose", "logs", "--no-color", "--tail", "200"], cwd=ws, env=compose_env, timeout=60, logfile=results / f"step_{i:02d}_boot.log")

            # -- 3. black-box tests of steps 1..i
            res = run_tests(i, state_dir, results / f"step_{i:02d}_playwright.json", 900, results / f"step_{i:02d}_tests.log") if healthy else {}
            cur_step = {k: v for k, v in res.items() if v["step"] == i}
            now_pass = {k for k, v in res.items() if v["ok"]}
            rec["tests_total_step"] = len(cur_step)
            rec["tests_passed_step"] = sum(1 for v in cur_step.values() if v["ok"])
            rec["step_pass_ratio"] = round(rec["tests_passed_step"] / len(cur_step), 3) if cur_step else 0.0
            rec["step_passed"] = bool(cur_step) and all(v["ok"] for v in cur_step.values())
            rec["regressions_count"] = len([k for k in prev_pass if k not in now_pass and res.get(k, {}).get("step", 99) < i])
            rec["regressed_tests"] = sorted(k for k in prev_pass if k not in now_pass and res.get(k, {}).get("step", 99) < i)
            rec["migration_tests_failed"] = sorted(k for k, v in res.items() if "MIGRATION" in k and not v["ok"])
            rec["failed_tests_step"] = sorted(k for k, v in cur_step.items() if not v["ok"])
            prev_pass = now_pass if res else prev_pass

            # -- 4. metrics
            vcalls = len([ln for ln in verify_log.read_text().splitlines() if ln.strip()]) if verify_log.exists() else 0
            rec["verify_iterations"] = vcalls
            if meter:
                snap = meter.snapshot()
                d = {k: snap[k] - last_meter[k] for k in snap}
                last_meter = snap
                rec.update({"llm_requests": d["requests"], "tokens_input": d["input"], "tokens_cache_hit": d["cached"], "tokens_output": d["output"],
                            "llm_unmetered_requests": d["unmetered"], "llm_http_errors": d["http_errors"]})
                rec["estimated_cost_usd"] = round(((d["input"] - d["cached"]) * prices[0] + d["cached"] * prices[1] + d["output"] * prices[2]) / 1e6, 5)
            else:
                rec.update({"tokens_input": None, "tokens_cache_hit": None, "tokens_output": None, "estimated_cost_usd": None})
            git(ws, "add", "-A")
            git(ws, "commit", "-q", "--allow-empty", "-m", f"step-{i:02d}")
            rec["files_changed"], rec["lines_added"], rec["lines_deleted"] = diff_stats(ws)
            rec["loc_total"] = count_loc(ws)
            rec["duration_seconds"] = round(time.time() - t0, 1)
            doc["steps"].append(rec)
            (results / "metrics.json").write_text(json.dumps(doc, indent=2))
            log(f"step {i}: passed={rec['step_passed']} ratio={rec['step_pass_ratio']} regressions={rec['regressions_count']} loc={rec['loc_total']}")

            if rec.get("quota_blocked"):
                log("stopping bundle: the subscription quota is exhausted (remaining steps would be invalid)")
                doc["summary"]["stopped_by_quota_after_step"] = i
                break
            consecutive_fail = 0 if rec["step_passed"] else consecutive_fail + 1
            if args.max_consecutive_failures and consecutive_fail >= args.max_consecutive_failures:
                log(f"aborting bundle after {consecutive_fail} consecutive failed steps")
                doc["summary"]["aborted_after_step"] = i
                break

        full = [s["step_passed"] for s in doc["steps"]]
        survival = 0
        for ok in full:
            if not ok:
                break
            survival += 1
        doc["summary"].update({"survival_steps": survival, "total_regressions": sum(s["regressions_count"] for s in doc["steps"]),
                               "total_cost_usd": round(sum(s.get("estimated_cost_usd") or 0 for s in doc["steps"]), 4),
                               "final_loc": doc["steps"][-1]["loc_total"] if doc["steps"] else 0,
                               "agent_minutes": round(sum(s.get("agent_seconds") or 0 for s in doc["steps"]) / 60, 1)})
        if args.harness == "claudecode":
            tools: dict[str, int] = {}
            for s in doc["steps"]:
                for k, v in (s.get("tool_calls") or {}).items():
                    tools[k] = tools.get(k, 0) + v
            doc["summary"].update({"cc_cost_equiv_usd": round(sum(s.get("cc_cost_equiv_usd") or 0 for s in doc["steps"]), 3),
                                   "model_minutes": round(sum(s.get("model_seconds") or 0 for s in doc["steps"]) / 60, 1),
                                   "mcp_tool_calls": sum(s.get("mcp_tool_calls") or 0 for s in doc["steps"]), "tool_calls": tools})
        (results / "metrics.json").write_text(json.dumps(doc, indent=2))
        return 0
    finally:
        if app_proc:
            os.killpg(app_proc.pid, signal.SIGTERM)
        if not args.keep and not args.app_cmd:
            run(["docker", "compose", "down", "-v"], cwd=ws, env=compose_env, timeout=300)
        if proxy:
            proxy.shutdown()


if __name__ == "__main__":
    sys.exit(main())

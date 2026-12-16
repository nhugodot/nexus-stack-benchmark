#!/usr/bin/env python3
"""Aggregate results/<bundle>/metrics.json into results/summary.md and results/summary.csv."""
from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
COLS = ["bundle", "family", "wave", "step", "step_passed", "step_pass_ratio", "regressions_count", "verify_iterations", "llm_requests",
        "tokens_input", "tokens_cache_hit", "tokens_output", "estimated_cost_usd", "duration_seconds", "agent_seconds",
        "cc_cost_equiv_usd", "model_seconds", "num_turns", "mcp_tool_calls", "loc_total", "files_changed", "lines_added", "lines_deleted", "app_healthy", "verify_passed", "agent_timed_out"]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--results-dir", default=str(REPO / "results"))
    args = ap.parse_args()
    rdir = Path(args.results_dir)
    docs = [json.loads(p.read_text()) for p in sorted(rdir.glob("*/metrics.json"))]
    docs.sort(key=lambda d: (-d.get("summary", {}).get("survival_steps", 0), d.get("summary", {}).get("total_regressions", 0), d["bundle"]))

    with open(rdir / "summary.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=COLS, extrasaction="ignore")
        w.writeheader()
        for d in docs:
            for s in d["steps"]:
                w.writerow({**s, "bundle": d["bundle"], "family": d.get("meta", {}).get("family", ""), "wave": d.get("meta", {}).get("wave", "")})

    n_steps = max((len(d["steps"]) for d in docs), default=0)
    lines = ["# Nexus stack benchmark — results", "",
             "Cell = share of that step's black-box tests passed (✅ = all). `Survival` = last step reached with every step so far fully green.", ""]
    if docs:
        cfg = docs[0].get("config", {})
        lines += [f"Harness `{cfg.get('harness')}` · provider `{cfg.get('provider')}` · model `{cfg.get('model')}` · "
                  f"tooling `{cfg.get('tooling', 'bare')}` · {cfg.get('step_timeout_s', 0) // 60} min agent budget per step.", ""]
    head = ["Bundle", "Survival"] + [f"S{i}" for i in range(1, n_steps + 1)] + ["Regress.", "Cost $", "Equiv. $", "Agent min", "Model min", "MCP calls", "LOC", "Verify runs"]
    lines += ["| " + " | ".join(head) + " |", "|" + "|".join(["---"] * len(head)) + "|"]
    for d in docs:
        cells = []
        for i in range(n_steps):
            s = d["steps"][i] if i < len(d["steps"]) else None
            cells.append("–" if s is None else "✅" if s["step_passed"] else f"{int(s['step_pass_ratio'] * 100)}%")
        sm = d.get("summary", {})
        verify_runs = sum(s.get("verify_iterations", 0) for s in d["steps"])
        lines.append("| " + " | ".join([f"`{d['bundle']}`", f"{sm.get('survival_steps', 0)}/{n_steps}"] + cells +
                     [str(sm.get("total_regressions", 0)), f"{sm.get('total_cost_usd', 0):.2f}",
                      f"{sm['cc_cost_equiv_usd']:.2f}" if "cc_cost_equiv_usd" in sm else "–", str(sm.get("agent_minutes", "–")),
                      str(sm.get("model_minutes", "–")), str(sm.get("mcp_tool_calls", "–")), str(sm.get("final_loc", 0)), str(verify_runs)]) + " |")
    lines += ["", "## Notes", "",
              "- A bundle stops after 2 consecutive failed steps (configurable); later cells show `–`.",
              "- `Regress.` counts tests of earlier steps that passed before and failed later (migration tests included).",
              "- `Equiv. $` = list-price equivalent reported by Claude Code (subscription runs cost no cash). `Model min` = time spent in model calls; "
              "the rest of `Agent min` is builds, boots and waits, so agent time alone is not a measure of the stack.",
              "- Single run per bundle: treat small differences as noise; confirm finalists with repeated runs."]
    (rdir / "summary.md").write_text("\n".join(lines) + "\n")
    print((rdir / "summary.md").read_text())


if __name__ == "__main__":
    main()

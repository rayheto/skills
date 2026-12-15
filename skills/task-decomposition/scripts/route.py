"""Replay a single authorized experiment. Emit a recommendation only."""
import argparse
import hashlib
import json
import sys
from pathlib import Path


def check(ok, why):
    if not ok:
        raise ValueError(why)


def unique(pairs):
    check(len(dict(pairs)) == len(pairs), "duplicate JSON key")
    return dict(pairs)


def fields(row, names):
    check(type(row) is dict and set(row) == set(names.split()), "unexpected or missing fields")
    check(all(type(x) is str and x.strip() and x == x.strip() and len(x) <= 256
              for x in row.values()), "expected short nonempty strings")


def route(d):
    check(type(d) is dict and set(d) == {"task","baseline","policy","checks","events"},
          "expected task, baseline, policy, checks, events")
    fields({k:d[k] for k in ("task","baseline","policy")}, "task baseline policy")
    ac = d["checks"]
    check(type(ac) is list and ac and all(type(k) is str and k and k.strip()==k
          and len(k)<=64 for k in ac) and len(set(ac)) == len(ac), "invalid AC list")
    events = d["events"]
    check(type(events) is list, "invalid events")
    action = {"bounded":"worker", "specialist":"specialist_required",
              "unknown":"investigate", "owner":"owner_required"}.get(d["policy"])
    check(action, "unknown policy")
    reason = "initial policy"
    used_retry = used_plan = False
    seen = set()
    snapshot = None
    for e in events:
        check(type(e) is dict, "bad event")
        kind = e.get("kind")
        if kind == "advice":
            fields(e, "kind evidence")
            check(action == "planner", "unsolicited advice")
            action, reason = "worker", "resume with targeted advice"
        elif kind == "start":
            fields(e, "kind evidence")
            check(action == "worker", "worker not eligible")
            action, reason = "wait", "worker already started"
        elif kind == "submit":
            fields(e, "kind evidence snapshot")
            check(action == "wait", "no active worker")
            snapshot = e["snapshot"]
            action, reason = "blind_review", "freeze first submission; no hidden feedback"
        elif kind == "result":
            check(action == "blind_review", "no frozen submission")
            check(set(e)=={"kind","snapshot","evidence","outcomes","review"}, "invalid result")
            fields({k:v for k,v in e.items() if k!="outcomes"}, "kind snapshot evidence review")
            check(snapshot == e["snapshot"], "stale evidence")
            out = e["outcomes"]
            check(type(out) is dict and set(out)==set(ac), "AC mismatch")
            check(all(x in ("pass","fail","unknown","conflict") for x in
                      [*out.values(),e["review"]]), "invalid verdict")
            passed = e["review"]=="pass" and all(x=="pass" for x in out.values())
            action = "host_pass" if passed else "hold"
            reason = "host only; no board or commit authority" if passed else "preserve raw verdict"
        else:
            fields(e, "kind evidence")
            check(action=="wait", "no active worker")
            if kind in ("risk","scope","ambiguous"):
                action, reason = "owner_required", kind
            elif kind=="infra":
                action, reason = "hold", "environment failure"
            elif kind=="progress" and not used_retry:
                used_retry = True
                action, reason = "worker", "one retry with new observable evidence"
            elif kind in ("stalled","progress"):
                action = "hold" if used_plan else "planner"
                reason = "advice budget exhausted" if used_plan else "targeted decision only"
                used_plan = True
            else:
                raise ValueError("unknown event")
        check(e["evidence"] not in seen, "duplicate event evidence")
        seen.add(e["evidence"])
    key = hashlib.sha256(json.dumps(d, sort_keys=True, ensure_ascii=True).encode()).hexdigest()
    return dict(task=d["task"], action=action, reason=reason, decision_id=key,
                retries=int(used_retry), planner_requests=int(used_plan), snapshot=snapshot)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("state", help="JSON file or - for stdin")
    args = p.parse_args()
    try:
        data = sys.stdin.read() if args.state=="-" else Path(args.state).read_text(encoding="utf8")
        answer = route(json.loads(data, object_pairs_hook=unique))
        print(json.dumps(answer))
        sys.exit(2 if answer["action"] in ("owner_required","hold","investigate","specialist_required") else 0)
    except (OSError, ValueError, RecursionError) as exc:
        sys.exit("BLOCKED: "+str(exc))

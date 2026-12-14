"""Python 3.10+. No network, model calls or project mutations."""
import argparse, json, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def require(ok, message):
    if not ok:
        raise ValueError(message)


def labels(xs, field, empty=False):
    require(type(xs) is list and (empty or xs) and
            all(type(x) is str and x.strip() for x in xs) and
            len(set(xs)) == len(xs), f"invalid or duplicate {field}")


def validate(d):
    labels(d["acceptance"], "acceptance")
    for k in ("cap", "handoff", "expert_rate"):
        require(type(d[k]) is int and 1 <= d[k] <= 10000, k)
    require(type(d["atoms"]) is list and 1 <= len(d["atoms"]) <= 64, "1..64 atoms")
    seen, covered = set(), set()
    for a in d["atoms"]:
        i = a["id"]
        labels([i], "id")
        require(i not in seen, f"duplicate {i}")
        for k in ("deps", "checks", "choices", "modules", "cases", "unresolved"):
            labels(a[k], k, k in ("deps", "choices", "unresolved"))
        require(set(a["deps"]) <= seen, f"{i}: unknown or forward dependency")
        require(not a["unresolved"], f"{i}: needs Planner/Owner: {a['unresolved']}")
        require(type(a["risk"]) is int and 0 <= a["risk"] <= 3, f"{i}: risk")
        require(type(a["context"]) is int and 1 <= a["context"] <= 1000000, f"{i}: context")
        labels([a["action"]], "action")
        seen.add(i)
        covered.update(a["checks"])
    require(covered == set(d["acceptance"]), f"AC mismatch {covered ^ set(d['acceptance'])}")


def weight(a):
    return 3*len(a["choices"]) + len(a["cases"]) + (a["context"]+999)//1000


def score(xs):
    return sum(map(weight, xs)) + 2*(len({m for a in xs for m in a["modules"]})-1)


def partition(d):
    validate(d)
    atoms = d["atoms"]
    # best prefix by total proxy cost, then by number of handoffs.
    best = [(0, 0, [])]
    for end in range(1, len(atoms)+1):
        opts = []
        for start in range(end):
            xs = atoms[start:end]
            s = score(xs)
            low = s <= d["cap"] and max(a["risk"] for a in xs) <= 1
            cost = s*(1 if low else d["expert_rate"])
            prev, n, cards = best[start]
            card = dict(ids=[a["id"] for a in xs], score=s, low=low)
            opts.append((prev+cost+(d["handoff"] if n else 0), n+1, cards+[card]))
        best.append(min(opts, key=lambda x: x[:2]))
    return best[-1][0], best[-1][2]


def certificate(d, cards):
    # Only integer literals, booleans and fixed Lean syntax enter the generated file.
    atoms = d["atoms"]
    ids = {a["id"]: j for j, a in enumerate(atoms)}
    ac = {k: j for j, k in enumerate(d["acceptance"])}
    mod = {}
    lines = [(ROOT/"formal/Gate.lean").read_text(encoding="utf8"), "open Gate"]
    def refs(keys):
        return "[" + ",".join("atom"+str(ids[k]) for k in keys) + "]"
    for a in atoms:
        j = ids[a["id"]]
        fields = [j, [ids[k] for k in a["deps"]], [ac[k] for k in a["checks"]],
                  len(a["choices"]), [mod.setdefault(m, len(mod)) for m in a["modules"]],
                  len(a["cases"]), a["context"], a["risk"], len(a["unresolved"])]
        lines.append(f"def atom{j} : Atom := ⟨" + ", ".join(map(str, fields)) + "⟩")
    lines.append("def sourceAtoms : List Atom := "+refs(ids))
    entries = []
    for c in cards:
        items = refs(c["ids"])
        entries.append("⟨"+("true" if c["low"] else "false")+", "+items+"⟩")
        lines.append(f"example : score {items} = {int(c['score'])} := by decide")
    lines.append("def proposed : List Card := ["+", ".join(entries)+"]")
    lines.append(f"theorem checked : valid sourceAtoms {list(ac.values())} {d['cap']} proposed = true := by decide")
    return "\n".join(lines)+"\n"


def verify(d, cards):
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp)/"Check.lean"
        path.write_text(certificate(d, cards), encoding="utf8")
        subprocess.run(["lean", str(path)], check=True, timeout=90, stdout=sys.stderr)


def unique(pairs):
    require(len(dict(pairs)) == len(pairs), "duplicate JSON key")
    return dict(pairs)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=Path)
    parser.add_argument("--preview", action="store_true", help="unverified planning only")
    args = parser.parse_args()
    d = json.loads(args.input.read_text(encoding="utf8"), object_pairs_hook=unique)
    cost, cards = partition(d)
    if not args.preview:
        verify(d, cards)
    index = {a["id"]: a for a in d["atoms"]}
    for n, c in enumerate(cards, 1):
        c["order"] = n
        c["route"] = "worker" if c["low"] else "specialist"
        c["actions"] = [index[k]["action"] for k in c["ids"]]
        c["checks"] = sorted({x for k in c["ids"] for x in index[k]["checks"]})
    print(json.dumps(dict(status="preview" if args.preview else "lean_checked",
                          proxy_cost=cost, cards=cards), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, TypeError, KeyError, OSError, subprocess.SubprocessError) as exc:
        sys.exit(f"BLOCKED: {exc}")

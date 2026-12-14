#!/usr/bin/env python3
"""git merge driver for data/status.json (the live dashboard state every job writes), so a rebase in publish.sh
never stops on it. Registered by publish.sh, attached by .gitattributes:

  python3 tools/merge_status.py %O %A %B      # base, ours (written in place), theirs

agents: per agent the newest entry (by "t"); log: both sides' entries, newest first, at most MAX_LOG; other keys:
the side that changed it from the base (both changed → the side with the newer updated_at). Exit 1 = real conflict.
"""
import json
import sys

from status import MAX_LOG


def load(p):
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def merge(o, a, b):
    newer = a if a.get("updated_at", "") >= b.get("updated_at", "") else b
    out = {}
    for k in dict.fromkeys([*a, *b]):
        if k == "agents":
            ag = dict(a.get(k) or {})
            for i, e in (b.get(k) or {}).items():
                if i not in ag or e.get("t", "") > ag[i].get("t", ""):
                    ag[i] = e
            out[k] = ag
        elif k == "log":
            seen, log = set(), []
            for e in (a.get(k) or []) + (b.get(k) or []):
                key = json.dumps(e, sort_keys=True, ensure_ascii=False)
                if key not in seen:
                    seen.add(key)
                    log.append(e)
            log.sort(key=lambda e: e.get("t", ""), reverse=True)
            out[k] = log[:MAX_LOG]
        elif k == "updated_at":
            out[k] = max(a.get(k, ""), b.get(k, ""))
        elif k not in b or a.get(k) == b.get(k) or b.get(k) == o.get(k):
            out[k] = a[k] if k in a else b[k]
        elif k not in a or a.get(k) == o.get(k):
            out[k] = b[k]
        else:
            out[k] = newer.get(k, a.get(k))
    return out


if __name__ == "__main__":
    base, ours, theirs = sys.argv[1:4]
    try:
        o = load(base) if open(base, encoding="utf-8").read().strip() else {}
        res = merge(o, load(ours), load(theirs))
    except (ValueError, OSError) as e:
        print(f"merge_status: {e}", file=sys.stderr)
        sys.exit(1)
    with open(ours, "w", encoding="utf-8") as f:
        f.write(json.dumps(res, ensure_ascii=False, indent=2) + "\n")

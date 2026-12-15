import json
import unittest
from route import route, unique


def run(*events, policy="bounded"):
    rows = [dict(kind=e, evidence=str(i)) if isinstance(e,str) else e
            for i,e in enumerate(events)]
    return route(dict(task="usb", baseline="rev1", checks=["normal","recover"],
                      policy=policy, events=rows))


submit = dict(kind="submit", evidence="diff", snapshot="s1")
result = dict(kind="result", evidence="logs", snapshot="s1", review="pass",
              outcomes=dict(normal="pass", recover="pass"))


class Routing(unittest.TestCase):
    def test_first_pass(self):
        self.assertEqual(run()["action"], "worker")
        self.assertEqual(run("start")["action"], "wait")
        self.assertEqual(run("start",submit)["action"], "blind_review")
        r = run("start",submit,result)
        self.assertEqual((r["action"],r["planner_requests"]), ("host_pass",0))
        self.assertEqual(r, run("start",submit,result))

    def test_escalate(self):
        self.assertEqual(run("start","progress")["action"], "worker")
        self.assertEqual(run("start","progress","start","progress")["action"], "planner")
        prefix = ("start","stalled","advice","start")
        self.assertEqual(run(*prefix,"stalled")["action"], "hold")
        self.assertEqual(run(*prefix,submit,result)["planner_requests"],1)

    def test_boundaries(self):
        for policy in ("owner","unknown","specialist"):
            self.assertNotEqual(run(policy=policy)["action"], "worker")
            with self.assertRaises(ValueError):
                run("start",policy=policy)
        for k in ("scope","risk","ambiguous","infra"):
            self.assertIn(run("start",k)["action"],("hold","owner_required"))

    def test_fail_closed(self):
        for ev in [("start","start"), ("advice",), (submit,),
                   ("start",submit,dict(result,snapshot="s0")),
                   ("start",submit,dict(result,outcomes={"normal":"pass"})),
                   ("start",submit,result,"start"),
                   ("start",dict(kind="stalled",evidence="0"))]:
            with self.assertRaises(ValueError):
                run(*ev)
        for status in ("unknown","fail","conflict"):
            self.assertEqual(run("start",submit,dict(result,review=status))["action"],"hold")
            self.assertEqual(run("start",submit,dict(result,outcomes=dict(normal=status,recover="pass")))["action"],"hold")
        with self.assertRaises(ValueError):
            json.loads('{"policy":"owner","policy":"bounded"}',object_pairs_hook=unique)


if __name__ == "__main__":
    unittest.main()

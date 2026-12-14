import copy, itertools, json, subprocess, sys, unittest
import decompose as g

D = json.loads((g.ROOT/"examples/rtc.json").read_text(encoding="utf8"))


class Cases(unittest.TestCase):
    def test_optimum(self):
        for cap in (1, 5, 6, 8, 100):
            d = dict(D, cap=cap)
            cost, cards = g.partition(d)
            xs = d["atoms"]
            costs = []
            for cuts in itertools.product((0, 1), repeat=len(xs)-1):
                bounds = [0]+[i+1 for i,x in enumerate(cuts) if x]+[len(xs)]
                value = sum(cuts)*d["handoff"]
                for i,j in zip(bounds, bounds[1:]):
                    s = g.score(xs[i:j])
                    value += s*(d["expert_rate"] if s>cap or any(a["risk"]>1 for a in xs[i:j]) else 1)
                costs.append(value)
            self.assertEqual(cost, min(costs))
            self.assertEqual([k for c in cards for k in c["ids"]], [a["id"] for a in xs])
            self.assertFalse(next(c for c in cards if "isolate" in c["ids"])["low"])

    def test_bad_inputs(self):
        for key, value in [("deps", ["replay"]), ("risk", -1), ("context", True),
                           ("checks", ["fake"]), ("unresolved", ["产品行为未知"]),
                           ("id", "replay"), ("modules", [])]:
            d = copy.deepcopy(D)
            d["atoms"][0][key] = value
            with self.subTest(key=key), self.assertRaises(ValueError):
                g.partition(d)
        with self.assertRaises(ValueError):
            g.partition(dict(D, acceptance=D["acceptance"]+["AC3"]))

    def test_encoding(self):
        d = copy.deepcopy(D)
        d["atoms"][3]["id"] = "unsafe\n#eval 1"
        self.assertNotIn("#eval", g.certificate(d, g.partition(d)[1]))

    @unittest.skipUnless("--lean" in sys.argv, "use --lean for kernel tests")
    def test_kernel(self):
        cards = g.partition(D)[1]
        g.verify(D, cards)
        for bad in (cards[:-1], cards+cards, cards[::-1],
                    [dict(c,low=True) for c in cards],
                    [dict(c,score=0) for c in cards]):
            with self.assertRaises(subprocess.CalledProcessError):
                g.verify(D, bad)
        for d in (dict(D, cap=1), dict(D, acceptance=D["acceptance"]+["AC3"])):
            with self.assertRaises(subprocess.CalledProcessError):
                g.verify(d, cards)


if __name__ == "__main__":
    unittest.main(argv=[sys.argv[0]])

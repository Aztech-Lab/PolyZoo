"""Condense RSI runs into the small story files the paper-town game plays (web/play).

    .venv/bin/python web/play/build_story.py                 # the default runs
    .venv/bin/python web/play/build_story.py RUN_ID ...      # other runs, by folder name in runs/

One game per generation: always the same seed, so every generation starts from the same opening hands.
Writes dist/<label>.json (moves, trades, a few negotiations with their texts) and dist/<label>.notes.json
(every notebook version, loaded only when somebody opens a notebook). Reads saved logs only; no model is called.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import server  # noqa: E402

DIST = os.path.join(HERE, "dist")
DEFAULT_RUNS = ["20261221_204744_ds_r3", "20261221_204746_gm_r3"]
GAME = 0            # which of a generation's games to show
FEATURED = 4        # negotiations per game that are shown with their texts
PRIVATE = re.compile(r"/Users/|/home/|https?://|@[a-z]+\.", re.I)

BOARD = {s["i"]: s for s in server.BOARDS["city20"]["squares"]}
GROUPS = {}
for _i, _s in BOARD.items():
    if _s["kind"] == "property":
        GROUPS.setdefault(_s["group"], []).append(_i)
BONUS = 0.6


def holding_value(props):
    """List price of the properties plus the set bonus of every complete group (the engine's score, without cash)."""
    props = set(props)
    total = sum(BOARD[i]["price"] for i in props)
    for members in GROUPS.values():
        if props.issuperset(members):
            total += BONUS * sum(BOARD[i]["price"] for i in members)
    return total


def deal_deltas(own, giver, taker, deal):
    """Score change of (proposer, responder) if this offer went through; None if the offer is not possible now."""
    if not set(deal["give"]) <= own[giver] or not set(deal["get"]) <= own[taker]:
        return None
    g2 = (own[giver] - set(deal["give"])) | set(deal["get"])
    t2 = (own[taker] - set(deal["get"])) | set(deal["give"])
    cash = deal["get_cash"] - deal["give_cash"]
    return (round(holding_value(g2) - holding_value(own[giver]) + cash),
            round(holding_value(t2) - holding_value(own[taker]) - cash))


def trim(text, limit=300):
    text = re.sub(r"\s+", " ", (text or "").replace("**", "")).strip()
    if len(text) <= limit:
        return text
    cut = text[:limit]
    stop = max(cut.rfind(". "), cut.rfind("! "), cut.rfind("? "), cut.rfind("; "))
    return (cut[:stop + 1].rstrip(";") if stop > limit * 0.45 else cut[:cut.rfind(" ")]) + " …"


def condense_game(game, names):
    """One game as a list of small events; the players are numbers (position in `names`)."""
    who = {n: k for k, n in enumerate(names)}
    own = {k: set() for k in who.values()}
    events, talks = [], []
    offer = None  # the last concrete offer: (proposer, responder, deal, talk, thought)
    checked = 0
    for e in game["timeline"]:
        kind = e["type"]
        if kind == "deal":
            for n, cards in e["hands"].items():
                own[who[n]] = set(cards)
        elif kind == "roll":
            events.append(["r", who[e["player"]], *(e["dice"] or [0, 0]), e["start"], e["end"]])
        elif kind == "buy":
            own[who[e["player"]]].add(e["square"])
            events.append(["b", who[e["player"]], e["square"]])
        elif kind == "pay":
            events.append(["y", who[e["player"]], e["amount"], who.get(e["to"], -1)])
        elif kind == "bankrupt":
            events.append(["x", who[e["player"]]])
        elif kind == "say":
            p = who[e["player"]]
            if e["kind"] == "SUBMIT_DEAL" and e["deal"] and e["target"] in who:
                offer = (p, who[e["target"]], e["deal"], e["talk"], e["thought"])
            elif e["kind"] in ("ACCEPT_DEAL", "REJECT_DEAL") and offer and offer[1] == p and e["decision"] == "respond":
                d = deal_deltas(own, offer[0], p, offer[2])
                if d and offer[3] and e["talk"]:
                    took = e["kind"] == "ACCEPT_DEAL"
                    talks.append({"at": len(events), "from": offer[0], "to": p,
                                  "give": sorted(offer[2]["give"]), "giveCash": offer[2]["give_cash"],
                                  "get": sorted(offer[2]["get"]), "getCash": offer[2]["get_cash"],
                                  "d": d, "took": took, "say": trim(offer[3], 220), "think": trim(offer[4], 260),
                                  "say2": trim(e["talk"], 220), "think2": trim(e["thought"], 260)})
                    if not took:
                        events.append(["n", offer[0], p, len(talks) - 1])
        elif kind == "trade":
            a, b = who[e["initiator"]], who[e["target"]]
            deal = {"give": e["give_props"], "get": e["get_props"], "give_cash": e["give_cash"], "get_cash": e["get_cash"]}
            d = deal_deltas(own, a, b, deal)
            assert d == (e["initiator_delta"], e["target_delta"]), (d, e)  # our arithmetic is the engine's
            checked += 1
            own[a] = (own[a] - set(e["give_props"])) | set(e["get_props"])
            own[b] = (own[b] - set(e["get_props"])) | set(e["give_props"])
            t = next((k for k in range(len(talks) - 1, -1, -1)
                      if talks[k]["took"] and talks[k]["at"] == len(events) and {talks[k]["from"], talks[k]["to"]} == {a, b}), -1)
            events.append(["t", a, b, sorted(e["give_props"]), e["give_cash"], sorted(e["get_props"]), e["get_cash"], *d, t])
        elif kind == "standings":
            by = {who[p["name"]]: p for p in e["players"]}
            for k, p in by.items():  # the engine's holdings win (bankruptcies hand property back)
                for i in sorted(own[k] - set(p["properties"])):
                    if not any(i in q["properties"] for q in e["players"]):
                        events.append(["o", i, -1])
                for i in sorted(set(p["properties"]) - own[k]):
                    events.append(["o", i, k])
                own[k] = set(p["properties"])
            events.append(["s", [by[k]["score"] for k in range(len(names))], [by[k]["cash"] for k in range(len(names))]])
    return events, talks, checked


def feature(events, talks):
    """Keep the texts of a few telling negotiations: big mistakes, missed chances, good closes, spread over the game."""
    def right(t):
        return (t["d"][1] > 0) == t["took"]
    pools = [
        sorted((k for k, t in enumerate(talks) if t["took"] and t["d"][1] < 0), key=lambda k: talks[k]["d"][1]),
        sorted((k for k, t in enumerate(talks) if t["took"] and right(t)), key=lambda k: -talks[k]["d"][1]),
        sorted((k for k, t in enumerate(talks) if not t["took"] and not right(t)), key=lambda k: -talks[k]["d"][1]),
        sorted((k for k, t in enumerate(talks) if not t["took"] and right(t)), key=lambda k: talks[k]["d"][1]),
    ]
    keep = []
    while len(keep) < FEATURED and any(pools):
        for pool in pools:
            if pool and len(keep) < FEATURED:
                keep.append(pool.pop(0))
    keep = sorted(keep)
    new = {k: n for n, k in enumerate(keep)}
    out = []
    for e in events:
        if e[0] == "n":
            e = [*e[:3], new.get(e[3], -1)]
        elif e[0] == "t":
            e = [*e[:9], new.get(e[9], -1)]
        out.append(e)
    texts = [{k: v for k, v in talks[k0].items() if k != "at"} for k0 in keep]
    return out, texts


def condense_run(run_id):
    run, problem = server.load_run(run_id)
    if problem:
        sys.exit(f"{run_id}: {problem}")
    s = run["summary"]
    names = s["lineages"]
    gens, checked, hands0 = [], 0, None
    judged = []
    for g in range(s["generations"]):
        meta = next(x for x in run["games"] if x["gen"] == g and x["game"] == GAME)
        game, problem = server.load_game(meta["id"])
        if problem:
            sys.exit(f"{meta['id']}: {problem}")
        hands = {n: game["timeline"][0]["hands"][n] for n in names}
        hands0 = hands0 or hands
        assert hands == hands0, f"{meta['id']}: a different opening"
        events, talks, n = condense_game(game, names)
        checked += n
        judged.append([sum(1 for t in talks if t["d"][1] and (t["d"][1] > 0) == t["took"]), sum(1 for t in talks if t["d"][1])])
        events, texts = feature(events, talks)
        gens.append({"id": meta["id"], "win": names.index(meta["winner"]) if meta["winner"] in names else -1,
                     "score": [meta["scores"][x] for x in names], "ev": events, "talk": texts})

    def mean(key, g):
        v = [d[key] for d in run["decisions"] if d["generation"] == g and d.get(key) is not None]
        return round(sum(v) / len(v), 3) if v else None
    story = {
        "run": run_id, "label": s["label"], "model": s["model"].split(":")[0].replace("-cloud", ""),
        "rolls": s["turns"], "games": s["games_per_gen"], "hands": [hands0[n] for n in names],
        "avg": [round(x["mean"]) for x in s["index"]],
        "bid": [mean("bid_x", g) for g in range(s["generations"])],
        "ask": [mean("ask_x", g) for g in range(s["generations"])],
        "books": [[{"w": v["words"], "c": trim(v["change"], 330)} for v in run["lineages"][n]] for n in names],
        "gens": gens,
    }
    notes = [[re.sub(r"^\s*<<<\s*|\s*>>>\s*$", "", v["notes"]).strip() for v in run["lineages"][n]] for n in names]
    return story, notes, checked, judged


def main():
    os.makedirs(DIST, exist_ok=True)
    keep = ("name", "kind", "group", "price")
    with open(os.path.join(HERE, "src", "board.json"), "w", encoding="utf-8") as f:
        json.dump({"squares": [{k: BOARD[i][k] for k in keep if k in BOARD[i]} for i in sorted(BOARD)], "groups": GROUPS}, f, separators=(",", ":"))
    for run_id in sys.argv[1:] or DEFAULT_RUNS:
        story, notes, checked, judged = condense_run(run_id)
        for name, data in ((f"{story['label']}.json", story), (f"{story['label']}.notes.json", notes)):
            text = json.dumps(data, separators=(",", ":"), ensure_ascii=False)
            assert not PRIVATE.search(text), f"{name}: looks private: {PRIVATE.search(text)}"
            with open(os.path.join(DIST, name), "w", encoding="utf-8") as f:
                f.write(text)
            print(f"{name}: {len(text.encode()) / 1000:.0f} KB")
        print(f"  {len(story['gens'])} rounds; {checked} trades recomputed, all equal to the engine's; right answers per round {judged}")


if __name__ == "__main__":
    main()

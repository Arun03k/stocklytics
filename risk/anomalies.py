"""Score recent completed sessions against an earlier, disjoint training window."""
from functools import lru_cache

import numpy as np
from sklearn.ensemble import IsolationForest

WINDOW = 20
MIN_SESSIONS = 140
THRESHOLD = 0.97


@lru_cache(maxsize=128)
def detect(dates, closes, volumes):
    if len(dates) != len(closes) or len(volumes) != len(closes):
        raise ValueError("Mismatched series")
    if any(a >= b for a, b in zip(dates, dates[1:])):
        raise ValueError("Dates must be chronological")
    if len(dates) < MIN_SESSIONS:
        return {"available": len(dates), "required": MIN_SESSIONS}

    changes = np.diff(np.log(closes))
    volume = np.asarray(volumes, dtype=float)
    rows = []
    ratios = []
    for i in range(WINDOW, len(dates)):
        past = volume[i - WINDOW:i]
        known = past[past > 0]
        ratio = None
        if volume[i] > 0 and len(known) >= 15:
            ratio = float(volume[i] / np.median(known))
        ratios.append(ratio)
        rows.append([changes[i - 1], np.log(ratio) if ratio else 0.0])

    train, recent = np.split(np.array(rows), [-WINDOW])
    # Price-only scoring avoids treating absent volume as normal trading.
    use_volume = all(r is not None for r in ratios[-WINDOW:]) and sum(
        r is not None for r in ratios[:-WINDOW]
    ) >= 0.9 * len(train)
    if use_volume:
        train = train[[r is not None for r in ratios[:-WINDOW]]]
    else:
        train, recent = train[:, :1], recent[:, :1]
    forest = IsolationForest(n_estimators=128, random_state=42).fit(train)
    scores = -forest.score_samples(train)
    cutoff = np.quantile(scores, THRESHOLD)
    sessions = []
    for offset, score in enumerate(-forest.score_samples(recent)):
        i = offset - WINDOW
        ratio = ratios[i]
        sessions.append({
            "date": dates[i],
            "change": round(100 * (closes[i] / closes[i - 1] - 1), 2),
            "volumeRatio": round(ratio, 2) if ratio is not None else None,
            "percentile": round(100 * float(np.mean(scores < score)), 1),
            "flagged": bool(score > cutoff),
        })
    return {
        "sessions": sessions[::-1], "usesVolume": use_volume,
        "trainingSessions": len(train), "threshold": THRESHOLD * 100,
    }

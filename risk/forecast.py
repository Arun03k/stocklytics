"""Per-listing volatility estimates in annualized percentage points."""
import numpy as np
from sklearn.ensemble import ExtraTreesRegressor, HistGradientBoostingRegressor
from sklearn.linear_model import Ridge
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

HORIZON = 5
LOOKBACK = 60
MIN_CLOSES = 240
BASELINE = "20-session average"
MODELS = {
    "Log ridge": lambda: make_pipeline(StandardScaler(), Ridge(alpha=25)),
    "Extra Trees": lambda: ExtraTreesRegressor(
        n_estimators=48, min_samples_leaf=15, max_features=0.7, random_state=42
    ),
    "Gradient boosting": lambda: HistGradientBoostingRegressor(
        loss="absolute_error", max_iter=45, max_leaf_nodes=6, learning_rate=0.06,
        l2_regularization=1, early_stopping=False, random_state=42
    ),
}


def features(closes):
    # Row i ends at close i + LOOKBACK. No future observations in the inputs.
    returns = np.diff(np.log(closes)) * 100
    windows = np.lib.stride_tricks.sliding_window_view(returns, LOOKBACK)
    volatility = [
        np.sqrt(252 * np.mean(windows[:, -days:] ** 2, axis=1))
        for days in (5, 20, 60, 10)
    ]
    inputs = np.column_stack([
        *volatility, windows[:, -1], windows[:, -5:].sum(axis=1),
        windows[:, -20:].sum(axis=1), np.abs(windows[:, -20:]).max(axis=1),
    ])
    # The trailing five returns five rows ahead are the forward target.
    return inputs, volatility[0][HORIZON:]


def predict(name, inputs, targets, origins):
    if name == BASELINE:
        return inputs[origins, 1]
    # At the first origin's close the last known target ends on that date.
    stop = origins[0] - HORIZON + 1
    model = MODELS[name]()
    model.fit(inputs[:stop], np.log1p(targets[:stop]))
    return np.maximum(0, np.expm1(model.predict(inputs[origins])))


def evaluate(name, inputs, targets, origins):
    estimates = np.concatenate([
        predict(name, inputs, targets, block) for block in np.array_split(origins, 4)
    ])
    return float(np.mean(np.abs(estimates - targets[origins]))), estimates


def forecast(dates, closes):
    if len(closes) < MIN_CLOSES:
        return {"required": MIN_CLOSES, "available": len(closes)}
    if len(dates) != len(closes) or any(a >= b for a, b in zip(dates, dates[1:])):
        raise ValueError("Expected distinct chronological session dates")
    if min(closes) <= 0 or not np.isfinite(closes).all():
        raise ValueError("Expected positive finite closes")

    inputs, targets = features(closes)
    # Disjoint five-session outcomes. Reserve up to one year for each phase.
    count = min(50, len(targets) // (3 * HORIZON))
    latest = len(inputs) - 1
    test = np.arange(latest - count * HORIZON, latest, HORIZON)
    validation = test - count * HORIZON
    scores = {
        name: evaluate(name, inputs, targets, validation)[0]
        for name in (BASELINE, *MODELS)
    }
    winner = min(scores, key=scores.get)
    error, estimates = evaluate(winner, inputs, targets, test)
    baseline_error, _ = evaluate(BASELINE, inputs, targets, test)
    estimate = predict(winner, inputs, targets, [latest])[0]
    return {
        "asOf": dates[-1], "model": winner, "forecast": round(float(estimate), 3),
        "recent": round(float(inputs[-1, 1]), 3),
        "validation": {name: round(score, 3) for name, score in scores.items()},
        "mae": round(error, 3), "baselineMae": round(baseline_error, 3),
        "backtest": [
            {"end": dates[i + LOOKBACK + HORIZON], "prediction": round(float(value), 2),
             "actual": round(float(targets[i]), 2)}
            for i, value in zip(test, estimates)
        ],
    }

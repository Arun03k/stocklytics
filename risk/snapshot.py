"""Build the demo JSON from Yahoo daily chart responses named SYMBOL.json."""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from forecast import forecast

symbols = """
AAPL MSFT NVDA AMZN GOOGL META TSLA JPM
SAP.DE SIE.DE ALV.DE BMW.DE DTE.DE ADS.DE BAS.DE MBG.DE
RELIANCE.NS TCS.BO INFY.NS HDFCBANK.NS ICICIBANK.NS SBIN.NS ITC.NS BHARTIARTL.BO
""".split()


def snapshot(folder, cutoff):
    results = {}
    for symbol in symbols:
        raw = json.loads((folder / f"{symbol}.json").read_text())["chart"]["result"][0]
        if raw["meta"]["symbol"] != symbol:
            raise ValueError(symbol)
        # Regular sessions in the featured venues open on the same UTC date.
        prices = {}
        for stamp, close in zip(raw["timestamp"], raw["indicators"]["quote"][0]["close"], strict=True):
            session = datetime.fromtimestamp(stamp, timezone.utc).date().isoformat()
            if close is not None and session <= cutoff:
                prices[session] = close
        result = forecast(list(prices), list(prices.values()))
        if "model" not in result:
            raise ValueError(f"{symbol} has only {len(prices)} closes")
        print(symbol, result["asOf"], result["model"], result["mae"], result["baselineMae"])
        results[symbol] = result
    return results


if __name__ == "__main__":
    data = snapshot(Path(sys.argv[1]), sys.argv[2])
    output = Path(__file__).resolve().parents[1] / "frontend/src/lib/risk-snapshots.json"
    output.write_text(json.dumps(data, indent=2) + "\n")

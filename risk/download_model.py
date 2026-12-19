"""Install the pinned ONNX export of ProsusAI FinBERT during image build."""
from pathlib import Path
from shutil import copyfileobj
from urllib.request import urlopen

REVISION = "8f269abebfdd9009d7d9b5e96af7e5c6bfe50b20"


if __name__ == "__main__":
    folder = Path("finbert")
    folder.mkdir(exist_ok=True)
    for name in ("config.json", "tokenizer.json", "onnx/model_quantized.onnx"):
        url = f"https://huggingface.co/Xenova/finbert/resolve/{REVISION}/{name}"
        target = folder / Path(name).name
        with urlopen(url, timeout=90) as response, target.open("wb") as file:
            copyfileobj(response, file)

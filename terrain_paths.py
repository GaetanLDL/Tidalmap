"""Shared location for the separate Tidalmap-data checkout."""
import os
from pathlib import Path

terrain = Path(os.environ.get("TIDALMAP_TILES", Path(__file__).resolve().parent.parent / "Tidalmap-data" / "tiles"))

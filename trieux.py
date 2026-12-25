"""Exclude fictitious elevations from the viewer without changing connectivity."""
from pathlib import Path
import numpy as np
from PIL import Image

MASKS = Path(__file__).resolve().parent/'masks'/'trieux'

def mask_trieux(data, west, north):
    key = f'{west//1000:04d}_{north//1000}'
    path = MASKS/f'{key}.png'
    if not path.exists():
        return
    with Image.open(path) as image:
        fictitious = np.asarray(image, dtype=bool)
    # Code 69 in the 2023 Litto3D source mask. Preserve real points at -4.50 m.
    code = data[:1000,:,0].astype(np.uint16)*256 + data[:1000,:,1]
    missing = fictitious & (code == 32768-450)
    data[:1000][missing] = [255, 255, 128]
    data[1000:][missing] = [0, 4, 178]

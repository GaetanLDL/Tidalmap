"""Regression check for the tidal crossing at Pont Canada after build.py."""
from PIL import Image
import numpy as np
from terrain_paths import terrain

block = terrain/'0250_6880'/'-2,1'
for name, step, left, top in [('33.png', 1, 0, 0), ('overview.png', 4, 3000, 3000), ('mobile.png', 8, 3000, 3000)]:
    cells = np.asarray(Image.open(block/name)).astype(int)
    heights, thresholds = np.split(cells, 2)
    height = heights[:,:,0]*256 + heights[:,:,1] - 32768
    spill = thresholds[:,:,1]*256 + thresholds[:,:,2] - 600
    # Compare surveyed channel margins above and below the bridge.
    for y in (165, 260):
        for x in (354, 444):
            row, col = (top+y)//step, (left+x)//step
            assert height[row,col] < -304, (name, x, y, height[row,col])
            assert spill[row,col] == -304, (name, x, y, spill[row,col])
    assert height[(top+211)//step,(left+390)//step] == 32767, name
    print(name, 'Jaudy channel connected, unsurveyed centre preserved')

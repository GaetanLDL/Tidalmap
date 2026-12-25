"""Regression check for the tidal crossing at Pont Canada after build.py."""
from terrain_codec import decode
from terrain_paths import terrain

block = terrain/'0250_6880'/'-2,1'
for name, step, left, top in [('33.zst', 1, 0, 0), ('overview.zst', 4, 3000, 3000), ('mobile.zst', 8, 3000, 3000)]:
    z, s = decode((block/name).read_bytes(), 1000 if step == 1 else 5000//step)
    height = z.astype(int) - 32768
    spill = s.astype(int) - 600
    # Compare surveyed channel margins above and below the bridge.
    for y in (165, 260):
        for x in (354, 444):
            row, col = (top+y)//step, (left+x)//step
            assert height[row,col] < -304, (name, x, y, height[row,col])
            assert spill[row,col] == -304, (name, x, y, spill[row,col])
    assert height[(top+211)//step,(left+390)//step] == 32767, name
    print(name, 'Jaudy channel connected, unsurveyed centre preserved')

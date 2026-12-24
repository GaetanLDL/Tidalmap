"""Build the portable viewer, including any adjacent 5 km blocks."""
import json,base64
from pathlib import Path
root=Path(__file__).parent
def images(folder):
    files=sorted(folder.glob('[0-4][0-4].png'))
    assert len(files)==25, folder
    files.append(folder/'spill.png')
    return ['data:image/png;base64,'+base64.b64encode(f.read_bytes()).decode() for f in files]
blocks={'0,0':images(root/'tiles')}
for path in sorted((root/'tiles').glob('*,*')):
    blocks[path.name]=images(path)
html=(root/'page.html').read_text().replace('/*NAV*/',(root/'navigation.js').read_text()).replace('/*POOLS*/',(root/'retention.js').read_text())
html=html.replace('/*TERRAIN*/',(root/'terrain.js').read_text())
html=html.replace('/*TIDES*/',(root/'tides.js').read_text()).replace('/*HARMONICS*/',(root/'harmonics.json').read_text())
(root/'index.html').write_text(html.replace('TILES',json.dumps(blocks)))

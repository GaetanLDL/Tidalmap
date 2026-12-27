import base64
from pathlib import Path
p=Path('interpolation.html')
p.write_text(Path('view').read_text().replace('/*DATA*/',Path('data').read_text()).replace('/*GZIP*/',base64.b64encode(Path('weights8.gz').read_bytes()).decode()))

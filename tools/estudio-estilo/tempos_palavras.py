# Tempo de início de cada palavra a partir da legenda queimada do Clyps (/source): a palavra destacada em amarelo
# muda quando é dita. Uso: ffmpeg -i clipe.mp4 -vf "fps=30,crop=432:170:0:520" cap/c_%05d.png && python3 tempos_palavras.py
# Saída: words_t.txt (uma linha por palavra, na ordem da transcrição). Ajuste o crop à altura da legenda do clipe.
import glob, numpy as np
from PIL import Image
prev=None; ev=[]
for i,f in enumerate(sorted(glob.glob('cap/c_*.png'))):
    a=np.asarray(Image.open(f).convert('RGB')).astype(int)
    m=(a[:,:,0]>190)&(a[:,:,1]>160)&(a[:,:,2]<110)
    box=None
    if m.sum()>=40:
        ys,xs=np.nonzero(m); box=(xs.min(),xs.max(),int(np.median(ys)))
    if box is not None and (prev is None or abs(box[0]-prev[0])>6 or abs(box[1]-prev[1])>6 or abs(box[2]-prev[2])>10):
        ev.append(i/30.0)
    if box is not None: prev=box
open('words_t.txt','w').write('\n'.join(f"{t:.3f}" for t in ev))
print(len(ev), 'palavras')

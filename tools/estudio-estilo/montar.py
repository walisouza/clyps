# Corte no estilo de referência: gancho em cartão, pausas encurtadas, 1.1x, legenda palavra por palavra.
import subprocess, json, re, sys
from PIL import ImageFont
S=1.10            # velocidade
OFF=3.0           # versão limpa = legenda + 3 s
PAUSE_KEEP=0.10   # quanto sobra de cada pausa
W=open('transcript.txt').read().split()
T=[float(l.split()[0])+OFF for l in open('words_t.txt')]   # início de cada palavra na versão limpa
assert len(W)==len(T)==138
SIL=[(2.7611,3.52833),(6.34879,6.86333),(12.0425,12.685),(15.9947,16.2509),(19.1416,19.8246),(24.1023,24.8999),(26.2731,26.7888),(30.8316,31.4682),(33.3526,33.6127),(36.8284,37.482),(38.8913,39.1604),(40.55,40.9062),(43.4824,43.8072),(45.7704,46.1013),(47.7799,48.2533),(49.7721,50.1711),(52.0061,52.2435)]
# --- segmentos de origem
hook=(T[15]-0.12, T[25]-0.04)
endA=T[133]-0.10; endB=min(T[137]+0.95, 57.0)
mainA, mainB = T[0]-0.08, endA
main=[]; a=mainA
for s,e in SIL:
    if s<=mainA or e>=mainB: continue
    main.append((a, s+PAUSE_KEEP/2)); a=e-PAUSE_KEEP/2
main.append((a,mainB))
segs=[('hook',)+hook]+[('main%d'%i,)+m for i,m in enumerate(main)]+[('end',endA,endB)]
pos=[];acc=0
for k,a,b in segs: pos.append((k,a,b,acc)); acc+=b-a
TOTAL=acc/S
def out(src, kind='main'):
    cand=[p for p in pos if (p[0]==kind if kind!='main' else p[0].startswith('main'))]
    for k,a,b,o in cand:
        if a-0.3<=src<=b+0.001: return (o+max(0,src-a))/S
    # entre segmentos: próximo início
    for k,a,b,o in cand:
        if src<a: return o/S
    k,a,b,o=cand[-1]; return (o+b-a)/S
# --- legendas
DISP={11:'Senhor,',19:'desistindo,',21:'diabo,',24:'desiste.',35:'Deus.',44:'pessoa,',52:'desanimada,',58:'Deus.',62:'pode.',72:'nós,',77:'pessoa.',83:'têm',84:'alguém,',87:'família,',89:'próximo,',95:'Deus.',99:'caída,',103:'fraca.',104:'"ah,',112:'Deus"',113:'sim,',119:'mais,',123:'mais.',127:'alguém.',137:'Deus.'}
def w(i): return DISP.get(i,W[i])
P=[((0,5),(6,6),0),((7,11),(12,13),0),((14,18),(19,19),0),((20,22),(23,24),1),((25,29),(30,31),0),((32,32),(33,35),0),
   ((36,41),(42,42),1),((43,46),(47,47),0),((48,51),(52,52),0),((55,55),(56,58),0),((59,60),(61,62),0),((63,68),(69,70),0),
   ((71,75),(76,77),0),((78,83),(84,84),1),((85,87),(88,89),0),((90,92),(93,95),0),((96,98),(99,99),0),((100,102),(103,103),0),
   ((104,110),(111,112),0),((113,116),(117,117),1),((118,121),(122,123),0),((124,126),(127,127),1),((128,131),(132,132),1)]
FD={'Small':('fontsdir/ArchivoBold.ttf',92),'Big':('fontsdir/ArchivoXBold.ttf',172),'Accent':('fontsdir/PlayfairAccent.ttf',158),'Lite':('fontsdir/ArchivoBold.ttf',84)}
def fs_for(st,text,maxw=1000,minfs=110):
    p,fs=FD[st]; wd=ImageFont.truetype(p,fs).getlength(text)
    return fs if wd<=maxw else max(minfs,int(fs*maxw/wd))
def ts(t):
    t=max(0,t); return f"{int(t//3600)}:{int(t%3600//60):02d}:{t%60:05.2f}"
ev=[]
POP=r"\fscx90\fscy90\t(0,120,\fscx100\fscy100)"
def reveal(st,idx,t_end,x,y,an,kind='main',pop=False):
    """Uma linha que mostra cada palavra no instante em que é dita (as próximas ficam invisíveis)."""
    text=' '.join(w(i) for i in idx); fs=fs_for(st,text) if st!='Small' and st!='Lite' else FD[st][1]
    for n,i in enumerate(idx):
        a=out(T[i]-0.03,kind); b=out(T[idx[n+1]]-0.03,kind) if n+1<len(idx) else t_end
        if b<=a: continue
        parts=[(w(j) if m<=n else r'{\alpha&HFF&}'+w(j)+r'{\alpha&H00&}') for m,j in enumerate(idx)]
        anim=(POP if pop else '')+(r'\fad(60,0)' if n==0 else '')
        ev.append(f"Dialogue: 0,{ts(a)},{ts(b)},{st},,0,0,0,,{{\\an{an}\\pos({x},{y})\\fs{fs}{anim}}}"+' '.join(parts))
YS,YB=1050,1070
for n,(sm,kw,acc) in enumerate(P):
    nxt=P[n+1][0][0] if n+1<len(P) else 133
    t_end=out(T[nxt]-0.06)
    reveal('Small',list(range(sm[0],sm[1]+1)),t_end,540,YS,2)
    reveal('Accent' if acc else 'Big',list(range(kw[0],kw[1]+1)),t_end,540,YB,8,pop=True)
# gancho (cartão)
HE=out(hook[1],'hook')
reveal('Lite',list(range(15,20)),HE,540,400,2,'hook')
reveal('Lite',[20,21,22],HE,540,480,5,'hook')
reveal('Accent',[23,24],HE,540,630,5,'hook',pop=True)
# final (cartão)
reveal('Lite',[133,134,135],TOTAL,540,380,5,'end')
reveal('Big',[136,137],TOTAL,540,520,5,'end',pop=True)
head='[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\nWrapStyle: 0\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Small,Archivo Bold Z,92,&H00FFFFFF,&H00FFFFFF,&H00000000,&H96000000,0,0,0,0,100,100,0,0,1,0,4,5,60,60,0,1\nStyle: Big,Archivo XBold Z,172,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,0,0,0,0,100,100,-3,0,1,0,4,5,40,40,0,1\nStyle: Accent,Playfair Accent,158,&H003B41E5,&H003B41E5,&H00000000,&H64000000,0,1,0,0,100,100,0,0,1,0,4,5,40,40,0,1\nStyle: Lite,Archivo Bold Z,84,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,0,0,0,0,100,100,0,0,1,0,2,5,60,60,0,1\n\n'
open('legendas2.ass','w').write(head+"[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"+"\n".join(ev)+"\n")
# --- trilha
subprocess.run(['python3','pad.py',f'{TOTAL:.3f}',f'{(hook[1]-hook[0])/S:.3f}','trilha2.wav'],check=True)
# --- vídeo
GRADE="eq=contrast=1.12:brightness=-0.035:saturation=0.86:gamma=0.96,curves=master='0/0 0.12/0.05 0.5/0.44 0.85/0.76 1/0.86',colorbalance=rs=-0.03:gs=-0.005:bs=0.05:rh=0.03:bh=-0.025"
N=len(segs); fc=[f"[0:v]fps=30,split={N}"+''.join(f"[s{i}]" for i in range(N))+";", f"[0:a]asplit={N}"+''.join(f"[t{i}]" for i in range(N))+";"]
vl=[];al=[]
for i,(k,a,b,o) in enumerate(pos):
    base=f"[s{i}]trim={a:.3f}:{b:.3f},setpts=PTS-STARTPTS,{GRADE}"
    if k in('hook','end'):
        d=b-a; mi=1 if k=='hook' else 3
        fc.append(f"{base},scale=600:1066:flags=lanczos,unsharp=5:5:0.6[c{i}];[{mi}:v]fps=30,trim=0:{d:.3f},setpts=PTS-STARTPTS,format=gray[m{i}];[c{i}][m{i}]alphamerge[r{i}];color=c=0x0a0c11:s=1080x1920:r=30:d={d:.3f}[b{i}];[b{i}][r{i}]overlay=240:720:format=auto[v{i}];")
    else:
        j=int(k[4:])
        crop="crop=288:512:36:100," if j%2==1 else ""
        fc.append(f"{base},{crop}scale=1080:1920:flags=lanczos,unsharp=5:5:0.75,vignette=PI/3.6,setsar=1[v{i}];")
    fc.append(f"[t{i}]atrim={a:.3f}:{b:.3f},asetpts=PTS-STARTPTS,afade=t=in:d=0.015,afade=t=out:st={max(0,b-a-0.02):.3f}:d=0.02[u{i}];")
    vl.append(f"[v{i}]"); al.append(f"[u{i}]")
fc.append(''.join(vl)+f"concat=n={N}:v=1:a=0,setpts=PTS/{S},fps=30,format=yuv420p,noise=alls=3:allf=t,ass=legendas2.ass:fontsdir=fontsdir[vout];")
fc.append(''.join(al)+f"concat=n={N}:v=0:a=1,atempo={S},highpass=f=80,afftdn=nf=-28,acompressor=threshold=-20dB:ratio=3:attack=5:release=120:makeup=2,aresample=44100,aformat=channel_layouts=stereo,asplit[voz][sc];")
fc.append("[2:a]volume=-15dB[mus];[mus][sc]sidechaincompress=threshold=0.03:ratio=5:attack=20:release=400[musd];[voz][musd]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=9[aout]")
open('fc.txt','w').write('\n'.join(fc))
cmd=['ffmpeg','-y','-v','error','-i','src/clean.mp4','-loop','1','-t','5','-i','mask.png','-i','trilha2.wav','-loop','1','-t','5','-i','mask.png','-filter_complex_script','fc.txt','-map','[vout]','-map','[aout]','-c:v','libx264','-preset','medium','-crf','20','-profile:v','high','-c:a','aac','-b:a','192k','-movflags','+faststart','-t',f'{TOTAL:.3f}','zion-estilo-v2.mp4']
subprocess.run(cmd,check=True)
print('segmentos',N,'duração',round(TOTAL,2),'gancho',round((hook[1]-hook[0])/S,2))

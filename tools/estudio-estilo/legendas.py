# Legendas no estilo de referência: linha pequena (contexto) + palavra-chave grande que entra quando é falada.
HOOK0=5.95; MAIN0=0.15; HOOKLEN=3.0
def out(t): return HOOKLEN + (t-MAIN0)   # tempo da legenda (clipe) -> tempo no vídeo final
def ts(t):
    t=max(0,t); h=int(t//3600); m=int(t%3600//60); s=t%60
    return f"{h}:{m:02d}:{s:05.2f}"
head="""[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Small,Sora Semi,58,&H00FFFFFF,&H00FFFFFF,&H00000000,&H96000000,0,0,0,0,100,100,0,0,1,0,4,5,60,60,0,1
Style: Big,Sora Heavy,124,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,0,0,0,0,100,100,-3,0,1,0,4,5,40,40,0,1
Style: Accent,Playfair Accent,140,&H003B41E5,&H003B41E5,&H00000000,&H64000000,0,1,0,0,100,100,0,0,1,0,4,5,40,40,0,1
Style: Lite,Sora Lite,62,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,0,0,0,0,100,100,0,0,1,0,2,5,60,60,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
ev=[]
POP=r"{\fad(140,90)\fscx88\fscy88\t(0,160,\fscx100\fscy100)}"
FADE=r"{\fad(160,90)}"
def dlg(st,a,b,txt,x,y,layer=0):
    ev.append(f"Dialogue: {layer},{ts(a)},{ts(b)},{st},,0,0,0,,{{\\an5\\pos({x},{y})}}{txt}")
# (inicio, fim, texto pequeno, tempo da palavra-chave, palavra-chave, destaque?)  tempos da legenda original
P=[
(0.20,2.20,"O Senhor quer que a gente",1.27,"insista",False),
(2.20,5.47,"naquela pessoa, porque o Senhor",4.27,"quer salvar",False),
(5.47,7.30,"e quando a gente está",6.60,"desistindo,",False),
(7.30,8.90,"o diabo, ele",7.93,"não desiste.",True),
(8.93,11.60,"ele vai lutando para tirar",11.00,"aquela pessoa",False),
(11.60,12.67,"da",11.67,"presença de Deus.",False),
(12.67,15.27,"ele vai lutando para entrar na",14.67,"mente",True),
(15.27,17.67,"daquela pessoa, ele vai",17.07,"lutando",False),
(17.67,19.40,"para ver aquela pessoa",18.53,"desanimada,",False),
(19.40,21.13,"",19.87,"presença de Deus.",False),
(21.53,23.87,"a gente",22.13,"não pode.",False),
(23.87,25.20,"a gente sabe o que é",24.80,"o melhor",False),
(25.20,28.60,"para nós, o melhor para",27.07,"aquela pessoa.",False),
(28.60,31.00,"eu creio que todos nós têm",30.33,"alguém",True),
(31.00,32.60,"na família, alguém",31.73,"próximo,",False),
(32.60,34.67,"ou que está",32.80,"longe de Deus.",False),
(34.67,36.67,"alguém que está",35.00,"caída,",False),
(36.67,38.13,"alguém",36.67,"fraca.",False),
(38.13,40.33,"\"ah, mas essa pessoa já ouviu falar",39.33,"de Deus\"",False),
(40.33,42.47,"sim, mas ela precisa",41.60,"mais",True),
(42.47,44.20,"e mais, ela precisa",43.73,"ouvir",False),
(44.20,47.80,"ela precisa de",45.93,"alguém.",True),
]
YS,YB=1010,1120
for a,b,s,k,kw,acc in P:
    A,B,K=out(a),out(b)-0.02,out(k)
    if s: dlg("Small",A,B,FADE+s,540,YS)
    dlg("Accent" if acc else "Big",K,B,POP+kw,540,YB+(10 if acc else 0))
# Gancho (tela escura com o vídeo num cartão): palavras aparecem quando são ditas
words=[("quando",6.00),("a",6.13),("gente",6.20),("está",6.40),("desistindo,",6.60)]
for i,(w,t) in enumerate(words):
    a=t-HOOK0; b=words[i+1][1]-HOOK0 if i+1<len(words) else HOOKLEN
    txt=" ".join((w2 if j<=i else r"{\alpha&HFF&}"+w2+r"{\alpha&H00&}") for j,(w2,_) in enumerate(words))
    dlg("Lite",a,HOOKLEN-0.01 if i==len(words)-1 else b,txt,540,330)
w2=[("o",7.33),("diabo,",7.53),("ele",7.87)]
for i,(w,t) in enumerate(w2):
    a=t-HOOK0; b=w2[i+1][1]-HOOK0 if i+1<len(w2) else HOOKLEN
    txt=" ".join((x if j<=i else r"{\alpha&HFF&}"+x+r"{\alpha&H00&}") for j,(x,_) in enumerate(w2))
    dlg("Lite",a,HOOKLEN-0.01 if i==len(w2)-1 else b,txt,540,420)
dlg("Accent",7.93-HOOK0,8.13-HOOK0,POP+r"não {\alpha&HFF&}desiste.",540,560)
dlg("Accent",8.13-HOOK0,HOOKLEN-0.01,r"não desiste.",540,560)
# Final em cartão
END0=out(49.40)-0.3
dlg("Lite",out(47.80),END0,FADE+"um",540,YS)
dlg("Accent",out(47.87),END0,POP+"atalaia",540,YB+10)
dlg("Lite",END0,out(51.80),FADE+"e um instrumento",540,380)
dlg("Big",out(50.20),out(51.80),POP+"de Deus.",540,520)
open('legendas.ass','w').write(head+"\n".join(ev)+"\n")
print(len(ev),"eventos; fim",out(51.8))

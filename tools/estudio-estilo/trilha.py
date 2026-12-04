# Trilha original (sintetizada aqui, sem direitos de terceiros): pad cinematográfico + grave contínuo + impacto na virada do gancho.
import numpy as np, wave
import sys
SR=44100; DUR=float(sys.argv[1]); HOOK=float(sys.argv[2])
t=np.arange(int(SR*DUR))/SR
def note(n): return 440*2**((n-69)/12)
# Lá menor - Fá - Dó - Sol, 4 s cada (vi-IV-I-V), voicings abertos
chords=[[45,57,64,69,72],[41,53,60,65,69],[48,55,64,67,72],[43,55,62,67,71]]
pad=np.zeros_like(t)
L=4.0
for k in range(int(np.ceil(DUR/L))+1):
    ch=chords[k%4]; t0=k*L-0.6
    seg=(t>=t0)&(t<t0+L+1.2)
    tt=t[seg]-t0
    env=np.clip(tt/1.0,0,1)*np.clip((L+1.2-tt)/1.2,0,1)
    s=np.zeros_like(tt)
    for n in ch[1:]:
        f=note(n)
        for d in (-0.12,0,0.12):
            fr=f*2**(d/12)
            s+=np.sin(2*np.pi*fr*tt+np.random.rand()*6)+0.18*np.sin(4*np.pi*fr*tt)
    pad[seg]+=s*env
# grave contínuo (fundamental do acorde, uma oitava abaixo)
sub=np.zeros_like(t)
for k in range(int(np.ceil(DUR/L))+1):
    ch=chords[k%4]; t0=k*L
    seg=(t>=t0)&(t<t0+L); tt=t[seg]-t0
    f=note(ch[0]-12)
    sub[seg]=np.sin(2*np.pi*f*tt)*np.clip(tt/0.05,0,1)*np.clip((L-tt)/0.05,0,1)
# suavizar o pad (passa-baixa simples) e "reverb" com ecos
def lp(x,a): 
    y=np.empty_like(x); acc=0.0
    for i in range(0,len(x)): acc+=a*(x[i]-acc); y[i]=acc
    return y
from numpy.lib.stride_tricks import sliding_window_view
k=np.ones(25)/25; pad=np.convolve(pad,k,'same'); pad=np.convolve(pad,k,'same')
rev=pad.copy()
for dly,g in ((0.113,0.5),(0.197,0.4),(0.311,0.33),(0.457,0.25),(0.61,0.2)):
    n=int(dly*SR); rev[n:]+=g*pad[:-n]
pad=rev
# curva de intensidade: baixa no gancho, entra na virada, cresce até o clímax (~45-50 s), fecha no final
def curve(x):
    return np.interp(x,[0,HOOK-0.2,HOOK,10,20,30,40,47,52,DUR],[0.25,0.45,0.55,0.55,0.65,0.7,0.85,1.0,0.8,0.0])
padm=pad/np.max(np.abs(pad))*0.5*curve(t)
subm=sub*0.35*np.interp(t,[0,HOOK,HOOK+0.3,40,48,DUR-1,DUR],[0.0,0.0,0.8,0.8,1.0,0.6,0])
# impacto (sub drop + respiro de ruído) na virada do gancho
imp=np.zeros_like(t); s0=int((HOOK-0.02)*SR); n=int(1.8*SR); tt=np.arange(n)/SR
f=55*np.exp(-tt*1.2)+38
boom=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-tt*2.2)
imp[s0:s0+n]+=0.9*boom
# subida de ruído filtrado antes da virada (riser)
rs=int((HOOK-1.2)*SR); rn=int(1.2*SR); noise=np.random.randn(rn)
noise=np.convolve(noise,np.ones(8)/8,'same')*np.linspace(0,1,rn)**2*0.25
imp[rs:rs+rn]+=noise
mix=padm+subm+imp
mix=mix/np.max(np.abs(mix))*0.89
st=np.stack([mix, np.roll(mix,int(0.011*SR))],1)
w=wave.open(sys.argv[3],'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((st*32767).astype('<i2').tobytes()); w.close()
print("ok")

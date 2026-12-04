set -e
cd /tmp/zion
SRC=src/clean.mp4
GRADE="eq=contrast=1.12:brightness=-0.035:saturation=0.86:gamma=0.96,curves=master='0/0 0.12/0.05 0.5/0.44 0.85/0.76 1/0.86',colorbalance=rs=-0.03:gs=-0.005:bs=0.05:rh=0.03:bh=-0.025"
P="between(t,5.32,8.78)+between(t,12.52,17.52)+between(t,21.38,25.05)+between(t,28.45,32.45)+between(t,36.52,40.18)+between(t,44.05,47.65)"
ffmpeg -y -v error -i $SRC -loop 1 -t 3 -i mask.png -i trilha.wav -loop 1 -t 2.4 -i mask.png -filter_complex "
[0:v]fps=30,split=3[v1][v2][v3];
[v1]trim=8.95:11.95,setpts=PTS-STARTPTS,$GRADE,scale=600:1066:flags=lanczos,unsharp=5:5:0.6[h0];
[1:v]fps=30,format=gray[m1];
[h0][m1]alphamerge[hc];
color=c=0x0a0c11:s=1080x1920:r=30:d=3[bg1];
[bg1][hc]overlay=240:720:format=auto[hook];
[v2]trim=3.15:52.40,setpts=PTS-STARTPTS,$GRADE,split[w][p];
[w]scale=1080:1920:flags=lanczos,unsharp=5:5:0.7,vignette=PI/3.6[wide];
[p]crop=288:512:36:100,scale=1080:1920:flags=lanczos,unsharp=5:5:0.8,vignette=PI/3.6[punch];
[wide][punch]overlay=0:0:enable='$P'[main];
[v3]trim=52.40:54.80,setpts=PTS-STARTPTS,$GRADE,scale=600:1066:flags=lanczos,unsharp=5:5:0.6[e0];
[3:v]fps=30,format=gray[m2];
[e0][m2]alphamerge[ec];
color=c=0x0a0c11:s=1080x1920:r=30:d=2.4[bg2];
[bg2][ec]overlay=240:720:format=auto[end];
[hook][main][end]concat=n=3:v=1:a=0,format=yuv420p,noise=alls=3:allf=t,ass=legendas.ass:fontsdir=fontsdir[vout];
[0:a]asplit=3[a1][a2][a3];
[a1]atrim=8.95:11.95,asetpts=PTS-STARTPTS[ah];
[a2]atrim=3.15:52.40,asetpts=PTS-STARTPTS[am];
[a3]atrim=52.40:54.80,asetpts=PTS-STARTPTS,afade=t=out:st=1.6:d=0.8[ae];
[ah][am][ae]concat=n=3:v=0:a=1,highpass=f=80,afftdn=nf=-28,acompressor=threshold=-20dB:ratio=3:attack=5:release=120:makeup=2,aresample=44100,aformat=channel_layouts=stereo,asplit[voz][sc];
[2:a]volume=-15dB[mus];
[mus][sc]sidechaincompress=threshold=0.03:ratio=5:attack=20:release=400[musd];
[voz][musd]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=9[aout]
" -map "[vout]" -map "[aout]" -c:v libx264 -preset medium -crf 20 -profile:v high -c:a aac -b:a 192k -movflags +faststart -t 54.65 zion-estilo.mp4
ffprobe -v error -show_entries format=duration:stream=width,height -of compact zion-estilo.mp4

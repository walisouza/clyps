"""Gera os LUTs .cube do Clyps a partir de cadeias de filtros do ffmpeg (Hald CLUT identidade -> look -> .cube 36^3).

Uso: python3 tools/gerar_luts.py server/assets/luts
Os looks seguem a ordem profissional de correção (temperatura -> tinta -> contraste/curva -> saturação seletiva -> split-tone),
como nas skills color-correct e color-grade-ai, e foram ajustados olhando os reels de referência (docs/estilo-zion.md).
Também servem no Premiere (Lumetri > Criativo > Look) e no DaVinci Resolve.
"""
import os, subprocess, sys, tempfile
from PIL import Image

LEVEL = 6  # Hald nível 6 = cubo 36x36x36
LOOKS = {
    # Correção neutra para celular (Samsung): segura o realce estourado, tira o excesso de saturação e o verde das lâmpadas LED.
    'natural': "curves=master='0/0.01 0.5/0.5 0.9/0.88 1/0.95',eq=saturation=0.93,colorbalance=gm=-0.012:gh=-0.008,vibrance=intensity=0.03",
    # Zion palco: pretos firmes, sombras frias, pele quente.
    'zion_escuro': "colortemperature=temperature=6300:mix=0.5,curves=master='0/0 0.12/0.05 0.5/0.45 0.88/0.84 1/0.93',colorbalance=rs=-0.03:bs=0.05:rh=0.03:bh=-0.02,eq=contrast=1.08:saturation=0.9,vibrance=intensity=0.05",
    # Zion adoração / "Jesus sabe": azul-petróleo nos médios e sombras, pele preservada.
    'zion_azul': "colortemperature=temperature=7200:mix=0.45,curves=master='0/0.02 0.25/0.21 0.5/0.48 0.8/0.79 1/0.95',colorbalance=rs=-0.07:bs=0.11:rm=-0.04:bm=0.05:rh=0.02,eq=contrast=1.05:saturation=0.92,vibrance=intensity=0.06",
    # Zion testemunho: luz natural, quente e aberta.
    'zion_claro': "colortemperature=temperature=5500:mix=0.5,curves=master='0/0.03 0.5/0.52 0.92/0.92 1/0.97',colorbalance=rm=0.015:bm=-0.015:rh=0.02:bh=-0.02,vibrance=intensity=0.08",
    # Dunamis: contraste duro, cor contida, pele ainda viva.
    'dunamis_impacto': "curves=master='0/0 0.15/0.06 0.5/0.46 0.85/0.85 1/0.94',eq=contrast=1.1:saturation=0.72,colorbalance=rs=-0.02:bs=0.03:rh=0.02,vibrance=intensity=0.1",
    # Vox: filme teal & orange com preto levemente lavado.
    'vox_filme': "curves=master='0/0.035 0.5/0.49 1/0.97',colorbalance=rs=-0.12:gs=0.02:bs=0.14:rm=-0.03:bm=0.03:rh=0.12:gh=0.02:bh=-0.12,eq=contrast=1.1:saturation=1.05,vibrance=intensity=0.06",
    # Guisolfi: cinema escuro, práticos laranja, sombras verde-azuladas profundas, realce contido.
    'guisolfi_cinema': "colortemperature=temperature=6000:mix=0.4,curves=master='0/0 0.1/0.03 0.5/0.42 0.85/0.8 1/0.9':r='0/0 0.5/0.52 1/1':b='0/0.03 0.5/0.48 1/0.95',colorbalance=rs=-0.08:gs=0.01:bs=0.1:rh=0.08:bh=-0.08,eq=contrast=1.12:saturation=0.95,vibrance=intensity=0.08",
}

def bake(name, chain, outdir):
    n = LEVEL * LEVEL
    with tempfile.TemporaryDirectory() as td:
        png = os.path.join(td, 'hald.png')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', f'haldclutsrc=level={LEVEL}', '-frames:v', '1',
                        '-vf', f'format=rgb24,{chain},format=rgb24', png], check=True)
        im = Image.open(png).convert('RGB')
        px = list(im.get_flattened_data() if hasattr(im, 'get_flattened_data') else im.getdata())
    assert len(px) == n ** 3, len(px)
    with open(os.path.join(outdir, f'{name}.cube'), 'w') as f:
        f.write(f'TITLE "Clyps {name}"\nLUT_3D_SIZE {n}\nDOMAIN_MIN 0 0 0\nDOMAIN_MAX 1 1 1\n')
        for r, g, b in px:  # Hald: vermelho varia mais rápido, igual ao .cube
            f.write(f'{r/255:.5f} {g/255:.5f} {b/255:.5f}\n')

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'luts'
    os.makedirs(out, exist_ok=True)
    for k, v in LOOKS.items():
        bake(k, v, out)
        print('ok', k)

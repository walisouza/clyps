#!/usr/bin/env python3
"""Reel de louvor com karaokê (1080x1920, 30 fps). Uso: veja o README.md desta pasta.

    python3 gerar.py projeto.json saida.mp4
    python3 gerar.py projeto.json quadro.png --quadro 12.5
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps

AQUI = Path(__file__).resolve().parent
FONTE = AQUI / "fontes" / "Archivo-Variavel.ttf"

L, A, FPS = 1080, 1920, 30
CREME = (253, 243, 224)
FADE_IN, FADE_OUT = 1.6, 2.0

# Quadros: x, y, largura, altura, raio, diâmetro do avatar
CANTOR = (90, 300, 900, 470, 56, 192)
MENORES = [(90 + 229 * i, 1262, 213, 224, 44, 120) for i in range(4)]

# Karaokê
TXT_Y, TXT_PX, TXT_ENTRELETRA, TXT_ENTRELINHA = 934, 64, -0.64, 72
TXT_LARGURA, TXT_MAX_LINHAS = 960, 4
APAGADO, FADE_BLOCO, BORDA_LUZ = 0.5, 0.8, 28

LOGO_Y, LOGO_ALTURA = 1526, 64


def erro(msg):
    sys.exit(f"Erro: {msg}")


def suave(x):
    x = min(max(x, 0.0), 1.0)
    return x * x * (3 - 2 * x)


# ---------- texto ----------

def fonte(px, peso=440):
    f = ImageFont.truetype(str(FONTE), px)
    eixos = {"Weight": peso, "Width": 100}
    f.set_variation_by_axes([eixos[e["name"].decode()] for e in f.get_variation_axes()])
    return f


class Linha:
    """Uma linha de texto já desenhada (máscara de 0 a 1), com a posição x de cada letra."""
    ESC = 4  # desenha em 4x e reduz, para a entreletra fracionada sair exata

    def __init__(self, texto, px=TXT_PX, entreletra=TXT_ENTRELETRA):
        f = fonte(px * self.ESC)
        self.xs = [f.getlength(texto[:i]) / self.ESC + i * entreletra for i in range(len(texto) + 1)]
        self.largura = self.xs[-1]
        self.margem = 8
        w, h = int(self.largura) + 2 * self.margem + 2, TXT_ENTRELINHA + 24
        img = Image.new("L", (w * self.ESC, h * self.ESC))
        d = ImageDraw.Draw(img)
        base = (12 + (TXT_ENTRELINHA + px * 0.70) / 2) * self.ESC  # caixa-alta centrada na entrelinha
        for letra, x in zip(texto, self.xs):
            d.text(((self.margem + x) * self.ESC, base), letra, font=f, fill=255, anchor="ls")
        self.mascara = np.asarray(img.resize((w, h), Image.BOX), np.float32) / 255


def compor(quadro, cor, alfa, x, y):
    """Pinta `cor` (ou imagem) sobre o quadro, com alfa 2D, cortando o que sair da tela."""
    h, w = alfa.shape
    x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + w, L), min(y + h, A)
    if x0 >= x1 or y0 >= y1:
        return
    a = alfa[y0 - y:y1 - y, x0 - x:x1 - x, None]
    cor = np.asarray(cor, np.float32)
    if cor.ndim == 3:
        cor = cor[y0 - y:y1 - y, x0 - x:x1 - x]
    r = quadro[y0:y1, x0:x1]
    r += (cor - r) * a


class Bloco:
    """Linhas que aparecem juntas. Cada linha tem pontos (tempo, x) da luz do karaokê."""

    def __init__(self, linhas, pontos=None, y=TXT_Y):
        self.linhas, self.pontos, self.y = linhas, pontos, y
        self.pos = [(round((L - l.largura) / 2) - l.margem, y + i * TXT_ENTRELINHA - 12)
                    for i, l in enumerate(linhas)]
        # Sombra suave: só atrás da letra
        m = 70
        sombra = np.zeros((len(linhas) * TXT_ENTRELINHA + 2 * m, L), np.float32)
        for l, (x, yl) in zip(linhas, self.pos):
            h, w = l.mascara.shape
            yy = yl - y + m
            alvo = sombra[yy:yy + h, x:x + w]
            np.maximum(alvo, l.mascara, out=alvo)
        perto = cv2.GaussianBlur(sombra, (0, 0), 5)
        longe = cv2.GaussianBlur(sombra, (0, 0), 20)
        self.sombra = np.clip(perto * 0.45 + longe * 0.75, 0, 0.62)
        self.sombra_y = y - m

    def desenhar(self, quadro, t, opacidade):
        if opacidade <= 0:
            return
        compor(quadro, (58, 44, 30), self.sombra * opacidade, 0, self.sombra_y)
        for i, (l, (x, y)) in enumerate(zip(self.linhas, self.pos)):
            alfa = l.mascara * opacidade
            if self.pontos:
                tempos, xs = self.pontos[i]
                luz = np.interp(t, tempos, xs)
                col = np.arange(l.mascara.shape[1]) - l.margem
                aceso = np.clip((luz - col) / BORDA_LUZ + 0.5, 0, 1)
                alfa = alfa * (APAGADO + (1 - APAGADO) * aceso).astype(np.float32)
            compor(quadro, CREME, alfa, x, y)


def ler_palavra(p, onde):
    silabas = [s for s in p["texto"].lower().split("|") if s]
    ts = [float(v) for v in p["tempos"]]
    if not silabas:
        erro(f"{onde}: palavra vazia")
    if len(ts) == 2:  # só início e fim: divide por igual entre as sílabas
        ts = list(np.linspace(ts[0], ts[1], len(silabas) + 1))
    if len(ts) != len(silabas) + 1:
        erro(f'{onde}: "{p["texto"]}" tem {len(silabas)} sílaba(s) e precisa de 2 ou {len(silabas) + 1} tempos')
    if any(b < a for a, b in zip(ts, ts[1:])):
        erro(f'{onde}: tempos fora de ordem em "{p["texto"]}"')
    return silabas, ts


def ler_letra(caminho, inicio):
    blocos = []
    fim_anterior = -1.0
    for n, b in enumerate(json.loads(caminho.read_text("utf-8"))["blocos"], 1):
        if not 1 <= len(b["linhas"]) <= TXT_MAX_LINHAS:
            erro(f"bloco {n}: use de 1 a {TXT_MAX_LINHAS} linhas (é o que cabe entre os quadros)")
        linhas, pontos, primeiro = [], [], None
        for k, palavras in enumerate(b["linhas"], 1):
            onde = f"bloco {n}, linha {k}"
            texto, marcas = "", []  # marcas: (tempo, nº de letras já cantadas)
            for p in palavras:
                silabas, ts = ler_palavra(p, onde)
                if ts[0] < fim_anterior - 0.001:
                    erro(f'{onde}: "{p["texto"]}" começa antes de a palavra anterior terminar')
                fim_anterior = ts[-1]
                texto += " " if texto else ""
                for i, s in enumerate(silabas):
                    marcas.append((ts[i] - inicio, len(texto)))
                    texto += s
                    marcas.append((ts[i + 1] - inicio, len(texto)))
            l = Linha(texto)
            if l.largura > TXT_LARGURA:
                erro(f'{onde}: "{texto}" passa da largura ({l.largura:.0f} de {TXT_LARGURA} px). Quebre em duas linhas')
            xs = [l.xs[c] for _, c in marcas]
            xs[0] -= BORDA_LUZ
            xs[-1] += BORDA_LUZ
            linhas.append(l)
            pontos.append(([t for t, _ in marcas], xs))
            primeiro = marcas[0][0] if primeiro is None else primeiro
        blocos.append({"bloco": Bloco(linhas, pontos), "ini": primeiro, "fim": fim_anterior - inicio})
    if not blocos:
        erro("a letra não tem nenhum bloco")
    for b in blocos:
        b["entra"], b["sai"] = b["ini"] - FADE_BLOCO, b["fim"] + 0.3
    for n, (a, b) in enumerate(zip(blocos, blocos[1:]), 1):
        folga = b["ini"] - a["fim"]
        if folga < 2 * FADE_BLOCO + 0.3:  # pouca pausa: um sai enquanto o outro entra
            a["sai"] = a["fim"] - 0.1
            b["entra"] = max(b["entra"], b["ini"] - 0.35)
            if folga < 0.5:
                print(f"Aviso: só {max(folga, 0):.1f} s entre os blocos {n} e {n + 1}; as letras vão se cruzar no fade.")
    return blocos


# ---------- imagens ----------

def abrir(caminho, modo):
    if not caminho.is_file():
        erro(f"arquivo não encontrado: {caminho}")
    return ImageOps.exif_transpose(Image.open(caminho)).convert(modo)


def mascara_quadro(w, h, raio, esc=4):
    img = Image.new("L", (w * esc, h * esc))
    ImageDraw.Draw(img).rounded_rectangle((0, 0, w * esc - 1, h * esc - 1), raio * esc, fill=255)
    return np.asarray(img.resize((w, h), Image.BOX), np.float32) / 255


def borda_quadro(w, h, raio, esp=1.6, esc=4):
    """Brilho fino na borda: mais forte em cima à esquerda, volta de leve embaixo à direita."""
    img = Image.new("L", (w * esc, h * esc))
    ImageDraw.Draw(img).rounded_rectangle((0, 0, w * esc - 1, h * esc - 1), raio * esc,
                                          outline=255, width=round(esp * esc))
    m = np.asarray(img.resize((w, h), Image.BOX), np.float32) / 255
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = (xx / w + yy / h) / 2
    return m * (0.28 + 0.62 * np.clip(1 - d * 2, 0, 1) + 0.30 * np.clip(d * 2 - 1, 0, 1))


def avatar(pessoa, diam, pasta):
    """Avatar redondo: a foto, ou a inicial do nome quando não há foto."""
    if pessoa.get("foto"):
        img = ImageOps.fit(abrir(pasta / pessoa["foto"], "RGB"), (diam, diam), Image.LANCZOS)
    else:
        img = Image.new("RGB", (diam * 2, diam * 2), (196, 172, 142))
        inicial = (pessoa.get("nome") or "").strip()[:1].upper()
        ImageDraw.Draw(img).text((diam, diam), inicial, font=fonte(round(diam * 0.84)), fill=CREME, anchor="mm")
        img = img.resize((diam, diam), Image.LANCZOS)
    return np.asarray(img, np.float32), mascara_quadro(diam, diam, diam / 2)


class Fundo:
    """Foto cobrindo a tela, com desfoque leve, e uma cópia bem desfocada para o vidro."""
    SOBRA = 1.12

    def __init__(self, caminho, desfoque):
        self.w, self.h = round(L * self.SOBRA), round(A * self.SOBRA)
        img = ImageOps.fit(abrir(caminho, "RGB"), (self.w, self.h), Image.LANCZOS)
        base = np.asarray(img, np.float32)
        self.leve = cv2.GaussianBlur(base, (0, 0), desfoque) if desfoque > 0 else base
        self.vidro = cv2.GaussianBlur(base, (0, 0), 34)

    def matriz(self, t):
        zoom = 1.0 + 0.045 * (0.5 - 0.5 * np.cos(2 * np.pi * t / 48))
        dx, dy = 22 * np.sin(2 * np.pi * t / 40), 30 * np.sin(2 * np.pi * t / 56)
        return np.float32([[zoom, 0, L / 2 - zoom * self.w / 2 + dx],
                           [0, zoom, A / 2 - zoom * self.h / 2 + dy]])

    def quadro(self, t):
        return cv2.warpAffine(self.leve, self.matriz(t), (L, A), flags=cv2.INTER_LINEAR,
                              borderMode=cv2.BORDER_REPLICATE)

    def recorte_vidro(self, t, x, y, w, h):
        m = self.matriz(t)
        m[0, 2] -= x
        m[1, 2] -= y
        return cv2.warpAffine(self.vidro, m, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


class Vidro:
    def __init__(self, medidas, pessoa, pasta):
        self.x, self.y, self.w, self.h, raio, self.diam = medidas
        self.mascara = mascara_quadro(self.w, self.h, raio)
        self.borda = borda_quadro(self.w, self.h, raio)
        self.foto, self.foto_masc = avatar(pessoa, self.diam, pasta)
        # Véu claro, um pouco mais forte em cima, como luz batendo no vidro
        self.veu = np.linspace(0.24, 0.10, self.h, dtype=np.float32)[:, None, None]
        self.cx, self.cy = self.x + self.w / 2, self.y + self.h / 2
        r = self.diam // 2 + 60
        yy, xx = np.mgrid[0:2 * r, 0:2 * r].astype(np.float32)
        self.dist, self.r_anel = np.hypot(xx + 0.5 - r, yy + 0.5 - r), r

    def desenhar(self, quadro, fundo, t, voz=None):
        v = fundo.recorte_vidro(t, self.x, self.y, self.w, self.h)
        v += (255 - v) * self.veu
        compor(quadro, v, self.mascara, self.x, self.y)
        compor(quadro, (255, 252, 244), self.borda, self.x, self.y)
        if voz is not None and voz > 0.01:
            raio = self.diam / 2 + 4 + 34 * voz
            halo = np.clip(raio - self.dist, 0, 1) * 0.30 * voz
            anel = np.clip(2.5 - np.abs(self.dist - raio), 0, 1) * min(1.0, 0.35 + voz)
            compor(quadro, CREME, np.maximum(halo, anel) * min(1.0, voz * 6),
                   round(self.cx) - self.r_anel, round(self.cy) - self.r_anel)
        compor(quadro, self.foto, self.foto_masc, round(self.cx - self.diam / 2), round(self.cy - self.diam / 2))


# ---------- áudio ----------

def duracao(caminho):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries",
                        "stream=index:format=duration", "-of", "json", str(caminho)],
                       capture_output=True, text=True)
    dados = json.loads(r.stdout or "{}")
    if r.returncode or not dados.get("streams"):
        erro(f"não achei som em {caminho}")
    return float(dados["format"]["duration"])


def volume_da_voz(caminho, inicio, dur, n):
    """Força da voz por quadro (0 a 1), medida na faixa de frequência do canto."""
    taxa = 15000
    r = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(inicio), "-t", str(dur), "-i", str(caminho),
                        "-vn", "-af", "highpass=f=180,lowpass=f=3500", "-ac", "1", "-ar", str(taxa),
                        "-f", "f32le", "-"], capture_output=True, check=True)
    som = np.frombuffer(r.stdout, np.float32)
    passo = taxa // FPS
    som = np.pad(som, (0, max(0, n * passo - len(som))))[:n * passo].reshape(n, passo)
    db = 20 * np.log10(np.sqrt((som ** 2).mean(1)) + 1e-5)
    teto = np.percentile(db, 95)
    alvo = np.clip((db - (teto - 26)) / 26, 0, 1) if teto > -60 else np.zeros(n)
    saida, v = np.zeros(n), 0.0
    for i, a in enumerate(alvo):
        v += (a - v) * (0.35 if a > v else 0.12)  # sobe rápido, desce devagar
        saida[i] = v
    return saida


# ---------- montagem ----------

class Reel:
    def __init__(self, projeto):
        pasta = projeto.parent
        cfg = json.loads(projeto.read_text("utf-8"))
        self.louvor = pasta / cfg["louvor"]
        if not self.louvor.is_file():
            erro(f"arquivo não encontrado: {self.louvor}")
        total = duracao(self.louvor)
        self.inicio = float(cfg.get("inicio") or 0)
        self.dur_som = min(float(cfg.get("fim") or total), total) - self.inicio
        if self.dur_som <= 0:
            erro('"fim" precisa vir depois de "inicio" e dentro da duração do vídeo')

        self.blocos = ler_letra(pasta / cfg["letra"], self.inicio)
        if self.blocos[0]["ini"] < 0 or self.blocos[-1]["fim"] > self.dur_som + 0.1:
            erro("há letra fora do trecho escolhido (confira inicio, fim e os tempos)")

        fim = cfg["final"]
        self.fim_entra = self.blocos[-1]["sai"] + FADE_BLOCO
        # O som pode acabar antes: a chamada final fica na tela pelo tempo pedido
        self.dur = max(self.dur_som, self.fim_entra + float(fim.get("duracao") or 5))
        self.n = round(self.dur * FPS)
        linhas = [Linha(l.lower()) for l in fim["linhas"]]
        if len(linhas) > TXT_MAX_LINHAS or any(l.largura > TXT_LARGURA for l in linhas):
            erro("a chamada final não cabe: use linhas mais curtas, até 4")
        self.final = Bloco(linhas)
        logo = abrir(pasta / fim["logo"], "RGBA")
        logo = logo.resize((round(logo.width * LOGO_ALTURA / logo.height), LOGO_ALTURA), Image.LANCZOS)
        logo = np.asarray(logo, np.float32)
        self.logo, self.logo_alfa = logo[..., :3], logo[..., 3] / 255

        self.fundo = Fundo(pasta / cfg["fundo"], float(cfg.get("desfoque", 7)))
        gente = cfg["participantes"]
        if len(gente) != 4:
            erro(f'"participantes" precisa de 4 pessoas (tem {len(gente)})')
        self.cantor = Vidro(CANTOR, cfg["cantor"], pasta)
        self.menores = [Vidro(m, p, pasta) for m, p in zip(MENORES, gente)]
        # Só o primeiro nome vai para a tela, mesmo que o arquivo traga sobrenome
        nome = (cfg["cantor"].get("nome") or "").split()[:1]
        self.nome = Linha(nome[0], 34, -0.2) if nome else None
        if self.nome:
            self.nome_sombra = np.clip(cv2.GaussianBlur(np.pad(self.nome.mascara, 30), (0, 0), 7) * 0.9, 0, 0.5)

        self.voz = volume_da_voz(self.louvor, self.inicio, self.dur_som, self.n)
        # Granulado mínimo: evita faixas nos degradês claros
        self.grao = np.random.default_rng(7).uniform(-0.8, 0.8, (A, L, 1)).astype(np.float32)

    def quadro(self, i):
        t = i / FPS
        q = self.fundo.quadro(t)
        self.cantor.desenhar(q, self.fundo, t, self.voz[i])
        for m in self.menores:
            m.desenhar(q, self.fundo, t)
        if self.nome:
            x = CANTOR[0] + 40 - self.nome.margem
            y = CANTOR[1] + CANTOR[3] - 40 - 72
            compor(q, (58, 44, 30), self.nome_sombra, x - 30, y - 30)
            compor(q, CREME, self.nome.mascara, x, y)
        for b in self.blocos:
            op = suave((t - b["entra"]) / FADE_BLOCO) * (1 - suave((t - b["sai"]) / FADE_BLOCO))
            b["bloco"].desenhar(q, t, op)
        op = suave((t - self.fim_entra) / FADE_BLOCO)
        self.final.desenhar(q, t, op)
        if op > 0:
            compor(q, self.logo, self.logo_alfa * op, (L - self.logo.shape[1]) // 2, LOGO_Y)
        q *= min(1.0, t / FADE_IN) * min(1.0, max(0.0, (self.dur - 1 / FPS - t) / FADE_OUT))
        return np.clip(q + self.grao + 0.5, 0, 255).astype(np.uint8)

    def gravar(self, saida):
        cmd = ["ffmpeg", "-y", "-v", "error",
               "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{L}x{A}", "-r", str(FPS), "-i", "-",
               "-ss", str(self.inicio), "-t", str(self.dur_som), "-i", str(self.louvor),
               "-map", "0:v", "-map", "1:a:0",
               "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p",
               "-af", f"apad,atrim=0:{self.dur:.3f},afade=t=in:d={FADE_IN},"
                      f"afade=t=out:st={self.dur - FADE_OUT:.3f}:d={FADE_OUT}",
               "-c:v", "libx264", "-crf", "17", "-preset", "medium",
               "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
               "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
               "-map_metadata", "-1", "-movflags", "+faststart", "-t", f"{self.n / FPS:.3f}", str(saida)]
        p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        try:
            for i in range(self.n):
                p.stdin.write(self.quadro(i).tobytes())
                if i % (FPS * 5) == 0:
                    print(f"\r{i * 100 // self.n}% de {self.dur:.0f} s", end="", flush=True)
            p.stdin.close()
        except BrokenPipeError:
            pass
        if p.wait():
            erro("o ffmpeg não conseguiu gravar o vídeo")
        print(f"\rPronto: {saida} ({self.dur:.1f} s)")


def main():
    ap = argparse.ArgumentParser(description="Gera o Reel de louvor com karaokê.")
    ap.add_argument("projeto", type=Path)
    ap.add_argument("saida", type=Path)
    ap.add_argument("--quadro", type=float, metavar="SEGUNDO", help="salva só um quadro (PNG), para conferir")
    a = ap.parse_args()
    if not a.projeto.is_file():
        erro(f"arquivo não encontrado: {a.projeto}")
    reel = Reel(a.projeto.resolve())
    a.saida.parent.mkdir(parents=True, exist_ok=True)
    if a.quadro is None:
        reel.gravar(a.saida)
    else:
        Image.fromarray(reel.quadro(min(max(round(a.quadro * FPS), 0), reel.n - 1))).save(a.saida)


if __name__ == "__main__":
    main()

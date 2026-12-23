#!/usr/bin/env python3
"""Transforma a letra em texto no letra.json do karaokê (frases, sílabas e tempos).

Sem IA, com o início e o fim de cada linha marcados por você:
    python3 letra.py letra.txt letra.json
        [2.0-5.4] se|nhor, a|qui es|tou

Com os tempos por palavra de uma transcrição (Whisper: word, start, end):
    python3 letra.py letra.txt letra.json --palavras palavras.json

Uma linha em branco separa os blocos. "|" separa as sílabas (opcional).
"""
import argparse
import difflib
import json
import re
import sys
import unicodedata
from pathlib import Path

MARCA = re.compile(r"^\[\s*([\d.:]+)\s*-\s*([\d.:]+)\s*\]\s*(.+)$")


def segundos(txt):
    total = 0.0
    for parte in txt.split(":"):
        total = total * 60 + float(parte)
    return total


def limpa(p):
    p = unicodedata.normalize("NFD", p.lower())
    return "".join(c for c in p if c.isalnum())


def ler_texto(txt):
    blocos, atual = [], []
    for linha in txt.splitlines() + [""]:
        linha = linha.strip()
        if linha.startswith("#"):
            continue
        if not linha:
            if atual:
                blocos.append(atual)
            atual = []
            continue
        m = MARCA.match(linha)
        faixa = (segundos(m[1]), segundos(m[2])) if m else None
        if faixa and faixa[1] <= faixa[0]:
            sys.exit(f"Erro: o fim vem antes do início em: {linha}")
        atual.append({"faixa": faixa, "palavras": [{"texto": p} for p in (m[3] if m else linha).split()]})
    return blocos


def tempos_da_faixa(linha):
    """Divide o tempo da linha por igual entre as sílabas."""
    ini, fim = linha["faixa"]
    contas = [p["texto"].count("|") + 1 for p in linha["palavras"]]
    passo, k = (fim - ini) / sum(contas), 0
    for p, n in zip(linha["palavras"], contas):
        p["tempos"] = [ini + passo * k, ini + passo * (k + n)]
        k += n


def tempos_da_transcricao(palavras, ouvidas):
    """Casa a letra com o que a transcrição ouviu; o que ela errou fica entre as vizinhas."""
    a, b = [limpa(p["texto"]) for p in palavras], [limpa(o["word"]) for o in ouvidas]
    for m in difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks():
        for i in range(m.size):
            o = ouvidas[m.b + i]
            palavras[m.a + i]["tempos"] = [float(o["start"]), float(o["end"])]
    achadas = [i for i, p in enumerate(palavras) if "tempos" in p]
    if not achadas:
        sys.exit("Erro: nenhuma palavra da letra apareceu na transcrição")
    i = 0
    while i < len(palavras):
        if "tempos" in palavras[i]:
            i += 1
            continue
        j = i
        while j < len(palavras) and "tempos" not in palavras[j]:
            j += 1
        n = j - i
        ini = palavras[i - 1]["tempos"][1] if i else max(0, palavras[j]["tempos"][0] - 0.4 * n)
        fim = palavras[j]["tempos"][0] if j < len(palavras) else ini + 0.4 * n
        fim = max(fim, ini)
        for k in range(n):
            palavras[i + k]["tempos"] = [ini + (fim - ini) * k / n, ini + (fim - ini) * (k + 1) / n]
        i = j
    for p, q in zip(palavras, palavras[1:]):  # transcrição às vezes sobrepõe palavras
        q["tempos"][0] = max(q["tempos"][0], p["tempos"][0])
        p["tempos"][1] = max(p["tempos"][0], min(p["tempos"][1], q["tempos"][0]))
        q["tempos"][1] = max(q["tempos"])
    faltam = len(palavras) - len(achadas)
    if faltam:
        print(f"Aviso: {faltam} de {len(palavras)} palavras não foram reconhecidas; o tempo delas é estimado. Confira:")
        print("  " + ", ".join(palavras[i]["texto"].replace("|", "") for i in range(len(palavras)) if i not in achadas))


def main():
    ap = argparse.ArgumentParser(description="Monta o letra.json do karaokê.")
    ap.add_argument("texto", type=Path)
    ap.add_argument("saida", type=Path)
    ap.add_argument("--palavras", type=Path, help="JSON da transcrição com word, start e end")
    a = ap.parse_args()
    blocos = ler_texto(a.texto.read_text("utf-8"))
    linhas = [l for b in blocos for l in b]
    if a.palavras:
        dados = json.loads(a.palavras.read_text("utf-8"))
        ouvidas = dados["words"] if isinstance(dados, dict) else dados
        tempos_da_transcricao([p for l in linhas for p in l["palavras"]], ouvidas)
    for l in linhas:
        if l["faixa"]:  # tempo marcado à mão vale mais que o da transcrição
            tempos_da_faixa(l)
        elif not a.palavras:
            sys.exit("Erro: falta o tempo [início-fim] na linha: " + " ".join(p["texto"] for p in l["palavras"]))
    saida = {"blocos": [{"linhas": [[{"texto": p["texto"], "tempos": [round(t, 3) for t in p["tempos"]]}
                                     for p in l["palavras"]] for l in b]} for b in blocos]}
    # Uma palavra por linha: fica fácil de ajustar à mão
    def compacta(m):
        tempos = " ".join(m[2].split())
        return f'{{"texto": {m[1]}, "tempos": [{tempos}]}}'
    txt = json.dumps(saida, ensure_ascii=False, indent=1)
    txt = re.sub(r'\{\s*"texto": (".*?"),\s*"tempos": \[\s*([^\]]*?)\s*\]\s*\}', compacta, txt)
    a.saida.write_text(txt + "\n", "utf-8")
    print(f"Pronto: {a.saida} ({len(blocos)} blocos, {len(linhas)} linhas)")


if __name__ == "__main__":
    main()

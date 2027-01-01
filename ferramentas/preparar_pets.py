"""Reduz as animações dos companheiros do Tokibi Desktop para o tamanho usado no Planner.

Uso: python preparar_pets.py <pasta media/companheiro do Tokibi Desktop> <pasta de destino>
Lê `<forma>/sheet/animacoes/<acao>.webp` e grava `<destino>/<forma>/<acao>.webp`. Os originais não mudam.
"""
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image, ImageSequence

LADO = 192  # Lado do quadro em pixels.
LADO_DO_PALCO = 256  # O mesmo das ações que aparecem grandes na tela do companheiro.
ACOES_DO_PALCO = {"parado", "carinho", "comemorando", "nascendo"}
MAXIMO_DE_QUADROS = 12  # Acima disso, pula um quadro sim, um não, e dobra o tempo do que ficou.
ACOES = ["parado", "comemorando", "dormir", "modo-foco", "esperando", "carinho", "deu-erro", "fraquinho", "andar-direita"]
ACOES_DO_OVO = ["parado", "balancar", "carinho", "nascendo", "acordado", "deu-erro", "pegou-chuva"]


def reduzir(origem: Path, destino: Path) -> int:
    """Reduz uma animação e devolve o tamanho final em bytes."""
    imagem = Image.open(origem)
    quadros, tempos = [], []
    lado = LADO_DO_PALCO if destino.stem in ACOES_DO_PALCO else LADO
    # Percorre todos os quadros do arquivo e guarda cada um já no tamanho final, com o tempo dele.
    for quadro in ImageSequence.Iterator(imagem):
        quadros.append(quadro.convert("RGBA").resize((lado, lado), Image.LANCZOS))
        tempos.append(quadro.info.get("duration", 100))
    if len(quadros) > MAXIMO_DE_QUADROS:
        tempos = [sum(tempos[i:i + 2]) for i in range(0, len(tempos), 2)]
        quadros = quadros[::2]
    destino.parent.mkdir(parents=True, exist_ok=True)
    quadros[0].save(destino, save_all=True, append_images=quadros[1:], duration=tempos, loop=0, quality=60, method=4)
    return destino.stat().st_size


def main() -> None:
    fonte, alvo = Path(sys.argv[1]), Path(sys.argv[2])
    trabalhos = []
    # Junta as ações que cada forma tem; ovos têm uma lista própria porque ainda não têm braços.
    for pasta in sorted(p for p in fonte.iterdir() if (p / "sheet/animacoes").is_dir()):
        for acao in (ACOES_DO_OVO if pasta.name.startswith("ovo") else ACOES):
            origem = pasta / "sheet/animacoes" / f"{acao}.webp"
            destino = alvo / pasta.name / f"{acao}.webp"
            if origem.exists():
                trabalhos.append((origem, destino))
    with ProcessPoolExecutor() as fila:
        total = sum(fila.map(reduzir, *zip(*trabalhos))) if trabalhos else 0
    print(f"{len(trabalhos)} animações, {total / 1e6:.1f} MB")


if __name__ == "__main__":
    main()

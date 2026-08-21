from pathlib import Path

from PIL import Image


SOURCE = Path("/home/ubuntu/webdev-static-assets/nexa-chat-icon.png")
TARGETS = [
    Path("/home/ubuntu/nexa-chat/assets/images/icon.png"),
    Path("/home/ubuntu/nexa-chat/assets/images/splash-icon.png"),
    Path("/home/ubuntu/nexa-chat/assets/images/favicon.png"),
    Path("/home/ubuntu/nexa-chat/assets/images/android-icon-foreground.png"),
]


def optimize_icon() -> None:
    with Image.open(SOURCE) as source:
        image = source.convert("RGBA")
        image.thumbnail((512, 512), Image.Resampling.LANCZOS)
        for target in TARGETS:
            image.save(target, format="PNG", optimize=True, compress_level=9)
            print(f"Optimized {target.name}: {target.stat().st_size} bytes")


if __name__ == "__main__":
    optimize_icon()

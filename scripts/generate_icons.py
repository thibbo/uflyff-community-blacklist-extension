"""Generate extension icons (red flag on dark background)."""
import struct
import zlib
import os

def create_png(size, path):
    """Minimal PNG writer - red flag shape on #1f2937 background."""
    width = height = size
    pixels = []

    for y in range(height):
        row = []
        for x in range(width):
            cx, cy = size / 2, size / 2
            # Flag pole + flag area
            if x < size * 0.25 and abs(x - size * 0.2) < size * 0.06:
                row.extend([0xef, 0x44, 0x44, 255])  # red pole
            elif size * 0.25 <= x < size * 0.75 and size * 0.15 <= y <= size * 0.55:
                row.extend([0xef, 0x44, 0x44, 255])  # red flag
            else:
                row.extend([0x1f, 0x29, 0x37, 255])  # dark bg
        pixels.append(bytes([0]) + bytes(row))

    raw_data = b"".join(pixels)

    def chunk(tag, data):
        c = tag + data
        crc = struct.pack(">I", zlib.crc32(c) & 0xFFFFFFFF)
        return struct.pack(">I", len(data)) + c + crc

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", ihdr)
    png += chunk(b"IDAT", zlib.compress(raw_data))
    png += chunk(b"IEND", b"")

    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(png)
    print(f"Created {path}")

if __name__ == "__main__":
    base = os.path.join(os.path.dirname(__file__), "..", "extension", "icons")
    for s in [16, 48, 128]:
        create_png(s, os.path.join(base, f"icon{s}.png"))

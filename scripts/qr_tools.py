#!/usr/bin/env python3
"""QR code generator and OpenCV verification tool for BKRent V3."""

from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

DEFAULT_URL = "https://studyek.github.io/bkrent-v3/"
DEFAULT_OUTPUT = "public/qr-bkrent-v3.png"
MIN_SIZE_PX = 600
TARGET_SIZE_PX = 800
QUIET_ZONE_MODULES = 4


def resolve_output_path(raw_output: str) -> Path:
    path = Path(raw_output)
    if path.is_absolute():
        return path
    cwd_path = Path.cwd() / path
    if cwd_path.parent.exists():
        return cwd_path
    repo_root = Path(__file__).resolve().parent.parent
    return repo_root / path


def generate_qr(url: str, output_path: Path) -> tuple[int, int]:
    try:
        import qrcode
    except ImportError as exc:
        raise RuntimeError(
            "Missing 'qrcode' package. Install it with: pip install qrcode"
        ) from exc

    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=1,
        border=QUIET_ZONE_MODULES,
    )
    qr.add_data(url)
    qr.make(fit=True)

    total_modules = qr.modules_count + (QUIET_ZONE_MODULES * 2)
    box_size = max(16, math.ceil(TARGET_SIZE_PX / total_modules))
    qr.box_size = box_size

    img = qr.make_image(fill_color="black", back_color="white").convert("RGB")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    img.save(output_path, format="PNG", optimize=True)
    return img.size  # (width, height)


def verify_qr(expected_url: str, output_path: Path) -> tuple[int, int, str]:
    try:
        import cv2
    except ImportError as exc:
        raise RuntimeError(
            "Missing 'opencv-python' (cv2) package. Install it with: pip install opencv-python"
        ) from exc

    if not output_path.is_file():
        raise FileNotFoundError(f"QR image not found: {output_path}")

    img = cv2.imread(str(output_path))
    if img is None:
        raise ValueError(f"Failed to read QR image with OpenCV: {output_path}")

    height, width = img.shape[:2]
    if width < MIN_SIZE_PX or height < MIN_SIZE_PX:
        raise ValueError(
            f"QR image dimensions {width}x{height} are below minimum {MIN_SIZE_PX}x{MIN_SIZE_PX}"
        )

    detector = cv2.QRCodeDetector()
    decoded, points, _ = detector.detectAndDecode(img)
    if points is None or not decoded:
        raise ValueError(f"cv2.QRCodeDetector failed to decode QR code from {output_path}")

    if decoded != expected_url:
        raise ValueError(
            f"Decoded QR URL mismatch: expected {expected_url!r}, got {decoded!r}"
        )

    return width, height, decoded


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Generate and verify the BKRent V3 presentation QR code."
    )
    parser.add_argument(
        "--generate",
        action="store_true",
        help="Generate the QR PNG image.",
    )
    parser.add_argument(
        "--verify",
        action="store_true",
        help="Verify the QR PNG image using cv2.QRCodeDetector().",
    )
    parser.add_argument(
        "--url",
        default=DEFAULT_URL,
        help=f"Target URL to encode/verify (default: {DEFAULT_URL}).",
    )
    parser.add_argument(
        "--output",
        default=DEFAULT_OUTPUT,
        help=f"Output PNG path (default: {DEFAULT_OUTPUT}).",
    )
    args = parser.parse_args(argv)
    if not args.generate and not args.verify:
        parser.error("Specify at least one of --generate or --verify.")
    return args


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    output_path = resolve_output_path(args.output)

    try:
        if args.generate:
            width, height = generate_qr(args.url, output_path)
            print(f"[generate] OK: {output_path} ({width}x{height} px) -> {args.url}")

        if args.verify:
            width, height, decoded = verify_qr(args.url, output_path)
            print(
                f"[verify] OK: {output_path} ({width}x{height} px) decoded == {decoded}"
            )
    except Exception as exc:
        print(f"[error] {exc}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())

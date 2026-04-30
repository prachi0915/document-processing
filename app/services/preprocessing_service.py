"""
app/services/preprocessing_service.py
──────────────────────────────────────
Modular image preprocessing pipeline using OpenCV.

Steps (applied in order):
  1. Grayscale conversion
  2. Noise removal (Gaussian blur)
  3. Thresholding (adaptive or binary OTSU)
  4. Upscale resize to improve OCR resolution
  5. Deskew — rotates image to nearest upright orientation

Each step is a standalone function so the pipeline can be
tailored per document type.
"""
import io
import logging
import math
from typing import Optional

import cv2
import numpy as np
from PIL import Image

logger = logging.getLogger(__name__)


# ── Individual preprocessing steps ───────────────────────────────────────────

def to_grayscale(img: np.ndarray) -> np.ndarray:
    """Convert a BGR / BGRA image to grayscale."""
    if len(img.shape) == 2:
        logger.debug("Image is already grayscale – skipping conversion.")
        return img
    if img.shape[2] == 4:
        img = cv2.cvtColor(img, cv2.COLOR_BGRA2BGR)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    logger.debug("Grayscale conversion: (%d, %d) → single-channel", img.shape[1], img.shape[0])
    return gray


def remove_noise(img: np.ndarray, method: str = "gaussian", ksize: int = 3) -> np.ndarray:
    """
    Apply blurring to reduce high-frequency noise.

    Args:
        img:    Grayscale numpy array.
        method: 'gaussian' (standard) or 'median' (excellent for salt-and-pepper noise).
        ksize:  Kernel size (must be odd).
    """
    if ksize % 2 == 0:
        ksize += 1
    
    if method == "median":
        processed = cv2.medianBlur(img, ksize)
        logger.debug("Median blur applied with kernel size %d", ksize)
    else:
        processed = cv2.GaussianBlur(img, (ksize, ksize), 0)
        logger.debug("Gaussian blur applied with kernel size %d", ksize)
    
    return processed


def enhance_contrast(img: np.ndarray, clip_limit: float = 2.0, tile_grid_size: int = 8) -> np.ndarray:
    """
    Apply CLAHE (Contrast Limited Adaptive Histogram Equalization).
    Optimizes contrast especially in images with uneven lighting.
    """
    clahe = cv2.createCLAHE(clipLimit=clip_limit, tileGridSize=(tile_grid_size, tile_grid_size))
    enhanced = clahe.apply(img)
    logger.debug("CLAHE contrast enhancement applied (clip=%0.1f, grid=%d)", clip_limit, tile_grid_size)
    return enhanced


def apply_threshold(
    img: np.ndarray,
    method: str = "adaptive",
    block_size: int = 11,
    c_value: int = 2,
) -> np.ndarray:
    """
    Binarise the image using the chosen thresholding method.

    Args:
        img:        Grayscale numpy array (after noise removal).
        method:     'adaptive' (recommended for uneven lighting)
                    or 'otsu' (global; best for clean scans).
        block_size: Neighbourhood size for adaptive threshold (must be odd, ≥3).
        c_value:    Constant subtracted from the mean for adaptive threshold.
    """
    if method == "adaptive":
        thresh = cv2.adaptiveThreshold(
            img,
            255,
            cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
            cv2.THRESH_BINARY,
            block_size,
            c_value,
        )
        logger.debug("Adaptive thresholding applied (block=%d, c=%d)", block_size, c_value)
    else:  # fallback: Otsu's global threshold
        _, thresh = cv2.threshold(img, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        logger.debug("Otsu thresholding applied")
    return thresh


def resize_image(
    img: np.ndarray,
    scale_factor: float = 2.0,
    min_width: int = 1000,
) -> np.ndarray:
    """
    Upscale the image to improve OCR accuracy on low-res inputs.

    The image is only enlarged – never shrunk – to avoid halving resolution.

    Args:
        img:          Numpy array.
        scale_factor: Multiplier applied when width < min_width.
        min_width:    Skip resizing if the image is already wide enough.
    """
    h, w = img.shape[:2]
    if w >= min_width:
        logger.debug("Image width %d ≥ %d – resize skipped.", w, min_width)
        return img
    new_w = int(w * scale_factor)
    new_h = int(h * scale_factor)
    resized = cv2.resize(img, (new_w, new_h), interpolation=cv2.INTER_CUBIC)
    logger.debug("Image resized from (%d, %d) to (%d, %d)", w, h, new_w, new_h)
    return resized


def _compute_skew_angle(img: np.ndarray) -> float:
    """
    Estimate the skew angle of a binary or grayscale image.

    Uses the Hough line transform on detected edges.
    Returns an angle in degrees in the range (-45, 45).
    """
    edges = cv2.Canny(img, 50, 150, apertureSize=3)
    lines = cv2.HoughLinesP(
        edges,
        rho=1,
        theta=np.pi / 180,
        threshold=100,
        minLineLength=100,
        maxLineGap=10,
    )
    if lines is None:
        logger.debug("No Hough lines found – skew angle assumed 0°")
        return 0.0

    angles: list[float] = []
    for line in lines:
        x1, y1, x2, y2 = line[0]
        if x2 - x1 == 0:
            continue
        angle = math.degrees(math.atan2(y2 - y1, x2 - x1))
        # Only trust near-horizontal lines for skew estimation
        if -45 < angle < 45:
            angles.append(angle)

    if not angles:
        return 0.0
    median_angle = float(np.median(angles))
    logger.debug("Estimated skew angle: %.2f°", median_angle)
    return median_angle


def deskew(img: np.ndarray, max_angle: float = 30.0) -> np.ndarray:
    """
    Correct document skew by rotating the image to the nearest upright
    orientation.

    Args:
        img:       Grayscale or binary numpy array.
        max_angle: Safety clamp – don't rotate if angle exceeds this value
                   (indicates the heuristic failed).
    """
    angle = _compute_skew_angle(img)
    if abs(angle) > max_angle:
        logger.warning(
            "Skew angle %.2f° exceeds safety clamp %g° – skipping deskew.",
            angle,
            max_angle,
        )
        return img
    if abs(angle) < 0.5:
        logger.debug("Skew angle %.2f° is negligible – skipping rotation.", angle)
        return img

    h, w = img.shape[:2]
    # Use float for the center to avoid 1px rounding shifts
    centre = (w / 2.0, h / 2.0)
    # Corrected: rotate by NEGATIVE angle to straighten the slant
    rotation_matrix = cv2.getRotationMatrix2D(centre, -angle, 1.0)
    deskewed = cv2.warpAffine(
        img,
        rotation_matrix,
        (w, h),
        flags=cv2.INTER_CUBIC,
        borderMode=cv2.BORDER_REPLICATE,
    )
    logger.debug("Image deskewed by %.2f°", angle)
    return deskewed


# ── Pipeline orchestrator ─────────────────────────────────────────────────────

class PreprocessingConfig:
    """
    Centralised configuration for the preprocessing pipeline.

    All fields are optional so callers can toggle individual steps.
    """
    def __init__(
        self,
        *,
        enable_grayscale: bool = True,
        enable_contrast_enhancement: bool = True,
        clahe_clip_limit: float = 2.0,
        enable_noise_removal: bool = True,
        denoise_method: str = "gaussian",  # "gaussian" | "median"
        blur_ksize: int = 3,
        enable_threshold: bool = True,
        threshold_method: str = "adaptive",   # "adaptive" | "otsu"
        threshold_block_size: int = 11,
        threshold_c: int = 2,
        enable_resize: bool = True,
        scale_factor: float = 2.0,
        min_width: int = 1000,
        enable_deskew: bool = True,
        max_skew_angle: float = 30.0,
    ):
        self.enable_grayscale = enable_grayscale
        self.enable_contrast_enhancement = enable_contrast_enhancement
        self.clahe_clip_limit = clahe_clip_limit
        self.enable_noise_removal = enable_noise_removal
        self.denoise_method = denoise_method
        self.blur_ksize = blur_ksize
        self.enable_threshold = enable_threshold
        self.threshold_method = threshold_method
        self.threshold_block_size = threshold_block_size
        self.threshold_c = threshold_c
        self.enable_resize = enable_resize
        self.scale_factor = scale_factor
        self.min_width = min_width
        self.enable_deskew = enable_deskew
        self.max_skew_angle = max_skew_angle


# A sensible default shared across the codebase
DEFAULT_CONFIG = PreprocessingConfig()


def preprocess_image(
    pil_image: Image.Image,
    config: Optional[PreprocessingConfig] = None,
) -> tuple[Image.Image, dict]:
    """
    Run the full preprocessing pipeline on a PIL Image.

    Args:
        pil_image: Input image (any mode – converted internally).
        config:    Pipeline settings; uses DEFAULT_CONFIG when omitted.

    Returns:
        A tuple of (Preprocessed PIL Image, Transformation metadata dict).
    """
    if config is None:
        config = DEFAULT_CONFIG

    orig_w, orig_h = pil_image.size
    logger.info(
        "Preprocessing image: size=(%d, %d) mode=%s",
        orig_w, orig_h,
        pil_image.mode,
    )

    # Metadata to track for coordinate mapping
    meta = {
        "original_size": [orig_w, orig_h],
        "processed_size": [orig_w, orig_h],
        "scale_factor": 1.0,
        "deskew_angle": 0.0,
        "rotation_center": [orig_w // 2, orig_h // 2]
    }

    # Convert PIL → numpy (BGR for OpenCV)
    img_np = np.array(pil_image.convert("RGB"))
    img_cv = cv2.cvtColor(img_np, cv2.COLOR_RGB2BGR)

    # ── Step 1: Grayscale ────────────────────────────────────────────────────
    if config.enable_grayscale:
        img_cv = to_grayscale(img_cv)

    # ── Step 2: Contrast Enhancement ─────────────────────────────────────────
    if config.enable_contrast_enhancement:
        # Ensure grayscale for CLAHE
        if len(img_cv.shape) == 3:
            img_cv = cv2.cvtColor(img_cv, cv2.COLOR_BGR2GRAY)
        img_cv = enhance_contrast(img_cv, clip_limit=config.clahe_clip_limit)

    # ── Step 3: Resize (before noise/thresh so we work with more pixels) ─────
    if config.enable_resize:
        h, w = img_cv.shape[:2]
        if w < config.min_width:
            meta["scale_factor"] = config.scale_factor
            img_cv = resize_image(
                img_cv,
                scale_factor=config.scale_factor,
                min_width=config.min_width,
            )
            h_new, w_new = img_cv.shape[:2]
            meta["processed_size"] = [w_new, h_new]
            meta["rotation_center"] = [w_new // 2, h_new // 2]

    # ── Step 4: Noise removal ────────────────────────────────────────────────
    if config.enable_noise_removal:
        img_cv = remove_noise(img_cv, method=config.denoise_method, ksize=config.blur_ksize)

    # ── Step 5: Thresholding ─────────────────────────────────────────────────
    if config.enable_threshold:
        # Ensure image is grayscale before thresholding
        if len(img_cv.shape) == 3:
            img_cv = cv2.cvtColor(img_cv, cv2.COLOR_BGR2GRAY)
        img_cv = apply_threshold(
            img_cv,
            method=config.threshold_method,
            block_size=config.threshold_block_size,
            c_value=config.threshold_c,
        )

    # ── Step 6: Deskew ───────────────────────────────────────────────────────
    if config.enable_deskew:
        # Need grayscale for Canny / Hough
        gray_for_deskew = (
            img_cv
            if len(img_cv.shape) == 2
            else cv2.cvtColor(img_cv, cv2.COLOR_BGR2GRAY)
        )
        angle = _compute_skew_angle(gray_for_deskew)
        if abs(angle) <= config.max_skew_angle and abs(angle) >= 0.5:
            # We save -angle because that's what cv2.getRotationMatrix2D uses as the forward transform
            meta["deskew_angle"] = -angle
            img_cv = deskew(gray_for_deskew, max_angle=config.max_skew_angle)

    logger.info(
        "Preprocessing complete: output shape=%s", img_cv.shape
    )

    # Convert back to PIL Image (Tesseract accepts 'L' or 'RGB')
    if len(img_cv.shape) == 2:
        processed_pil = Image.fromarray(img_cv, mode="L")
    else:
        processed_pil = Image.fromarray(cv2.cvtColor(img_cv, cv2.COLOR_BGR2RGB))
    
    return processed_pil, meta


def pil_image_from_bytes(data: bytes) -> Image.Image:
    """Load a PIL Image from raw bytes."""
    return Image.open(io.BytesIO(data))

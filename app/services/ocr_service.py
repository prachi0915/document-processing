import io
import logging
import sys
import math
from pathlib import Path
from abc import ABC, abstractmethod
from typing import Optional, Dict, Any, List

import pytesseract
from PIL import Image

from app.services.preprocessing_service import (
    PreprocessingConfig,
    DEFAULT_CONFIG,
    preprocess_image,
)
from app.config.settings import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

class OCREngine(ABC):
    """Abstract base class for OCR engines."""
    
    @abstractmethod
    def extract_text(self, pil_image: Image.Image, label: str = "image") -> str:
        pass

    @abstractmethod
    def extract_metadata(self, pil_image: Image.Image) -> Dict[str, Any]:
        pass

class TesseractEngine(OCREngine):
    """Legacy OCR engine using Tesseract."""
    
    def __init__(self):
        self.lang = settings.tesseract_lang
        self.config = "--oem 3 --psm 3"
        self._configure_tesseract()

    def _configure_tesseract(self) -> None:
        if sys.platform != "win32":
            return
        candidates = [
            r"C:\Program Files\Tesseract-OCR\tesseract.exe",
            r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
        ]
        for path in candidates:
            if Path(path).exists():
                pytesseract.pytesseract.tesseract_cmd = path
                return

    def extract_text(self, pil_image: Image.Image, label: str = "image") -> str:
        # Preprocess first
        processed_image, _ = preprocess_image(pil_image)
        text = pytesseract.image_to_string(processed_image, lang=self.lang, config=self.config).strip()
        return text

    def extract_metadata(self, pil_image: Image.Image) -> Dict[str, Any]:
        processed_image, meta = preprocess_image(pil_image)
        data = pytesseract.image_to_data(processed_image, lang=self.lang, config=self.config, output_type=pytesseract.Output.DICT)
        
        # Calculate summary confidence
        confidences = [int(c) for c in data['conf'] if int(c) != -1]
        avg_conf = sum(confidences) / len(confidences) if confidences else 0
        data['summary'] = {'average_confidence': avg_conf, 'word_count': len(confidences)}
        
        return self._map_ocr_data_to_original(data, meta)

    def _map_ocr_data_to_original(self, data: dict, meta: dict) -> dict:
        # (Existing mapping logic remains same)
        angle_rad = math.radians(-meta["deskew_angle"])
        cos_a = math.cos(angle_rad); sin_a = math.sin(angle_rad)
        cx, cy = meta["rotation_center"]; scale = meta["scale_factor"]

        for i in range(len(data['left'])):
            px = data['left'][i] + data['width'][i] / 2; py = data['top'][i] + data['height'][i] / 2
            rel_px = px - cx; rel_py = py - cy
            rx = rel_px * cos_a - rel_py * sin_a + cx; ry = rel_px * sin_a + rel_py * cos_a + cy
            data['left'][i] = int((rx / scale) - (data['width'][i] / 2 / scale))
            data['top'][i] = int((ry / scale) - (data['height'][i] / 2 / scale))
            data['width'][i], data['height'][i] = int(data['width'][i] / scale), int(data['height'][i] / scale)
        return data

class PaddleOCREngine(OCREngine):
    """High-performance modern OCR engine using PaddleOCR."""
    
    def __init__(self):
        try:
            from paddleocr import PaddleOCR
            self.engine = PaddleOCR(use_angle_cls=True, lang=settings.paddle_lang, show_log=False)
            logger.info("PaddleOCR engine initialized successfully.")
        except ImportError:
            logger.error("PaddleOCR library not found. Run 'pip install paddleocr paddlepaddle'")
            self.engine = None

    def extract_text(self, pil_image: Image.Image, label: str = "image") -> str:
        if not self.engine:
            return "ERROR: PaddleOCR not installed."
        
        # Convert PIL to CV2 format
        import numpy as np
        import cv2
        img = cv2.cvtColor(np.array(pil_image), cv2.COLOR_RGB2BGR)
        
        result = self.engine.ocr(img, cls=True)
        if not result or not result[0]:
            return ""
        
        # Format results (Paddle returns [ [[box], (text, conf)], ... ])
        lines = [line[1][0] for line in result[0]]
        return "\n".join(lines)

    def extract_metadata(self, pil_image: Image.Image) -> Dict[str, Any]:
        # Implementation for bounding boxes using Paddle format
        if not self.engine: return {}
        import numpy as np
        import cv2
        img = cv2.cvtColor(np.array(pil_image), cv2.COLOR_RGB2BGR)
        result = self.engine.ocr(img, cls=True)
        
        # Map to unified metadata format
        metadata = {'left': [], 'top': [], 'width': [], 'height': [], 'text': [], 'conf': []}
        if result and result[0]:
            for line in result[0]:
                box = line[0] # [[x,y], [x,y], [x,y], [x,y]]
                metadata['left'].append(int(box[0][0]))
                metadata['top'].append(int(box[0][1]))
                metadata['width'].append(int(box[1][0] - box[0][0]))
                metadata['height'].append(int(box[2][1] - box[1][1]))
                metadata['text'].append(line[1][0])
                metadata['conf'].append(int(line[1][1] * 100))
        
        return metadata

def get_ocr_engine() -> OCREngine:
    """Factory function to get the configured OCR engine."""
    engine_type = settings.local_ocr_engine.upper()
    if engine_type == "PADDLE":
        return PaddleOCREngine()
    return TesseractEngine()

# ── Public API ────────────────────────────────────────────────────────────────

def extract_text(
    data: bytes,
    filename: Optional[str] = None,
    *,
    config: Optional[PreprocessingConfig] = None,
) -> str:
    engine = get_ocr_engine()
    if _is_pdf(data):
        return extract_text_from_pdf_bytes(data, engine=engine)
    
    pil_image = Image.open(io.BytesIO(data))
    return engine.extract_text(pil_image)

def extract_ocr_metadata(
    data: bytes,
    filename: Optional[str] = None,
) -> dict:
    engine = get_ocr_engine()
    if _is_pdf(data):
        # Process first page for metadata
        import fitz
        pdf = fitz.open(stream=data, filetype="pdf")
        page = pdf.load_page(0)
        pix = page.get_pixmap(matrix=fitz.Matrix(2.0, 2.0))
        pil_image = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
        pdf.close()
        return engine.extract_metadata(pil_image)
    
    pil_image = Image.open(io.BytesIO(data))
    return engine.extract_metadata(pil_image)

def extract_text_from_pdf_bytes(data: bytes, engine: OCREngine) -> str:
    import fitz
    texts = []
    pdf = fitz.open(stream=data, filetype="pdf")
    try:
        for p in range(len(pdf)):
            pix = pdf[p].get_pixmap(matrix=fitz.Matrix(2.0, 2.0))
            pil = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
            texts.append(engine.extract_text(pil))
    finally: pdf.close()
    return "\n\n".join(texts)

def _is_pdf(data: bytes) -> bool:
    return data[:4] == b"%PDF"

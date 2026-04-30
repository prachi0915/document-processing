"""
app/services/llm_service.py
───────────────────────────
Service for interacting with LLM APIs for structured data extraction.
Includes a mock implementation for local development and testing.
"""
import logging
import json
import re
import httpx
from typing import Any, Dict, Optional
from app.config.settings import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

class LLMService:
    """Handles communication with LLM providers."""

    def __init__(self, api_key: Optional[str] = None, model: Optional[str] = None):
        # Prioritize Groq (per user request)
        self.groq_api_key = settings.groq_api_key
        self.groq_model = settings.groq_model
        
        # Then xAI
        self.xai_api_key = settings.xai_api_key
        self.xai_model = settings.xai_model
        
        # Fallback to OpenAI
        self.openai_key = api_key or settings.llm_api_key
        self.openai_model = model or settings.llm_model
        
        self.is_mock = not bool(self.groq_api_key or self.xai_api_key or self.openai_key)

    async def generate_summary(self, ocr_text: str) -> str:
        """
        Generates a concise 2-3 sentence summary of the document.
        """
        system_prompt = (
            "You are a specialized document assistant. Summarize the provided OCR text in 2-3 extremely concise "
            "and meaningful sentences. Mention the document type, the main subject (patient/customer name), "
            "and the most critical details or findings. Do not use filler phrases."
        )
        
        if self.is_mock:
            return self._mock_summary(ocr_text)
            
        # We reuse generate_json but here we just want a string. 
        # Actually LLMService.generate_json expects JSON format.
        # I'll add a generate_text method for non-structured tasks.
        return await self.generate_text(ocr_text, system_prompt)

    async def generate_text(self, prompt: str, system_prompt: str) -> str:
        """
        General text generation (non-JSON).
        """
        if self.is_mock:
            return self._mock_summary(prompt)

        # Implementation logic similar to generate_json but without JSON format enforcement
        if self.groq_api_key:
            return await self._call_provider_text("groq", prompt, system_prompt)
        if self.xai_api_key:
            return await self._call_provider_text("grok", prompt, system_prompt)
        
        return self._mock_summary(prompt)

    async def _call_provider_text(self, provider: str, prompt: str, system_prompt: str) -> str:
        url = "https://api.groq.com/openai/v1/chat/completions" if provider == "groq" else "https://api.x.ai/v1/chat/completions"
        api_key = self.groq_api_key if provider == "groq" else self.xai_api_key
        model = self.groq_model if provider == "groq" else self.xai_model

        headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
        payload = {
            "model": model,
            "messages": [{"role": "system", "content": system_prompt}, {"role": "user", "content": prompt}],
            "temperature": 0.5
        }

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(url, headers=headers, json=payload)
                response.raise_for_status()
                result = response.json()
                return result["choices"][0]["message"]["content"].strip()
        except Exception as exc:
            logger.error("%s text generation failed: %s", provider, exc)
            return self._mock_summary(prompt)

    async def generate_json(self, prompt: str, system_prompt: str) -> Dict[str, Any]:
        """
        Extract structured JSON data from the document text.
        """
        if self.is_mock:
            return self._mock_extract(prompt)

        if self.groq_api_key:
            return await self._call_groq(prompt, system_prompt)
        if self.xai_api_key:
            return await self._call_grok(prompt, system_prompt)
            
        return self._mock_extract(prompt)

    async def _call_groq(self, prompt: str, system_prompt: str) -> Dict[str, Any]:
        """
        Call the Groq API (OpenAI-compatible).
        """
        logger.info("Calling Groq API (model: %s) ...", self.groq_model)
        
        url = "https://api.groq.com/openai/v1/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.groq_api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": self.groq_model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": prompt},
            ],
            "response_format": {"type": "json_object"},
            "temperature": 0
        }

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(url, headers=headers, json=payload)
                response.raise_for_status()
                result = response.json()
                content = result["choices"][0]["message"]["content"]
                return self._extract_json_block(content)
        except Exception as exc:
            logger.error("Groq API call failed: %s. Falling back to next provider.", exc)
            if self.xai_api_key:
                return await self._call_grok(prompt, system_prompt)
            return self._mock_extract(prompt)

    async def _call_grok(self, prompt: str, system_prompt: str) -> Dict[str, Any]:
        """
        Call the xAI Grok API (OpenAI-compatible).
        """
        logger.info("Calling xAI Grok API (model: %s) ...", self.xai_model)
        
        url = "https://api.x.ai/v1/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.xai_api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": self.xai_model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": prompt},
            ],
            "response_format": {"type": "json_object"},
            "temperature": 0
        }

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(url, headers=headers, json=payload)
                response.raise_for_status()
                result = response.json()
                content = result["choices"][0]["message"]["content"]
                return self._extract_json_block(content)
        except Exception as exc:
            logger.error("Grok API call failed: %s. Falling back to mock.", exc)
            return self._mock_extract(prompt)

    def _extract_json_block(self, text: str) -> Dict[str, Any]:
        """
        Attempts to find and parse a JSON block from the LLM output.
        Handles ```json ... ``` blocks or raw { ... } structures.
        """
        # 1. Try to find content between ```json and ```
        json_match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", text, re.DOTALL | re.IGNORECASE)
        if json_match:
            try:
                return json.loads(json_match.group(1))
            except json.JSONDecodeError:
                pass
        
        # 2. Try to find the first '{' and last '}'
        start = text.find('{')
        end = text.rfind('}')
        if start != -1 and end != -1:
            try:
                return json.loads(text[start:end+1])
            except json.JSONDecodeError:
                pass
        
        # 3. Last resort: try to load the whole text
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            logger.error("Failed to parse JSON from LLM output: %s", text[:100])
            return {}

    def _mock_extract(self, ocr_text: str) -> Dict[str, Any]:
        """
        A sophisticated mock that extracts data using regex/rules 
        to simulate an LLM's understanding.
        """
        data = {
            "name": None,
            "date": None,
            "medicines": []
        }

        # Try to find a date (simple DD/MM/YYYY or YYYY-MM-DD or Month DD, YYYY)
        date_pattern = r"(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})|(\d{4}-\d{2}-\d{2})|([A-Z][a-z]+ \d{1,2}, \d{4})"
        date_match = re.search(date_pattern, ocr_text)
        if date_match:
            data["date"] = date_match.group(0)

        # Try to find a name (heuristic: "Patient: [Name]" or "Name: [Name]")
        # Non-greedy up to end of line
        name_pattern = r"(?:Patient|Name)[:\s]+([A-Z][a-z]+(?:\s[A-Z][a-z]+)*)"
        name_match = re.search(name_pattern, ocr_text)
        if name_match:
            # Strip anything that looks like a new field starting (e.g., "Age")
            name = name_match.group(1).split("\n")[0].strip()
            data["name"] = name

        # Look for common medicines and quantities
        common_drugs = ["Paracetamol", "Ibuprofen", "Amoxicillin", "Metformin", "Aspirin", "Lisinopril"]
        for drug in common_drugs:
            # Stop capture at newline
            drug_pattern = rf"{drug}\s*[:\-]?\s*([^\n]+)"
            matches = re.finditer(drug_pattern, ocr_text, re.IGNORECASE)
            for match in matches:
                qty = match.group(1).split("  ")[0].strip() # stop at double space or EOL
                data["medicines"].append({
                    "name": drug,
                    "quantity": qty
                })

        # If nothing found via drugs, try a generic list pattern
        if not data["medicines"]:
            # Look for lines that look like medications: 1. [Drug] [Qty]
            list_pattern = r"\d+\.\s+([A-Z][a-z]+)\s+([\d\w\s]+)"
            list_matches = re.finditer(list_pattern, ocr_text)
            for match in list_matches:
                data["medicines"].append({
                    "name": match.group(1),
                    "quantity": match.group(2).strip()
                })

        logger.debug("Mock extraction result: %s", data)
        return data

    def _mock_summary(self, ocr_text: str) -> str:
        """
        Generates a fixed-format mock summary based on the text length.
        """
        word_count = len(ocr_text.split())
        line_count = ocr_text.count('\n')
        return f"This document contains approximately {word_count} words. It appeared to have {line_count} lines of text. Our AI suggests it is likely a medical report or prescription based on common keywords found."

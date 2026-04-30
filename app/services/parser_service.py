"""
app/services/parser_service.py
──────────────────────────────
Orchestrates structured data extraction from OCR text.
Handles prompt construction and response validation.
"""
import logging
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field, ValidationError, field_validator
import datetime
import re
import json

from app.services.llm_service import LLMService

logger = logging.getLogger(__name__)

class ExtractedField(BaseModel):
    label: str = Field(..., description="The field label or key (e.g. 'Ingredient Name')")
    value: str = Field(..., description="The extracted value")

class ExtractedSection(BaseModel):
    title: str = Field(..., description="Section title (e.g. 'Medications', 'Yield Logs')")
    records: List[List[ExtractedField]] = Field(default_factory=list, description="A list of records. Each record is a list of fields (key-value pairs).")

class StructuredExtractedData(BaseModel):
    # Core metadata
    name: Optional[str] = Field(None, description="Primary entity name")
    date: Optional[str] = Field(None, description="Primary document date (YYYY-MM-DD)")
    document_type: Optional[str] = Field(None, description="Classification of the document")
    
    # Unified Dynamic Content
    sections: List[ExtractedSection] = Field(default_factory=list, description="All data grouped into dynamic sections and record cards")
    
    # Summary field (Always useful)
    general_notes: Optional[str] = Field(None, description="Overall summary or miscellaneous insights")

    @field_validator("date")
    @classmethod
    def normalize_date(cls, v: Optional[str]) -> Optional[str]:
        if not v or v.lower() == "null" or v == "":
            return None
        
        # Remove common OCR noise from dates
        clean_v = re.sub(r"[^\d/.-]", "", v).strip()
        
        # Try common formats
        formats = [
            "%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y", "%d-%m-%Y", "%Y/%m/%d", "%b %d, %Y"
        ]
        for fmt in formats:
            try:
                dt = datetime.datetime.strptime(clean_v, fmt)
                return dt.strftime("%Y-%m-%d")
            except ValueError:
                continue
        
        return v 

SYSTEM_PROMPT = """
You are a highly versatile and accurate document extraction engine. 
Everything you extract must follow a UNIFIED DYNAMIC STRUCTURE based on Sections, Records, and Fields.

CORE METADATA:
- document_type: Best classification (e.g., "Invoice", "Meeting Minutes", "Contract", "Resume", "Research Paper").
- name: Primary entity (e.g., Company, Person, or Institution).
- date: Primary date of the document (YYYY-MM-DD).

UNIFIED DYNAMIC FORMAT:
Your primary output is a list of 'sections'. Each section has a 'title' and a list of 'records'.
- Each 'record' is a list of 'fields' (label and value).
- If a section has only one row of information, it has one record.
- If a section is a list or a table, each entry/row is a separate record within the same section.

RULES:
- DIVIDE EACH CELL INTO FIELDS: Every discrete value (e.g., Unit Price, Quantity, Clause ID) must be a separate field.
- NO EXCEPTIONS: Everything must go into the 'sections' array.
- LOGICAL TITLES: Use headings or natural divisions from the document as section titles.

EXAMPLE STRUCTURE:
{
  "document_type": "Service Invoice",
  "name": "Global Tech Corp",
  "date": "2024-05-15",
  "sections": [
    {
      "title": "Billed Services",
      "records": [
        [ {"label": "Description", "value": "Cloud Hosting"}, {"label": "Cost", "value": "$500.00"} ],
        [ {"label": "Description", "value": "Support Fee"}, {"label": "Cost", "value": "$50.00"} ]
      ]
    }
  ]
}
"""

USER_PROMPT_TEMPLATE = """
OCR TEXT START:
{ocr_text}
OCR TEXT END.

{error_hint}

Extract the structured JSON now.
"""

class ExtractParserService:
    """Service to handle the logic of parsing OCR text via LLM."""

    def __init__(self, llm_service: Optional[LLMService] = None):
        self.llm = llm_service or LLMService()

    async def extract_structured_data(self, ocr_text: str, max_retries: int = 2) -> StructuredExtractedData:
        """
        Processes OCR text and returns a validated Pydantic model.
        Features a self-correction retry loop if validation fails.
        """
        if not ocr_text or not ocr_text.strip():
            logger.warning("Empty OCR text provided for extraction.")
            return StructuredExtractedData()

        attempts = 0
        error_hint = ""
        
        while attempts <= max_retries:
            prompt = USER_PROMPT_TEMPLATE.format(ocr_text=ocr_text, error_hint=error_hint)
            
            try:
                # Get raw JSON result from LLM
                raw_result = await self.llm.generate_json(prompt, SYSTEM_PROMPT)
                
                if not raw_result:
                    raise ValueError("LLM returned empty or invalid JSON")

                # Validate and parse using Pydantic
                structured_data = StructuredExtractedData(**raw_result)
                
                # Cleanup text fields
                if structured_data.name:
                    structured_data.name = structured_data.name.strip().title()
                
                return structured_data
                
            except (ValidationError, ValueError, json.JSONDecodeError) as e:
                attempts += 1
                if attempts > max_retries:
                    logger.error("Failed to extract structured data after %d attempts: %s", attempts, e)
                    break
                
                logger.warning("Extraction attempt %d failed: %s. Retrying with error context...", attempts, e)
                error_hint = f"PREVIOUS ATTEMPT FAILED WITH ERROR: {str(e)}. Please fix the JSON structure or fields and try again."
        
        return StructuredExtractedData()

def get_parser_service() -> ExtractParserService:
    """Factory function for the parser service."""
    return ExtractParserService()

"""Turn an uploaded resume file (PDF, DOCX or image) into plain text.

Nothing here is stored or logged. The text is returned to the caller, who shows it to the student
for review before it is analyzed.
"""

from app.extract.errors import ExtractError
from app.extract.service import extract_resume

__all__ = ["ExtractError", "extract_resume"]

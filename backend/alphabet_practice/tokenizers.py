"""
Tokenizers for different writing systems.
Each tokenizer breaks text into individual characters/syllables with romanization.
"""
import re
from abc import ABC, abstractmethod


class BaseTokenizer(ABC):
    """Base class for all tokenizers."""

    @abstractmethod
    def tokenize(self, text: str) -> list[dict]:
        """
        Tokenize text into individual characters/syllables.

        Returns list of dicts:
        [{"position": 0, "native": "か", "romanized": "ka"}, ...]
        """
        pass


class JapaneseTokenizer(BaseTokenizer):
    """
    Japanese tokenizer using pykakasi.
    Handles Hiragana, Katakana, and Kanji.
    """

    def __init__(self):
        import pykakasi
        self.kks = pykakasi.kakasi()

    def tokenize(self, text: str) -> list[dict]:
        tokens = []
        position = 0

        # pykakasi converts to romaji
        result = self.kks.convert(text)

        for item in result:
            orig = item['orig']
            roma = item['hepburn']

            # Keep kanji compounds as single tokens - they have context-dependent
            # readings that can't be split character by character accurately.
            # Hiragana/katakana naturally come as single characters.
            tokens.append({
                'position': position,
                'native': orig,
                'romanized': roma
            })
            position += 1

        return tokens


class KoreanTokenizer(BaseTokenizer):
    """
    Korean tokenizer for Hangul syllable blocks.
    Uses korean_romanizer for romanization.
    """

    def tokenize(self, text: str) -> list[dict]:
        from korean_romanizer.romanizer import Romanizer

        tokens = []
        position = 0

        for char in text:
            if char.strip() == '' and char != ' ':
                continue

            # Get romanization for single character
            if self._is_hangul(char):
                r = Romanizer(char)
                romanized = r.romanize()
            else:
                romanized = char

            tokens.append({
                'position': position,
                'native': char,
                'romanized': romanized
            })
            position += 1

        return tokens

    def _is_hangul(self, char: str) -> bool:
        """Check if character is Hangul."""
        if len(char) != 1:
            return False
        code = ord(char)
        # Hangul syllables block: U+AC00 to U+D7A3
        # Hangul jamo: U+1100 to U+11FF
        # Hangul compatibility jamo: U+3130 to U+318F
        return (0xAC00 <= code <= 0xD7A3 or
                0x1100 <= code <= 0x11FF or
                0x3130 <= code <= 0x318F)


class CyrillicTokenizer(BaseTokenizer):
    """
    Tokenizer for Cyrillic scripts (Russian, Ukrainian, Serbian).
    Uses ISO 9 transliteration with common simplifications.
    """

    # Russian Cyrillic to Latin mapping (simplified from ISO 9)
    RU_MAP = {
        'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo',
        'ж': 'zh', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm',
        'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u',
        'ф': 'f', 'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'shch',
        'ъ': '', 'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya',
        # Uppercase
        'А': 'A', 'Б': 'B', 'В': 'V', 'Г': 'G', 'Д': 'D', 'Е': 'E', 'Ё': 'Yo',
        'Ж': 'Zh', 'З': 'Z', 'И': 'I', 'Й': 'Y', 'К': 'K', 'Л': 'L', 'М': 'M',
        'Н': 'N', 'О': 'O', 'П': 'P', 'Р': 'R', 'С': 'S', 'Т': 'T', 'У': 'U',
        'Ф': 'F', 'Х': 'Kh', 'Ц': 'Ts', 'Ч': 'Ch', 'Ш': 'Sh', 'Щ': 'Shch',
        'Ъ': '', 'Ы': 'Y', 'Ь': '', 'Э': 'E', 'Ю': 'Yu', 'Я': 'Ya',
    }

    # Ukrainian-specific additions
    UK_MAP = {
        **RU_MAP,
        'і': 'i', 'І': 'I',
        'ї': 'yi', 'Ї': 'Yi',
        'є': 'ye', 'Є': 'Ye',
        'ґ': 'g', 'Ґ': 'G',
        'г': 'h', 'Г': 'H',  # Ukrainian г is 'h'
    }

    # Serbian-specific (using Latin equivalents)
    SR_MAP = {
        **RU_MAP,
        'ђ': 'đ', 'Ђ': 'Đ',
        'ј': 'j', 'Ј': 'J',
        'љ': 'lj', 'Љ': 'Lj',
        'њ': 'nj', 'Њ': 'Nj',
        'ћ': 'ć', 'Ћ': 'Ć',
        'џ': 'dž', 'Џ': 'Dž',
    }

    def __init__(self, language_code: str = 'ru'):
        self.language_code = language_code
        if language_code == 'uk':
            self.char_map = self.UK_MAP
        elif language_code == 'sr':
            self.char_map = self.SR_MAP
        else:
            self.char_map = self.RU_MAP

    def tokenize(self, text: str) -> list[dict]:
        tokens = []
        position = 0

        for char in text:
            romanized = self.char_map.get(char, char)
            tokens.append({
                'position': position,
                'native': char,
                'romanized': romanized
            })
            position += 1

        return tokens


class GeorgianTokenizer(BaseTokenizer):
    """Georgian (Mkhedruli) tokenizer."""

    # Georgian National system romanization
    CHAR_MAP = {
        'ა': 'a', 'ბ': 'b', 'გ': 'g', 'დ': 'd', 'ე': 'e', 'ვ': 'v', 'ზ': 'z',
        'თ': 't', 'ი': 'i', 'კ': 'k', 'ლ': 'l', 'მ': 'm', 'ნ': 'n', 'ო': 'o',
        'პ': 'p', 'ჟ': 'zh', 'რ': 'r', 'ს': 's', 'ტ': 't', 'უ': 'u', 'ფ': 'p',
        'ქ': 'k', 'ღ': 'gh', 'ყ': 'q', 'შ': 'sh', 'ჩ': 'ch', 'ც': 'ts', 'ძ': 'dz',
        'წ': 'ts', 'ჭ': 'ch', 'ხ': 'kh', 'ჯ': 'j', 'ჰ': 'h',
    }

    def tokenize(self, text: str) -> list[dict]:
        tokens = []
        position = 0

        for char in text:
            romanized = self.CHAR_MAP.get(char, char)
            tokens.append({
                'position': position,
                'native': char,
                'romanized': romanized
            })
            position += 1

        return tokens


class GreekTokenizer(BaseTokenizer):
    """Greek (Modern) tokenizer."""

    CHAR_MAP = {
        'α': 'a', 'β': 'v', 'γ': 'g', 'δ': 'd', 'ε': 'e', 'ζ': 'z', 'η': 'i',
        'θ': 'th', 'ι': 'i', 'κ': 'k', 'λ': 'l', 'μ': 'm', 'ν': 'n', 'ξ': 'x',
        'ο': 'o', 'π': 'p', 'ρ': 'r', 'σ': 's', 'ς': 's', 'τ': 't', 'υ': 'y',
        'φ': 'f', 'χ': 'ch', 'ψ': 'ps', 'ω': 'o',
        # Uppercase
        'Α': 'A', 'Β': 'V', 'Γ': 'G', 'Δ': 'D', 'Ε': 'E', 'Ζ': 'Z', 'Η': 'I',
        'Θ': 'Th', 'Ι': 'I', 'Κ': 'K', 'Λ': 'L', 'Μ': 'M', 'Ν': 'N', 'Ξ': 'X',
        'Ο': 'O', 'Π': 'P', 'Ρ': 'R', 'Σ': 'S', 'Τ': 'T', 'Υ': 'Y',
        'Φ': 'F', 'Χ': 'Ch', 'Ψ': 'Ps', 'Ω': 'O',
        # Accented
        'ά': 'a', 'έ': 'e', 'ή': 'i', 'ί': 'i', 'ό': 'o', 'ύ': 'y', 'ώ': 'o',
        'ϊ': 'i', 'ϋ': 'y', 'ΐ': 'i', 'ΰ': 'y',
    }

    def tokenize(self, text: str) -> list[dict]:
        tokens = []
        position = 0

        for char in text:
            romanized = self.CHAR_MAP.get(char, char)
            tokens.append({
                'position': position,
                'native': char,
                'romanized': romanized
            })
            position += 1

        return tokens


class PersianTokenizer(BaseTokenizer):
    """Persian/Farsi tokenizer."""

    # Persian to Latin (simplified Fingilish-style)
    CHAR_MAP = {
        'ا': 'a', 'آ': 'â', 'ب': 'b', 'پ': 'p', 'ت': 't', 'ث': 's', 'ج': 'j',
        'چ': 'ch', 'ح': 'h', 'خ': 'kh', 'د': 'd', 'ذ': 'z', 'ر': 'r', 'ز': 'z',
        'ژ': 'zh', 'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'z', 'ط': 't', 'ظ': 'z',
        'ع': "'", 'غ': 'gh', 'ف': 'f', 'ق': 'q', 'ک': 'k', 'گ': 'g', 'ل': 'l',
        'م': 'm', 'ن': 'n', 'و': 'v', 'ه': 'h', 'ی': 'y',
        # Common variants
        'ك': 'k', 'ي': 'y', 'ة': 'h', 'ء': "'",
        # Persian-specific
        'ئ': 'y', 'ؤ': 'v',
        # Diacritics (often omitted in Persian)
        'َ': 'a', 'ِ': 'e', 'ُ': 'o', 'ّ': '', 'ً': 'an', 'ٍ': 'en', 'ٌ': 'on',
    }

    def tokenize(self, text: str) -> list[dict]:
        tokens = []
        position = 0

        for char in text:
            # Skip zero-width characters
            if ord(char) in (0x200C, 0x200D):  # ZWNJ, ZWJ
                continue
            romanized = self.CHAR_MAP.get(char, char)
            tokens.append({
                'position': position,
                'native': char,
                'romanized': romanized
            })
            position += 1

        return tokens


def get_tokenizer(language_code: str) -> BaseTokenizer:
    """
    Factory function to get the appropriate tokenizer for a language.

    Supported: ja, ko, ru, uk, sr, ka, el, fa
    """
    tokenizers = {
        'ja': JapaneseTokenizer,
        'ko': KoreanTokenizer,
        'ru': lambda: CyrillicTokenizer('ru'),
        'uk': lambda: CyrillicTokenizer('uk'),
        'sr': lambda: CyrillicTokenizer('sr'),
        'ka': GeorgianTokenizer,
        'el': GreekTokenizer,
        'fa': PersianTokenizer,
    }

    if language_code not in tokenizers:
        raise ValueError(f"Unsupported language for tokenization: {language_code}")

    tokenizer_class = tokenizers[language_code]
    if callable(tokenizer_class) and not isinstance(tokenizer_class, type):
        return tokenizer_class()
    return tokenizer_class()


def tokenize_text(language_code: str, text: str) -> list[dict]:
    """
    Convenience function to tokenize text.

    Args:
        language_code: ISO 639-1 code (ja, ko, ru, uk, sr, ka, el, fa)
        text: Text to tokenize

    Returns:
        List of token dicts: [{"position": 0, "native": "か", "romanized": "ka"}, ...]
    """
    tokenizer = get_tokenizer(language_code)
    return tokenizer.tokenize(text)

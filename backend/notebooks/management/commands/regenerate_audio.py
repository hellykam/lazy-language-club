import base64
import os
import uuid
from typing import Optional

from django.core.management.base import BaseCommand
from django.db.models import Q
from django.conf import settings

from notebooks.models import Translation


GOOGLE_CODE_MAP = {
    'en': 'en-US', 'es': 'es-ES', 'fr': 'fr-FR', 'de': 'de-DE', 'it': 'it-IT',
    'pt-br': 'pt-BR', 'ja': 'ja-JP', 'ko': 'ko-KR', 'ru': 'ru-RU', 'tr': 'tr-TR',
    'uk': 'uk-UA', 'nl': 'nl-NL', 'ro': 'ro-RO', 'la': 'la', 'eo': 'eo',
    'tt': 'tt', 'sr': 'sr-RS', 'ka': 'ka-GE', 'el': 'el-GR', 'fa': 'fa-IR',
}


def synthesize_mp3(text: str, language_code: str) -> bytes:
    from google.oauth2 import service_account
    from google.auth.transport.requests import Request
    import requests

    tts_language_code = GOOGLE_CODE_MAP.get(language_code, 'en-US')

    # Resolve service account file path
    sa_path = getattr(settings, 'GOOGLE_TTS_SERVICE_ACCOUNT_FILE', None)
    if not sa_path:
        sa_path = os.path.join(settings.BASE_DIR, 'config', 'striped-weaver-437819-s3-8fa2185d0845.json')
    if not os.path.exists(sa_path):
        raise RuntimeError(f'Service account file not found at {sa_path}')

    credentials = service_account.Credentials.from_service_account_file(
        sa_path, scopes=['https://www.googleapis.com/auth/cloud-platform']
    )
    credentials.refresh(Request())

    url = 'https://texttospeech.googleapis.com/v1/text:synthesize'
    headers = {
        'Authorization': f'Bearer {credentials.token}',
        'Content-Type': 'application/json',
    }
    payload = {
        'input': {'text': text},
        'voice': {'languageCode': tts_language_code},
        'audioConfig': {
            'audioEncoding': 'MP3',
            'sampleRateHertz': 22050,
        },
    }
    def _do_synth(voice_code: str) -> bytes:
        body = dict(payload)
        body['voice'] = {'languageCode': voice_code}
        r = requests.post(url, headers=headers, json=body, timeout=10)
        r.raise_for_status()
        data = r.json()
        b64 = data.get('audioContent')
        if not b64:
            raise RuntimeError('TTS API returned no audioContent')
        audio = base64.b64decode(b64)
        if not audio:
            raise RuntimeError('Generated audio is empty')
        return audio

    try:
        return _do_synth(tts_language_code)
    except requests.exceptions.HTTPError as he:
        if getattr(he.response, 'status_code', None) == 400 and tts_language_code != 'en-US':
            return _do_synth('en-US')
        raise


def upload_audio_bytes(audio_content: bytes) -> str:
    aws_key = getattr(settings, 'AWS_ACCESS_KEY_ID', None)
    aws_secret = getattr(settings, 'AWS_SECRET_ACCESS_KEY', None)
    aws_region = getattr(settings, 'AWS_S3_REGION_NAME', None)
    bucket = getattr(settings, 'AWS_STORAGE_BUCKET_NAME', None)

    if all([aws_key, aws_secret, aws_region, bucket]):
        import boto3
        s3 = boto3.client(
            's3',
            aws_access_key_id=aws_key,
            aws_secret_access_key=aws_secret,
            region_name=aws_region,
        )
        key = f'audio/tts/{uuid.uuid4()}.mp3'
        s3.put_object(
            Bucket=bucket,
            Key=key,
            Body=audio_content,
            ContentType='audio/mpeg',
        )
        return f'https://{bucket}.s3.{aws_region}.amazonaws.com/{key}'

    if not getattr(settings, 'DEBUG', False):
        raise RuntimeError('S3 is not configured in production; cannot save audio.')

    # Local dev fallback
    media_root = getattr(settings, 'MEDIA_ROOT', None)
    media_url = getattr(settings, 'MEDIA_URL', '/media/')
    if not media_root:
        raise RuntimeError('MEDIA_ROOT not configured')
    rel_path = f'audio/tts/{uuid.uuid4()}.mp3'
    abs_path = os.path.join(media_root, rel_path)
    os.makedirs(os.path.dirname(abs_path), exist_ok=True)
    with open(abs_path, 'wb') as f:
        f.write(audio_content)
    return media_url.rstrip('/') + '/' + rel_path


def regenerate_for_translation(t: Translation) -> str:
    text = (t.text or '').strip()
    if not text:
        raise RuntimeError('Translation text is empty')

    t.audio_status = 'pending'
    t.audio_source = 'tts'
    t.save(update_fields=['audio_status', 'audio_source'])

    audio = synthesize_mp3(text, t.language.code)
    url = upload_audio_bytes(audio)
    t.audio_url = url
    t.audio_status = 'ready'
    t.save(update_fields=['audio_url', 'audio_status'])
    return url


class Command(BaseCommand):
    help = 'Regenerate audio files for translations (pending or by selection).'

    def add_arguments(self, parser):
        parser.add_argument('--id', type=int, help='Regenerate for a single translation id')
        parser.add_argument('--limit', type=int, default=50, help='Max items to process (default 50)')
        parser.add_argument('--all', action='store_true', help='Process all translations regardless of status')
        parser.add_argument('--dry-run', action='store_true', help='List items without regenerating')

    def handle(self, *args, **opts):
        tid = opts.get('id')
        dry = opts.get('dry_run')
        limit = int(opts.get('limit') or 50)
        process_all = opts.get('all')

        if tid:
            qs = Translation.objects.filter(id=tid)
        else:
            if process_all:
                qs = Translation.objects.all()
            else:
                qs = Translation.objects.filter(
                    Q(audio_status__iexact='pending') |
                    Q(audio_url__exact='') |
                    Q(audio_url__icontains='/media/') |
                    Q(manual_audio_url__icontains='/media/')
                )
        qs = qs.select_related('language', 'entry').order_by('id')[:limit]

        count = qs.count()
        self.stdout.write(f'To process: {count}')
        if dry or count == 0:
            return

        errors = 0
        for t in qs:
            try:
                url = regenerate_for_translation(t)
                self.stdout.write(f'OK {t.id} {t.language.code} {t.entry.text} -> {url}')
            except Exception as e:  # pragma: no cover
                errors += 1
                self.stderr.write(f'ERR {t.id}: {e}')

        if errors:
            self.stderr.write(f'Completed with {errors} errors')
        else:
            self.stdout.write('Completed successfully')

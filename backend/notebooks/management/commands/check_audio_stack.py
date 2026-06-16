import json
import os
from pathlib import Path
from django.core.management.base import BaseCommand
from django.conf import settings


class Command(BaseCommand):
    help = "Check Google TTS and S3 configuration for audio generation/upload."

    def add_arguments(self, parser):
        parser.add_argument(
            "--synthesize", action="store_true", help="Attempt a real Google TTS synth request"
        )
        parser.add_argument(
            "--write-test", action="store_true", help="Attempt to write a tiny test object to S3"
        )
        parser.add_argument(
            "--cleanup", action="store_true", help="Delete the test object written by --write-test"
        )

    def handle(self, *args, **opts):
        report = {
            "env": {
                "DEBUG": bool(getattr(settings, "DEBUG", False)),
                "ALLOWED_HOSTS": list(getattr(settings, "ALLOWED_HOSTS", [])),
            },
            "google_tts": {
                "service_account_file": None,
                "file_exists": False,
                "can_load_credentials": False,
                "synthesize_ok": None,
                "error": None,
            },
            "storage": {
                "mode": None,  # s3|local
                "aws": {
                    "has_key": bool(getattr(settings, "AWS_ACCESS_KEY_ID", None)),
                    "has_secret": bool(getattr(settings, "AWS_SECRET_ACCESS_KEY", None)),
                    "region": getattr(settings, "AWS_S3_REGION_NAME", None),
                    "bucket": getattr(settings, "AWS_STORAGE_BUCKET_NAME", None),
                    "write_test_ok": None,
                    "cleanup_ok": None,
                    "error": None,
                },
                "local": {
                    "media_root": str(getattr(settings, "MEDIA_ROOT", "")),
                    "media_url": str(getattr(settings, "MEDIA_URL", "")),
                    "writable": None,
                },
            },
        }

        # Detect service account file path from settings or fallback
        sa_path = getattr(settings, "GOOGLE_TTS_SERVICE_ACCOUNT_FILE", None)
        if not sa_path:
            sa_path = str(Path(getattr(settings, "BASE_DIR", ".")) / "config" / "striped-weaver-437819-s3-8fa2185d0845.json")
        report["google_tts"]["service_account_file"] = sa_path
        report["google_tts"]["file_exists"] = Path(sa_path).exists()

        # Try loading credentials
        try:
            if Path(sa_path).exists():
                from google.oauth2 import service_account  # type: ignore
                creds = service_account.Credentials.from_service_account_file(
                    sa_path, scopes=["https://www.googleapis.com/auth/cloud-platform"]
                )
                report["google_tts"]["can_load_credentials"] = True
                if opts.get("synthesize"):
                    # Attempt a minimal synth request
                    from google.auth.transport.requests import Request  # type: ignore
                    import requests  # type: ignore
                    creds.refresh(Request())
                    headers = {"Authorization": f"Bearer {creds.token}", "Content-Type": "application/json"}
                    payload = {
                        "input": {"text": "hello"},
                        "voice": {"languageCode": "en-US"},
                        "audioConfig": {"audioEncoding": "MP3", "sampleRateHertz": 22050},
                    }
                    r = requests.post(
                        "https://texttospeech.googleapis.com/v1/text:synthesize",
                        headers=headers,
                        json=payload,
                        timeout=10,
                    )
                    r.raise_for_status()
                    data = r.json()
                    report["google_tts"]["synthesize_ok"] = bool(data.get("audioContent"))
        except Exception as e:  # pragma: no cover
            report["google_tts"]["error"] = str(e)

        # Storage mode detection (S3 vs local fallback)
        has_s3 = all(
            [
                getattr(settings, "AWS_ACCESS_KEY_ID", None),
                getattr(settings, "AWS_SECRET_ACCESS_KEY", None),
                getattr(settings, "AWS_S3_REGION_NAME", None),
                getattr(settings, "AWS_STORAGE_BUCKET_NAME", None),
            ]
        )
        report["storage"]["mode"] = "s3" if has_s3 else "local"

        if has_s3:
            # Optionally attempt a write
            if opts.get("write_test"):
                try:
                    import boto3  # type: ignore
                    import uuid
                    s3 = boto3.client(
                        "s3",
                        aws_access_key_id=getattr(settings, "AWS_ACCESS_KEY_ID"),
                        aws_secret_access_key=getattr(settings, "AWS_SECRET_ACCESS_KEY"),
                        region_name=getattr(settings, "AWS_S3_REGION_NAME"),
                    )
                    key = f"audio/test/{uuid.uuid4()}.txt"
                    s3.put_object(
                        Bucket=getattr(settings, "AWS_STORAGE_BUCKET_NAME"),
                        Key=key,
                        Body=b"check_audio_stack: ok",
                        ContentType="text/plain",
                    )
                    report["storage"]["aws"]["write_test_ok"] = True
                    # Store key in temp file for optional cleanup
                    (Path("/tmp") / "check_audio_stack_last_key").write_text(key)
                except Exception as e:  # pragma: no cover
                    report["storage"]["aws"]["write_test_ok"] = False
                    report["storage"]["aws"]["error"] = str(e)

            if opts.get("cleanup"):
                try:
                    import boto3  # type: ignore
                    s3 = boto3.client(
                        "s3",
                        aws_access_key_id=getattr(settings, "AWS_ACCESS_KEY_ID"),
                        aws_secret_access_key=getattr(settings, "AWS_SECRET_ACCESS_KEY"),
                        region_name=getattr(settings, "AWS_S3_REGION_NAME"),
                    )
                    key_path = Path("/tmp") / "check_audio_stack_last_key"
                    if key_path.exists():
                        key = key_path.read_text().strip()
                        s3.delete_object(
                            Bucket=getattr(settings, "AWS_STORAGE_BUCKET_NAME"), Key=key
                        )
                        report["storage"]["aws"]["cleanup_ok"] = True
                    else:
                        report["storage"]["aws"]["cleanup_ok"] = False
                except Exception as e:  # pragma: no cover
                    report["storage"]["aws"]["cleanup_ok"] = False
                    report["storage"]["aws"]["error"] = str(e)
        else:
            # Local MEDIA_ROOT checks
            media_root = Path(getattr(settings, "MEDIA_ROOT", ""))
            try:
                if media_root:
                    media_root.mkdir(parents=True, exist_ok=True)
                    testfile = media_root / "audio" / "test"
                    testfile.mkdir(parents=True, exist_ok=True)
                    p = testfile / "write_test.txt"
                    p.write_text("ok")
                    p.unlink(missing_ok=True)
                    report["storage"]["local"]["writable"] = True
                else:
                    report["storage"]["local"]["writable"] = False
            except Exception:  # pragma: no cover
                report["storage"]["local"]["writable"] = False

        self.stdout.write(json.dumps(report, indent=2))

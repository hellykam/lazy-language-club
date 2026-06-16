from django.core.management.base import BaseCommand
from django.db.models import Q
from notebooks.models import Translation


class Command(BaseCommand):
    help = "Clear audio URLs that point to local /media paths and mark them pending for regeneration."

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run", action="store_true", help="Only report how many would be updated"
        )

    def handle(self, *args, **opts):
        qs = Translation.objects.filter(
            Q(audio_url__icontains="/media/") | Q(manual_audio_url__icontains="/media/")
        )
        count = qs.count()
        if opts.get("dry_run"):
            self.stdout.write(f"Would clear {count} translations")
            return
        updated = qs.update(
            audio_url="",
            manual_audio_url="",
            audio_status="pending",
            audio_source="tts",
        )
        self.stdout.write(f"Cleared: {updated}")


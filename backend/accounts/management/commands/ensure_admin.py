import os

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = (
        "Create or update a superuser from the DJANGO_ADMIN_USERNAME and "
        "DJANGO_ADMIN_PASSWORD environment variables. Idempotent and safe to "
        "run on every deploy. If either variable is missing, it does nothing."
    )

    def handle(self, *args, **options):
        username = os.environ.get("DJANGO_ADMIN_USERNAME")
        password = os.environ.get("DJANGO_ADMIN_PASSWORD")
        email = os.environ.get("DJANGO_ADMIN_EMAIL", "")

        if not username or not password:
            self.stdout.write(
                "ensure_admin: DJANGO_ADMIN_USERNAME / DJANGO_ADMIN_PASSWORD "
                "not set — skipping admin bootstrap."
            )
            return

        User = get_user_model()
        user, created = User.objects.get_or_create(
            username=username, defaults={"email": email}
        )
        user.is_staff = True
        user.is_superuser = True
        if email:
            user.email = email
        user.set_password(password)
        user.save()

        self.stdout.write(
            self.style.SUCCESS(
                f"ensure_admin: {'created' if created else 'updated'} "
                f"superuser '{username}'."
            )
        )

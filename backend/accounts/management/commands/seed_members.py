import os

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand


# The club members. Username = first name lowercased, password = "<name>eatsapple".
DEFAULT_MEMBERS = ["Alex", "Nadya", "Anna", "Alexandra", "Nelli", "Rodrigo", "Maya"]


class Command(BaseCommand):
    help = (
        "Create one regular account per club member. Username is the first "
        "name in lowercase; password is '<username>eatsapple'. Idempotent: an "
        "existing account is left untouched (so password changes are kept). "
        "Override the list with the MEMBER_USERNAMES env var (comma-separated)."
    )

    def handle(self, *args, **options):
        env_names = os.environ.get("MEMBER_USERNAMES", "")
        names = [n.strip() for n in env_names.split(",") if n.strip()] or DEFAULT_MEMBERS

        User = get_user_model()
        created = 0
        for name in names:
            username = name.lower()
            password = f"{username}eatsapple"
            user, was_created = User.objects.get_or_create(
                username=username, defaults={"first_name": name, "is_active": True}
            )
            if was_created:
                user.set_password(password)
                user.is_active = True
                user.save()
                created += 1
                self.stdout.write(self.style.SUCCESS(f"seed_members: created '{username}'"))
            else:
                self.stdout.write(
                    f"seed_members: '{username}' already exists — password left unchanged"
                )

        self.stdout.write(
            self.style.SUCCESS(
                f"seed_members: done ({created} created, "
                f"{len(names) - created} already existed)"
            )
        )

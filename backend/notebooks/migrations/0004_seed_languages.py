from django.db import migrations


# (code, name) for the 18 supported languages.
LANGUAGES = [
    ("es", "ES"), ("pt-br", "PT-BR"), ("it", "IT"), ("fr", "FR"),
    ("ro", "RO"), ("de", "DE"), ("nl", "NL"), ("ru", "RU"),
    ("uk", "UK"), ("sr", "SR"), ("tr", "TR"), ("tt", "TT"),
    ("ko", "KO"), ("ja", "JA"), ("ka", "KA"), ("fa", "FA"),
    ("el", "EL"), ("eo", "EO"),
]


def seed_languages(apps, schema_editor):
    Language = apps.get_model("notebooks", "Language")
    for code, name in LANGUAGES:
        Language.objects.get_or_create(code=code, defaults={"name": name})


def unseed_languages(apps, schema_editor):
    Language = apps.get_model("notebooks", "Language")
    Language.objects.filter(code__in=[c for c, _ in LANGUAGES]).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("notebooks", "0003_remove_phrase_and_phraseword"),
    ]

    operations = [
        migrations.RunPython(seed_languages, unseed_languages),
    ]

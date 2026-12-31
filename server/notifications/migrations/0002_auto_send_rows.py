from django.db import migrations

SOURCES = ["kma_warnings", "kma_earthquakes", "kma_tsunamis"]


def create_rows(apps, schema_editor):
    AutoSend = apps.get_model("notifications", "AutoSend")
    AutoSend.objects.bulk_create([AutoSend(source=source) for source in SOURCES])


class Migration(migrations.Migration):
    dependencies = [("notifications", "0001_initial")]

    operations = [migrations.RunPython(create_rows, migrations.RunPython.noop)]

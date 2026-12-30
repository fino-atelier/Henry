from django.contrib.auth.models import AbstractUser


class User(AbstractUser):
    """지금은 관리자 계정에만 쓴다. 나중에 바꾸기 어려워 처음부터 따로 둔다."""

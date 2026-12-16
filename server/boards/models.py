from django.db import models


class User(models.Model):
    email = models.EmailField(unique=True)
    name = models.CharField(max_length=60)
    password = models.CharField(max_length=128)
    token = models.CharField(max_length=64, unique=True, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.email


class Board(models.Model):
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="owned_boards")
    title = models.CharField(max_length=100)
    editors = models.ManyToManyField(User, related_name="shared_boards", blank=True)
    is_public = models.BooleanField(default=False)
    hash = models.CharField(max_length=32, unique=True, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.title

    def can_edit(self, user):
        return user is not None and (self.owner_id == user.id or self.editors.filter(pk=user.pk).exists())


class Like(models.Model):
    board = models.ForeignKey(Board, on_delete=models.CASCADE, related_name="likes")
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="likes")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["board", "user"], name="unique_like")]


class BoardObject(models.Model):
    TYPES = [("text", "text"), ("image", "image"), ("rect", "rect"), ("circle", "circle"), ("line", "line")]

    board = models.ForeignKey(Board, on_delete=models.CASCADE, related_name="items")
    type = models.CharField(max_length=10, choices=TYPES)
    x = models.FloatField(default=0)
    y = models.FloatField(default=0)
    width = models.FloatField(default=100)
    height = models.FloatField(default=100)
    rotation = models.FloatField(default=0)
    color = models.CharField(max_length=20, default="#2f6fed")
    text = models.TextField(blank=True)
    src = models.CharField(max_length=255, blank=True)
    focused_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["id"]

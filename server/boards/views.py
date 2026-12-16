import re
import secrets
import uuid
from pathlib import Path

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.core.exceptions import ValidationError
from django.core.files.storage import default_storage
from django.core.validators import validate_email
from django.db.models import Count, Q
from django.http import FileResponse, Http404, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST
from PIL import Image

from .models import Board, Like, User
from .utils import auth_required, board_json, forbidden, invalid, not_found, read_json, user_by_token, token_from_request, user_json

NAME_RE = re.compile(r"^[A-Za-z][A-Za-z\s'-]*$")
SPECIAL_RE = re.compile(r"[^A-Za-z0-9]")


@csrf_exempt
@require_POST
def register(request):
    data = read_json(request)
    email = str(data.get("email") or "").strip()
    name = str(data.get("name") or "").strip()
    password = str(data.get("password") or "")
    errors = {}
    if not email:
        errors["email"] = ["Введите email"]
    else:
        try:
            validate_email(email)
        except ValidationError:
            errors["email"] = ["Некорректный email"]
        else:
            if User.objects.filter(email__iexact=email).exists():
                errors["email"] = ["Пользователь с таким email уже есть"]
    if not name:
        errors["name"] = ["Введите имя"]
    elif not NAME_RE.match(name):
        errors["name"] = ["Имя только латиницей"]
    if len(password) < 8:
        errors["password"] = ["Пароль не короче 8 символов"]
    elif not re.search(r"\d", password) or not SPECIAL_RE.search(password):
        errors["password"] = ["Пароль должен содержать цифры и спецсимволы"]
    if errors:
        return invalid(errors)
    User.objects.create(email=email, name=name, password=make_password(password))
    return JsonResponse({"success": True}, status=201)


@csrf_exempt
@require_POST
def login(request):
    data = read_json(request)
    email = str(data.get("email") or "").strip()
    password = str(data.get("password") or "")
    errors = {}
    if not email:
        errors["email"] = ["Введите email"]
    if not password:
        errors["password"] = ["Введите пароль"]
    if errors:
        return invalid(errors)
    user = User.objects.filter(email__iexact=email).first()
    if user is None or not check_password(password, user.password):
        return invalid({"email": ["Неверный email или пароль"], "password": ["Неверный email или пароль"]}, message="Invalid data")
    user.token = secrets.token_hex(32)
    user.save(update_fields=["token"])
    return JsonResponse({"token": user.token, "user": user_json(user)})


@csrf_exempt
@require_POST
@auth_required
def logout(request):
    request.user_obj.token = None
    request.user_obj.save(update_fields=["token"])
    return JsonResponse({"success": True})


@require_GET
@auth_required
def me(request):
    return JsonResponse(user_json(request.user_obj))


@require_GET
def public_boards(request):
    user = user_by_token(token_from_request(request))
    boards = Board.objects.filter(is_public=True).select_related("owner").annotate(likes_total=Count("likes"))
    if request.GET.get("sort") == "likes":
        boards = boards.order_by("-likes_total", "-created_at")
    try:
        min_likes = int(request.GET.get("min_likes", 0))
    except ValueError:
        min_likes = 0
    if min_likes > 0:
        boards = boards.filter(likes_total__gte=min_likes)
    return JsonResponse({"data": [board_json(board, user) for board in boards]})


@csrf_exempt
@auth_required
def my_boards(request):
    user = request.user_obj
    if request.method == "POST":
        title = str(read_json(request).get("title") or "").strip()
        if not title:
            return invalid({"title": ["Введите название доски"]})
        if len(title) > 100:
            return invalid({"title": ["Не больше 100 символов"]})
        board = Board.objects.create(owner=user, title=title)
        return JsonResponse(board_json(board, user), status=201)
    boards = Board.objects.filter(Q(owner=user) | Q(editors=user)).distinct().select_related("owner")
    return JsonResponse({"data": [board_json(board, user) for board in boards]})


def get_editable(request, board_id):
    board = Board.objects.select_related("owner").filter(pk=board_id).first()
    if board is None:
        return None, not_found()
    if not board.can_edit(request.user_obj):
        return None, forbidden()
    return board, None


@require_GET
@auth_required
def board_detail(request, board_id):
    board, error = get_editable(request, board_id)
    if error:
        return error
    data = board_json(board, request.user_obj, with_objects=True)
    data["editors"] = [user_json(u) for u in board.editors.all()]
    return JsonResponse(data)


@csrf_exempt
@require_POST
@auth_required
def board_share(request, board_id):
    board, error = get_editable(request, board_id)
    if error:
        return error
    email = str(read_json(request).get("email") or "").strip()
    if not email:
        return invalid({"email": ["Введите email"]})
    user = User.objects.filter(email__iexact=email).first()
    if user is None:
        return invalid({"email": ["Пользователь с таким email не найден"]})
    if user.id == board.owner_id:
        return invalid({"email": ["Это владелец доски"]})
    board.editors.add(user)
    return JsonResponse({"editors": [user_json(u) for u in board.editors.all()]})


@csrf_exempt
@require_POST
@auth_required
def board_publish(request, board_id):
    board, error = get_editable(request, board_id)
    if error:
        return error
    if not board.hash:
        board.hash = uuid.uuid4().hex
    board.is_public = True
    board.save(update_fields=["hash", "is_public"])
    return JsonResponse({"hash": board.hash})


@csrf_exempt
@require_POST
@auth_required
def board_like(request, board_id):
    board = Board.objects.filter(pk=board_id, is_public=True).first()
    if board is None:
        return not_found()
    like, created = Like.objects.get_or_create(board=board, user=request.user_obj)
    if not created:
        like.delete()
    return JsonResponse({"liked": created, "likes": board.likes.count()})


@csrf_exempt
@require_POST
@auth_required
def board_image(request, board_id):
    board, error = get_editable(request, board_id)
    if error:
        return error
    upload = request.FILES.get("image")
    if upload is None:
        return invalid({"image": ["Выберите изображение"]})
    try:
        image = Image.open(upload)
        image.verify()
    except Exception:
        return invalid({"image": ["Файл не является изображением"]})
    ext = Path(upload.name).suffix.lower() or ".png"
    upload.seek(0)
    path = default_storage.save(f"boards/{board.id}/{uuid.uuid4().hex}{ext}", upload)
    upload.seek(0)
    width, height = Image.open(upload).size
    return JsonResponse({"src": settings.MEDIA_URL + path, "width": width, "height": height}, status=201)


@require_GET
def public_board(request, board_hash):
    board = Board.objects.select_related("owner").filter(hash=board_hash, is_public=True).first()
    if board is None:
        return not_found()
    user = user_by_token(token_from_request(request))
    return JsonResponse(board_json(board, user, with_objects=True))


def spa(request, path=""):
    index = settings.BASE_DIR.parent / "dist" / "index.html"
    if not index.exists():
        raise Http404("Соберите клиент: npm run build в папке source")
    return FileResponse(open(index, "rb"), content_type="text/html")

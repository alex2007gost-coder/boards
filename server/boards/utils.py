import json
import math
from functools import wraps

from django.http import JsonResponse

from .models import User

CANVAS_WIDTH = 1600
CANVAS_HEIGHT = 900
MIN_SIZE = 10


def read_json(request):
    try:
        data = json.loads(request.body or b"{}")
    except (ValueError, UnicodeDecodeError):
        return {}
    return data if isinstance(data, dict) else {}


def invalid(errors, message="Invalid fields"):
    return JsonResponse({"message": message, "errors": errors}, status=422)


def forbidden():
    return JsonResponse({"message": "Forbidden for you"}, status=403)


def not_found():
    return JsonResponse({"message": "Not found"}, status=404)


def user_by_token(token):
    if not token:
        return None
    return User.objects.filter(token=token).first()


def token_from_request(request):
    header = request.headers.get("Authorization", "")
    return header[7:].strip() if header.startswith("Bearer ") else ""


def auth_required(view):
    @wraps(view)
    def wrapper(request, *args, **kwargs):
        user = user_by_token(token_from_request(request))
        if user is None:
            return forbidden()
        request.user_obj = user
        return view(request, *args, **kwargs)

    return wrapper


def user_json(user):
    return {"id": user.id, "email": user.email, "name": user.name}


def object_json(obj):
    return {
        "id": obj.id,
        "type": obj.type,
        "x": obj.x,
        "y": obj.y,
        "width": obj.width,
        "height": obj.height,
        "rotation": obj.rotation,
        "color": obj.color,
        "text": obj.text,
        "src": obj.src,
    }


def board_json(board, user=None, with_objects=False):
    data = {
        "id": board.id,
        "title": board.title,
        "owner": user_json(board.owner),
        "is_public": board.is_public,
        "hash": board.hash if board.is_public else None,
        "likes": board.likes.count(),
        "liked": bool(user and board.likes.filter(user=user).exists()),
        "can_edit": board.can_edit(user),
        "created_at": board.created_at.isoformat(),
    }
    if with_objects:
        data["objects"] = [object_json(obj) for obj in board.items.all()]
    return data


def clamp_geometry(width, height, rotation, x, y):
    width = max(MIN_SIZE, float(width))
    height = max(1.0, float(height))
    angle = math.radians(float(rotation))
    cos, sin = abs(math.cos(angle)), abs(math.sin(angle))
    box_w = width * cos + height * sin
    box_h = width * sin + height * cos
    scale = min(1.0, CANVAS_WIDTH / box_w, CANVAS_HEIGHT / box_h)
    if scale < 1:
        width *= scale
        height *= scale
        box_w *= scale
        box_h *= scale
    cx = float(x) + width / 2
    cy = float(y) + height / 2
    cx = min(max(cx, box_w / 2), CANVAS_WIDTH - box_w / 2)
    cy = min(max(cy, box_h / 2), CANVAS_HEIGHT - box_h / 2)
    return round(width, 2), round(height, 2), round(cx - width / 2, 2), round(cy - height / 2, 2)


def apply_object_data(obj, data):
    try:
        width = float(data.get("width", obj.width))
        height = float(data.get("height", obj.height))
        rotation = float(data.get("rotation", obj.rotation)) % 360
        x = float(data.get("x", obj.x))
        y = float(data.get("y", obj.y))
    except (TypeError, ValueError):
        return False
    if obj.type == "image" and obj.width and obj.height and "width" in data:
        ratio = obj.height / obj.width
        height = width * ratio
    obj.width, obj.height, obj.x, obj.y = clamp_geometry(width, height, rotation, x, y)
    obj.rotation = rotation
    if "color" in data:
        obj.color = str(data["color"])[:20]
    if "text" in data and obj.type == "text":
        obj.text = str(data["text"])[:2000]
    return True

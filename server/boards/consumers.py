from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer

from .models import Board, BoardObject
from .utils import apply_object_data, object_json, user_by_token, user_json

DEFAULTS = {
    "text": {"width": 240, "height": 60, "color": "#1d2129", "text": "Текст"},
    "image": {"width": 300, "height": 200, "color": "#000000"},
    "rect": {"width": 200, "height": 120, "color": "#2f6fed"},
    "circle": {"width": 140, "height": 140, "color": "#f2994a"},
    "line": {"width": 240, "height": 4, "color": "#1d2129"},
}


class BoardConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        self.user = None
        self.can_edit = False
        kwargs = self.scope["url_route"]["kwargs"]
        token = parse_qs(self.scope["query_string"].decode()).get("token", [""])[0]
        self.board = await self.find_board(kwargs.get("board_id"), kwargs.get("board_hash"))
        if self.board is None:
            await self.close(code=4404)
            return
        self.user = await database_sync_to_async(user_by_token)(token)
        if "board_id" in kwargs:
            self.can_edit = await database_sync_to_async(self.board.can_edit)(self.user)
            if not self.can_edit:
                await self.close(code=4403)
                return
        self.group = f"board_{self.board.id}"
        await self.channel_layer.group_add(self.group, self.channel_name)
        await self.accept()
        await self.send_json({"type": "init", "objects": await self.snapshot()})

    async def disconnect(self, code):
        if getattr(self, "group", None):
            await self.channel_layer.group_discard(self.group, self.channel_name)
            if self.user and self.can_edit:
                released = await self.release_all()
                for object_id in released:
                    await self.broadcast({"type": "blur", "object_id": object_id})

    async def receive_json(self, content, **kwargs):
        if not self.can_edit:
            return
        action = content.get("type")
        if action == "create":
            obj = await self.create_object(content.get("object") or {})
            if obj:
                await self.broadcast({"type": "create", "object": obj, "user": user_json(self.user)})
        elif action == "focus":
            object_id = content.get("object_id")
            holder = await self.take_focus(object_id)
            if holder is True:
                await self.broadcast({"type": "focus", "object_id": object_id, "user": user_json(self.user)})
            else:
                await self.send_json({"type": "focus_denied", "object_id": object_id, "user": holder})
        elif action == "blur":
            obj = await self.release(content.get("object_id"), content.get("object"))
            if obj:
                await self.broadcast({"type": "update", "object": obj, "user": user_json(self.user)})
                await self.broadcast({"type": "blur", "object_id": obj["id"]})

    async def broadcast(self, message):
        await self.channel_layer.group_send(self.group, {"type": "board.message", "message": message})

    async def board_message(self, event):
        await self.send_json(event["message"])

    @database_sync_to_async
    def find_board(self, board_id, board_hash):
        if board_id is not None:
            return Board.objects.select_related("owner").filter(pk=board_id).first()
        return Board.objects.filter(hash=board_hash, is_public=True).first()

    @database_sync_to_async
    def snapshot(self):
        result = []
        for obj in BoardObject.objects.filter(board=self.board).select_related("focused_by"):
            data = object_json(obj)
            data["focused_by"] = user_json(obj.focused_by) if obj.focused_by else None
            result.append(data)
        return result

    @database_sync_to_async
    def create_object(self, data):
        kind = data.get("type")
        if kind not in DEFAULTS:
            return None
        defaults = DEFAULTS[kind]
        obj = BoardObject(board=self.board, type=kind, color=defaults["color"], text=defaults.get("text", ""))
        if kind == "image":
            src = str(data.get("src") or "")
            if not src.startswith("/media/boards/"):
                return None
            obj.src = src
            obj.width = float(data.get("width") or defaults["width"])
            obj.height = float(data.get("height") or defaults["height"])
        else:
            obj.width, obj.height = defaults["width"], defaults["height"]
        count = BoardObject.objects.filter(board=self.board).count()
        payload = {
            "x": data.get("x", 120 + (count % 10) * 120),
            "y": data.get("y", 120 + (count % 5) * 120),
            "width": obj.width,
            "rotation": 0,
        }
        if kind != "image":
            payload["height"] = obj.height
        if not apply_object_data(obj, payload):
            return None
        obj.save()
        return object_json(obj)

    @database_sync_to_async
    def take_focus(self, object_id):
        obj = BoardObject.objects.filter(pk=object_id, board=self.board).select_related("focused_by").first()
        if obj is None:
            return None
        if obj.focused_by_id and obj.focused_by_id != self.user.id:
            return user_json(obj.focused_by)
        BoardObject.objects.filter(board=self.board, focused_by=self.user).exclude(pk=obj.pk).update(focused_by=None)
        obj.focused_by = self.user
        obj.save(update_fields=["focused_by"])
        return True

    @database_sync_to_async
    def release(self, object_id, data):
        obj = BoardObject.objects.filter(pk=object_id, board=self.board).first()
        if obj is None or obj.focused_by_id != self.user.id:
            return None
        if isinstance(data, dict):
            apply_object_data(obj, data)
        obj.focused_by = None
        obj.save()
        return object_json(obj)

    @database_sync_to_async
    def release_all(self):
        ids = list(BoardObject.objects.filter(board=self.board, focused_by=self.user).values_list("id", flat=True))
        BoardObject.objects.filter(pk__in=ids).update(focused_by=None)
        return ids

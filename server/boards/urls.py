from django.urls import path

from . import views

urlpatterns = [
    path("register", views.register),
    path("login", views.login),
    path("logout", views.logout),
    path("me", views.me),
    path("boards", views.my_boards),
    path("boards/public", views.public_boards),
    path("boards/<int:board_id>", views.board_detail),
    path("boards/<int:board_id>/share", views.board_share),
    path("boards/<int:board_id>/publish", views.board_publish),
    path("boards/<int:board_id>/like", views.board_like),
    path("boards/<int:board_id>/images", views.board_image),
    path("public/<str:board_hash>", views.public_board),
]
